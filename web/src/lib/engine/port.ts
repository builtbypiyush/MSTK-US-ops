// M2 free-time clocks, M3 document gate and ISF, M4 customs holds, and the 12-step shipment board.
import { type Ctx, DOCS, DOC_NAME, STEPS, act, ds, f1, usd0, holdsFor, hrs, memo, money, od, pct, pf, r2, r4, S, std, sum } from './core';
import type { Bill, Container, DocRow, HoldRow, Info } from './types';

// ---------------------------------------------------------------- M2
export type Tier = [days: number, rate: number];
export function tariff(x: Ctx, carrier: string, kind: 'dem' | 'det', ctype: string) {
  const grp = ctype === 'ISO' ? 'tank' : 'dry';
  const base = x.C[kind === 'dem' ? 'carrierDem' : 'detention'][grp];
  const free = x.C.carrierOverrides?.[carrier]?.[kind]?.[grp] ?? base.freeDays;
  return { free, bands: base.bands, rates: base.rates };
}
/** Charged days priced in tiers counted from the end of free time: bands[0] days at rates[0], bands[1] at rates[1], the rest at rates[2]. */
export function tierCharge(n: number, bands: number[], rates: number[]): [number, Tier[]] {
  const parts: Tier[] = []; let left = n;
  rates.forEach((r, i) => { const k = i === rates.length - 1 ? left : Math.min(left, bands[i]); if (k > 0) parts.push([k, r]); left -= k; });
  return [sum(parts.map(([k, r]) => k * r)), parts];
}
export function rateOnChargedDay(j: number, bands: number[], rates: number[]) {
  if (j <= 0) return 0; if (j <= bands[0]) return rates[0]; if (j <= bands[0] + bands[1]) return rates[1]; return rates[2];
}
function terminalCharge(x: Ctx, n: number): [number, number] {
  const T = x.C.terminal, dwell = Math.max(0, n - (T.dwellFeeFromDay - 1));
  return [n * T.ratePerDay + dwell * T.dwellFeePerDay, dwell];
}
const partsText = (parts: Tier[]) => (parts.length ? parts.map(([k, r]) => `${k} x ${money(r)}`).join(' + ') : '0 days');

export type TerminalClock = { free: number; lfd: string; days: number; charged: number; amount: number; open: boolean; exam: boolean; info: Info };
export type CarrierClock = { free: number; lfd: string; days: number; charged: number; amount: number; open: boolean; daysToLfd: number | null; freeDay: number | null; info: Info };
export type DetentionClock = { free: number; lfd: string; days: number; charged: number; amount: number; open: boolean; daysToLfd: number | null; info: Info };
/** Per container. All clocks null before discharge. burnPerDay = $ for the next charged day ("$/day once LFD passes" inside free time). */
export type Clocks = { container: string; atPort: boolean; terminal: TerminalClock | null; carrier: CarrierClock | null; detention: DetentionClock | null;
  total: number | null; burnPerDay: number | null; burnInfo?: string; info: Info };

