// Flag state machine, run after writes (never while a page renders): a key that newly qualifies becomes `new` and alerts once;
// one that stops qualifying is `cleared` (record kept); one that qualifies again goes back to `new`.
import type { FlagRecord } from './engine/types';
import { sendOutbox, type OutboxState } from './outbox';
import { getEngine } from './selectors';
import type { Db } from './store';

export async function syncFlags(state: OutboxState & { flags?: unknown }, db: Db, at: string, alert = true) {
  const v = getEngine(db), live = new Set(v.flags.map(f => f.key));
  const recs = (state.flags ||= []) as FlagRecord[];
  for (const f of recs) if (!live.has(f.key) && f.status !== 'cleared') { f.status = 'cleared'; f.lastAt = at; }
  for (const f of v.flags) {
    const rec = recs.find(r => r.key === f.key);
    if (!rec) recs.push({ key: f.key, status: 'new', firstAt: at, lastAt: at, alerted: false });
    else if (rec.status === 'cleared') { rec.status = 'new'; rec.lastAt = at; rec.alerted = false; }
  }
  if (!alert) { for (const r of recs) r.alerted = true; return; }
  for (const r of recs) if (r.status === 'new' && !r.alerted) {
    const f = v.flags.find(x => x.key === r.key); if (!f) continue;
    await sendOutbox(state, at, { channel: 'slack', to: '#us-ops', subject: `New pattern: ${f.title}`, body: `${f.why.join('\n')}\nOpen: /patterns#${encodeURIComponent(f.key)}`, ref: f.key });
    r.alerted = true;
  }
}
/** The joined view a mutate() callback writes to: big tables from db, state tables from s. Use it for getEngine inside writes. */
export const joined = (s: object, db: Db) => ({ ...db, ...s }) as Db;
