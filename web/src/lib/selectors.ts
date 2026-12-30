// Pages call getEngine(db) and render. The engine is built once per DB object (the store hands out the same object
// until a write), so several components on one page share one build.
import type { Db } from './store';
import { configFrom, type Config } from './config';
import { run, type Engine, type EngineDb, type Issue, type Rollup, type TodayRow } from './engine';

export type View = Engine & { C: Config; db: EngineDb; issues: IssueView[] };
export type IssueView = Issue & { hoursOpen: number; breached: boolean; rank?: number };
/** issue type -> the Today row kind it is the same exception as */
const ISSUE_KIND: Record<string, TodayRow['kind']> = { customs_hold: 'hold', isf_late: 'isf_late', tender_rejected: 'tender', pickup_late: 'tender', osd_claim: 'osd', detention: 'detention', invoice_dispute: 'invoice' };
const issueSubject = (kind: string, r: Issue['refs']) => (kind === 'tender' || kind === 'osd' ? `order:${r.order}` : kind === 'invoice' ? `inv:${r.invoice}` : `bl:${r.bl}`);

const memo = new WeakMap<object, View>();
/** The engine clock: meta.now (seed_as_of at noon; the store's reset moves it with every other date). Never the system clock. */
export const engineNow = (db: { meta: { seed_as_of: string; now?: unknown } }) => (typeof db.meta.now === 'string' ? db.meta.now : db.meta.seed_as_of + 'T12:00');

export function getEngine(db: Db): View {
  let v = memo.get(db);
  if (!v) {
    const t = Date.now();
    const e = db as unknown as EngineDb, C = configFrom(e.settings), now = engineNow(e);
    const out = run(e, C, now);
    const nowMs = Date.parse(now + ':00Z');
    // One SLA clock: an issue's SLA hours come from the Today kind it maps to (Settings > today.slaHours), and an open issue that
    // is the same exception as a Today row reads that row's clock (hours from when the exception opened), so every page agrees.
    const issues = ((e.issues || []) as Issue[]).map(i => {
      const kind = ISSUE_KIND[i.type], slaH = kind ? C.today.slaHours[kind] ?? i.slaH : i.slaH;
      const r = kind && i.status === 'open' ? out.today.queue.find(q => q.kind === kind && q.subject === issueSubject(kind, i.refs) && q.ageHours != null) : undefined;
      if (r) return { ...i, slaH: r.slaHours, hoursOpen: r.ageHours!, breached: r.pastSla, rank: r.rank };
      const h = Math.round(((i.resolvedAt && i.status === 'resolved' ? Math.min(Date.parse(i.resolvedAt.slice(0, 16) + ':00Z'), nowMs) : nowMs) - Date.parse(i.createdAt + ':00Z')) / 36e3) / 100;
      return { ...i, slaH, hoursOpen: h, breached: i.status === 'open' && h > slaH };
    });
    v = { ...out, C, db: e, issues };
    memo.set(db, v);
    console.log(`[engine] built in ${Date.now() - t}ms`);
  }
  return v;
}

// ---------------------------------------------------------------- lookups
export const site = (v: View, id: string) => v.db.sites.find(s => s.id === id);
export const lane = (v: View, id: string) => v.db.lanes.find(l => l.id === id);
export const vendorName = (v: View, id: string | null | undefined) => (id ? v.db.vendors.find(x => x.id === id)?.name ?? id : '');
export const customerName = (v: View, id: string | null | undefined) => (id ? v.db.customers.find(x => x.id === id)?.name ?? id : '');
export const productName = (v: View, id: string) => (v.db.products.find(p => p.id === id)?.name ?? id).split(' (')[0];
/** 'Shanghai → Houston → Midland' (cities), or the seed name with `plain` */
export function laneLabel(v: View, id: string, plain = false) {
  const l = lane(v, id); if (!l) return id;
  if (plain) return l.name;
  const city = (s: string) => site(v, s)?.city ?? s, node = v.db.nodes.find(n => n.id === l.node)?.name ?? l.node;
  return `${city(l.origin)} → ${city(l.port)} → ${node}`;
}
/** The page a Today row opens */
export function rowHref(r: TodayRow) {
  const [k, ...rest] = r.subject.split(':'), id = rest.join(':');
  if (k === 'flag') return `/patterns#${encodeURIComponent(id)}`;
  if (k === 'inv') return `/freight-audit#${id}`;
  if (k === 'order') return r.kind === 'promise_risk' ? `/shipments?order=${id}` : `/trucks#${r.leg ?? id}`;
  if (r.kind === 'hold' || r.kind === 'isf_late' || r.kind === 'doc_gap') return r.kind === 'doc_gap' ? `/documents#${id}` : r.kind === 'isf_late' ? `/documents#isf-${id}` : `/customs#${id}`;
  return `/free-time#${id}`;
}

