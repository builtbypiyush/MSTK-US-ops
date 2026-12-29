import { mutate } from '@/lib/store';
import { joined } from '@/lib/alerts';
import { issueUpdate, sendOutbox } from '@/lib/outbox';
import type { Activity, Issue } from '@/lib/engine/types';
import { json, nowCentral } from '@/lib/api';
// { action: 'resolve', note } closes the issue and tells the owner; { action: 'note', note } adds a line; { action: 'reopen' }.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const b = await req.json().catch(() => ({})) as { action?: string; note?: string };
  const note = String(b.note || '').trim().slice(0, 300);
  if (!['resolve', 'note', 'reopen'].includes(String(b.action))) return json({ error: 'action must be resolve, note or reopen' }, 400);
  if (b.action === 'note' && !note) return json({ error: 'Write the note first' }, 400);
  let found = false, msg = 'Saved';
  await mutate(async (s, db) => {
    const issues = (s.issues || []) as Issue[], act = ((s.activity ||= []) as Activity[]);
    const i = issues.find(x => x.id === id); if (!i) return; found = true; const at = nowCentral();
    if (b.action === 'resolve') {
      i.status = 'resolved'; i.resolvedAt = at; i.note = note || 'Resolved';
      act.unshift({ at, kind: 'issue', text: `${id} resolved: ${i.note}`, ref: id });
      const u = issueUpdate(joined(s, db), id); if (u) { const r = await sendOutbox(s, at, { ...u, ref: id }); msg = r.status === 'sent' ? 'Resolved; owner told' : 'Resolved; update written to the Outbox'; }
    } else if (b.action === 'note') {
      (i.notes ||= []).push({ at, text: note }); act.unshift({ at, kind: 'issue', text: `${id}: ${note}`, ref: id }); msg = 'Note added';
    } else { i.status = 'open'; i.resolvedAt = undefined; act.unshift({ at, kind: 'issue', text: `${id} reopened`, ref: id }); msg = 'Reopened'; }
  });
  return found ? json({ message: msg }) : json({ error: 'No such issue' }, 404);
}
