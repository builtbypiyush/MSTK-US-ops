import { getDb, mutate } from '@/lib/store';
import { joined } from '@/lib/alerts';
import { flagBrief, sendOutbox } from '@/lib/outbox';
import { json, nowCentral } from '@/lib/api';
// GET (or POST { action: 'draft' }) returns the brief for a live flag without sending; POST { action: 'send' } sends it (Outbox when no key).
export async function GET(_: Request, { params }: { params: Promise<{ key: string }> }) {
  const key = decodeURIComponent((await params).key);
  const b = flagBrief(await getDb(), key);
  return b ? json({ brief: b }) : json({ error: 'Flag not live' }, 404);
}
export async function POST(req: Request, ctx: { params: Promise<{ key: string }> }) {
  const key = decodeURIComponent((await ctx.params).key); const body = await req.json().catch(() => ({})) as { action?: string; body?: string; to?: string };
  if ((body.action || 'send') === 'draft') return GET(req, ctx);
  let st = '';
  await mutate(async (s, db) => {
    const b = flagBrief(joined(s, db), key); if (!b) return;
    const r = await sendOutbox(s, nowCentral(), { ...b, to: body.to?.trim() || b.to, body: body.body?.trim() || b.body, ref: key }); st = r.status;
  });
  return st ? json({ message: st === 'sent' ? 'Brief sent' : 'Brief written to the Outbox (channel not configured)' }) : json({ error: 'Flag not live' }, 404);
}
