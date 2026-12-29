import { mutate } from '@/lib/store';
import { joined } from '@/lib/alerts';
import { digest, sendOutbox } from '@/lib/outbox';
import { json, nowCentral } from '@/lib/api';
// US-shift handover digest to the Outbox (and Slack when SLACK_WEBHOOK_URL is set)
export async function POST() {
  let st = '';
  await mutate(async (s, db) => { const d = digest(joined(s, db)); const r = await sendOutbox(s, nowCentral(), { channel: 'slack', to: '#us-ops', ...d }); st = r.status; });
  return json({ message: st === 'sent' ? 'Handover digest posted' : 'Handover digest written to the Outbox (no Slack webhook set)' });
}