/** BLs short on papers now, one list for Overview and Documents: gate failed and still fixable first (newest gate first),
 *  then BLs on the water that fail a paper now (soonest gate first). */
export function docsShort(v: View) {
  const rows = v.db.bills.map(b => ({ b, g: v.bills[b.id].gate }));
  const missed = rows.filter(r => r.g.atGate && r.g.atGate.status !== 'green' && r.g.fixableGaps.length).sort((a, b) => (a.g.gateDate > b.g.gateDate ? -1 : 1));
  const seen = new Set(missed.map(r => r.b.id));
  const water = rows.filter(r => !r.b.ata && r.g.now.status !== 'green' && !seen.has(r.b.id)).sort((a, b) => (a.g.gateDate < b.g.gateDate ? -1 : 1));
  return [...missed, ...water];
}

// ---------------------------------------------------------------- formatting (display only; the engine's own text is in its info fields)
/** $1,200 (dp 0) or $1,200.00; null -> — */
export const usd = (n: number | null | undefined, dp = 0) => (n == null ? '—' : (n < 0 ? '−$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp }));
/** $109k, $1.2M for tiles */
export const usdShort = (n: number | null | undefined) => {
  if (n == null) return '—'; const a = Math.abs(n), s = n < 0 ? '−$' : '$';
  return a >= 1e6 ? s + (a / 1e6).toFixed(1) + 'M' : a >= 1e4 ? s + Math.round(a / 1e3) + 'k' : s + Math.round(a).toLocaleString('en-US');
};
export const pct = (x: number | null | undefined, dp = 1) => (x == null ? '—' : (x * 100).toFixed(dp) + '%');
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** '29 Dec' (add the year with `year`) from 'YYYY-MM-DD' or a datetime */
export function fmtDate(s: string | null | undefined, year = false) {
  if (!s) return '—'; const d = new Date(s.slice(0, 10) + 'T00:00:00Z');
  return `${d.getUTCDate()} ${MON[d.getUTCMonth()]}${year ? ' ' + d.getUTCFullYear() : ''}`;
}
/** '26 Dec 09:00' */
export const fmtDateTime = (s: string | null | undefined) => (!s ? '—' : `${fmtDate(s)} ${s.length >= 16 ? s.slice(11, 16) : '00:00'}`);
export const hoursText = (h: number | null | undefined) => (h == null ? '—' : h < 48 ? `${Math.round(h)} h` : `${Math.round(h / 24)} d`);
export const signed = (n: number | null | undefined, unit = 'd') => (n == null ? '—' : `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}${unit ? ' ' + unit : ''}`);

// ---------------------------------------------------------------- tones (map chips, dots, pills)
export type Tone = 'good' | 'warn' | 'bad' | 'muted';
/** green/amber/red/null -> good/warn/bad/muted (health bands, gate status, slack bands, readiness status) */
export const tone = (band: string | null | undefined): Tone => (band === 'green' ? 'good' : band === 'amber' ? 'warn' : band === 'red' ? 'bad' : 'muted');
/** L1/L2/L3 escalation -> tone */
export const escTone = (e: string | null | undefined): Tone => (e === 'L3' ? 'bad' : e === 'L2' ? 'bad' : e === 'L1' ? 'warn' : 'muted');
export const tierTone = (t: number): Tone => (t <= 2 ? 'bad' : 'warn');
/** Map colour for a rollup: its health band; when health is null (under 8 deliveries) it stays muted, and `alert` says
 *  whether an open exception sits on it (draw a ring or a dot, not a health colour). */
export const rollupTone = (r: Rollup): { tone: Tone; alert: Tone | null } => ({ tone: tone(r.health.band), alert: r.worst ? tierTone(r.worst.tier) : null });

export type { Engine, Rollup, TodayRow };
