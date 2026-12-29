'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

type Item = [href: string, label: string, count?: number | string];
// gapAt: index of the first item after the divider (the module screens end, the loop-closing screens begin)
export default function Nav({ items, gapAt }: { items: Item[]; gapAt?: number }) {
  const p = usePathname();
  const cur = (h: string) => p === h || p.startsWith(h + '/');
  return <nav aria-label="Sections">{items.map(([h, l, c], i) => <Link key={h} href={h} prefetch={false} className={i === gapAt ? 'gap' : undefined} aria-current={cur(h) ? 'page' : undefined}>{l}{c != null && c !== 0 ? <span className="cnt">{c}</span> : null}</Link>)}</nav>;
}
