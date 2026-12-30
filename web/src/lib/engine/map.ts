// Map rollups for the lanes map. 14 of 18 lanes have under 8 deliveries in the window, so the map draws two rollups:
// ocean lanes (origin port to US port) and inland legs (US port to demand node), each scored with the section 9 formula
// over the union of its member lanes, with the same under-8-deliveries rule.
import { type Ctx, act, r2, r4, strSort, sum } from './core';
import { type Health, healthGroup, laneHealth } from './health';
import { type Today, ORIGIN_KINDS, rowLane } from './today';
import type { Info, Site } from './types';

/** Every map endpoint: the 32 sites plus the 8 demand nodes (kind 'node', at the mean of their plant sites). short = chip code. */
export type Place = { id: string; kind: Site['kind'] | 'node'; name: string; city: string; region: string; short: string; lat: number; lng: number; sites?: string[] };
export type Point = { id: string; short: string; name: string; lat: number; lng: number };
/** key 'INNSA-USHOU' (ocean) or 'USHOU-HOU' (inland). via = 3PL sites the inland leg runs through. worst = the highest-ranked Today row on a member lane. */
export type Rollup = { key: string; from: Point; to: Point; via: Point[]; lanes: string[]; status: 'live' | 'proposed'; health: Health; onWater: number; containersOnWater: string[];
  /** critical = rows on it that are tier 1 or escalated to L3: any one draws the line red whatever its health */
  usdAtRisk: number; exceptions: number; critical: number; info: Info;
  worst: { rank: number; tier: number; kind: string; subject: string; title: string; stake: number; stakeKind: string; escalation: string | null; top: boolean } | null };

const shortCode = (s: Site) => (s.kind === 'origin_port' || s.kind === 'us_port' ? s.code!.slice(2) : s.kind === '3pl' ? '3PL-' + s.id.slice(2) : s.id);
/** Chip code of a demand node: its seed code (DLT for Dalton, whose id is ATL), else its id, or PLT when the id equals a US port code
 *  (the Houston plants), so no chip reads HOU→HOU. */
const nodeCode = (x: Ctx, n: { id: string; code?: string }) => n.code || (x.db.sites.some(s => s.kind === 'us_port' && s.code!.slice(2) === n.id) ? 'PLT' : n.id);
export function places(x: Ctx): Record<string, Place> {
  const out: Record<string, Place> = {};
  for (const s of x.db.sites) out[s.id] = { id: s.id, kind: s.kind, name: s.name, city: s.city, region: s.region, short: shortCode(s), lat: s.lat, lng: s.lng };
  for (const n of x.db.nodes) {
    const ss = n.sites.map(i => x.site.get(i)!);
    out[n.id] = { id: n.id, kind: 'node', name: n.name, city: n.name, region: ss[0].region, short: nodeCode(x, n),
      lat: r4(sum(ss.map(s => s.lat)) / ss.length), lng: r4(sum(ss.map(s => s.lng)) / ss.length), sites: n.sites };
  }
  return out;
}
/** usdAtRisk sums Today's atRisk parts on the member lanes, so an order counts once. Origin-side rows (ISF, document gate) attach to ocean lanes only. */
function rollup(x: Ctx, key: string, frm: string, to: string, lids: string[], T: Today, P: Record<string, Place>, via: string[] = [], inland = false): Rollup {
  const set = new Set(lids), h = healthGroup(x, lids);
  const water = x.db.bills.filter(b => set.has(b.lane)).flatMap(b => x.contsByBl.get(b.id) || []).filter(c => act(x, c.id, 'sailed') && !act(x, c.id, 'discharged')).map(c => c.id);
  const rows = T.queue.filter(r => { const l = rowLane(x, r); return l != null && set.has(l) && !(inland && ORIGIN_KINDS.includes(r.kind)); });
  const risk = sum(T.atRisk.filter(p => p.lane != null && set.has(p.lane) && !(inland && ORIGIN_KINDS.includes(p.rowKind))).map(p => p.usd));
  const w = rows[0];
  const critical = rows.filter(r => r.tier === 1 || r.escalation === 'L3').length;   // an open tier 1 row or an L3 escalation draws the line red
  const pt = (i: string): Point => ({ id: i, short: P[i].short, name: P[i].name, lat: P[i].lat, lng: P[i].lng });
  return { key, from: pt(frm), to: pt(to), via: via.map(pt), lanes: [...lids], status: lids.some(l => x.lane.get(l)!.status === 'live') ? 'live' : 'proposed',
    health: h, onWater: water.length, containersOnWater: strSort(water), usdAtRisk: r2(risk), exceptions: rows.length, critical,
    worst: w ? { rank: w.rank, tier: w.tier, kind: w.kind, subject: w.subject, title: w.title, stake: w.stake, stakeKind: w.stakeKind, escalation: w.escalation ?? null, top: T.top.includes(w.subject) } : null,
    info: { f: 'Rollup of ' + lids.length + (lids.length === 1 ? ' lane' : ' lanes') + '; health uses the section 9 formula over their combined deliveries, containers, BLs, tenders and invoices',
      inputs: { lanes: [...lids] }, calc: `${h.deliveries} deliveries = ` + lids.map(l => `${l} ${laneHealth(x, l).deliveries}`).join(' + ') } };
}
export { rowLane };
export function mapRollups(x: Ctx, T: Today) {
  const P = places(x), ocean = new Map<string, string[]>(), inland = new Map<string, string[]>();
  for (const l of x.db.lanes) {
    const a = `${l.origin}-${l.port}`, b = `${l.port}-${l.node}`;
    if (!ocean.has(a)) ocean.set(a, []); ocean.get(a)!.push(l.id);
    if (!inland.has(b)) inland.set(b, []); inland.get(b)!.push(l.id);
  }
  const oceanLanes: Record<string, Rollup> = {}, inlandLegs: Record<string, Rollup> = {};
  for (const [k, ids] of ocean) { const l = x.lane.get(ids[0])!; oceanLanes[k] = rollup(x, k, l.origin, l.port, ids, T, P); }
  for (const [k, ids] of inland) {
    const l = x.lane.get(ids[0])!, tpl: string[] = [];
    for (const i of ids) { const d = x.lane.get(i)!.devan_site; if (!tpl.includes(d)) tpl.push(d); }
    inlandLegs[k] = rollup(x, k, l.port, l.node, ids, T, P, tpl, true);
  }
  return { sites: P, oceanLanes, inlandLegs };
}
