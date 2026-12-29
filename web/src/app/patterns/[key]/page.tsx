import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDb } from '@/lib/store';
import { getEngine, usd, fmtDate, signed, tone } from '@/lib/selectors';
import { flagBrief } from '@/lib/outbox';
import { Card, PageHeader, Chip } from '@/components/ui';
import { Info, ShipLink, causeText, flagEvents, whoOf, shortDate } from '@/components/Closers';
import { BriefSend } from '@/components/ClosersForms';

export const dynamic = 'force-dynamic';

export default async function Pattern({ params }: { params: Promise<{ key: string }> }) {
  const key = decodeURIComponent((await params).key); const db = await getDb(); const v = getEngine(db), P = v.C.patterns;
  const f = v.flags.find(x => x.key === key);
  if (!f) {
    const rec = v.db.flags?.find(x => x.key === key);
    if (!rec) notFound();
    return <>
      <PageHeader eyebrow="Pattern" title="This pattern has cleared." sub={`No longer ${P.min} events inside ${P.days} days, or the last one is more than ${P.openDays} days old. Last seen ${shortDate(rec.lastAt)}.`} />
      <Link className="btn" href="/patterns" prefetch={false}>All patterns</Link>
    </>;
  }
  const brief = flagBrief(db, key)!, ev = flagEvents(v, key);
  const anyUsd = ev.some(e => e.usd), showRef = ev.some(e => e.ref !== e.ship);
  const sent = (v.db.outbox || []).filter(o => o.ref === key);
  const evLabel = (c: string) => ({ tender_rejected: 'Tender rejected', tender_no_response: 'No response to tender', pickup_late: 'Pickup late', osd: 'Damage claim', reclass: 'Reclass charge',
    dock_wait: 'Dock wait over 2 h', exam: 'CBP exam', tsca: 'TSCA hold', docs: 'Document hold', empty_late: 'Empty back late', dray_late: 'Pulled after carrier LFD', doc_defect: 'Document defect' } as Record<string, string>)[c] ?? causeText(c);
  return <>
    <PageHeader eyebrow={`Pattern · ${f.rule === 'carrier_lane' ? 'carrier on a lane' : 'one cause'} · ${f.whoName}`} title={`${f.title}.`}
      sub={<>{f.stake ? <b className="num">{usd(f.stake)} {f.stakeKind === 'at_risk' ? 'at risk' : 'lost'}</b> : 'No $ attached yet'}{f.redOrders.length ? `, the value of ${f.redOrders.length} red ${f.redOrders.length === 1 ? 'order' : 'orders'}.` : '.'}</>} />

    <div className="grid g2">
      <Card title={<>Rule that fired <Info title="Why this is a flag" info={f.info} /></>}>
        <p className="why">{f.rule === 'carrier_lane' ? `One carrier on one lane, ${P.min} or more misses in ${P.days} days.` : `One cause at one counterparty, ${P.min} or more shipments in ${P.days} days.`}
          {' '}This one has {f.events}{f.of ? ` of ${f.of} tenders` : ''} between {fmtDate(f.start)} and {fmtDate(f.end)}.</p>
        <ul className="pc-ev">{f.why.map((w, i) => <li key={i}>{w}</li>)}</ul>
      </Card>
      <Card title="Shipments" sub={`${f.shipments.length}`}>
        <p className="pc-ships">{f.shipments.map(s => <ShipLink key={s} v={v} id={s} />)}</p>
        {f.redOrders.length ? <table><thead><tr><th>Red order</th><th>Customer</th><th className="n">Slack</th><th className="n">Value</th></tr></thead>
          <tbody>{f.redOrders.map(o => { const ov = v.orders[o]; return <tr key={o}><td><ShipLink v={v} id={o} /></td><td>{whoOf(v, ov.customer)}</td>
            <td className="n"><span className={tone(ov.band) !== 'muted' ? `tx-${tone(ov.band)}` : ''}>{signed(ov.slack)}</span><Info title={`Slack on ${o}`} info={ov.info} /></td><td className="n">{usd(ov.value)}</td></tr>; })}</tbody></table>
          : <p className="muted">No member order is red.</p>}
      </Card>
    </div>

    <Card title="Evidence" sub={`${ev.length} events inside the window`}>
      {ev.length ? <div className="tw"><table><thead><tr><th>When</th><th>Event</th><th>Shipment</th>{showRef ? <th className="desk">Record</th> : null}{anyUsd ? <th className="n">$</th> : null}</tr></thead>
        <tbody>{ev.map(e => <tr key={e.ref + e.at}><td className="num" style={{ whiteSpace: 'nowrap', fontSize: 13 }}>{shortDate(e.at)}</td><td>{evLabel(e.cause)}</td>
          <td><ShipLink v={v} id={e.ship} /></td>{showRef ? <td className="num muted desk" style={{ fontSize: 13 }}>{e.ref}</td> : null}{anyUsd ? <td className="n">{e.usd ? usd(e.usd) : ''}</td> : null}</tr>)}</tbody></table></div>
        : <p className="muted">The events sit in the engine data only.</p>}
    </Card>

    <Card title="Brief" sub={`draft to ${brief.to}`}>
      <BriefSend flagKey={key} to={brief.to} body={brief.body} channel={brief.channel} />
      <p className="read" style={{ fontSize: 13.5 }}>Drafted from a rules template: the flag, its evidence and one ask for this cause. No AI key needed. With no email or Slack key set, the send is recorded in the <Link className="more" href="/outbox" prefetch={false}>Outbox</Link> exactly as it would have gone.</p>
    </Card>

    {sent.length ? <Card title="Already sent on this pattern" sub={`${sent.length}`}>
      <table><tbody>{sent.map(o => <tr key={o.id}><td className="num muted" style={{ whiteSpace: 'nowrap', fontSize: 13 }}>{shortDate(o.at)}</td><td>{o.subject}<div className="muted" style={{ fontSize: 12 }}>{o.channel} to {o.to}</div></td>
        <td className="n"><Chip tone={o.status === 'sent' ? 'good' : o.status === 'failed' ? 'bad' : 'none'}>{o.status.replace('_', ' ')}</Chip></td></tr>)}</tbody></table>
    </Card> : null}
    <p><Link className="more" href="/patterns" prefetch={false}>All patterns</Link></p>
  </>;
}
