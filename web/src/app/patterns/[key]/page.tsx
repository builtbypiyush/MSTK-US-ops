import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDb } from '@/lib/store';
import { getEngine, usd, fmtDate, signed, tone } from '@/lib/selectors';
import { flagBrief } from '@/lib/outbox';
import { Chip } from '@/components/ui';
import { Page, Section, HowItWorks, Line, Why, Term } from '@/components/Kit';
import { Info, ShipLink, causeText, flagEvents, whoOf, shortDate, seg, flagShort, termify } from '@/components/Closers';
import { BriefSend } from '@/components/ClosersForms';

export const dynamic = 'force-dynamic';

const EV_LABEL: Record<string, string> = { tender_rejected: 'Tender rejected', tender_no_response: 'No response to tender', pickup_late: 'Pickup late', osd: 'Damage claim', reclass: 'Reclass charge',
  dock_wait: 'Dock wait over 2 h', exam: 'CBP exam', tsca: 'TSCA hold', docs: 'Document hold', empty_late: 'Empty back late', dray_late: 'Pulled after carrier LFD', doc_defect: 'Document defect' };
const shown = (w: string) => /^Shipments:/.test(w) || /^\d+ orders? now red/.test(w);

export default async function Pattern({ params }: { params: Promise<{ key: string }> }) {
  const key = decodeURIComponent((await params).key); const db = await getDb(); const v = getEngine(db), P = v.C.patterns;
  const f = v.flags.find(x => x.key === key);
  if (!f) {
    const rec = v.db.flags?.find(x => x.key === key);
    if (!rec) notFound();
    return <Page className="rw2b" icon="patterns" eyebrow="Pattern" meta={`last seen ${shortDate(rec.lastAt)}`} title="This pattern has cleared."
      sub={`Under ${P.min} events in ${P.days} days, or the last one is over ${P.openDays} days old.`}>
      <p><Link className="more" href="/patterns" prefetch={false}>All patterns</Link></p>
    </Page>;
  }
  const brief = flagBrief(db, key)!, ev = flagEvents(v, key);
  const anyUsd = ev.some(e => e.usd), showRef = ev.some(e => e.ref !== e.ship);
  const sent = (v.db.outbox || []).filter(o => o.ref === key);
  const stake = f.stake ? `${usd(f.stake)} ${f.stakeKind === 'at_risk' ? 'at risk' : 'lost'}` : null;

  return <Page className="rw2b" icon="patterns" eyebrow="Pattern" meta={f.rule === 'carrier_lane' ? 'carrier on a lane' : 'one cause'}
    title={termify(`${flagShort(f)}${stake ? `: ${stake}` : ''}.`)}
    sub={<>{f.whoName}{f.lane ? `, ${seg(v, f.lane)}` : ''}, {fmtDate(f.start)} to {fmtDate(f.end)}. Brief drafted, ready to send.</>}
    nums={[
      { label: 'Stake', value: f.stake ? usd(f.stake) : 'none', tone: f.stakeKind === 'at_risk' ? 'bad' : undefined, sub: f.stakeKind === 'at_risk' ? `value of ${f.redOrders.length} red ${f.redOrders.length === 1 ? 'order' : 'orders'}` : f.stake ? 'what the events cost' : 'no $ attached yet' },
      { label: 'Events', value: f.of ? `${f.events} of ${f.of}` : f.events, sub: f.of ? 'tenders sent' : causeText(f.cause), help: <Info title="Why this is a flag" info={f.info} /> },
      { label: 'Shipments', value: f.shipments.length },
      { label: 'Red orders', value: f.redOrders.length, tone: f.redOrders.length ? 'bad' : 'good' },
    ]}>
    <Section open title="Brief" icon="outbox" hint={`by ${brief.channel}, edit before sending`}>
      <BriefSend flagKey={key} to={brief.to} body={brief.body} channel={brief.channel} />
    </Section>

    <Section title="Evidence" count={`${ev.length} events`} hint="inside the window">
      <Why items={f.why.filter(w => !shown(w))} />
      {ev.length ? <div className="tw"><table className="pb-t"><thead><tr><th>When</th><th>Event</th><th>Shipment</th>{showRef ? <th className="pb-hm">Record</th> : null}{anyUsd ? <th className="n">$</th> : null}</tr></thead>
        <tbody>{ev.map(e => <tr key={e.ref + e.at}><td className="num" style={{ whiteSpace: 'nowrap', fontSize: 13 }}>{shortDate(e.at)}</td><td>{EV_LABEL[e.cause] ?? causeText(e.cause)}</td>
          <td><ShipLink v={v} id={e.ship} /></td>{showRef ? <td className="num muted pb-hm" style={{ fontSize: 13 }}>{e.ref}</td> : null}{anyUsd ? <td className="n">{e.usd ? usd(e.usd) : ''}</td> : null}</tr>)}</tbody></table></div>
        : <p className="muted">The events sit in the engine data only.</p>}
    </Section>

    <Section title="Shipments" count={f.shipments.length} hint={f.redOrders.length ? `${f.redOrders.length} red` : 'none red'}>
      <p className="pc-ships">{f.shipments.map(s => <ShipLink key={s} v={v} id={s} />)}</p>
      {f.redOrders.length ? <div className="tw"><table className="pb-t"><thead><tr><th>Red order</th><th>Customer</th><th className="n">Slack</th><th className="n">Value</th></tr></thead>
        <tbody>{f.redOrders.map(o => { const ov = v.orders[o]; return <tr key={o}><td><ShipLink v={v} id={o} /></td><td>{whoOf(v, ov.customer)}</td>
          <td className="n"><span className={tone(ov.band) !== 'muted' ? `tx-${tone(ov.band)}` : ''}>{signed(ov.slack)}</span><Info title={`Slack on ${o}`} info={ov.info} /></td><td className="n">{usd(ov.value)}</td></tr>; })}</tbody></table></div> : null}
    </Section>

    {sent.length ? <Section title="Already sent" count={sent.length}>
      {sent.map(o => <Line key={o.id} tone={o.status === 'sent' ? 'good' : o.status === 'failed' ? 'bad' : 'muted'} code={shortDate(o.at)} title={o.subject}
        k={<Chip tone={o.status === 'sent' ? 'good' : o.status === 'failed' ? 'bad' : 'none'}>{o.status.replace('_', ' ')}</Chip>} />)}
    </Section> : null}

    <HowItWorks>
      <p><b>The rule.</b> {f.rule === 'carrier_lane' ? `One carrier on one lane, ${P.min} or more misses in ${P.days} days.` : `One cause at one counterparty, ${P.min} or more shipments in ${P.days} days.`} Open {P.openDays} days after the last event.</p>
      <p><b>The brief.</b> Drafted from a rules template: the flag, its evidence and one ask for this cause. No AI key needed. With no email or Slack key set, the send is kept in the <Link className="more" href="/outbox" prefetch={false}>Outbox</Link> word for word.</p>
      {f.cause === 'dray_late' ? <p><b>Pulled late.</b> A container pulled after the carrier <Term k="LFD" /> pays the carrier&rsquo;s daily rate for every day past it.</p> : null}
    </HowItWorks>
    <p className="kt-back"><Link className="more" href="/patterns" prefetch={false}>All patterns</Link></p>
  </Page>;
}