/** endOverride: projected gate-out ordinal, for the hold D&D projection (M4). */
export function clocks(x: Ctx, c: Container, endOverride: number | null = null): Clocks {
  const bl = x.bl.get(c.bl)!;
  const dis = od(act(x, c.id, 'discharged'));
  if (dis == null) return { container: c.id, atPort: false, terminal: null, carrier: null, detention: null, total: null, burnPerDay: null,
    info: { f: 'Clocks start at discharge', inputs: {}, calc: 'Not discharged yet' } };
  const go = od(act(x, c.id, 'gate_out')), er = od(act(x, c.id, 'empty_returned'));
  const outEnd = go != null ? go : endOverride != null ? endOverride : x.today;
  const T = x.C.terminal;
  const exam = holdsFor(x, c).some(h => h.type === 'xray' || h.type === 'intensive');
  const tfree = exam ? T.examFreeDays : T.freeDays;
  const tlfd = dis + tfree, tdays = outEnd - dis, tch = Math.max(0, tdays - tfree);
  const [tamt, dwell] = terminalCharge(x, tch);
  const term: TerminalClock = { free: tfree, lfd: ds(tlfd), days: tdays, charged: tch, amount: r2(tamt), open: go == null, exam,
    info: { f: 'Terminal LFD = discharge + free days; then $/day, plus dwell fee from charged day ' + T.dwellFeeFromDay,
      inputs: { discharge: ds(dis), freeDays: tfree, end: ds(outEnd), rate: T.ratePerDay, dwellFee: T.dwellFeePerDay },
      calc: `LFD ${ds(dis)} + ${tfree} = ${ds(tlfd)}; ${tdays} days at port - ${tfree} free = ${tch} charged; ` +
        `${tch} x ${money(T.ratePerDay)} + ${dwell} x ${money(T.dwellFeePerDay)} = ${money(r2(tamt))}` } };
  const tf = tariff(x, bl.carrier, 'dem', c.type);
  const clfd = dis + tf.free, cdays = outEnd - dis, cch = Math.max(0, cdays - tf.free);
  const [camt, cparts] = tierCharge(cch, tf.bands, tf.rates);
  const carr: CarrierClock = { free: tf.free, lfd: ds(clfd), days: cdays, charged: cch, amount: r2(camt), open: go == null,
    daysToLfd: go == null ? clfd - x.today : null, freeDay: go == null ? x.today - dis : null,
    info: { f: 'Carrier LFD = discharge + carrier free days; charged days priced in tiers ' + tf.rates.map(money).join(' / '),
      inputs: { discharge: ds(dis), freeDays: tf.free, end: ds(outEnd), bands: tf.bands, rates: tf.rates },
      calc: `LFD ${ds(dis)} + ${tf.free} = ${ds(clfd)}; ${cdays} days - ${tf.free} free = ${cch} charged; ${partsText(cparts)} = ${money(r2(camt))}` } };
  let det: DetentionClock | null = null;
  let df: ReturnType<typeof tariff> | null = null, dlfd = 0;
  if (go != null) {
    df = tariff(x, bl.carrier, 'det', c.type);
    const dend = er != null ? er : x.today;
    dlfd = go + df.free; const ddays = dend - go, dch = Math.max(0, ddays - df.free);
    const [damt, dparts] = tierCharge(dch, df.bands, df.rates);
    det = { free: df.free, lfd: ds(dlfd), days: ddays, charged: dch, amount: r2(damt), open: er == null, daysToLfd: er == null ? dlfd - x.today : null,
      info: { f: 'Detention LFD = gate-out + free days; charged days priced in tiers ' + df.rates.map(money).join(' / '),
        inputs: { gateOut: ds(go), freeDays: df.free, end: ds(dend), bands: df.bands, rates: df.rates },
        calc: `LFD ${ds(go)} + ${df.free} = ${ds(dlfd)}; ${ddays} days out - ${df.free} free = ${dch} charged; ${partsText(dparts)} = ${money(r2(damt))}` } };
  }
  let burn: number | null = null, burnInfo = '';
  if (go == null) {
    const nd = Math.max(x.today, clfd) + 1;
    const cr = rateOnChargedDay(nd - dis - tf.free, tf.bands, tf.rates);
    const tj = nd - dis - tfree;
    const trt = tj > 0 ? T.ratePerDay + (tj >= T.dwellFeeFromDay ? T.dwellFeePerDay : 0) : 0;
    burn = cr + trt; burnInfo = `${ds(nd)}: carrier ${money(cr)} + terminal ${money(trt)} = ${money(burn)}`;
  } else if (er == null) {
    const nd = Math.max(x.today, dlfd) + 1;
    burn = rateOnChargedDay(nd - go - df!.free, df!.bands, df!.rates); burnInfo = `${ds(nd)}: detention ${money(burn)}`;
  }
  const total = tamt + camt + (det ? det.amount : 0);
  return { container: c.id, atPort: go == null, terminal: term, carrier: carr, detention: det, total: r2(total), burnPerDay: r2(burn), burnInfo,
    info: { f: 'D&D = terminal + carrier demurrage + detention', inputs: {},
      calc: `${money(r2(tamt))} + ${money(r2(camt))} + ${money(det ? det.amount : 0)} = ${money(r2(total))}` } };
}

