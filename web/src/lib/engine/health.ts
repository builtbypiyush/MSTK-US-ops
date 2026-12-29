// Section 9 lane health, over one lane or a group of lanes (the map rollups use the same function).
import { type Ctx, act, comp, inWin, memo, od, pf, r2, r4, sum } from './core';
import { varianceGroup } from './audit';
import { tenderGroup } from './orders';
import { orderView } from './orders';
import { clocks, gate } from './port';
import type { Info } from './types';

export type HealthKey = 'otd' | 'dd' | 'docs' | 'tender' | 'variance';
/** value = the measure, n = its population, score = 0..100 for this part (null without data), w/good/bad from config.health */
export type HealthPart = { value: number | null; n: number; score: number | null; w: number; good: number; bad: number };
/** score null and label 'Not enough data' under config.minDeliveries delivered orders in the window (parts still carry their n). */
export type Health = { deliveries: number; onTime: number; score: number | null; band: 'green' | 'amber' | 'red' | null; label: 'Not enough data' | null;
  parts: Record<HealthKey, HealthPart>; info: Info };
export type LaneHealth = Health & { lane: string };
const KEYS: HealthKey[] = ['otd', 'dd', 'docs', 'tender', 'variance'];

export function healthGroup(x: Ctx, lids: string[]): Health {
  return memo(x, 'lanes:' + lids.join(','), () => {
    const H = x.C.health, set = new Set(lids);
    const orders = lids.flatMap(lid => (x.ordersByLane.get(lid) || []).map(o => orderView(x, o.id)));
    const dl = orders.filter(v => v.status === 'delivered' && inWin(x, od(v.delivered)));
    const ot = dl.filter(v => v.onTime).length;
    const otd = dl.length ? r4(ot / dl.length) : null;
    const bls = x.db.bills.filter(b => set.has(b.lane));
    const cs = bls.flatMap(b => x.contsByBl.get(b.id) || []).filter(c => inWin(x, od(act(x, c.id, 'discharged'))));
    const ddv = cs.map(c => clocks(x, c).total as number);
    const dd = ddv.length ? r2(sum(ddv) / ddv.length) : null;
    const gated = bls.map(b => gate(x, b.id)).filter(g => g.atGate && inWin(x, od(g.gateDate)));
    const docs = gated.length ? r4(gated.filter(g => g.atGate!.status === 'green').length / gated.length) : null;
    const tl = tenderGroup(x, lids), vl = varianceGroup(x, lids);
    const vals: Record<HealthKey, number | null> = { otd, dd, docs, tender: tl.firstAcceptance, variance: vl.value };
    const ns: Record<HealthKey, number> = { otd: dl.length, dd: ddv.length, docs: gated.length, tender: tl.firstTenders, variance: vl.n };
    const parts = {} as Record<HealthKey, HealthPart>;
    for (const k of KEYS) { const c = comp(vals[k], H[k].good, H[k].bad); parts[k] = { value: vals[k], n: ns[k], score: c != null ? r2(c * 100) : null, w: H[k].w, good: H[k].good, bad: H[k].bad }; }
    const enough = dl.length >= x.C.minDeliveries;
    let score: number | null = null, band: Health['band'] = null;
    if (enough) {
      const ws = KEYS.filter(k => vals[k] != null).map(k => [parts[k].w, comp(vals[k], H[k].good, H[k].bad)!] as const);
      score = r2(sum(ws.map(([w, c]) => w * c)) / sum(ws.map(([w]) => w)) * 100);
      band = score >= x.C.bands.green ? 'green' : score >= x.C.bands.amber ? 'amber' : 'red';
    }
    const calc = KEYS.filter(k => parts[k].score != null).map(k => `${k} ${pf(parts[k].score)} x ${parts[k].w}`).join(' + ');
    return { deliveries: dl.length, onTime: ot, score, band, label: enough ? null : 'Not enough data', parts,
      info: { f: 'Each part = clamp((value - bad) / (good - bad), 0, 1) x 100; score = weighted mean of parts with data; ' + `below ${x.C.minDeliveries} deliveries: Not enough data`,
        inputs: vals, calc: enough ? `(${calc}) / weights = ${pf(score)}` : `${dl.length} deliveries in ${x.C.windowDays} days` } };
  });
}
export const laneHealth = (x: Ctx, lid: string): LaneHealth => ({ lane: lid, ...healthGroup(x, [lid]) });
