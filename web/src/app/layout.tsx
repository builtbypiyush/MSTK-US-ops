import './globals.css';
import 'leaflet/dist/leaflet.css';
import type { Metadata } from 'next';
import Nav, { type NavGroup } from '@/components/Nav';
import { getDb } from '@/lib/store';
import { fmtDate } from '@/lib/util';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Mstack US shipment ops', description: 'One desk for every US shipment, port to plant: lanes, containers, free time, documents, customs, trucks, freight audit and root causes. Demo data.' };

// Overview | Today | Flow | Clocks | Money | More
const GROUPS: NavGroup[] = [
  { label: 'Overview', items: [{ href: '/', label: 'Overview', icon: 'overview' }] },
  { label: 'Today', items: [{ href: '/today', label: 'Today', icon: 'today', hint: 'What to do first' }] },
  { label: 'Flow', items: [
    { href: '/lanes', label: 'Lanes', icon: 'lanes', hint: 'Every lane on the map' },
    { href: '/shipments', label: 'Shipments', icon: 'shipments', hint: 'Every box, step by step' },
  ] },
  { label: 'Clocks', items: [
    { href: '/free-time', label: 'Free time', icon: 'free-time', hint: 'Port and carrier days left' },
    { href: '/documents', label: 'Documents', icon: 'documents', hint: 'Papers clean before arrival' },
    { href: '/customs', label: 'Customs', icon: 'customs', hint: 'Holds and exams' },
    { href: '/trucks', label: 'Trucks', icon: 'trucks', hint: 'Tenders, pickups, PODs' },
  ] },
  { label: 'Money', items: [
    { href: '/freight-audit', label: 'Freight audit', icon: 'freight-audit', hint: 'Invoices against quote' },
    { href: '/rca', label: 'Why late', icon: 'rca', hint: 'The leg and the fault behind each late order' },
  ] },
  { label: 'More', items: [
    { href: '/patterns', label: 'Patterns', icon: 'patterns' }, { href: '/issues', label: 'Issues', icon: 'issues' },
    { href: '/outbox', label: 'Outbox', icon: 'outbox' }, { href: '/readiness', label: 'Readiness', icon: 'readiness' },
    { href: '/how-it-works', label: 'How it works', icon: 'how-it-works' }, { href: '/settings', label: 'Settings', icon: 'settings' },
  ] },
];

export default async function Root({ children }: { children: React.ReactNode }) {
  const db = await getDb();
  return <html lang="en"><body>
    <header className="top">
      <a className="brand" href="/">Mstack US <span>shipment ops</span></a>
      <Nav groups={GROUPS} />
    </header>
    <main className="main">{children}</main>
    <footer className="foot byline"><span>Built by <b>Piyush Verma</b></span>
      <a className="fbtn" href="https://github.com/builtbypiyush/MSTK-US-ops" target="_blank" rel="noopener">Code on GitHub</a>
      <a className="fbtn" href="https://piyusshvermaa.notion.site/Piyush-Verma-3babd0d918c680c6973ffff9e4f9c1f3?pvs=32" target="_blank" rel="noopener">My portfolio</a></footer>
    {db.meta.isDemo !== false ? <footer className="foot demo">Demo data up to {fmtDate(db.meta.seed_as_of)}. Ports and cities are real; every company, person, carrier, shipment and number here is made up. Not Mstack data, not affiliated.</footer> : null}
  </body></html>;
}