// ---------------------------------------------------------------- M3
function docPass(x: Ctx, bl: Bill, d: DocRow, t: string): [boolean, string | null] {
  if (d.type === 'isf') {
    const f = bl.isf_filed_at;
    if (f == null || f > t) return [false, 'ISF not filed'];
    const h = hrs(bl.load_at, f);
    if (h < x.C.lifecycle.isfRuleHours) return [false, `ISF filed ${f1(h)} h before load: broke CBP's ${x.C.lifecycle.isfRuleHours}-hour rule (${usd0(x.C.isfPenalty)} exposure)`];
    if (h < x.C.lifecycle.isfBufferHours) return [false, `ISF filed ${f1(h)} h before load, under the ${x.C.lifecycle.isfBufferHours} h buffer`];
    return [true, null];
  }
  if (d.received_at == null || d.received_at > t) return [false, `${DOC_NAME[d.type]} not received`];
  const p = x.prod.get(bl.product)!, F = d.fields || {};
  if (d.type === 'dg_decl' && p.un && ((F.un ?? null) !== p.un || (F.cls ?? null) !== p.hazmat_class || (F.pg ?? null) !== p.pg))
    return [false, `DG declaration says ${S(F.un)} class ${S(F.cls)} PG ${S(F.pg)}; product master ${S(p.un)} class ${S(p.hazmat_class)} PG ${S(p.pg)}`];
  if (d.type === 'tsca_cert' && (F.cert_type ?? null) !== p.tsca_cert) return [false, `TSCA certification type is ${S(F.cert_type)}; product master needs ${S(p.tsca_cert)}`];
  if (d.type === 'hts' && (F.code ?? null) !== p.hts) return [false, `HTS ${S(F.code)} does not match product master ${S(p.hts)}`];
  if (d.defect_at != null && d.defect_at <= t && (d.fixed_at == null || d.fixed_at > t)) return [false, d.defect];
  return [true, null];
}
export type GateStatus = 'green' | 'amber' | 'red';
const gateStatus = (x: Ctx, n: number): GateStatus => (n === 7 ? 'green' : n >= x.C.gate.amberMinPassing ? 'amber' : 'red');
export type GateDoc = { type: string; ok: boolean; why: string | null };
export type GateEval = { passing: number; readiness: number; status: GateStatus; docs: GateDoc[] };
/** Per BL: `now` = documents passing at now; `atGate` = at gateDate 23:59 (ETA - 5), only once today >= gateDate. */
export type Gate = { bl: string; gateDate: string; now: GateEval; atGate: GateEval | null; fixableGaps: string[]; readyForClearance: boolean; info: Info };
export function gate(x: Ctx, bid: string): Gate {
  return memo(x, 'gate:' + bid, () => {
    const bl = x.bl.get(bid)!; const docs = new Map((x.docsByBl.get(bid) || []).map(d => [d.type as string, d]));
    const eta = od(bl.eta_current), gd = eta - x.C.lifecycle.gateOffsetDays;
    const ev = (t: string): GateEval => {
      const rows: GateDoc[] = DOCS.map(typ => { const d = docs.get(typ); const [ok, why] = d ? docPass(x, bl, d, t) : [false, 'missing']; return { type: typ, ok, why }; });
      const n = rows.filter(r => r.ok).length;
      return { passing: n, readiness: r4(n / 7), status: gateStatus(x, n), docs: rows };
    };
    const now = ev(x.nowS);
    const at = x.today >= gd ? ev(ds(gd) + 'T23:59') : null;
    const fixable = now.docs.filter(d => !d.ok && !(d.type === 'isf' && bl.isf_filed_at != null));
    return { bl: bid, gateDate: ds(gd), now, atGate: at, fixableGaps: fixable.map(d => d.type), readyForClearance: !fixable.length,
      info: { f: 'Readiness = documents passing / 7, checked at ETA - ' + x.C.lifecycle.gateOffsetDays + ' days', inputs: { eta: bl.eta_current, gateDate: ds(gd) },
        calc: `${now.passing} / 7 = ${pct(now.readiness)} now` + (at ? `; ${at.passing} / 7 at the gate, ${at.status}` : '') } };
  });
}
export type Isf = { bl: string; filed: string | null; hoursBefore: number | null; violation: boolean | null; bufferMiss: boolean | null; exposure: number | null; info?: Info };
export function isf(x: Ctx, bid: string): Isf {
  const bl = x.bl.get(bid)!;
  if (bl.isf_filed_at == null) return { bl: bid, filed: null, hoursBefore: null, violation: null, bufferMiss: null, exposure: null };
  const h = hrs(bl.load_at, bl.isf_filed_at), L = x.C.lifecycle;
  const v = h < L.isfRuleHours;
  return { bl: bid, filed: bl.isf_filed_at, hoursBefore: r2(h), violation: v, bufferMiss: h < L.isfBufferHours, exposure: v ? r2(x.C.isfPenalty) : 0,
    info: { f: 'Hours before load = load time - ISF filed; violation under 24 h', inputs: { load: bl.load_at, filed: bl.isf_filed_at },
      calc: `${pf(r2(h))} h before load` + (v ? `, under ${L.isfRuleHours} h: ${money(x.C.isfPenalty)} exposure` : '') } };
}

