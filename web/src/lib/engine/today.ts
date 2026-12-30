const ncont = (n: number) => `${n} container${n === 1 ? '' : 's'}`;
// M1 US exceptions queue: strict tiers, one row per subject, top 12 with kept SLA slots.
import { type Ctx, type Key, act, addHours, ds, f1, fdate, fdt, hrs, inWin, money, num, od, openHold, pct, pyRound, r2, S, sortBy, sum, usd0, whoName } from './core';
import { audit } from './audit';
import { flags } from './flags';
import { legAlerts, orderView } from './orders';
import { clocks, gate, holdView, isf, tariff } from './port';
import { rca } from './rca';

/** The clock summary a BL row carries (Today, Free time). gate.status = status at the gate date (null before it), gate.now = status now. */
export type BlClocks = { containers: number; terminalLfd: string; carrierLfd: string; carrierFreeDay: number; carrierFreeDays: number; carrierCharged: number; burnPerDay: number; ddToDate: number;
  gate: { status: string | null; date: string; now: string } };
export type RowKind = 'hold' | 'isf_late' | 'doc_gap' | 'flag' | 'promise_risk' | 'past_lfd' | 'lfd_soon' | 'detention' | 'tender' | 'appt' | 'pod' | 'osd' | 'invoice';
/** stakeKind: exposure (could be charged), at_risk (order value), lost (already spent), none. also = later kinds folded into this subject. */
/** folded = rows of other kinds on the same subject, and a pattern's member order rows, shown once inside this row. members = the subjects a pattern folded in. */
export type Folded = { kind: RowKind; subject: string; title: string };
export type TodayRow = { tier: 1 | 2 | 3 | 4; kind: RowKind; subject: string; title: string; stake: number; stakeKind: 'exposure' | 'at_risk' | 'lost' | 'none';
  openedAt: string | null; ageHours: number | null; slaHours: number; pastSla: boolean; overSlaHours: number | null; why: string[]; also: string[]; folded: Folded[]; members: string[];
  rank: number; rankWhy: string; keptSlot?: boolean; escalation?: string | null; hoursLeft?: number; heldNote?: string;
  bl?: string; clocks?: BlClocks | null; hold?: string; order?: string; slack?: number; causeLeg?: string | null; leg?: string; flag?: string; invoice?: string; perDay?: number };
/** One $ at risk part: an order value (key order:<id>) or an exposure (key = the row subject). Each counts once in the tile and in lane rollups. */
export type RiskPart = { key: string; kind: string; rowKind: RowKind; subject: string; lane: string | null; usd: number };
export type Today = { tiles: { exceptions: number; usdAtRisk: number; otd28: number | null; pastLfd: number }; top: string[]; queue: TodayRow[]; atRisk: RiskPart[] };

