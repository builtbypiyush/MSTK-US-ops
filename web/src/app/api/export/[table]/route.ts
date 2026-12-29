import { getDb } from '@/lib/store';
import { getEngine } from '@/lib/selectors';
// CSV of any seed or state table (orders, bills, containers, invoices, issues, outbox...), plus engine views:
// queue (Today), orders-slack (M5 per order), clocks (M2 per container), audit (M8 per invoice).
export async function GET(_: Request, { params }: { params: Promise<{ table: string }> }) {
  const { table } = await params; const db = await getDb();
  const views: Record<string, () => Record<string, unknown>[]> = {
    queue: () => getEngine(db).today.queue.map(r => ({ rank: r.rank, tier: r.tier, kind: r.kind, subject: r.subject, title: r.title, stake: r.stake, stakeKind: r.stakeKind,
      ageHours: r.ageHours, slaHours: r.slaHours, pastSla: r.pastSla, escalation: r.escalation, also: r.also.join(' '), why: r.why.join(' | ') })),
    'orders-slack': () => Object.values(getEngine(db).orders).map(o => ({ id: o.id, lane: o.lane, customer: o.customer, status: o.status, promise: o.promise, predicted: o.predicted,
      delivered: o.delivered, slack: o.slack, band: o.band, causeLeg: o.causeLeg, causeCode: o.causeCode, fault: o.fault, value: o.value })),
    clocks: () => Object.values(getEngine(db).containers).map(({ clocks: k }) => ({ container: k.container, atPort: k.atPort, terminalLfd: k.terminal?.lfd, carrierLfd: k.carrier?.lfd,
      carrierCharged: k.carrier?.charged, detentionLfd: k.detention?.lfd, total: k.total, burnPerDay: k.burnPerDay })),
    audit: () => Object.values(getEngine(db).invoices).map(a => ({ id: a.id, vendor: a.vendor, lane: a.lane, quote: a.quote, invoiced: a.invoiced, variance: a.variance,
      unapprovedUsd: a.unapprovedUsd, unapproved: a.unapproved.map(u => u.code).join(' '), review: a.review, dispute: a.dispute, status: a.status })),
  };
  const rows = views[table] ? views[table]() : Array.isArray(db[table]) && table !== 'meta' ? (db[table] as Record<string, unknown>[]) : null;
  if (!rows) return new Response(`Unknown table. Try: ${[...Object.keys(views), ...Object.keys(db).filter(k => Array.isArray(db[k]))].join(', ')}`, { status: 404 });
  const cols = [...new Set(rows.flatMap(r => Object.keys(r)))];
  const cell = (v: unknown) => { const s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return new Response([cols.join(','), ...rows.map(r => cols.map(c => cell(r[c])).join(','))].join('\n'),
    { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${table}.csv"` } });
}