// ---------------------------------------------------------------- M4
export type HoldView = { id: string; bl: string; type: HoldRow['type']; containers: string[]; open: boolean; openedAt: string; ageHours: number | null;
  level: 'L1' | 'L2' | 'L3' | null; expectedDelayDays: number; projectedRelease: string; projectedGateOut: string | null; ddProjected: number | null; ddToDate: number | null;
  actualDays: number | null; info: Info };
export function holdView(x: Ctx, h: HoldRow): HoldView {
  return memo(x, 'hold:' + h.id, () => {
    const opened = h.opened_at, open = h.released_at == null;
    const delay = x.C.holds.delayDays[h.type];
    const age = open ? r2(hrs(x.nowS, opened)) : null;
    let lvl: HoldView['level'] = null;
    if (open) lvl = age! > x.C.holds.l3Hours ? 'L3' : age! > x.C.holds.l2Hours ? 'L2' : 'L1';
    const projRel = open ? Math.max(Math.ceil(od(opened) + delay), x.today) : od(h.released_at!);
    const projGo = projRel + x.C.lifecycle.drayDays;
    let dd = 0, ddNow = 0;
    for (const cid of h.containers) {
      const c = x.cont.get(cid)!;
      if (open) { dd += clocks(x, c, projGo).total || 0; ddNow += clocks(x, c).total || 0; }
    }
    return { id: h.id, bl: h.bl, type: h.type, containers: h.containers, open, openedAt: opened, ageHours: age, level: lvl, expectedDelayDays: delay,
      projectedRelease: ds(projRel), projectedGateOut: open ? ds(projGo) : null, ddProjected: open ? r2(dd) : null, ddToDate: open ? r2(ddNow) : null,
      actualDays: !open ? od(h.released_at!) - od(opened) : null,
      info: { f: 'Projected release = max(opened + expected delay, today); D&D projected to release + dray days',
        inputs: { opened, delayDays: delay, drayDays: x.C.lifecycle.drayDays },
        calc: open ? `${opened.slice(0, 10)} + ${delay} d -> ${ds(projRel)}; gate-out ${ds(projGo)}; D&D ${money(r2(dd))}` : `released ${h.released_at}` } };
  });
}

// ---------------------------------------------------------------- shipment board
export type Board = { container: string; step: string | null; stuck: boolean; seq?: number; next?: string | null; daysInStep?: number | null; limit?: number | null };
export function board(x: Ctx, c: Container): Board {
  const bl = x.bl.get(c.bl)!, st = std(x, bl.lane), L = x.C.lifecycle.stepLimits;
  let cur: (typeof STEPS)[number] | null = null;
  // the current step is the last one before the first step with no actual (an empty back early does not close a shipment that is not delivered)
  for (const s of STEPS) { if (!act(x, c.id, s)) break; cur = s; }
  if (cur == null) return { container: c.id, step: null, stuck: false };
  const i = STEPS.indexOf(cur);
  if (i === STEPS.length - 1) return { container: c.id, step: cur, seq: i + 1, next: null, daysInStep: null, limit: null, stuck: false };
  const nxt = STEPS[i + 1];
  let lim = L[nxt] as number | string;
  if (lim === 'ocean') lim = st.ocean;
  else if (lim === 'drayTransit') lim = st.drayTransit;
  else if (lim === 'linehaul') lim = bl.kind === 'direct' ? x.C.lifecycle.pickupDays + st.linehaul : 0;
  const days = x.today - od(act(x, c.id, cur)!);
  return { container: c.id, step: cur, seq: i + 1, next: nxt, daysInStep: days, limit: lim as number, stuck: days > (lim as number) };
}