export const blReleased = (x: Ctx, bid: string) => (x.contsByBl.get(bid) || []).some(c => act(x, c.id, 'released'));
export function blClockSummary(x: Ctx, bid: string): BlClocks | null {
  const ks = (x.contsByBl.get(bid) || []).map(c => clocks(x, c));
  const at = ks.filter(k => k.atPort && k.carrier);
  if (!at.length) return null;
  const g = gate(x, bid), mn = (xs: string[]) => xs.reduce((a, b) => (b < a ? b : a));
  return { containers: at.length, terminalLfd: mn(at.map(k => k.terminal!.lfd)), carrierLfd: mn(at.map(k => k.carrier!.lfd)),
    carrierFreeDay: Math.max(...at.map(k => k.carrier!.freeDay!)), carrierFreeDays: at[0].carrier!.free,
    carrierCharged: Math.max(...at.map(k => k.carrier!.charged)), burnPerDay: r2(sum(at.map(k => k.burnPerDay!))),
    ddToDate: r2(sum(at.map(k => k.total!))), gate: { status: g.atGate ? g.atGate.status : null, date: g.gateDate, now: g.now.status } };
}
const prodName = (x: Ctx, id: string) => x.prod.get(id)!.name.split(' (')[0];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
/** origin-side kinds: they attach to the ocean lane, never to the inland leg */
export const ORIGIN_KINDS: RowKind[] = ['isf_late', 'doc_gap'];
const HOLD_WORD: Record<string, string> = { tsca: 'TSCA', xray: 'X-ray exam', intensive: 'intensive exam', docs: 'document' };
const leftText = (h: number) => (h < 0 ? `passed ${pyRound(-h)}h ago` : `${pyRound(h)}h left`);
/** The carrier's last free day for a BL (projected as ETA + free days before discharge) and the hours from now to its end. */
function carrierLfdLimit(x: Ctx, bid: string): [number, number] {
  const cs = blClockSummary(x, bid);
  let lfd: number;
  if (cs) lfd = od(cs.carrierLfd);
  else { const b = x.bl.get(bid)!, tf = tariff(x, b.carrier, 'dem', x.contsByBl.get(bid)![0].type); lfd = od(b.eta_current) + tf.free; }
  return [lfd, r2(hrs(ds(lfd + 1) + 'T00:00', x.nowS))];
}
/** The lane a Today row belongs to; a cause flag (keyed by counterparty) can span lanes and is not attributed. */
export function rowLane(x: Ctx, r: Pick<TodayRow, 'subject'>): string | null {
  const i = r.subject.indexOf(':'), kind = r.subject.slice(0, i), id = r.subject.slice(i + 1);
  if (kind === 'bl') return x.bl.get(id)!.lane;
  if (kind === 'order') return x.order.get(id)!.lane;
  if (kind === 'inv') return x.inv.get(id)!.lane;
  if (kind === 'flag') return flags(x).find(f => f.key === id)?.lane ?? null;
  return null;
}

