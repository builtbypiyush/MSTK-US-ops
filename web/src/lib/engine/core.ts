// Pure engine helpers and the context every module reads. No I/O, no system clock: run(db, config, now) only.
// Mirrors reference/engine_reference.py; tests/engine.test.ts holds the two together against reference/acceptance.json.
import type { Config } from '../config';
import type { Bill, Container, Customer, DocRow, EngineDb, HoldRow, Invoice, LaneRow, Leg, Milestone, OrderRow, Product, Site, Step, Tender, Vendor } from './types';

// ---------------------------------------------------------------- numbers
/** Python's round(): rounds the exact binary value; an exact tie goes to the even digit. */
export function pyRound(x: number, nd = 0) {
  const exact = Math.abs(x).toFixed(20), dot = exact.indexOf('.'), tail = exact.slice(dot + 1 + nd);
  const tie = /^50*$/.test(tail);
  if (!tie) return nd > 0 ? Number(x.toFixed(nd)) : Math.round(x);
  const f = Math.pow(10, nd), lo = Math.floor(Math.abs(x) * f), even = lo % 2 === 0 ? lo : lo + 1;
  return Math.sign(x) * even / f;
}
export const r2 = <T extends number | null | undefined>(x: T) => (x == null ? null : pyRound(x, 2)) as T extends number ? number : number | null;
export const r4 = <T extends number | null | undefined>(x: T) => (x == null ? null : pyRound(x, 4)) as T extends number ? number : number | null;
/** Plain left-to-right sum: the reference folds by hand too (Python 3.12+ sum() compensates rounding, JS does not). */
export function sum(xs: Iterable<number>) { let t = 0; for (const v of xs) t = t + v; return t; }
export const comp = (v: number | null, good: number, bad: number) => (v == null ? null : Math.max(0, Math.min(1, (v - bad) / (good - bad))));

// ---------------------------------------------------------------- text, as Python prints it
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** '$1,200.00': round first, then format, so formatting never meets a tie */
export const money = (x: number) => '$' + pyRound(x, 2).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const pct = (x: number | null) => (x == null ? 'n/a' : pyRound(x * 100, 1).toFixed(1) + '%');
export const f1 = (x: number) => pyRound(x, 1).toFixed(1);
/** '$5,000': whole dollars */
export const usd0 = (x: number) => '$' + pyRound(x).toLocaleString('en-US');
/** str() of a value Python holds as a float (round(x, 2) and the like): 100.0, 18.5 */
export const pf = (x: number | null) => (x == null ? 'None' : Number.isInteger(x) ? x.toFixed(1) : String(x));
/** num() in the reference: a number from the data, whole values without '.0' */
export const num = (x: number | null) => (x == null ? 'None' : String(x));
/** str() of a nullable string */
export const S = (v: string | number | null | undefined) => (v == null ? 'None' : String(v));

// ---------------------------------------------------------------- time
const DAY = 864e5, EPOCH_ORD = 719163;   // date(1970, 1, 1).toordinal()
/** naive ISO date or datetime, read as UTC; ms */
export function ms(s: string) { return Date.parse(s.length === 10 ? s + 'T00:00:00Z' : s.length === 16 ? s + ':00Z' : s + 'Z'); }
/** calendar-date ordinal, as Python date.toordinal() */
export function od(s: string): number;
export function od(s: string | null | undefined): number | null;
export function od(s: string | null | undefined) { return s == null ? null : Math.round(Date.parse(s.slice(0, 10) + 'T00:00:00Z') / DAY) + EPOCH_ORD; }
export function ds(o: number): string;
export function ds(o: number | null | undefined): string | null;
export function ds(o: number | null | undefined) { return o == null ? null : new Date((Math.trunc(o) - EPOCH_ORD) * DAY).toISOString().slice(0, 10); }
export const hrs = (a: string, b: string) => (ms(a) - ms(b)) / 3.6e6;
/** datetime + hours, as 'YYYY-MM-DDTHH:MM' */
export const addHours = (s: string, h: number) => new Date(ms(s) + h * 3.6e6).toISOString().slice(0, 16);
export function fdate(o: number) { const d = new Date((o - EPOCH_ORD) * DAY); return `${d.getUTCDate()} ${MON[d.getUTCMonth()]}`; }
export function fdt(s: string) { const d = new Date(ms(s)); return `${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.toISOString().slice(11, 16)}`; }

// ---------------------------------------------------------------- sorting by explicit tuple keys
export type Key = (number | string)[];
export function cmpKey(a: Key, b: Key) {
  for (let i = 0; i < Math.min(a.length, b.length); i++) { if (a[i] < b[i]) return -1; if (a[i] > b[i]) return 1; }
  return a.length - b.length;
}
export const sortBy = <T>(xs: T[], key: (x: T) => Key) => xs.map(x => ({ x, k: key(x) })).sort((p, q) => cmpKey(p.k, q.k)).map(p => p.x);
export const strSort = (xs: string[]) => [...xs].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

