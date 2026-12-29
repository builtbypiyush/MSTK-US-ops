import './globals.css';
import 'leaflet/dist/leaflet.css';
import type { Metadata } from 'next';
import Nav from '@/components/Nav';
import { getDb } from '@/lib/store';
import { fmtDate } from '@/lib/util';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Mstack US shipment ops', description: 'Operating cockpit for the US shift of a specialty-chemicals importer: lanes, containers, free time, documents, customs, trucks, freight audit and root causes. Demo data.' };

// Module screens first, then the screens that close the loop (after the divider)
const ITEMS: [string, string, (number | string)?][] = [
  ['/lanes', 'Lanes'], ['/shipments', 'Shipments'], ['/today', 'Today'], ['/free-time', 'Free time'], ['/documents', 'Documents'], ['/customs', 'Customs'],
  ['/trucks', 'Trucks'], ['/freight-audit', 'Freight audit'], ['/rca', 'RCA'],
  ['/patterns', 'Patterns'], ['/issues', 'Issues'], ['/outbox', 'Outbox'], ['/readiness', 'Readiness'], ['/how-it-works', 'How it works'],
];

export default async function Root({ children }: { children: React.ReactNode }) {
  const db = await getDb();
  return <html lang="en"><body>
    <header className="top">
      <a className="brand" href="/lanes">Mstack US <span>shipment ops</span></a>
      <Nav items={ITEMS} gapAt={9} />
      <a className="gear" href="/settings" aria-label="Settings">Settings</a>
    </header>
    <main className="main">{children}</main>
    <footer className="foot byline"><span>Built by <b>Piyush Verma</b></span>
      <a className="fbtn" href="https://github.com/builtbypiyush/MSTK-US-ops" target="_blank" rel="noopener">Code on GitHub</a>
      <a className="fbtn" href="https://piyusshvermaa.notion.site/Piyush-Verma-3babd0d918c680c6973ffff9e4f9c1f3?pvs=32" target="_blank" rel="noopener">My portfolio</a></footer>
    {db.meta.isDemo !== false ? <footer className="foot demo">Demo data up to {fmtDate(db.meta.seed_as_of)}. Ports and cities are real; every company, person, carrier, shipment and number here is made up. Not Mstack data, not affiliated.</footer> : null}
  </body></html>;
}
