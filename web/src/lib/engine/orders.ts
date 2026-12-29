// M5 ETA-drift slack engine (and the leg chain behind RCA), M6 tender and pickup monitor, M7 appointments, POD and OS&D.
import { type Ctx, HOLD_CAUSE, LEGS, type LegName, STEPS, act, addHours, ds, hrs, inWin, memo, od, openHold, pct, r2, r4, sortBy, std, sum, holdsFor } from './core';
import type { Info, Leg, OrderRow } from './types';

export const covered = (x: Ctx, l: Leg) => (x.tenders.get(l.id) || []).some(t => t.response === 'accepted');

type ChainLeg = { leg: LegName; start: number; end: number; plan: number; exp: number; predicted: boolean; note: string; overrun: number };
/** Ordered chain legs with the plan standard and an actual or predicted start and end (float day ordinals). */
export function legChain(x: Ctx, o: OrderRow, l: Leg): ChainLeg[] {
  const C = x.C, LC = C.lifecycle, st = std(x, o.lane);
  const lh = l.mode === 'LTL' ? st.ltl : st.linehaul;
  const leadUnc = l.mode === 'bulk' ? C.tender.bulkLeadDays : l.mode === 'LTL' ? C.tender.ltlLeadDays : C.tender.ftlLeadDays;
  const chain: ChainLeg[] = [];
  const push = (name: LegName, start: number, endAct: number | null, plan: number, exp: number, floors: number[], note = '') => {
    let end: number, pred: boolean;
    if (endAct != null) { end = endAct; pred = false; } else { end = Math.max(start + exp, ...floors, x.today); pred = true; }
    chain.push({ leg: name, start, end, plan, exp, predicted: pred, note, overrun: 0 });
    return end;
  };
  let cur = od(o.created_at);
  let pplan: number;
  if (l.container) {
    const c = x.cont.get(l.container)!, bl = x.bl.get(c.bl)!, cid = c.id;
    const a = Object.fromEntries(STEPS.map(s => [s, od(act(x, cid, s))])) as Record<string, number | null>;
    cur = push('origin', cur, a.cargo_ready, LC.originDays, LC.originDays, []);
    cur = push('export', cur, a.sailed, LC.exportDays, LC.exportDays, []);
    const atSea = a.sailed != null && a.discharged == null;
    const exp = st.ocean + (atSea ? x.lateness : 0);
    const fl = C.ocean.carrierEtaFloor && a.discharged == null ? [od(bl.eta_current)] : [];
    cur = push('ocean', cur, a.discharged, bl.booked_transit, exp, fl, atSea ? 'at sea: cockpit standard ' + st.ocean + ' d + expected lateness' : '');
    const h = openHold(x, c);
    cur = push('customs', cur, a.released, LC.customsDays, LC.customsDays, h ? [od(h.opened_at) + C.holds.delayDays[h.type]] : [], h ? 'open ' + h.type + ' hold' : '');
    cur = push('dray', cur, a.at_3pl, LC.drayDays + st.drayTransit, LC.drayDays + st.drayTransit, []);
    cur = push('devan', cur, a.devanned, LC.devanDays, LC.devanDays, []);
    pplan = LC.pickupDays;
  } else pplan = C.stockLeadDays[l.mode];
  const fl: number[] = [];
  if (l.pickup_at == null) {
    if (covered(x, l)) { if (l.pickup_planned_at) fl.push(od(l.pickup_planned_at)); }
    else fl.push(x.today + leadUnc);
  }
  cur = push('pickup', cur, od(l.pickup_at), pplan, pplan, fl, l.pickup_at || covered(x, l) ? '' : `no truck booked: today + ${leadUnc} d lead`);
  cur = push('linehaul', cur, od(l.arrived_at), lh, lh, []);
  push('dock', cur, od(l.delivered_at), LC.dockDays, LC.dockDays, []);
  for (const g of chain) g.overrun = (g.end - g.start) - g.plan;
  return chain;
}

export function causeCode(x: Ctx, o: OrderRow, l: Leg, leg: LegName): string {
  if (leg === 'origin') return 'cargo_late';
  if (leg === 'export') return 'cutoff_missed';
  if (leg === 'ocean') {
    const bl = x.bl.get(x.cont.get(l.container!)!.bl)!;
    return bl.booked_transit < std(x, o.lane).ocean - x.C.ocean.wrongStandardDays ? 'wrong_standard' : 'vessel_late';
  }
  if (leg === 'customs') {
    const hs = holdsFor(x, x.cont.get(l.container!)!);
    return hs.length ? HOLD_CAUSE[sortBy(hs, h => [h.opened_at || ''])[0].type] : 'broker_slow';
  }
  if (leg === 'dray') return 'dray_late';
  if (leg === 'devan') return 'devan_slow';
  if (leg === 'pickup') return (x.tenders.get(l.id) || []).some(t => t.response === 'rejected') ? 'tender_rejected' : 'pickup_late';
  if (leg === 'linehaul') return 'transit_late';
  return 'dock_refused';
}

