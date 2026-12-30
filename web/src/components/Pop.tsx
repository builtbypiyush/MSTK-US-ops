'use client';
// The ? popover. Phrasing content only (span + button), so it can sit inside a sentence, a heading or a row summary.
// A click on it never toggles the row it sits in. Closes on a click elsewhere or Escape.
import { useEffect, useRef, useState, type ReactNode } from 'react';

export default function Pop({ title, children, label = '?', aria }: { title?: ReactNode; children: ReactNode; label?: string; aria?: string }) {
  const [open, setOpen] = useState(false);
  const el = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { if (el.current && !el.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('click', off); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('click', off); document.removeEventListener('keydown', esc); };
  }, [open]);
  return <span ref={el} className={`kq ${open ? 'open' : ''}`}>
    <button type="button" aria-expanded={open} aria-label={aria ?? 'What this means'} onClick={e => { e.preventDefault(); setOpen(o => !o); }}>{label}</button>
    {open ? <span className="pop" role="note" onClick={e => { if (!(e.target as HTMLElement).closest('a')) e.preventDefault(); }}>{title ? <b>{title}</b> : null}<span className="kq-t">{children}</span></span> : null}
  </span>;
}
