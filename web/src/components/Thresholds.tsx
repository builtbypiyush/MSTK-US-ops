'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
// Settings form: one number per threshold; labels come from the page (plain words, with the unit)
export default function Thresholds({ cfg, labels = {} }: { cfg: Record<string, number>; labels?: Record<string, string> }) {
  const r = useRouter(); const [v, setV] = useState(cfg); const [msg, setMsg] = useState('');
  return <div>
    <div className="fields">{Object.keys(cfg).map(k => <label key={k}>{labels[k] || k}<input type="number" step="any" value={v[k]} onChange={e => setV({ ...v, [k]: Number(e.target.value) })} /></label>)}</div>
    <div className="row" style={{ marginTop: 10 }}>
      <button className="btn pri" onClick={async () => { await fetch('/api/settings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ config: v }) }); setMsg('Saved'); r.refresh(); }}>Save thresholds</button>
      <button className="btn" onClick={async () => { await fetch('/api/settings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ reset: true }) }); setMsg('Back to defaults'); r.refresh(); }}>Defaults</button>
      {msg ? <span className="muted" role="status">{msg}</span> : null}
    </div>
  </div>;
}
