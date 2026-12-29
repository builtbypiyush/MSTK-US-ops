import { mutate } from '@/lib/store';
import { joined, syncFlags } from '@/lib/alerts';
import { flatten, getPath, DEFAULT_CONFIG, settablePath } from '@/lib/config';
import { json, nowCentral } from '@/lib/api';
// { config: { 'carrierDem.dry.freeDays': 7 } } (dotted paths, or the same as nested objects) merges threshold overrides;
// { reset: true } drops them all; { reset: ['path', ...] } drops those. Unknown paths and non-numbers are refused.
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({})) as { config?: Record<string, unknown>; reset?: boolean | string[] };
  if (!b.reset && (!b.config || typeof b.config !== 'object')) return json({ error: 'Send config or reset' }, 400);
  const clean: Record<string, number | boolean> = {}, bad: string[] = [];
  for (const [k, v] of Object.entries(flatten(b.config || {}))) {
    const d = getPath(DEFAULT_CONFIG, k);
    if (!settablePath(k)) { bad.push(k); continue; }
    if (typeof d === 'boolean') { if (typeof v === 'boolean') clean[k] = v; else bad.push(k); continue; }
    const n = Number(v); if (v === '' || v == null || !Number.isFinite(n) || n < 0) { bad.push(k); continue; }
    clean[k] = n;
  }
  if (bad.length) return json({ error: `Not a threshold, or not a valid value: ${bad.join(', ')}` }, 400);
  await mutate(async (s, db) => {
    const cur = (s.settings || {}) as Record<string, unknown>;
    let over = flatten((cur.config as Record<string, unknown>) || {});
    if (b.reset === true) over = {};
    else if (Array.isArray(b.reset)) for (const k of b.reset) delete over[k];
    Object.assign(over, clean);
    s.settings = { ...cur, config: over };
    const at = nowCentral();
    ((s.activity ||= []) as unknown[]).unshift({ at, kind: 'settings', text: b.reset === true ? 'Thresholds reset to defaults'
      : `Thresholds changed: ${Object.entries(clean).map(([k, v]) => `${k} = ${v}`).join(', ') || (Array.isArray(b.reset) ? 'reset ' + b.reset.join(', ') : 'none')}` });
    await syncFlags(s, joined(s, db), at);
  });
  return json({ message: b.reset === true ? 'Back to defaults' : 'Saved' });
}
