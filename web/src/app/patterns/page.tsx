import Link from 'next/link';
import { getDb } from '@/lib/store';
import { getEngine, usd, fmtDate, signed, tone } from '@/lib/selectors';
import { Card, PageHeader, Chip } from '@/components/ui';
import { Item } from '@/components/Atlas';
import { Info, ShipLink, causeText, seg, watching, whoOf, shortDate } from '@/components/Closers';
import type { Flag } from '@/lib/engine';

export const dynamic = 'force-dynamic';

const stakeText = (f: Flag) => (f.stakeKind === 'at_risk' ? 'at risk' : f.stakeKind === 'lost' ? 'lost' : '');
// strongest first: a flag with red orders beats one with spent dollars; then by $
const rank = (f: Flag) => (f.stakeKind === 'at_risk' ? 2 : f.stakeKind === 'lost' ? 1 : 0) * 1e9 + f.stake;

export default async function Patterns() {
  const v = getEngine(await getDb()), P = v.C.patterns;
  const flags = [...v.flags].sort((a, b) => rank(b) - rank(a));
  const watch = watching(v), rec = (k: string) => v.db.flags?.find(f => f.key === k);
  const top = flags[0];
  const title = top ? `${top.title}${top.redOrders.length ? `, and ${top.redOrders.length} ${top.redOrders.length === 1 ? 'order is' : 'orders are'} now red.` : '.'}` : 'No carrier or cause has repeated enough to raise a flag this week.';
  const ruleLine = (f: Flag) => f.rule === 'carrier_lane' ? `One carrier on one lane, ${P.min}+ misses in ${P.days} days` : `One cause at one counterparty, ${P.min}+ shipments in ${P.days} days`;
  return <>
    <PageHeader eyebrow="Patterns" title={title}
      sub={<>A flag is raised when one carrier on one lane misses {P.min} or more times in {P.days} days, or one cause hits {P.min} or more shipments in {P.days} days. It stays open {P.openDays} days after its last event. {flags.length} open now, {watch.length} {watch.length === 1 ? 'cluster' : 'clusters'} one or two events short.</>} />

    <Card title="Raised" sub={`${flags.length} open, strongest first`}>
      {flags.length ? flags.map((f, i) => {
        const r = rec(f.key);
        return <Item key={f.key} id={f.key} open={i === 0} dot={f.redOrders.length ? 'bad' : 'warn'} code={f.rule === 'carrier_lane' ? `${f.who} · ${f.lane}` : f.cause.toUpperCase().replace(/_/g, ' ')}
          title={f.title} sub={<>{f.whoName}{f.lane ? ` · ${seg(v, f.lane)}` : ''} · last event {shortDate(f.last)}{r?.status === 'new' ? ' · new' : ''}{(v.db.outbox || []).some(o => o.ref === f.key) ? ' · in the Outbox' : ''}</>}
          k={f.stake ? usd(f.stake) : 'no $'} ksub={stakeText(f)}>
          <div className="side-h" style={{ marginTop: 6 }}>Rule that fired <Info title="Why this is a flag" info={f.info} /></div>
          <p className="why">{ruleLine(f)}: {f.events}{f.of ? ` of ${f.of} tenders` : f.rule === 'cause' ? ' shipments' : ' events'} between {fmtDate(f.start)} and {fmtDate(f.end)}.</p>
          <div className="side-h">Evidence</div>
          <ul className="pc-ev">{f.why.map((w, j) => <li key={j}>{w}</li>)}</ul>
          <div className="side-h">Shipments</div>
          <p className="pc-ships">{f.shipments.map(s => <ShipLink key={s} v={v} id={s} />)}</p>
          {f.redOrders.length ? <>
            <div className="side-h">Red orders</div>
            <div className="tw"><table><thead><tr><th>Order</th><th>Customer</th><th className="n">Slack</th><th className="n">Value</th></tr></thead>
              <tbody>{f.redOrders.map(o => { const ov = v.orders[o]; return <tr key={o}><td><ShipLink v={v} id={o} /></td><td>{whoOf(v, ov.customer)}</td>
                <td className="n"><span className={`tx-${tone(ov.band) === 'muted' ? '' : tone(ov.band)}`}>{signed(ov.slack)}</span><Info title={`Slack on ${o}`} info={ov.info} /></td><td className="n">{usd(ov.value)}</td></tr>; })}</tbody></table></div>
            <p className="read" style={{ fontSize: 13.5 }}>Stake is the value of the red orders: {usd(f.stake)} at risk.</p>
          </> : f.stake ? <p className="read" style={{ fontSize: 13.5 }}>No order is red yet. Stake is the money the events already cost: {usd(f.stake)}.</p> : null}
          <div className="row" style={{ marginTop: 12 }}><Link className="btn pri" href={`/patterns/${encodeURIComponent(f.key)}`} prefetch={false}>Open the brief</Link></div>
        </Item>;
      }) : <p className="muted">Nothing has repeated {P.min} times inside {P.days} days.</p>}
    </Card>

    <Card title="Watching" sub={`2 or more inside ${P.days} days, not yet ${P.min}`}>
      {watch.length ? <div className="tw"><table><thead><tr><th>Who</th><th>What</th><th className="n">Count</th><th className="desk">Window</th><th className="desk">Shipments</th></tr></thead>
        <tbody>{watch.map(w => <tr key={w.key}>
          <td>{whoOf(v, w.who)}{w.lane ? <div className="muted" style={{ fontSize: 12 }}>{seg(v, w.lane)}</div> : null}</td>
          <td>{w.causes.map(causeText).join(', ')}<div className="muted" style={{ fontSize: 12 }}>{w.need === 1 ? 'one more' : `${w.need} more`} inside {P.days} days raises a flag</div><div className="mob muted" style={{ fontSize: 12 }}>{fmtDate(w.first)} to {fmtDate(w.last)}</div></td>
          <td className="n">{w.n} of {P.min}</td>
          <td className="num desk" style={{ whiteSpace: 'nowrap', fontSize: 13 }}>{fmtDate(w.first)} to {fmtDate(w.last)}</td>
          <td className="desk"><span className="pc-ships" style={{ margin: 0 }}>{w.ships.map(s => <ShipLink key={s} v={v} id={s} />)}</span></td></tr>)}</tbody></table></div>
        : <p className="muted">No cluster is one event short.</p>}
      <p className="read" style={{ fontSize: 13.5 }}>Counted the way the flag rule counts: events for a carrier on a lane, distinct shipments for a cause.</p>
    </Card>

    <Card title="What counts as an event">
      <table><tbody>
        <tr><td><b>Carrier on a lane</b></td><td>Tender rejected, tender with no response, pickup over {v.C.tender.pickupLateHours} h late, damage claim, reclass charge.</td></tr>
        <tr><td><b>Cause at a counterparty</b></td><td>Dock wait over {v.C.dock.freeHours} h (the customer), hold opened (the shipper's cargo for TSCA, still Mstack fault because the importer of record certifies; the broker otherwise), empty back after free time (the 3PL), container pulled after the carrier LFD (the dray), document defect (the shipper).</td></tr>
      </tbody></table>
    </Card>
  </>;
}