export function today(x: Ctx): Today {
  const C = x.C, sla = C.today.slaHours;
  type R = Omit<TodayRow, 'rank' | 'rankWhy' | 'tier'> & { tier: 0 | 1 | 2 | 3 | 4; _sort: Key; rank?: number; rankWhy?: string };
  const rows: R[] = [];
  const row = (tier: R['tier'], kind: RowKind, subject: string, title: string, stake: number, stakeKind: R['stakeKind'], opened: string | null, why: string[], sort: Key, kw: Partial<TodayRow>) => {
    const age = opened ? r2(hrs(x.nowS, opened)) : null;
    rows.push({ tier, kind, subject, title, stake: r2(stake), stakeKind, openedAt: opened, ageHours: age, slaHours: sla[kind], pastSla: age != null && age > sla[kind],
      overSlaHours: age != null ? r2(age - sla[kind]) : null, why, _sort: sort, also: [], folded: [], members: [], ...kw });
  };
  // tier 1: cargo stopped by compliance, by hours left to the hard limit, then $
  const TL = C.holds.tscaLimitHours;
  for (const h of x.holds) {
    const hv = holdView(x, h); if (!hv.open) continue;
    const b = x.bl.get(h.bl)!, cs = blClockSummary(x, h.bl), g = gate(x, h.bl), p = x.prod.get(b.product)!;
    let left: number, lim: string;
    if (h.type === 'tsca') { left = r2(TL - hv.ageHours!); lim = `Hard limit: CBP turns TSCA cargo over to EPA ${TL}h after the hold opens (19 CFR 12.122); ${leftText(left)}`; }
    else { const [lfd, l] = carrierLfdLimit(x, h.bl); left = l; lim = `Hard limit: carrier LFD ${fdate(lfd)}; ${leftText(left)}`; }
    const todo = ({ tsca: `Broker files the corrected ${p.tsca_cert} TSCA certification in ACE today; ask about release under bond (19 CFR 12.123(b))`,
      docs: 'Send the broker the corrected documents' } as Record<string, string>)[h.type] ?? 'Ask the broker for the exam date';
    const ext = h.type === 'tsca' ? 'A free-time extension is a long shot when the paperwork is ours' : 'Ask the carrier for a free-time extension';
    const rel = od(hv.projectedRelease!);
    const note = cs && od(cs.carrierLfd) < rel
      ? `On ${HOLD_WORD[h.type]} hold: carrier LFD ${fdate(od(cs.carrierLfd))} will pass before release (projected ${fdate(rel)}). ${usd0(hv.ddProjected!)} projected. ${todo}. ${ext}`
      : `On ${HOLD_WORD[h.type]} hold: release projected ${fdate(rel)}` + (cs ? `, inside carrier LFD ${fdate(od(cs.carrierLfd))}` : '') + `. ${todo}`;
    const why = [`${h.reason}. Open ${pyRound(hv.ageHours!)}h, ${hv.level}`, lim, note];
    if (g.atGate && g.atGate.status !== 'green') why.push(`Document gate was ${g.atGate.status} on ${fdate(od(g.gateDate))} and nobody cleared it`);
    const port = x.site.get(x.lane.get(b.lane)!.port)!.city, c0 = x.cont.get(h.containers[0])!;
    row(1, 'hold', 'bl:' + h.bl, `${h.type === 'tsca' ? h.type.toUpperCase() : cap(h.type)} hold at ${port}: ${h.containers.length} x ${c0.type} ${prodName(x, b.product)} for ` +
      `${b.order ? x.cust.get(x.order.get(b.order)!.customer)!.name : 'stock'}`, hv.ddProjected!, 'exposure', h.opened_at, why, [left, -hv.ddProjected!],
      { bl: h.bl, clocks: cs, escalation: hv.level, hold: h.id, hoursLeft: left, heldNote: note });
  }
  for (const b of x.db.bills) {
    const g = gate(x, b.id);
    if (g.atGate == null || !g.fixableGaps.length || blReleased(x, b.id)) continue;
    if ((x.holdsByBl.get(b.id) || []).some(h => h.released_at == null)) continue;
    const cs0 = x.contsByBl.get(b.id) || [];
    if (!cs0.some(c => act(x, c.id, 'sailed'))) continue;
    if (cs0.some(c => act(x, c.id, 'discharged')) || x.today > od(b.eta_current)) continue;   // still fixable before ETA
    const tf = tariff(x, b.carrier, 'dem', cs0[0].type);
    const exp = C.holds.delayDays.docs * tf.rates[0] * cs0.length;
    const [lfd, left] = carrierLfdLimit(x, b.id);
    const gaps = g.now.docs.filter(d => g.fixableGaps.includes(d.type)).map(d => d.why as string);
    row(1, 'doc_gap', 'bl:' + b.id, `Document gate ${g.now.status}: BL ${b.id}, ${g.now.passing} of 7 passing`, exp, 'exposure', g.gateDate + 'T00:00',
      [...gaps, `Gate date ${fdate(od(g.gateDate))} has passed; clearance is blocked until these are fixed, before ETA ${fdate(od(b.eta_current))}`,
        `Hard limit: carrier LFD ${fdate(lfd)} (projected from ETA); ${leftText(left)}`], [left, -exp], { bl: b.id, clocks: null, escalation: 'L2', hoursLeft: left });
  }
  // patterns: placed below, in the tier of their highest member row
  for (const f of flags(x)) row(0, 'flag', 'flag:' + f.key, f.title, f.stake, f.stakeKind === 'none' ? 'none' : f.stakeKind, f.last, f.why, [], { flag: f.key, escalation: 'L2' });
  // tier 2: promise at risk, by days short then $
  for (const o of x.db.orders) {
    const v = orderView(x, o.id);
    if (v.status !== 'open' || v.slack >= 0) continue;
    const cu = x.cust.get(o.customer)!, opt: string[] = [];
    if ((v.causeLeg === 'ocean' || v.causeLeg === 'customs') && x.lane.get(o.lane)!.port === 'USHOU') {
      const st = x.site.get('W-HOU')!.stock.filter(s => s.product === o.product && s.kg > 0);
      if (st.length) opt.push(`Houston 3PL holds ${st[0].note}: ship part of the order from stock now`);
    }
    if (v.causeLeg === 'pickup') {
      const al = (x.legsByOrder.get(o.id) || []).flatMap(l => legAlerts(x, l));
      if (al.length && al[0].backups.length) opt.push('Backup carriers: ' + al[0].backups.map(b => S(whoName(x, b))).join(', ') + (al[0].spot ? `; spot estimate ${money(al[0].spot)}` : ''));
    }
    row(2, 'promise_risk', 'order:' + o.id, `${cu.name}: ${prodName(x, o.product)} ${-v.slack} days short`, o.value_usd, 'at_risk', null,
      [`Predicted ${fdate(od(v.predicted!))} vs promise ${fdate(od(v.promise))}: slack ${v.slack}d`, `Cause leg: ${S(v.causeLeg)}`, ...opt], [v.slack, -o.value_usd],
      { order: o.id, slack: v.slack, causeLeg: v.causeLeg, escalation: v.escalation });
  }
  // tier 3: money clocks. Running charges first, then free time ending within a day, then other $
  for (const b of x.db.bills) {
    const ks = (x.contsByBl.get(b.id) || []).filter(c => openHold(x, c) == null).map(c => clocks(x, c));   // held containers sit on the hold row
    const past = ks.filter(k => k.atPort && k.carrier && k.carrier.daysToLfd! < 0);
    const soon = ks.filter(k => { const c = x.cont.get(k.container)!; return k.atPort && k.carrier && 0 <= k.carrier.daysToLfd! && k.carrier.daysToLfd! <= 1 &&
      !(c.dray_appt_at && od(c.dray_appt_at) <= od(k.carrier.lfd)); });
    const det = ks.filter(k => k.detention && k.detention.open && k.detention.daysToLfd! <= 1);
    const cs = blClockSummary(x, b.id), mn = (xs: string[]) => xs.reduce((a, c) => (c < a ? c : a));
    if (past.length) {
      const pd = sum(past.map(k => k.burnPerDay!)), lfd = mn(past.map(k => k.carrier!.lfd));
      row(3, 'past_lfd', 'bl:' + b.id, `Past carrier LFD: ${ncont(past.length)} on BL ${b.id}`, pd, 'lost', lfd + 'T23:59',
        [`${ncont(past.length)} still at the terminal after LFD ${fdate(od(lfd))}`, `Burning ${money(r2(pd))}/day; ${money(r2(sum(past.map(k => k.total!))))} accrued`],
        [0, -pd], { bl: b.id, perDay: r2(pd), clocks: cs, escalation: 'L2' });
    }
    if (soon.length) {
      // the rule: no dray on or before the carrier LFD. A dray booked after the LFD is named, with what it costs to keep it
      const pd = sum(soon.map(k => k.burnPerDay!)), lfd = od(mn(soon.map(k => k.carrier!.lfd))), d = Math.min(...soon.map(k => k.carrier!.daysToLfd!));
      const appts = soon.map(k => x.cont.get(k.container)!.dray_appt_at), when = d === 0 ? 'today' : 'tomorrow';
      let title: string, why: string[];
      if (appts.every(a => a)) {
        const a = mn(appts as string[]), gap = od(a) - lfd;
        const cost = sum(soon.map(k => { const c = x.cont.get(k.container)!; return clocks(x, c, od(c.dray_appt_at!)).total! - k.total!; }));
        title = `Dray booked ${fdt(a)}, ${gap === 1 ? 'a day' : gap + ' days'} after the ${fdate(lfd)} LFD: pull ${soon.length === 1 ? 'it' : 'them'} to ${when} or pay ${usd0(cost)}`;
        why = [`${ncont(soon.length)} on BL ${b.id}, carrier LFD ${fdate(lfd)}; dray appointment ${fdt(a)}`, `${money(r2(pd))}/day once LFD passes; ${usd0(cost)} by the appointment`,
          'Move the hazmat dray appointment to on or before the LFD'];
      } else {
        title = `Carrier free time ends ${when}, no dray on or before the LFD: BL ${b.id}`;
        why = [`${ncont(soon.length)}, carrier LFD ${fdate(lfd)}`, `${money(r2(pd))}/day once LFD passes`, 'Book a hazmat dray appointment on or before the LFD'];
      }
      row(3, 'lfd_soon', 'bl:' + b.id, title, pd, 'exposure', ds(lfd - 1) + 'T00:00', why, [1, -pd], { bl: b.id, perDay: r2(pd), clocks: cs, escalation: 'L1' });
    }
    if (det.length) {
      const pd = sum(det.map(k => k.burnPerDay!)), late = Math.min(...det.map(k => k.detention!.daysToLfd!)) < 0, lfd = mn(det.map(k => k.detention!.lfd));
      row(3, 'detention', 'bl:' + b.id, `${late ? 'Empty past free time' : 'Empty due back'}: ${ncont(det.length)} on BL ${b.id}`, pd, late ? 'lost' : 'exposure', ds(od(lfd) - 1) + 'T00:00',
        [`Detention LFD ${fdate(od(lfd))}`, `${money(r2(pd))}/day after`], [late ? 0 : 1, -pd], { bl: b.id, perDay: r2(pd), clocks: cs, escalation: 'L1' });
    }
  }
  // tier 4: hygiene, oldest first (OS&D claims are money: tier 3, other $)
  for (const l of x.db.truck_legs) {
    const o = x.order.get(l.order)!, cust = x.cust.get(o.customer)!.name;
    for (const a of legAlerts(x, l)) {
      const txt = { no_response: 'Tender with no response for over 2h', rejections: `${S(a.count ?? null)} tender rejections, no truck`,
        bulk_not_booked: `Bulk tank not booked ${C.tender.bulkLeadDays} days before need date`, pickup_late: 'Pickup over 2h late' }[a.kind];
      row(4, 'tender', 'order:' + o.id, `${txt}: ${l.id} for ${cust}`, 0, 'none', a.since,
        [txt, 'Backups: ' + (a.backups.map(b => S(whoName(x, b))).join(', ') || 'none left') + (a.spot ? `; spot estimate ${money(a.spot)}` : '')], [a.since], { order: o.id, leg: l.id, escalation: 'L1' });
    }
    if (l.appt_at && l.delivered_at == null && l.appt_confirmed_at == null && l.carrier && hrs(l.appt_at, x.nowS) <= C.lifecycle.apptConfirmHours) {
      const op = addHours(l.appt_at, -C.lifecycle.apptConfirmHours), due = r2(hrs(l.appt_at, x.nowS)), U = C.lifecycle.apptUrgentHours;
      const why = [`Appointment ${fdt(l.appt_at)}, not confirmed ${C.lifecycle.apptConfirmHours}h ahead`];
      if (due <= U)   // due inside a day and still not confirmed: the truck may be turned away, so it is a money clock
        row(3, 'appt', 'order:' + o.id, `Appointment not confirmed, ${leftText(due)}: ${l.id} to ${cust}`, 0, 'none', op,
          [...why, `Due inside ${U}h and not confirmed: tier 3 until the customer confirms`], [1, 0], { order: o.id, leg: l.id, escalation: 'L1' });
      else row(4, 'appt', 'order:' + o.id, `Appointment not confirmed: ${l.id} to ${cust}`, 0, 'none', op, why, [op], { order: o.id, leg: l.id, escalation: 'L1' });
    }
    if (l.delivered_at && l.pod_at == null && hrs(x.nowS, l.delivered_at) > C.lifecycle.podHours) {
      const op = addHours(l.delivered_at, C.lifecycle.podHours);
      row(4, 'pod', 'order:' + o.id, `POD missing: ${l.id}, ${cust}`, 0, 'none', op, [`Delivered ${fdt(l.delivered_at)}, no POD after ${C.lifecycle.podHours}h`], [op],
        { order: o.id, leg: l.id, escalation: 'L1' });
    }
    if (l.osd && inWin(x, od(l.delivered_at)))
      row(3, 'osd', 'order:' + o.id, `OS&D on POD: ${l.id}, ${cust}`, l.claim_usd || 0, 'lost', l.delivered_at, [l.osd_note as string, 'Open a claim with the carrier and photos'], [2, -(l.claim_usd || 0)],
        { order: o.id, leg: l.id, escalation: 'L1' });
  }
  for (const b of x.db.bills) {
    const s = isf(x, b.id);
    if (s.violation && !blReleased(x, b.id))
      row(4, 'isf_late', 'bl:' + b.id, `ISF filed late: BL ${b.id}, ${x.site.get(x.lane.get(b.lane)!.origin)!.city}`, s.exposure!, 'exposure', b.isf_filed_at,
        [`Filed ${f1(s.hoursBefore!)}h before load; the rule is ${C.lifecycle.isfRuleHours}h`, `${usd0(C.isfPenalty)} exposure per violation, not charged yet`,
          'Already filed, so it cannot be fixed now: log the exposure with the broker and fix the shipper data cut-off at origin'], [b.isf_filed_at!], { bl: b.id, escalation: 'L1' });
  }
  for (const v of x.db.invoices) {
    const a = audit(x, v); if (!a.dispute) continue;
    const why = [`Variance ${pct(a.variance)} (${money(a.varianceUsd)}) vs quote ${money(a.quote)}`, ...a.unapproved.map(b => `${b.code}: ${b.why}, ${money(b.amount)}`)];
    row(4, 'invoice', 'inv:' + v.id, `Invoice ${v.id} from ${S(whoName(x, v.vendor))}: ${pct(a.variance)} over quote`, a.varianceUsd, 'lost', v.issued_at, why, [v.issued_at], { invoice: v.id, escalation: 'L1' });
  }
  // one row per subject: the highest-ranked kind stays, the others fold into it
  const key = (r: R): Key => [r.tier, ...r._sort, '\u0001', r.subject, r.kind];
  const kept = new Map<string, R>();
  let out: R[] = [];
  for (const r of sortBy(rows.filter(r => r.kind !== 'flag'), key)) {
    const k = kept.get(r.subject);
    if (k) { k.also.push(r.kind); k.folded.push({ kind: r.kind, subject: r.subject, title: r.title }); continue; }
    kept.set(r.subject, r); out.push(r);
  }
  // a pattern sits in the tier of its highest member row and folds its member order rows into itself
  const ESC: Record<string, number> = { L1: 1, L2: 2, L3: 3 }, gone = new Set<string>(), fl = new Map(flags(x).map(f => [f.key, f]));
  for (const fr of rows.filter(r => r.kind === 'flag')) {
    const f = fl.get(fr.flag!)!;
    const mem = f.shipments.filter(s => kept.has('order:' + s) && !gone.has('order:' + s)).map(s => kept.get('order:' + s)!);
    if (mem.length) {
      const t = Math.min(...mem.map(m => m.tier)) as R['tier'];
      fr.tier = t; fr._sort = sortBy(mem.filter(m => m.tier === t), m => m._sort)[0]._sort;
      for (const m of mem) {
        gone.add(m.subject);
        fr.also.push(m.kind, ...m.also);
        fr.folded.push({ kind: m.kind, subject: m.subject, title: m.title }, ...m.folded);
      }
      fr.members = mem.map(m => m.subject);
      fr.escalation = [fr.escalation!, ...mem.map(m => m.escalation).filter((e): e is string => !!e)].reduce((a, e) => (ESC[e] > ESC[a] ? e : a));
    } else if (fr.stake > 0) { fr.tier = 3; fr._sort = [2, -fr.stake]; }
    else { fr.tier = 4; fr._sort = [fr.openedAt || '']; }
    out.push(fr);
  }
  out = sortBy(out.filter(r => !gone.has(r.subject)), key);
  for (const r of out) delete (r as Partial<R>)._sort;
  // tier 3 and 4 escalate by how far past SLA they are: L1 past SLA, L2 past 2x, L3 past 5x (holds and orders keep their own rules)
  const E = C.today.escalateAt;
  for (const r of out) {
    if (r.tier < 3) continue;
    const a = r.ageHours;
    r.escalation = a == null ? null : ((['L3', 'L2', 'L1'] as const).find(lv => a > E[lv] * r.slaHours) ?? null);
  }
  // kept slots: up to K of the oldest past-SLA rows, after tier 3 and before the rest of tier 4; tiers 1 to 3 are never displaced
  const N = C.today.top, K = C.today.keptSlots;
  const t4 = out.filter(r => r.tier === 4);
  const keep = sortBy(t4.filter(r => r.pastSla), r => [-r.ageHours!, r.subject]).slice(0, K);
  out = [...out.filter(r => r.tier <= 3), ...keep, ...t4.filter(r => !keep.includes(r))];
  const n123 = out.filter(r => r.tier <= 3).length;
  const top = out.slice(0, Math.max(N, n123 + keep.length));   // the kept slots always show: when tiers 1 to 3 fill the top 12, the list grows to hold them
  const WHY: Record<number, string> = {
    1: `Tier 1, cargo stopped by compliance: an open customs or TSCA hold, or a failed document gate still fixable before ETA. ` +
      `Sorted by hours left to the hard limit (TSCA: ${TL}h after the hold opens, when CBP turns the cargo over to EPA; others: the carrier LFD), then by $`,
    2: 'Tier 2, promise at risk: an open order predicted after its promise date. Sorted by days short, then by order value',
    3: `Tier 3, money clock: charges already running (past the carrier LFD, empties past free time) first, then free time ending within a day ` +
      `and delivery appointments due inside ${C.lifecycle.apptUrgentHours}h and not confirmed, then other $. Sorted by $ a day, then by $`,
    4: `Tier 4, hygiene: POD missing, appointment not confirmed ${C.lifecycle.apptConfirmHours}h ahead, invoice to dispute, truck tender alert, ` +
      'ISF already filed late. Sorted oldest first' };
  const ESC_RULE = ` Escalation: L1 once past SLA, L2 past ${num(C.today.escalateAt.L2)}x SLA, L3 past ${num(C.today.escalateAt.L3)}x SLA`;
  for (const r of out) {
    const pre = r.kind !== 'flag' ? '' : r.members.length ? `A pattern sits in the tier of its highest member row; its ${r.members.length} member orders fold into it. `
      : r.tier === 3 ? 'A pattern with no open order on it counts as other $. ' : 'A pattern with no open order and no $. ';
    r.rankWhy = pre + WHY[r.tier] + (r.tier >= 3 ? ESC_RULE : '');
  }
  for (const r of keep) { r.keptSlot = true; r.rankWhy = `Kept slot: one of up to ${K} oldest rows past SLA, placed after tier 3 and always in the top list. ` + WHY[4] + ESC_RULE; }
  out.forEach((r, i) => { r.rank = i + 1; });
  // $ at risk: every order value once (a pattern's orders count once), plus each exposure once
  const parts = new Map<string, RiskPart>();
  for (const r of out) {
    if (r.tier > 2 || !r.stake) continue;
    if (r.stakeKind === 'at_risk') {
      for (const o of r.order ? [r.order] : fl.get(r.flag!)!.redOrders)
        if (!parts.has('order:' + o)) parts.set('order:' + o, { key: 'order:' + o, kind: 'at_risk', rowKind: r.kind, subject: r.subject, lane: x.order.get(o)!.lane, usd: x.order.get(o)!.value_usd });
    } else if (!parts.has(r.subject)) parts.set(r.subject, { key: r.subject, kind: r.stakeKind, rowKind: r.kind, subject: r.subject, lane: rowLane(x, r), usd: r.stake });
  }
  const atRisk = sortBy([...parts.values()], p => [-p.usd, p.key]);
  const vs = rca(x);
  const pastLfd = x.db.containers.filter(c => { const k = clocks(x, c); return k.atPort && k.carrier && k.carrier.daysToLfd! < 0; }).length;
  return { tiles: { exceptions: out.length, usdAtRisk: r2(sum(atRisk.map(p => p.usd))), otd28: vs.otd, pastLfd },
    top: top.map(r => r.subject), queue: out as TodayRow[], atRisk };
}
