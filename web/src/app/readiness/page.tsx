import Link from 'next/link';
import { PageHeader, Card, Chip } from '@/components/ui';
import { Item } from '@/components/Atlas';
import { ct, laneShort } from '@/components/Cockpit';
import { getDb } from '@/lib/store';
import { getEngine, fmtDate, tone } from '@/lib/selectors';
import type { ReadinessWin } from '@/lib/engine';

export const dynamic = 'force-dynamic';

const STATE: Record<string, string> = { active: 'live now', upcoming: 'starts soon', later: 'later', past: 'over' };
const SOURCE: Record<string, string> = {
  q4: 'FreightWaves tender rejection index, Dec 2026', hormuz: 'DP World H1 results via Seatrade', cny: 'date to confirm', hurricane: 'inference from Beryl 2024 and the Jan 2025 freeze',
};
const CHECK: Record<string, string> = {
  carrier_free_days: 'Carrier free days agreed in writing', hazmat_dray: 'Hazmat dray carrier signed at the port', threepl_classes: '3PL permitted for the lane’s hazmat classes',
  broker_tsca: 'Broker set up for TSCA certification', product_master: 'Product master complete: HTS, TSCA type, UN with class and PG', backup_truck: 'Backup hazmat truck carrier signed',
  standard_set: 'Lane transit standard set', doc_dry_run: 'Mock document pack run with the broker',
};
const rank = (s: string) => (s === 'red' ? 0 : s === 'amber' ? 1 : 2);
const worst = (w: ReadinessWin) => w.lanes.reduce((a, l) => (rank(l.status) < rank(a) ? l.status : a), 'green' as string);

export default async function Readiness() {
  const v = getEngine(await getDb()), R = v.readiness;
  const wins = [...R.windows].sort((a, b) => ['active', 'upcoming', 'later', 'past'].indexOf(a.state) - ['active', 'upcoming', 'later', 'past'].indexOf(b.state) || rank(worst(a)) - rank(worst(b)));
  const live = wins.filter(w => w.state === 'active');
  const red = live.flatMap(w => w.lanes.filter(l => l.status === 'red').map(l => ({ w, l })));
  const g = R.launch[0];
  const head = red.length
    ? `${red.length} lane${red.length > 1 ? 's are' : ' is'} red in live windows: ${red.map(({ w, l }) => `${laneShort(v, l.lane)} on ${w.id === 'q4' ? 'truck capacity' : w.name.split(' and ')[0]}`).join(' and ')}.`
    : `${live.length} windows are live and no lane is red in them.`;
  return <>
    <PageHeader eyebrow={`Readiness · data to ${fmtDate(v.asOf)}`} title={head}
      sub={`Event windows that change transit or truck capacity, checked lane by lane against open orders. ${g ? `New lanes go live only when the launch gate passes; ${g.lane} passes ${g.passing} of ${g.of}.` : ''}`} />

    <Card title="Event windows" sub={`${live.length} live, ${wins.length - live.length} ahead`}>
      {wins.map((w, i) => { const bad = w.lanes.filter(l => l.status !== 'green'), ok = w.lanes.length - bad.length, wt = worst(w);
        return <Item key={w.id} id={w.id} open={i === 0 || (w.state === 'active' && wt === 'red')} dot={w.state === 'later' ? 'none' : tone(wt)}
          title={w.name} sub={`${fmtDate(w.start, true)} to ${w.end ? fmtDate(w.end, true) : 'open'} · ${STATE[w.state]} · ${w.lanes.length} lane${w.lanes.length > 1 ? 's' : ''} in scope`}
          k={bad.length ? <span className={`tx-${tone(wt)}`}>{bad.length}</span> : <span className="tx-good">0</span>} ksub={bad.length ? [['red', bad.filter(l => l.status === 'red').length], ['amber', bad.filter(l => l.status === 'amber').length]].filter(([, n]) => n).map(([t, n]) => `${n} ${t}`).join(', ') : 'lanes flagged'}>
          <p className="why">{w.note} <span className="muted">({SOURCE[w.id] ?? 'see How it works'})</span></p>
          {bad.length ? <ul className="rd-lanes">{bad.map(l => <li key={l.lane}>
            <Chip tone={ct(tone(l.status))}>{l.status}</Chip>
            <div><b><span className="code">{l.lane}</span>{laneShort(v, l.lane)}</b>
              {l.why.length ? <div className="why" style={{ margin: '2px 0 0' }}>{l.why.join('. ')}.</div> : null}
              {l.red.length && !l.red.every(o => l.why.join(' ').includes(o)) ? <div className="rd-orders">Red orders: {l.red.map((o, j) => <span key={o}>{j ? ', ' : ''}<Link href={`/shipments/${o}`} prefetch={false}>{o}</Link></span>)}</div> : null}</div>
          </li>)}</ul> : null}
          <p className="read" style={{ fontSize: 13.5 }}>{ok ? `${bad.length ? `${ok} other` : `All ${ok}`} lane${ok > 1 ? 's' : ''} green${w.lanes.find(l => l.status === 'green')?.why[0] && w.id === 'hurricane' ? `: ${w.lanes.find(l => l.status === 'green')!.why[0].toLowerCase()}` : ''}.` : ''}</p>
        </Item>; })}
    </Card>

    {R.launch.map(L => <Card key={L.lane} id={L.lane} title={`New lane launch gate: ${L.name}`} sub={`${L.lane} · ${L.passing} of ${L.of} checks pass`}>
      <p className="why">{L.pass_ ? 'All checks pass. The lane can take its first booking.' : `${L.of - L.passing} check${L.of - L.passing > 1 ? 's' : ''} open, so no booking goes on this lane yet.`}</p>
      <ul className="gate rd-gate">{L.checks.map(c => <li key={c.check} className={c.ok ? 'ok' : 'no'}>{CHECK[c.check] ?? c.check.replace(/_/g, ' ')}{c.note ? <span className="tx-bad">: {c.note}</span> : null}</li>)}</ul>
      <p className="read muted" style={{ fontSize: 12.5 }}>Product master is checked from the data; the other seven are set by hand when the paperwork lands.</p>
    </Card>)}
    <p className="read muted">Demo data. Window dates and the Hormuz and tender figures are real-world inputs; lane statuses come from the demo shipments.</p>
  </>;
}
