import Link from 'next/link';
import { Chip } from '@/components/ui';
import { Page, Section, HowItWorks, Line, Help, Term } from '@/components/Kit';
import { ct, laneShort } from '@/components/Cockpit';
import { termify } from '@/components/Closers';
import { getDb } from '@/lib/store';
import { getEngine, fmtDate, pct, tone } from '@/lib/selectors';
import type { ReadinessWin } from '@/lib/engine';

export const dynamic = 'force-dynamic';

const STATE: Record<string, string> = { active: 'live now', upcoming: 'starts soon', later: 'later', past: 'over' };
const SOURCE: Record<string, string> = {
  q4: 'FreightWaves tender rejection index, Dec 2026.', hormuz: 'DP World H1 results via Seatrade.', cny: 'Date to confirm.', hurricane: 'Inference from Beryl 2024 and the Jan 2025 freeze.',
};
const CHECK: Record<string, string> = {
  carrier_free_days: 'Carrier free days agreed in writing', hazmat_dray: 'Hazmat dray carrier signed at the port', threepl_classes: '3PL permitted for the lane’s hazmat classes',
  broker_tsca: 'Broker set up for TSCA certification', product_master: 'Product master complete: HTS code, TSCA type, UN number with hazard class and packing group', backup_truck: 'Backup hazmat truck carrier signed',
  standard_set: 'Lane transit standard set', doc_dry_run: 'Mock document pack run with the broker',
};
const rank = (s: string) => (s === 'red' ? 0 : s === 'amber' ? 1 : 2);
const worst = (w: ReadinessWin) => w.lanes.reduce((a, l) => (rank(l.status) < rank(a) ? l.status : a), 'green' as string);