export type OrderLeg = { leg: LegName; start: string; end: string; predicted: boolean; days: number; plan: number; overrun: number; note: string };
/** Per order. Open: predicted, slack (promise - predicted, whole days), band, escalation, causeLeg (biggest overrun). Delivered: delivered, onTime, daysLate,
 *  causeLeg (first leg whose cumulative overrun used up the buffer). legs = the critical truck leg's chain. */
export type OrderView = { id: string; lane: string; customer: string; source: 'direct' | 'stock'; value: number; promise: string; status: 'open' | 'delivered';
  delivered: string | null; predicted: string | null; slack: number; daysLate: number | null; onTime: boolean | null; band: 'green' | 'amber' | 'red' | null;
  escalation: 'L1' | 'L2' | 'L3' | null; criticalLeg: string; buffer: number; causeLeg: LegName | null; causeCode: string | null; fault: string | null; legs: OrderLeg[]; info: Info };
export function orderView(x: Ctx, oid: string): OrderView {
  return memo(x, 'order:' + oid, () => {
    const o = x.order.get(oid)!; const ls = sortBy(x.legsByOrder.get(oid) || [], l => [l.id]);
    const prom = od(o.promise);
    const rows = ls.map(l => { const ch = legChain(x, o, l); return { leg: l, chain: ch, end: ch[ch.length - 1].end, planDeliv: ch[0].start + sum(ch.map(g => g.plan)), delivered: l.delivered_at != null }; });
    const crit = sortBy(rows, r => [-r.end, r.leg.id])[0];
    const delivered = rows.every(r => r.delivered);
    const pred = Math.ceil(crit.end), slack = prom - pred, ch = crit.chain, buffer = prom - crit.planDeliv;
    let cause: LegName | null = null, onTime: boolean | null;
    if (delivered) {
      onTime = pred <= prom;
      if (!onTime) { let cum = 0; for (const g of ch) { cum += g.overrun; if (cum > buffer) { cause = g.leg; break; } } }
    } else {
      onTime = null;
      const best = sortBy(ch, g => [-g.overrun, LEGS.indexOf(g.leg)])[0];
      cause = best.overrun > 0 ? best.leg : null;
    }
    const code = cause ? causeCode(x, o, crit.leg, cause) : null;
    const band = delivered ? null : slack < 0 ? 'red' : slack <= x.C.slack.amberDays ? 'amber' : 'green';
    let esc: OrderView['escalation'] = null;
    if (!delivered && slack < 0) esc = slack <= x.C.escalation.l3SlackDays ? 'L3' : 'L2';
    else if (!delivered && band === 'amber') esc = 'L1';
    const legs: OrderLeg[] = ch.map(g => ({ leg: g.leg, start: ds(Math.ceil(g.start)), end: ds(Math.ceil(g.end)), predicted: g.predicted, days: r2(g.end - g.start),
      plan: g.plan, overrun: r2(g.overrun), note: g.note }));
    const calc = !delivered ? `promise ${o.promise} - predicted ${ds(pred)} = ${slack} d`
      : `delivered ${ds(pred)} vs promise ${o.promise}: ${onTime ? 'on time' : String(pred - prom) + ' d late'}`;
    return { id: oid, lane: o.lane, customer: o.customer, source: o.source, value: o.value_usd, promise: o.promise, status: delivered ? 'delivered' : 'open',
      delivered: delivered ? ds(pred) : null, predicted: delivered ? null : ds(pred), slack, daysLate: delivered && pred > prom ? pred - prom : delivered ? 0 : null,
      onTime, band, escalation: esc, criticalLeg: crit.leg.id, buffer: r2(buffer), causeLeg: cause, causeCode: code, fault: code ? x.C.fault[code] : null, legs,
      info: { f: 'Predicted delivery = last actual milestone + standard days of remaining legs + expected hold delay; ' +
        'at sea add ' + x.C.ocean.atSeaLateShare + ' x ' + x.C.ocean.lateMeanDays + ' d; slack = promise - predicted',
        inputs: { promise: o.promise, criticalLeg: crit.leg.id }, calc: calc + (cause ? '; cause leg ' + cause : '') } };
  });
}

