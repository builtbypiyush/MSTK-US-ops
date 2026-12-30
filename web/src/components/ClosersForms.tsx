'use client';
// pages-C client pieces: the brief editor (Patterns) and the settings groups (Settings). Writes go through the API, then router.refresh().
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';

async function post(url: string, body: unknown) {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = await res.json().catch(() => ({})) as { message?: string; error?: string };
  return res.ok ? j.message || 'Done' : j.error || 'Failed';
}

/** The flag brief: edit the recipient and the text, then send (Outbox when no channel key is set). */
export function BriefSend({ flagKey, to, body, channel }: { flagKey: string; to: string; body: string; channel: string }) {
  const r = useRouter(); const [t, setT] = useState(to); const [b, setB] = useState(body); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');
  return <div className="pc-brief">
    <label className="pc-lab">{`To, by ${channel}`}<input type="text" value={t} onChange={e => setT(e.target.value)} /></label>
    <label className="pc-lab">Message<textarea value={b} onChange={e => setB(e.target.value)} rows={Math.min(22, b.split('\n').length + 2)} /></label>
    <div className="row" style={{ marginTop: 10 }}>
      <button className="btn pri" disabled={busy} onClick={async () => { setBusy(true); setMsg(await post(`/api/flags/${encodeURIComponent(flagKey)}`, { action: 'send', to: t, body: b })); setBusy(false); r.refresh(); }}>{busy ? 'Sending…' : 'Send brief'}</button>
      {b !== body || t !== to ? <button className="btn" onClick={() => { setB(body); setT(to); }}>Back to the draft</button> : null}
      {msg ? <span className="muted" role="status" style={{ fontSize: 13 }}>{msg}</span> : null}
    </div>
  </div>;
}

export type Field = { path: string; label: ReactNode; value: number; def: number; tag?: string; step?: number };
/** One group of thresholds. Posts only the numbers that changed; "Defaults" drops this group's overrides only. */
export function SettingsGroup({ fields, overridden }: { fields: Field[]; overridden: string[] }) {
  const r = useRouter(); const init = Object.fromEntries(fields.map(f => [f.path, String(f.value)]));
  const [v, setV] = useState<Record<string, string>>(init); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const changed = fields.filter(f => v[f.path] !== init[f.path]);
  const mine = overridden.filter(p => fields.some(f => f.path === p));
  return <div className="pc-set">
    <div className="fields">{fields.map(f => <label key={f.path} className={v[f.path] !== init[f.path] ? 'pc-dirty' : undefined}><span>{f.label}</span>
      <input type="number" step={f.step ?? 'any'} min={0} value={v[f.path]} onChange={e => setV({ ...v, [f.path]: e.target.value })} />
      <span className="pc-def">{Number(v[f.path]) === f.def ? 'default' : `default ${f.def}`}{f.tag ? ` · ${f.tag}` : ''}</span></label>)}</div>
    <Buttons busy={busy} msg={msg} dirty={changed.length > 0} canReset={mine.length > 0}
      save={async () => { setBusy(true); setMsg(await post('/api/settings', { config: Object.fromEntries(changed.map(f => [f.path, Number(v[f.path])])) })); setBusy(false); r.refresh(); }}
      reset={async () => { setBusy(true); setMsg(await post('/api/settings', { reset: mine })); setBusy(false); r.refresh(); }} />
  </div>;
}

/** Free days per ocean carrier: a table, carriers down, demurrage and detention across. Empty cell = the tariff default. */
export function CarrierDays({ carriers, defs, current }: { carriers: { id: string; name: string }[]; defs: Record<string, number>; current: Record<string, number | null> }) {
  const r = useRouter(); const cols = [['dem.dry', 'Demurrage, dry'], ['dem.tank', 'Demurrage, tank'], ['det.dry', 'Detention, dry'], ['det.tank', 'Detention, tank']] as const;
  const p = (c: string, k: string) => `carrierOverrides.${c}.${k}`;
  const init = Object.fromEntries(carriers.flatMap(c => cols.map(([k]) => [p(c.id, k), current[p(c.id, k)] == null ? '' : String(current[p(c.id, k)])])));
  const [v, setV] = useState<Record<string, string>>(init); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const changed = Object.keys(v).filter(k => v[k] !== init[k]);
  const set = Object.keys(init).filter(k => init[k] !== '');
  return <div>
    <div className="tw"><table className="pc-car"><thead><tr><th>Ocean carrier</th>{cols.map(([k, l]) => <th key={k} className="n">{l}<br /><span className="pc-def">tariff {defs[k]}d</span></th>)}</tr></thead>
      <tbody>{carriers.map(c => <tr key={c.id}><td>{c.name}<div className="muted" style={{ fontSize: 12 }}>{c.id}</div></td>
        {cols.map(([k, l]) => <td key={k} className="n"><input type="number" min={0} step={1} aria-label={`${c.name} ${l} free days`} placeholder={String(defs[k])}
          value={v[p(c.id, k)]} onChange={e => setV({ ...v, [p(c.id, k)]: e.target.value })} className={v[p(c.id, k)] !== init[p(c.id, k)] ? 'pc-dirty' : undefined} /></td>)}</tr>)}</tbody></table></div>
    <Buttons busy={busy} msg={msg} dirty={changed.length > 0} canReset={set.length > 0}
      save={async () => {
        setBusy(true);
        const put = changed.filter(k => v[k] !== ''), drop = changed.filter(k => v[k] === '');
        let m = '';
        if (drop.length) m = await post('/api/settings', { reset: drop });
        if (put.length) m = await post('/api/settings', { config: Object.fromEntries(put.map(k => [k, Number(v[k])])) });
        setMsg(m); setBusy(false); r.refresh();
      }}
      reset={async () => { setBusy(true); setMsg(await post('/api/settings', { reset: set })); setBusy(false); r.refresh(); }} />
  </div>;
}

function Buttons({ busy, msg, dirty, canReset, save, reset }: { busy: boolean; msg: string; dirty: boolean; canReset: boolean; save: () => void; reset: () => void }) {
  return <div className="row" style={{ marginTop: 10 }}>
    <button className="btn pri" disabled={busy || !dirty} onClick={save}>{busy ? 'Saving…' : 'Save'}</button>
    <button className="btn" disabled={busy || !canReset} onClick={reset}>Defaults</button>
    {msg ? <span className="muted" role="status" style={{ fontSize: 13 }}>{msg}</span> : null}
  </div>;
}
