// The TS engine against the Python reference (reference/acceptance.json, now = seed_as_of T12:00), plus blueprint section 10.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { run, type Engine, type EngineDb } from '../src/lib/engine';
import { configFrom, DEFAULT_CONFIG } from '../src/lib/config';
import { pyRound } from '../src/lib/engine/core';

const root = path.resolve(__dirname, '..');
const db = JSON.parse(fs.readFileSync(path.join(root, 'data/seed/db.seed.json'), 'utf8')) as EngineDb;
const want = JSON.parse(fs.readFileSync(path.join(root, '../reference/acceptance.json'), 'utf8'));
const NOW = db.meta.now!;
const eng: Engine = run(db, DEFAULT_CONFIG, NOW);
const got = JSON.parse(JSON.stringify(eng));
const S = db.meta.stories!;

// Whole numbers exact; other numbers to 4 dp (ratios are 4 dp, dollars 2 dp, so this is exact for both); strings and booleans exact.
// Keys are checked both ways: TS may not drop or add a field.
function diff(a: unknown, b: unknown, p: string, out: string[]) {
  if (b === null || typeof b !== 'object') {
    if (typeof b === 'number' && typeof a === 'number') { if (Number.isInteger(b) ? a !== b : pyRound(a, 4) !== pyRound(b, 4)) out.push(`${p}: ts ${a} vs py ${b}`); }
    else if (a !== b) out.push(`${p}: ts ${JSON.stringify(a)} vs py ${JSON.stringify(b)}`);
    return;
  }
  if (Array.isArray(b)) {
    if (!Array.isArray(a) || a.length !== b.length) { out.push(`${p}: length ts ${Array.isArray(a) ? a.length : typeof a} vs py ${b.length}`); return; }
    b.forEach((v, i) => diff(a[i], v, `${p}[${i}]`, out)); return;
  }
  if (a === null || typeof a !== 'object' || Array.isArray(a)) { out.push(`${p}: ts ${JSON.stringify(a)?.slice(0, 40)} vs an object`); return; }
  for (const k of new Set([...Object.keys(a as object), ...Object.keys(b as object)])) diff((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${p}.${k}`, out);
}
const check = (a: unknown, b: unknown, p: string) => { const out: string[] = []; diff(a, b, p, out); expect(out.slice(0, 20)).toEqual([]); };
const idx = (xs: Record<string, unknown>[], k: string): [string, number][] => xs.map((x, i) => [String(x[k]), i]);
const keyed = ['lanes', 'containers', 'bills', 'orders', 'invoices', 'legAlerts', 'oceanLanes', 'inlandLegs', 'sites'] as const;

describe('engine matches acceptance.json', () => {
  it('top-level keys are the same', () => expect(Object.keys(got).sort()).toEqual(Object.keys(want).sort()));
  for (const sec of keyed) {
    describe(sec, () => {
      it('same ids', () => expect(Object.keys(got[sec]).sort()).toEqual(Object.keys(want[sec]).sort()));
      it.each(Object.keys(want[sec]))('%s', id => check(got[sec][id], want[sec][id], `${sec}.${id}`));
    });
  }
  it.each(idx(want.holds, 'id'))('holds %s', (_id: string, i: number) => check(got.holds[i], want.holds[i], `holds[${i}]`));
  it.each(idx(want.flags, 'key'))('flags %s', (_k: string, i: number) => check(got.flags[i], want.flags[i], `flags[${i}]`));
  it('review and dispute queues', () => { check(got.review, want.review, 'review'); check(got.dispute, want.dispute, 'dispute'); });
  it('rca', () => check(got.rca, want.rca, 'rca'));
  it.each(idx(want.readiness.windows, 'id'))('readiness window %s', (_id: string, i: number) => check(got.readiness.windows[i], want.readiness.windows[i], 'readiness'));
  it('readiness launch gate', () => check(got.readiness.launch, want.readiness.launch, 'launch'));
  it('today tiles and top 12', () => { check(got.today.tiles, want.today.tiles, 'tiles'); check(got.today.top, want.today.top, 'top'); check(got.today.atRisk, want.today.atRisk, 'atRisk'); });
  it.each(idx(want.today.queue, 'subject'))('today row %s', (_s: string, i: number) => check(got.today.queue[i], want.today.queue[i], `queue[${i}]`));
  it('asOf and now', () => { expect(got.asOf).toBe(want.asOf); expect(got.now).toBe(want.now); });
});

describe('blueprint section 10', () => {
  const T = eng.today, Q = T.queue;
  it('2. story 1 sits in tier 1 with both LFDs, $1,200/day and the amber gate date', () => {
    const r = Q.find(r => r.subject === 'bl:' + S.s1.bl)!;
    expect([r.tier, r.kind, T.top.includes(r.subject)]).toEqual([1, 'hold', true]);
    expect(r.clocks).toMatchObject({ terminalLfd: '2027-01-01', carrierLfd: '2026-12-29', burnPerDay: 1200, carrierFreeDay: 3, carrierFreeDays: 4, gate: { status: 'amber', date: '2026-12-20' } });
    expect(r.escalation).toBe('L3');
    expect(eng.holds.find(h => h.bl === S.s1.bl)!.ddProjected).toBe(2400);
  });
  it('3. no tier 2 to 4 row ranks above any tier 1 row, whatever its $', () => {
    const tiers = Q.map(r => r.tier);
    expect(tiers.every((t, i) => i === 0 || tiers[i - 1] <= t)).toBe(true);
    const n1 = tiers.filter(t => t === 1).length, topT = T.top.map(s => Q.find(r => r.subject === s)!.tier);
    expect(topT.slice(0, n1).every(t => t === 1) && topT.slice(n1).every(t => t > 1)).toBe(true);
    const minT1 = Math.min(...Q.filter(r => r.tier === 1).map(r => r.stake));
    expect(Q.some(r => r.tier > 1 && r.stake > minT1)).toBe(true);   // the rule is tested, not vacuous
  });
  it('4. story 2: one Lonestar flag on Houston to Midland, 5 of 11, exactly two orders red', () => {
    const fl = eng.flags.filter(f => f.who === 'V14');
    expect(fl).toHaveLength(1);
    const f = fl[0];
    expect([f.lane, f.events, f.of]).toEqual(['L04', 5, 11]);
    expect(f.title).toContain('Lonestar Tank Lines'); expect(f.title).toContain('Houston to Midland');
    const red = S.s2.orders!.filter(o => eng.orders[o].status === 'open' && eng.orders[o].slack < 0);
    expect(f.redOrders.sort()).toEqual(red.sort()); expect(red).toHaveLength(2);
    expect(red.every(o => S.s2.rejected!.includes(o))).toBe(true);
    expect(red.map(o => eng.orders[o].slack).sort((a, b) => a - b)).toEqual([-8, -7]);
    // a pattern sits in the tier of its highest member row (the red orders, tier 2) and folds those order rows in, shown once
    const fr = Q.find(r => r.subject === 'flag:' + f.key)!;
    expect(fr.tier).toBe(2); expect([...fr.members].sort()).toEqual(red.map(o => 'order:' + o).sort());
    expect(Q.some(r => fr.members.includes(r.subject))).toBe(false);
  });
  it('5. story 3: Jebel Ali slack -9 d, ocean cause (wrong standard), L3, Readiness L07 red', () => {
    const o = eng.orders[S.s3.order!];
    expect([o.slack, o.causeLeg, o.causeCode, o.fault, o.escalation, o.predicted]).toEqual([-9, 'ocean', 'wrong_standard', 'mstack', 'L3', '2027-01-29']);
    expect(eng.readiness.windows.find(w => w.id === 'hormuz')!.lanes.find(l => l.lane === 'L07')!.status).toBe('red');
  });
  it('6. RCA bars add up exactly from 100% to the 28-day OTD', () => {
    const R = eng.rca, L = Object.values(eng.lanes);
    expect(R.barsBp.reduce((a, b) => a + b, 0) + R.otdBp!).toBe(10000);
    expect(R.bars.reduce((a, b) => a + b.late, 0) + R.onTime).toBe(R.delivered);
    expect(R.delivered).toBe(L.reduce((a, l) => a + l.health.deliveries, 0));
    expect(R.onTime).toBe(L.reduce((a, l) => a + l.health.onTime, 0));
    expect(T.tiles.otd28).toBe(R.otd);
    expect(pyRound(1 - R.bars.reduce((a, b) => a + b.share, 0), 4)).toBe(R.otd);
  });
  it('7. story 5: LTL reclass in the dispute queue at +18%', () => {
    const a = eng.invoices[S.s5.invoice!];
    expect(eng.dispute).toContain(S.s5.invoice);
    expect([a.variance, a.dispute, a.unapproved.length]).toEqual([0.18, true, 2]);
  });
  it('8. carrier free days 4 to 7 (through Settings) changes every dry clock and its (i) text', () => {
    const e7 = run(db, configFrom({ config: { 'carrierDem.dry.freeDays': 7 } }), NOW);
    const dry = Object.keys(eng.containers).filter(k => eng.containers[k].clocks.carrier?.free === 4);
    expect(dry.length).toBeGreaterThan(50);
    for (const k of dry) {
      const a = eng.containers[k].clocks.carrier!, b = e7.containers[k].clocks.carrier!;
      expect(b.free).toBe(7); expect(b.lfd).not.toBe(a.lfd); expect(b.info.calc).not.toBe(a.info.calc);
    }
    expect(dry.some(k => eng.containers[k].clocks.total !== e7.containers[k].clocks.total)).toBe(true);
    expect(e7.today.queue.find(r => r.subject === 'bl:' + S.s1.bl)!.clocks!.carrierLfd).toBe('2027-01-01');
  });
  it('9. a lane under 8 deliveries shows Not enough data, not 0', () => {
    const L = Object.values(eng.lanes).map(l => l.health);
    const small = L.filter(h => h.deliveries < 8), big = L.filter(h => h.deliveries >= 8);
    expect(small.length).toBeGreaterThan(0); expect(big.length).toBeGreaterThan(0);
    expect(small.every(h => h.score === null && h.band === null && h.label === 'Not enough data')).toBe(true);
    expect(big.every(h => typeof h.score === 'number' && h.label === null)).toBe(true);
    expect(eng.lanes.L18.health.parts.otd.value).toBeNull();
  });
  it('11. map rollups reconcile with lanes: members partition, deliveries add up, same under-8 rule', () => {
    const ids = Object.keys(eng.lanes).sort();
    const water = Object.keys(eng.containers).filter(k => eng.containers[k].board.step === 'sailed').sort();
    for (const R of [eng.oceanLanes, eng.inlandLegs]) {
      expect(Object.values(R).flatMap(r => r.lanes).sort()).toEqual(ids);
      for (const r of Object.values(R)) {
        expect(r.health.deliveries).toBe(r.lanes.reduce((a, l) => a + eng.lanes[l].health.deliveries, 0));
        expect(r.health.score === null).toBe(r.health.deliveries < 8);
        for (const p of [r.from, r.to, ...r.via]) expect(typeof p.lat === 'number' && typeof p.lng === 'number' && !!p.short).toBe(true);
      }
      expect(Object.values(R).flatMap(r => r.containersOnWater).sort()).toEqual(water);
      expect(Object.values(R).reduce((a, r) => a + r.usdAtRisk, 0)).toBeLessThanOrEqual(T.tiles.usdAtRisk + 0.005);
    }
    expect(eng.inlandLegs['USHOU-CHI'].health.deliveries).toBe(8);
    expect(eng.inlandLegs['USHOU-CHI'].worst!.subject).toBe('bl:' + S.s1.bl);
  });
  it('12. $ at risk counts each order once; held containers get no dray row', () => {
    const t12 = Q.filter(r => r.tier <= 2), ids = new Set<string>();
    for (const r of t12) if (r.stakeKind === 'at_risk') for (const o of r.order ? [r.order] : eng.flags.find(f => 'flag:' + f.key === r.subject)!.redOrders) ids.add(o);
    const other = t12.filter(r => r.stakeKind !== 'at_risk').reduce((a, r) => a + r.stake, 0);
    expect(T.tiles.usdAtRisk).toBe(pyRound([...ids].reduce((a, o) => a + db.orders.find(x => x.id === o)!.value_usd, 0) + other, 2));
    for (const R of [eng.oceanLanes, eng.inlandLegs]) for (const r of Object.values(R)) expect(r.usdAtRisk).toBeLessThanOrEqual(T.tiles.usdAtRisk);
    const s1 = Q.find(r => r.subject === 'bl:' + S.s1.bl)!;
    expect(s1.also).not.toContain('lfd_soon'); expect(s1.why.join(' ')).not.toMatch(/book a hazmat dray/i);
    expect(s1.heldNote).toContain('will pass before release');
  });
  it('stories 4, 6, 7', () => {
    const d = eng.containers[S.s4.container!].clocks.detention!;
    expect([d.charged, d.amount]).toEqual([6, 3340]);
    const o6 = eng.orders[S.s6.order!];
    expect([o6.slack, o6.causeLeg, o6.escalation, o6.predicted]).toEqual([-3, 'ocean', 'L3', '2027-01-07']);
    const r7 = Q.find(r => r.subject === 'bl:' + S.s7.bl)!;
    expect([r7.tier, r7.kind, r7.stake]).toEqual([4, 'isf_late', 5000]);
    expect(eng.bills[S.s7.bl!].isf.hoursBefore).toBe(18);
  });
  it('the engine never reads the clock: a later now moves every age and slack', () => {
    const later = run(db, DEFAULT_CONFIG, '2026-12-29T12:00');
    expect(later.today.queue.find(r => r.subject === 'bl:' + S.s1.bl)!.ageHours).toBe(eng.today.queue.find(r => r.subject === 'bl:' + S.s1.bl)!.ageHours! + 24);
  });
});
