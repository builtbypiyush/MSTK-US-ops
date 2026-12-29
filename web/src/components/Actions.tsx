'use client';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';

// Every write goes through an API route (client POST); the page re-reads after with router.refresh().
export function PostButton({ url, body, children, primary, confirm: ask, done }: { url: string; body?: unknown; children: ReactNode; primary?: boolean; confirm?: string; done?: string }) {
  const r = useRouter(); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');
  return <span className="row">
    <button className={`btn ${primary ? 'pri' : ''}`} disabled={busy} onClick={async () => {
      if (ask && !window.confirm(ask)) return;
      setBusy(true); setMsg('');
      try { const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
        const j = await res.json().catch(() => ({})); setMsg(res.ok ? (j.message || done || 'Done') : (j.error || 'Failed')); r.refresh(); }
      finally { setBusy(false); }
    }}>{busy ? 'Working…' : children}</button>
    {msg ? <span className="muted" role="status" style={{ fontSize: 13 }}>{msg}</span> : null}
  </span>;
}

// A button that asks for a short note first (resolve an issue, override a gate, log a call)
export function NoteAction({ url, label, placeholder, confirmLabel, body }: { url: string; label: string; placeholder: string; confirmLabel?: string; body?: Record<string, unknown> }) {
  const r = useRouter(); const [note, setNote] = useState(''); const [open, setOpen] = useState(false); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');
  if (!open) return <span className="row"><button className="btn" onClick={() => setOpen(true)}>{label}</button>{msg ? <span className="muted" role="status" style={{ fontSize: 13 }}>{msg}</span> : null}</span>;
  return <span className="row">
    <input type="text" placeholder={placeholder} value={note} onChange={e => setNote(e.target.value)} aria-label={placeholder} />
    <button className="btn pri" disabled={busy || !note.trim()} onClick={async () => { setBusy(true);
      const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...body, note }) });
      const j = await res.json().catch(() => ({})); setMsg(res.ok ? (j.message || 'Done') : (j.error || 'Failed'));
      setBusy(false); setOpen(false); setNote(''); r.refresh(); }}>{confirmLabel || label}</button>
    <button className="btn" onClick={() => setOpen(false)}>Cancel</button>
  </span>;
}