export const STEPS: Step[] = ['booked', 'cargo_ready', 'gate_in', 'sailed', 'discharged', 'released', 'gate_out', 'at_3pl', 'devanned', 'delivered', 'pod', 'empty_returned'];
export const LEGS = ['origin', 'export', 'ocean', 'customs', 'dray', 'devan', 'pickup', 'linehaul', 'dock'] as const;
export type LegName = (typeof LEGS)[number];
export const DOCS = ['isf', 'ci_pl', 'coa', 'sds', 'dg_decl', 'tsca_cert', 'hts'] as const;
export const DOC_NAME: Record<string, string> = { isf: 'ISF', ci_pl: 'Invoice and packing list', coa: 'CoA', sds: 'SDS', dg_decl: 'DG declaration', tsca_cert: 'TSCA certification', hts: 'HTS code' };
export const HOLD_CAUSE: Record<string, string> = { xray: 'exam', intensive: 'exam', tsca: 'tsca', docs: 'docs' };

// ---------------------------------------------------------------- context
export type Ctx = {
  db: EngineDb; C: Config; nowS: string; today: number; w0: number;
  site: Map<string, Site>; cust: Map<string, Customer>; lane: Map<string, LaneRow>; vend: Map<string, Vendor>; prod: Map<string, Product>;
  order: Map<string, OrderRow>; bl: Map<string, Bill>; cont: Map<string, Container>; leg: Map<string, Leg>; inv: Map<string, Invoice>; tender: Map<string, Tender>;
  node: Map<string, string>; ms: Map<string, Map<string, Milestone>>; legsByOrder: Map<string, Leg[]>; legsByCont: Map<string, Leg[]>; tenders: Map<string, Tender[]>;
  contsByBl: Map<string, Container[]>; docsByBl: Map<string, DocRow[]>; holdsByBl: Map<string, HoldRow[]>; holds: HoldRow[]; invByRef: Map<string, Invoice[]>;
  ordersByLane: Map<string, OrderRow[]>; lateness: number; memo: Map<string, unknown>;
};
const ix = <T extends { id: string }>(xs: T[]) => new Map(xs.map(x => [x.id, x]));
function group<T>(xs: T[], key: (x: T) => string) { const m = new Map<string, T[]>(); for (const x of xs) { const k = key(x); let a = m.get(k); if (!a) m.set(k, (a = [])); a.push(x); } return m; }

export function makeCtx(db: EngineDb, C: Config, now: string): Ctx {
  const today = od(now);
  const msm = new Map<string, Map<string, Milestone>>();
  for (const m of db.milestones) { let a = msm.get(m.container); if (!a) msm.set(m.container, (a = new Map())); a.set(m.step, m); }
  const tenders = group(db.tenders, t => t.leg);
  for (const v of tenders.values()) { const s = sortBy(v, t => [t.seq, t.sent_at]); v.splice(0, v.length, ...s); }
  const holdsByBl = new Map<string, HoldRow[]>();
  for (const h of db.holds) if (h.opened_at != null && h.opened_at <= now) { let a = holdsByBl.get(h.bl); if (!a) holdsByBl.set(h.bl, (a = [])); a.push(h); }
  const holds = sortBy([...holdsByBl.values()].flat(), h => [h.id]);
  return {
    db, C, nowS: now, today, w0: today - C.windowDays + 1,
    site: ix(db.sites), cust: ix(db.customers), lane: ix(db.lanes), vend: ix(db.vendors), prod: ix(db.products), order: ix(db.orders), bl: ix(db.bills),
    cont: ix(db.containers), leg: ix(db.truck_legs), inv: ix(db.invoices), tender: ix(db.tenders), node: new Map(db.nodes.map(n => [n.id, n.name])),
    ms: msm, legsByOrder: group(db.truck_legs, l => l.order), legsByCont: group(db.truck_legs.filter(l => l.container), l => l.container!), tenders,
    contsByBl: group(db.containers, c => c.bl), docsByBl: group(db.documents, d => d.bl), holdsByBl, holds, invByRef: group(db.invoices, v => v.ref),
    ordersByLane: group(db.orders, o => o.lane), lateness: C.ocean.atSeaLateShare * C.ocean.lateMeanDays, memo: new Map(),
  };
}
export const inWin = (x: Ctx, o: number | null) => o != null && x.w0 <= o && o <= x.today;
export const act = (x: Ctx, cid: string, step: Step) => x.ms.get(cid)?.get(step)?.actual ?? null;
export const std = (x: Ctx, lane: string) => x.C.laneStd[lane];
export const holdsFor = (x: Ctx, c: Container) => (x.holdsByBl.get(c.bl) || []).filter(h => h.containers.includes(c.id));
export function openHold(x: Ctx, c: Container) {
  const hs = holdsFor(x, c).filter(h => h.released_at == null && h.opened_at != null);
  return hs.length ? sortBy(hs, h => [h.opened_at])[0] : null;
}
export function memo<T>(x: Ctx, key: string, fn: () => T): T {
  if (!x.memo.has(key)) x.memo.set(key, fn());
  return x.memo.get(key) as T;
}
export const whoName = (x: Ctx, w: string | null) => (w != null && x.vend.has(w) ? x.vend.get(w)!.name : w != null && x.cust.has(w) ? x.cust.get(w)!.name : w);