export default async function Readiness() {
  const v = getEngine(await getDb()), R = v.readiness;
  const wins = [...R.windows].sort((a, b) => ['active', 'upcoming', 'later', 'past'].indexOf(a.state) - ['active', 'upcoming', 'later', 'past'].indexOf(b.state) || rank(worst(a)) - rank(worst(b)));
  const live = wins.filter(w => w.state === 'active');
  const red = live.flatMap(w => w.lanes.filter(l => l.status === 'red').map(l => ({ w, l })));
  const amber = live.flatMap(w => w.lanes.filter(l => l.status === 'amber'));
  const g = R.launch[0];
  // the engine says 'First-tender acceptance 53.8%'; say the window and the set, so it reads next to a carrier flag's '5 of 11'
  const tenderWhy = (lane: string, w: string) => { if (!/^First-tender acceptance /.test(w)) return w.replace(/rejected (\d+) of (\d+) (?:bulk )?tenders, [^,]+, (\d+ \w{3} to \d+ \w{3})$/, 'rejected $1 of the $2 tenders it got, $3'); const t = v.lanes[lane].tenders;
    return `First carrier accepted ${t.firstAccepted} of ${t.firstTenders} loads, every carrier, ${v.C.windowDays} days (${pct(t.firstAcceptance)})`; };
  const title = red.length ? `${red.length} ${red.length === 1 ? 'lane' : 'lanes'} red in ${live.length} live event ${live.length === 1 ? 'window' : 'windows'}.`
    : `${live.length} live ${live.length === 1 ? 'window' : 'windows'}, no lane red.`;

  return <Page className="rw2b" icon="readiness" eyebrow="Readiness" meta={`data to ${fmtDate(v.asOf)}`} title={title}
    sub="Events that change transit or truck capacity, checked lane by lane."
    nums={[
      { label: 'Live windows', value: live.length, sub: `${wins.length - live.length} ahead` },
      { label: 'Red lanes', value: red.length, tone: red.length ? 'bad' : 'good', sub: red.map(({ l }) => laneShort(v, l.lane)).join('; ') || 'none' },
      { label: 'Amber lanes', value: amber.length, tone: amber.length ? 'warn' : 'good', sub: 'in live windows' },
      ...(g ? [{ label: <Term k="Launch gate">Launch gate</Term>, value: `${g.passing} of ${g.of}`, tone: g.pass_ ? 'good' as const : 'warn' as const, sub: `${laneShort(v, g.lane)}, not bookable yet` }] : []),
    ]}>
    <Section open title="Event windows" icon="readiness" count={wins.length} hint="live first, worst first">
      {wins.map((w, i) => { const bad = w.lanes.filter(l => l.status !== 'green'), ok = w.lanes.length - bad.length, wt = worst(w);
        const nr = bad.filter(l => l.status === 'red').length, na = bad.length - nr;
        return <Line key={w.id} id={w.id} open={i === 0} tone={w.state === 'later' ? 'none' : tone(wt)} code={STATE[w.state]}
          title={`${w.name}: ${bad.length ? [nr ? `${nr} red` : '', na ? `${na} amber` : ''].filter(Boolean).join(', ') : 'all green'}`}
          k={`${w.lanes.length}`} ksub={w.lanes.length === 1 ? 'lane' : 'lanes'}>
          <p className="muted">{fmtDate(w.start, true)} to {w.end ? fmtDate(w.end, true) : 'open'}</p>
          <div className="kt-p">{termify(w.note)} <Help title="Source">{SOURCE[w.id] ?? 'See How it works.'}</Help></div>
          {bad.length ? <ul className="rd-lanes">{bad.map(l => <li key={l.lane}>
            <Chip tone={ct(tone(l.status))}>{l.status}</Chip>
            <div><b>{laneShort(v, l.lane)}</b>
              {l.why.length ? <div className="muted">{termify(l.why.map(w => tenderWhy(l.lane, w)).join('. ') + '.')}</div> : null}
              {l.red.length && !l.red.every(o => l.why.join(' ').includes(o)) ? <div className="rd-orders">Red orders: {l.red.map((o, j) => <span key={o}>{j ? ', ' : ''}<Link href={`/shipments/${o}`} prefetch={false}>{o}</Link></span>)}</div> : null}</div>
          </li>)}</ul> : null}
          {ok ? <p className="muted">{bad.length ? `${ok} other` : `All ${ok}`} {ok > 1 ? 'lanes' : 'lane'} green{w.lanes.find(l => l.status === 'green')?.why[0] && w.id === 'hurricane' ? `: ${w.lanes.find(l => l.status === 'green')!.why[0].toLowerCase()}` : ''}.</p> : null}
        </Line>; })}
    </Section>

    {R.launch.map(L => <Section key={L.lane} id={L.lane} title={`New lane: ${L.name}`} count={`${L.passing} of ${L.of}`} hint={L.pass_ ? 'can take its first booking' : 'no booking yet'}>
      <p className="act">{L.pass_ ? 'All checks pass. The lane can take its first booking.' : `${L.of - L.passing} ${L.of - L.passing > 1 ? 'checks' : 'check'} open, so no booking goes on this lane yet.`}</p>
      <ul className="gate rd-gate">{L.checks.map(c => <li key={c.check} className={c.ok ? 'ok' : 'no'}>{termify(CHECK[c.check] ?? c.check.replace(/_/g, ' '))}{c.note ? <span className="tx-bad">: {termify(c.note)}</span> : null}</li>)}</ul>
    </Section>)}

    <HowItWorks>
      <p><b>Q4 trucks.</b> Red when a carrier-on-lane flag is open on the lane; amber when <Term k="First tender">first carrier accepted</Term> is below the bad line, counted over 28 days on every carrier.</p>
      <p><b>Hormuz.</b> Red when an open order on the lane is short of its promise; amber otherwise, as the lane runs on the wide Hormuz transit standard.</p>
      <p><b>Seasonal windows.</b> Amber when a booking sails inside the window or the window is live; green while it is far off.</p>
      <p><b>Launch gate.</b> Product master is checked from the data; the other {g ? g.of - 1 : 7} are set by hand when the paperwork lands.</p>
      <p><b>Sources.</b> Window dates and the Hormuz and tender figures are real-world inputs; lane statuses come from the demo shipments.</p>
    </HowItWorks>
  </Page>;
}
