// Patterns and systemic flags: one carrier on one lane, or one cause at one counterparty, 3+ times inside 7 days.
import { type Ctx, HOLD_CAUSE, act, ds, fdate, hrs, inWin, memo, ms, od, r2, S, sortBy, strSort, sum, whoName } from './core';
import { dockHours, orderView } from './orders';
import { clocks } from './port';
import type { Info } from './types';

export type Event = { rule: 'carrier_lane' | 'cause'; cause: string; who: string | null; lane: string; at: string; ship: string; ref: string; usd: number };
export function events(x: Ctx): Event[] {
  const ev: Event[] = [], C = x.C;
  const laneOfLeg = new Map(x.db.truck_legs.map(l => [l.id, x.order.get(l.order)!.lane]));
  for (const [lid, ts] of x.tenders) ts.forEach((t, i) => {
    if (t.response === 'rejected') ev.push({ rule: 'carrier_lane', cause: 'tender_rejected', who: t.carrier, lane: laneOfLeg.get(lid)!, at: t.sent_at, ship: x.leg.get(lid)!.order, ref: t.id, usd: 0 });
    else if (t.response == null && (i < ts.length - 1 || hrs(x.nowS, t.sent_at) > C.tender.noResponseHours))
      ev.push({ rule: 'carrier_lane', cause: 'tender_no_response', who: t.carrier, lane: laneOfLeg.get(lid)!, at: t.sent_at, ship: x.leg.get(lid)!.order, ref: t.id, usd: 0 });
  });
  for (const l of x.db.truck_legs) {
    const lane = laneOfLeg.get(l.id)!;
    if (l.pickup_at && l.pickup_planned_at && hrs(l.pickup_at, l.pickup_planned_at) > C.tender.pickupLateHours)
      ev.push({ rule: 'carrier_lane', cause: 'pickup_late', who: l.carrier, lane, at: l.pickup_at, ship: l.order, ref: l.id, usd: 0 });
    if (l.osd) ev.push({ rule: 'carrier_lane', cause: 'osd', who: l.carrier, lane, at: l.delivered_at!, ship: l.order, ref: l.id, usd: l.claim_usd || 0 });
    const w = dockHours(l);
    if (w != null && w > C.dock.freeHours) ev.push({ rule: 'cause', cause: 'dock_wait', who: x.order.get(l.order)!.customer, lane, at: l.arrived_at!, ship: l.order, ref: l.id,
      usd: Math.ceil((w - C.dock.freeHours) * 2) / 2 * C.dock.ratePerHour });
  }
  for (const v of x.db.invoices) if (v.ref_kind === 'leg' && v.lines.some(ln => ln.code === 'reclass'))
    ev.push({ rule: 'carrier_lane', cause: 'reclass', who: v.vendor, lane: v.lane, at: v.issued_at, ship: x.leg.get(v.ref)!.order, ref: v.id, usd: sum(v.lines.filter(ln => ln.code === 'reclass').map(ln => ln.amount)) });
  for (const h of x.holds) if (h.opened_at) {
    const b = x.bl.get(h.bl)!;
    ev.push({ rule: 'cause', cause: HOLD_CAUSE[h.type], who: h.type === 'tsca' ? b.shipper : b.broker, lane: b.lane, at: h.opened_at, ship: h.bl, ref: h.id, usd: h.fee_usd || 0 });
  }
  for (const c of x.db.containers) {
    const k = clocks(x, c);
    if (k.detention && k.detention.charged > 0 && !k.detention.open)
      ev.push({ rule: 'cause', cause: 'empty_late', who: x.site.get(c.devan_site)!.vendor, lane: x.bl.get(c.bl)!.lane, at: act(x, c.id, 'empty_returned')!, ship: c.id, ref: c.id, usd: k.detention.amount });
    if (k.carrier && k.carrier.charged > 0 && act(x, c.id, 'gate_out'))
      ev.push({ rule: 'cause', cause: 'dray_late', who: c.dray_vendor, lane: x.bl.get(c.bl)!.lane, at: act(x, c.id, 'gate_out')!, ship: c.id, ref: c.id, usd: k.carrier.amount });
  }
  for (const d of x.db.documents) if (d.defect_at) {
    const b = x.bl.get(d.bl)!;
    ev.push({ rule: 'cause', cause: 'doc_defect', who: b.shipper, lane: b.lane, at: d.defect_at, ship: b.id, ref: d.id, usd: 0 });
  }
  return ev.filter(e => e.at && inWin(x, od(e.at)) && e.at <= x.nowS);
}

export const CAUSE_TEXT: Record<string, string> = { tender_rejected: 'tender rejections', tender_no_response: 'tenders with no response', pickup_late: 'late pickups',
  osd: 'damage claims', reclass: 'reclass charges', dock_wait: 'dock waits over 2 hours', exam: 'CBP exams', tsca: 'TSCA holds', docs: 'document holds',
  empty_late: 'empties returned late', dray_late: 'containers pulled after the carrier LFD', doc_defect: 'document defects' };

/** key = `${rule}:${who}:${lane or cause}`. stake = value of member orders now red (at_risk), else the events' own $ (lost). of = tenders sent (story 2: 5 of 11). */
export type Flag = { key: string; rule: 'carrier_lane' | 'cause'; cause: string; who: string | null; whoName: string | null; lane: string | null; events: number; of: number | null;
  start: string; end: string; last: string; shipments: string[]; redOrders: string[]; stake: number; stakeKind: 'at_risk' | 'lost' | 'none'; title: string; why: string[]; info: Info };

