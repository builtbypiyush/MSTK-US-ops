import { resetDemo, mutate } from '@/lib/store';
import { joined, syncFlags } from '@/lib/alerts';
import { json, nowCentral } from '@/lib/api';
// Moves every date so the data ends yesterday (US Central), rebuilds the mutable state from the seed, and records the
// flags that are live at reset without alerting (they are the demo's starting point, not news).
export async function POST() {
  await resetDemo(nowCentral().slice(0, 10));
  await mutate(async (s, db) => { await syncFlags(s, joined(s, db), nowCentral(), false); });
  return json({ message: 'Demo reset: dates moved so the data ends yesterday' });
}
