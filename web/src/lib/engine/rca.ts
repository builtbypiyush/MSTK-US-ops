// M9 weekly RCA waterfall and $ by fault.
import { type Ctx, HOLD_CAUSE, LEGS, act, ds, inWin, od, pct, pyRound, r2, r4, sortBy, sum, holdsFor } from './core';
import { audit } from './audit';
import { dockHours, orderView } from './orders';
import { clocks, isf } from './port';
import type { Container, Info } from './types';

/** Largest-remainder basis points: bars sum to total_bp exactly (ties: larger remainder, then earlier leg). */
export function largestRemainder(counts: number[], n: number, totalBp: number) {
  if (n === 0) return counts.map(() => 0);
  const raw = counts.map(c => c * 10000 / n), fl = raw.map(Math.floor);
  const left = totalBp - sum(fl);
  const order = sortBy(raw.map((_, i) => i), i => [-(raw[i] - fl[i]), i]);
  for (const i of order.slice(0, Math.max(0, left))) fl[i] += 1;
  return fl;
}
export function portFaultCode(x: Ctx, c: Container) {
  const hs = holdsFor(x, c);
  if (hs.length) return HOLD_CAUSE[sortBy(hs, h => [h.opened_at || ''])[0].type];
  const dis = od(act(x, c.id, 'discharged')), rel = od(act(x, c.id, 'released')), go = od(act(x, c.id, 'gate_out'));
  if (dis != null && rel != null && rel - dis > x.C.lifecycle.customsDays) return 'broker_slow';
  if (rel != null && go != null && go - rel > x.C.lifecycle.drayDays) return 'dray_late';
  return 'demurrage_unplanned';
}

export type RcaBar = { leg: string; late: number; share: number };
export type Rca = { window: { start: string; end: string }; delivered: number; onTime: number; otd: number | null; otdBp: number | null; bars: RcaBar[]; barsBp: number[];
  late: { order: string; lane: string; daysLate: number | null; causeLeg: string | null; causeCode: string | null; fault: string | null }[];
  topCauses: { code: string; n: number; fault: string; value: number }[];
  usdByFault: Record<'mstack' | 'vendor' | 'external', number>; usdByFaultKind: Record<string, Record<string, number>>;
  weeks: { start: string; end: string; delivered: number; onTime: number; otd: number | null; byLeg: Record<string, number> }[];
  /** could be charged, not charged yet (ISF): kept out of money lost */
  exposure: { kind: string; ref: string; usd: number; fault: string }[]; usdExposure: number; info: Info };