export function flags(x: Ctx): Flag[] {
  return memo(x, 'flags', () => {
    const P = x.C.patterns, ev = events(x);
    const groups = new Map<string, { key: [string, string, string]; es: Event[] }>();
    for (const e of ev) {
      const key: [string, string, string] = e.rule === 'carrier_lane' ? [e.rule, S(e.who), S(e.lane)] : [e.rule, e.cause, S(e.who)];
      const k = key.join('\u0000'); let g = groups.get(k); if (!g) groups.set(k, (g = { key, es: [] })); g.es.push(e);
    }
    const out: Flag[] = [];
    for (const { key, es: raw } of sortBy([...groups.values()], g => g.key)) {
      const es = sortBy(raw, e => [e.at, e.ref]);
      let best: { n: number; span: Event[] } | null = null;
      for (let i = 0; i < es.length; i++) {
        const t0 = ms(es[i].at), span = es.slice(i).filter(e => (ms(e.at) - t0) / 1000 < P.days * 86400);
        const n = key[0] === 'carrier_lane' ? span.length : new Set(span.map(e => e.ship)).size;
        if (best == null || n > best.n) best = { n, span };
      }
      const { n, span } = best!;
      if (n < P.min) continue;
      const last = span.map(e => e.at).reduce((a, b) => (b > a ? b : a));
      if (od(last) < x.today - P.openDays) continue;
      const s = od(span[0].at), e7 = Math.min(s + P.days - 1, x.today);
      const ships = strSort([...new Set(span.map(e => e.ship))]);
      let rule: Flag['rule'], cause: string, who: string | null, lane: string | null, of: number | null, title: string;
      if (key[0] === 'carrier_lane') {
        rule = 'carrier_lane'; who = span[0].who; lane = span[0].lane;
        const causes = strSort([...new Set(span.map(e => e.cause))]);
        const tl = x.db.truck_legs.filter(l => x.order.get(l.order)!.lane === lane).flatMap(l => x.tenders.get(l.id) || [])
          .filter(t => t.carrier === who && s <= od(t.sent_at) && od(t.sent_at) <= e7);
        of = causes.length === 1 && causes[0] === 'tender_rejected' ? tl.length : null;
        const L = x.lane.get(lane)!, seg = `${x.site.get(L.port)!.city} to ${x.node.get(L.node)}`;
        const main = causes.length === 1 ? CAUSE_TEXT[causes[0]] : 'misses';
        const bulk = of != null ? span.every(e => x.leg.get(x.tender.get(e.ref)!.leg)!.mode === 'bulk') : false;
        title = of != null ? `${S(whoName(x, who))} rejected ${n} of ${of} ${bulk ? 'bulk ' : ''}tenders, ${seg}, ${fdate(s)} to ${fdate(e7)}`
          : `${S(whoName(x, who))}: ${n} ${main} on ${seg}, ${fdate(s)} to ${fdate(e7)}`;
        cause = causes.length === 1 ? causes[0] : 'mixed';
      } else {
        rule = 'cause'; cause = span[0].cause; who = span[0].who; lane = null; of = null;
        title = cause === 'dock_wait' ? `${n} ${CAUSE_TEXT[cause]} at ${S(whoName(x, who))}, ${fdate(s)} to ${fdate(e7)}`
          : `${n} shipments with ${CAUSE_TEXT[cause]} ${cause === 'tsca' ? 'on cargo from' : 'from'} ${S(whoName(x, who))}, ${fdate(s)} to ${fdate(e7)}`;
      }
      const members = ships.filter(o => x.order.has(o));
      const red = strSort(members.filter(o => orderView(x, o).status === 'open' && orderView(x, o).slack < 0));
      const atRisk = sum(red.map(o => x.order.get(o)!.value_usd)), lost = sum(span.map(e => e.usd));
      const why = [`${n} ${CAUSE_TEXT[cause] ?? 'events'} in 7 days` + (of ? ` out of ${of} tenders sent` : ''),
        `Shipments: ${ships.slice(0, 8).join(', ')}` + (ships.length > 8 ? ' and more' : '')];
      if (red.length) why.push(`${red.length} orders now red: ${red.join(', ')}`);
      if (cause === 'tsca') why.push("TSCA certification is the importer of record's duty, so these are Mstack fault");
      if (rule === 'carrier_lane' && cause === 'tender_rejected') why.push(`Bulk lead time is ${x.C.tender.bulkLeadDays} days, so a rejection inside a week of pickup misses the promise`);
      out.push({ key: `${rule}:${S(who)}:${lane || cause}`, rule, cause, who, whoName: whoName(x, who), lane, events: n, of, start: ds(s), end: ds(e7), last, shipments: ships,
        redOrders: red, stake: r2(red.length ? atRisk : lost), stakeKind: red.length ? 'at_risk' : lost ? 'lost' : 'none', title, why,
        info: { f: 'Flag when one carrier on one lane has ' + P.min + '+ misses in ' + P.days + ' days, or one cause hits ' + P.min + '+ shipments in ' + P.days + ' days',
          inputs: { events: n, window: [ds(s), ds(e7)] }, calc: `${n} >= ${P.min}` } });
    }
    return out;
  });
}