// ---------------------------------------------------------------- M6
export type LegAlert = { kind: 'no_response' | 'rejections' | 'bulk_not_booked' | 'pickup_late'; since: string; count?: number; backups: string[]; spot: number | null };
export function legAlerts(x: Ctx, l: Leg): LegAlert[] {
  if (l.pickup_at != null) return [];
  const o = x.order.get(l.order)!;
  if (orderView(x, o.id).status === 'delivered') return [];
  const ts = x.tenders.get(l.id) || [], C = x.C.tender, out: Omit<LegAlert, 'backups' | 'spot'>[] = [];
  const acc = covered(x, l);
  if (ts.length && !acc) {
    const last = ts[ts.length - 1];
    if (last.response == null && hrs(x.nowS, last.sent_at) > C.noResponseHours) out.push({ kind: 'no_response', since: addHours(last.sent_at, C.noResponseHours) });
    const rej = ts.filter(t => t.response === 'rejected');
    if (rej.length >= C.maxRejections) out.push({ kind: 'rejections', count: rej.length, since: rej[rej.length - 1].responded_at! });
  }
  if (l.mode === 'bulk' && !acc && l.need_pickup && x.today >= od(l.need_pickup) - C.bulkLeadDays) out.push({ kind: 'bulk_not_booked', since: ds(od(l.need_pickup) - C.bulkLeadDays) + 'T00:00' });
  if (acc && l.pickup_planned_at && hrs(x.nowS, l.pickup_planned_at) > C.pickupLateHours) out.push({ kind: 'pickup_late', since: addHours(l.pickup_planned_at, C.pickupLateHours) });
  if (!out.length) return [];
  const tried = new Set(ts.map(t => t.carrier));
  const pool = ({ bulk: ['V14', 'V15'], LTL: ['V18', 'V17'], FTL: ['V16', 'V17'] } as const)[l.mode];
  const node = x.lane.get(o.lane)!.node;
  return out.map(a => ({ ...a, backups: pool.filter(v => !tried.has(v)), spot: x.C.spot[node] ?? null }));
}

export type TenderStats = { tenders: number; firstTenders: number; firstAccepted: number; firstAcceptance: number | null; rejections: number; info: Info };
export function tenderGroup(x: Ctx, lids: string[]): TenderStats {
  const legs = lids.flatMap(lid => (x.ordersByLane.get(lid) || []).flatMap(o => x.legsByOrder.get(o.id) || []));
  const first = legs.filter(l => (x.tenders.get(l.id) || []).length && inWin(x, od(x.tenders.get(l.id)![0].sent_at))).map(l => x.tenders.get(l.id)![0]);
  const acc = first.filter(t => t.response === 'accepted').length;
  const allt = legs.flatMap(l => x.tenders.get(l.id) || []).filter(t => inWin(x, od(t.sent_at)));
  const v = first.length ? r4(acc / first.length) : null;
  return { tenders: allt.length, firstTenders: first.length, firstAccepted: acc, firstAcceptance: v, rejections: allt.filter(t => t.response === 'rejected').length,
    info: { f: 'First-tender acceptance = loads accepted by the first carrier / loads tendered, ' + x.C.windowDays + ' days', inputs: { first: first.length, accepted: acc },
      calc: first.length ? `${acc} / ${first.length} = ${pct(v)}` : 'no tenders in window' } };
}
export type TenderLane = TenderStats & { lane: string };
export const tenderLane = (x: Ctx, lid: string): TenderLane => ({ lane: lid, ...tenderGroup(x, [lid]) });

// ---------------------------------------------------------------- M7
export const dockHours = (l: Leg) => (l.arrived_at == null || l.delivered_at == null || l.refused ? null : hrs(l.delivered_at, l.arrived_at));
export type LastMile = { lane: string; delivered: number; apptConfirmed: number | null; dockOver2h: number; dockOver2hShare: number | null; dockUsd: number; pod24: number | null; claims: number | null };
export function lastmileLane(x: Ctx, lid: string): LastMile {
  const legs = (x.ordersByLane.get(lid) || []).flatMap(o => x.legsByOrder.get(o.id) || []);
  const dl = legs.filter(l => inWin(x, od(l.delivered_at)));
  const ap = dl.filter(l => l.appt_at);
  const conf = ap.filter(l => l.appt_confirmed_at && hrs(l.appt_at!, l.appt_confirmed_at) >= x.C.lifecycle.apptConfirmHours).length;
  const over = dl.map(dockHours).filter((w): w is number => w != null && w > x.C.dock.freeHours);
  const podd = dl.filter(l => hrs(x.nowS, l.delivered_at!) > x.C.lifecycle.podHours);
  const podOk = podd.filter(l => l.pod_at && hrs(l.pod_at, l.delivered_at!) <= x.C.lifecycle.podHours).length;
  const osd = dl.filter(l => l.osd).length;
  return { lane: lid, delivered: dl.length, apptConfirmed: ap.length ? r4(conf / ap.length) : null, dockOver2h: over.length, dockOver2hShare: dl.length ? r4(over.length / dl.length) : null,
    dockUsd: r2(sum(over.map(w => Math.ceil((w - x.C.dock.freeHours) * 2) / 2 * x.C.dock.ratePerHour))), pod24: podd.length ? r4(podOk / podd.length) : null,
    claims: dl.length ? r4(osd / dl.length) : null };
}
