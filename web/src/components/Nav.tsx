'use client';
// Grouped nav: Overview | Today | Flow | Clocks | Money | More. Desktop: each group opens a small menu. Phone: one compact menu.
// Also closes any open ? or (i) popover when the reader clicks elsewhere.
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Menu, X } from 'lucide-react';
import { Ico, type IconName } from './Icons';

export type NavItem = { href: string; label: string; icon: IconName; hint?: string };
export type NavGroup = { label: string; items: NavItem[] };

export default function Nav({ groups }: { groups: NavGroup[] }) {
  const p = usePathname();
  const cur = (h: string) => (h === '/' ? p === '/' : p === h || p.startsWith(h + '/'));
  const [open, setOpen] = useState<string | null>(null);
  const root = useRef<HTMLElement>(null);
  useEffect(() => { setOpen(null); }, [p]);
  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      const t = e.target as Node;
      if (root.current && !root.current.contains(t)) setOpen(null);
      document.querySelectorAll('details.ex[open]').forEach(d => { if (!d.contains(t)) d.removeAttribute('open'); });
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(null); document.querySelectorAll('details.ex[open]').forEach(d => d.removeAttribute('open')); } };
    document.addEventListener('click', onDoc); document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('click', onDoc); document.removeEventListener('keydown', onKey); };
  }, []);
  const item = (i: NavItem) => <Link key={i.href} href={i.href} prefetch={false} aria-current={cur(i.href) ? 'page' : undefined} className="nv-i">
    <Ico name={i.icon} /><span><b>{i.label}</b>{i.hint ? <small>{i.hint}</small> : null}</span></Link>;
  return <nav ref={root} aria-label="Sections" className="nv">
    <div className="nv-d">{groups.map(g => {
      const on = g.items.some(i => cur(i.href));
      if (g.items.length === 1) { const i = g.items[0]; return <Link key={g.label} href={i.href} prefetch={false} className={`nv-g ${on ? 'on' : ''}`} aria-current={on ? 'page' : undefined}>{g.label}</Link>; }
      return <div key={g.label} className="nv-w">
        <button type="button" className={`nv-g ${on ? 'on' : ''}`} aria-expanded={open === g.label} onClick={() => setOpen(open === g.label ? null : g.label)}>
          {g.label}{on ? <span className="nv-cur">{g.items.find(i => cur(i.href))!.label}</span> : null}<ChevronDown size={14} aria-hidden="true" /></button>
        {open === g.label ? <div className="nv-menu" role="menu">{g.items.map(item)}</div> : null}
      </div>;
    })}</div>
    <div className="nv-m">
      <button type="button" className="nv-g on" aria-expanded={open === '_m'} onClick={() => setOpen(open === '_m' ? null : '_m')}>
        {open === '_m' ? <X size={16} aria-hidden="true" /> : <Menu size={16} aria-hidden="true" />}
        <span>{groups.flatMap(g => g.items).find(i => cur(i.href))?.label ?? 'Menu'}</span></button>
      {open === '_m' ? <div className="nv-menu nv-sheet">{groups.map(g => <div key={g.label} className="nv-sg"><div className="nv-sl">{g.label}</div>{g.items.map(item)}</div>)}</div> : null}
    </div>
  </nav>;
}