export function rca(x: Ctx): Rca {
  const vs = x.db.orders.map(o => orderView(x, o.id));
  const dl = sortBy(vs.filter(v => v.status === 'delivered' && inWin(x, od(v.delivered))), v => [v.id]);
  const n = dl.length, ot = dl.filter(v => v.onTime).length;
  const late = dl.filter(v => !v.onTime);
  const otdBp = n ? pyRound(ot * 10000 / n) : null;
  const cnt = LEGS.map(g => late.filter(v => v.causeLeg === g).length);
  const barsBp = n ? largestRemainder(cnt, n, 10000 - otdBp!) : LEGS.map(() => 0);
  const bars = LEGS.map((g, i) => ({ leg: g, late: cnt[i], share: r4(barsBp[i] / 10000) }));
  const causes = new Map<string, typeof late>();
  for (const v of late) { const k = v.causeCode as string; let a = causes.get(k); if (!a) causes.set(k, (a = [])); a.push(v); }
  const top = sortBy([...causes.entries()], ([k, v]) => [-v.length, -sum(v.map(o => o.value)), k]).slice(0, 3);
  // $ by fault: every cost line carries its own fault
  const lines: { kind: string; ref: string; usd: number; code: string }[] = [];
  for (const c of x.db.containers) {
    if (!inWin(x, od(act(x, c.id, 'discharged')))) continue;
    const k = clocks(x, c);
    const dem = (k.terminal!.amount || 0) + (k.carrier!.amount || 0);
    if (dem > 0) lines.push({ kind: 'demurrage', ref: c.id, usd: dem, code: portFaultCode(x, c) });
    if (k.detention && k.detention.amount > 0) lines.push({ kind: 'detention', ref: c.id, usd: k.detention.amount, code: 'detention' });
  }
  for (const l of x.db.truck_legs) {
    if (!inWin(x, od(l.delivered_at))) continue;
    const w = dockHours(l);
    if (w != null && w > x.C.dock.freeHours) lines.push({ kind: 'dock', ref: l.id, usd: Math.ceil((w - x.C.dock.freeHours) * 2) / 2 * x.C.dock.ratePerHour, code: 'dock_wait' });
  }
  const exposure: Rca['exposure'] = [];
  for (const b of x.db.bills) { const s = isf(x, b.id); if (s.violation && inWin(x, od(b.load_at))) exposure.push({ kind: 'isf', ref: b.id, usd: s.exposure!, fault: x.C.fault.isf_late }); }
  for (const v of x.db.invoices) {
    if (!inWin(x, od(v.issued_at))) continue;
    const a = audit(x, v);
    if (a.unapprovedUsd) lines.push({ kind: 'invoice', ref: v.id, usd: a.unapprovedUsd, code: 'invoice_unapproved' });
  }
  const by: Record<string, number> = { mstack: 0, vendor: 0, external: 0 }, byKind: Record<string, Record<string, number>> = {};
  for (const ln of lines) { const f = x.C.fault[ln.code]; by[f] += ln.usd; (byKind[f] ||= {}); byKind[f][ln.kind] = (byKind[f][ln.kind] ?? 0) + ln.usd; }
  const weeks: Rca['weeks'] = [];
  for (let k = 0; k < 4; k++) {
    const e = x.today - 7 * (3 - k), s = e - 6;
    const wk = dl.filter(v => s <= od(v.delivered!) && od(v.delivered!) <= e), wl = wk.filter(v => !v.onTime);
    const byLeg: Record<string, number> = {};
    for (const g of LEGS) { const c = wl.filter(v => v.causeLeg === g).length; if (c) byLeg[g] = c; }
    weeks.push({ start: ds(s), end: ds(e), delivered: wk.length, onTime: wk.length - wl.length, otd: wk.length ? r4((wk.length - wl.length) / wk.length) : null, byLeg });
  }
  const usdByFaultKind: Rca['usdByFaultKind'] = {};
  for (const f of Object.keys(byKind)) { usdByFaultKind[f] = {}; for (const k of Object.keys(byKind[f])) usdByFaultKind[f][k] = r2(byKind[f][k]); }
  return { window: { start: ds(x.w0), end: ds(x.today) }, delivered: n, onTime: ot, otd: n ? r4(otdBp! / 10000) : null, otdBp, bars, barsBp,
    late: late.map(v => ({ order: v.id, lane: v.lane, daysLate: v.daysLate, causeLeg: v.causeLeg, causeCode: v.causeCode, fault: v.fault })),
    topCauses: top.map(([k, v]) => ({ code: k, n: v.length, fault: x.C.fault[k], value: r2(sum(v.map(o => o.value))) })),
    usdByFault: { mstack: r2(by.mstack), vendor: r2(by.vendor), external: r2(by.external) }, usdByFaultKind, weeks, exposure, usdExposure: r2(sum(exposure.map(e => e.usd))),
    info: { f: 'Each late order gets one cause: the first leg whose overrun used up the slack. Bars in basis points, largest remainder, sum to 10000 - OTD',
      inputs: { delivered: n, onTime: ot }, calc: `${ot} / ${n} = ${n ? pct(r4(otdBp! / 10000)) : 'n/a'}; bars ` + bars.filter(b => b.late).map(b => `${b.leg} ${b.late}`).join(' + ') } };
}
