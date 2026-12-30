import Link from 'next/link';
import { getDb } from '@/lib/store';
import { getEngine, usd, fmtDate, signed, tone } from '@/lib/selectors';
import { Page, Section, HowItWorks, Line, Why, Term } from '@/components/Kit';
import { Info, ShipLink, causeText, seg, watching, whoOf, shortDate, flagShort, termify } from '@/components/Closers';
import type { Flag } from '@/lib/engine';
import { laneCode } from '@/components/Cockpit';

export const dynamic = 'force-dynamic';

const stakeWord = (f: Flag) => (f.stakeKind === 'at_risk' ? 'at risk' : f.stakeKind === 'lost' ? 'lost' : '');
// strongest first: a flag with red orders beats one with spent dollars; then by $
const rank = (f: Flag) => (f.stakeKind === 'at_risk' ? 2 : f.stakeKind === 'lost' ? 1 : 0) * 1e9 + f.stake;
// the evidence lines that the row already shows as links or a table
const shown = (w: string) => /^Shipments:/.test(w) || /^\d+ orders? now red/.test(w);

export default async function Patterns() {
  const v = getEngine(await getDb()), P = v.C.patterns;
  const flags = [...v.flags].sort((a, b) => rank(b) - rank(a));
  const watch = watching(v), rec = (k: string) => v.db.flags?.find(f => f.key === k);
  const top = flags[0];
  const atRisk = flags.filter(f => f.stakeKind === 'at_risk'), lost = flags.filter(f => f.stakeKind === 'lost');
  const reds = [...new Set(flags.flatMap(f => f.redOrders))];
  const title = top ? `${flags.length} ${flags.length === 1 ? 'flag' : 'flags'} open; ${flagShort(top)}.` : 'Nothing has repeated enough to raise a flag.';
  const ruleLine = (f: Flag) => f.rule === 'carrier_lane' ? `one carrier on one lane, ${P.min} or more misses in ${P.days} days` : `one cause at one counterparty, ${P.min} or more shipments in ${P.days} days`;

  return <Page className="rw2b" icon="patterns" eyebrow="Patterns" meta={`data to ${fmtDate(v.asOf)}`} title={title}
    sub={<>Repeats across shipments, each raised as a <Term k="Flag">flag</Term> with a brief to send.</>}
    nums={[
      { label: 'Flags open', value: flags.length, tone: flags.length ? 'bad' : 'good', sub: `${flags.filter(f => f.rule === 'carrier_lane').length} carrier, ${flags.filter(f => f.rule === 'cause').length} cause` },
      { label: 'At risk', value: usd(atRisk.reduce((a, f) => a + f.stake, 0)), tone: reds.length ? 'bad' : 'good', sub: `${reds.length} red ${reds.length === 1 ? 'order' : 'orders'}` },
      { label: 'Already lost', value: usd(lost.reduce((a, f) => a + f.stake, 0)), sub: `on ${lost.length} ${lost.length === 1 ? 'flag' : 'flags'}` },
      { label: 'Watching', value: watch.length, tone: watch.length ? 'warn' : 'good', sub: 'one or two events short' },
    ]}>
    <Section open title="Raised" icon="patterns" count={flags.length} hint="strongest first">
      {flags.length ? flags.map((f, i) => {
        const r = rec(f.key), inOutbox = (v.db.outbox || []).some(o => o.ref === f.key);
        return <Line key={f.key} id={f.key} open={i === 0} tone={f.redOrders.length ? 'bad' : 'warn'} code={f.rule === 'carrier_lane' ? laneCode(v, f.lane) : 'cause'}
          title={termify(flagShort(f))} k={f.stake ? usd(f.stake) : <span className="muted">no $</span>} ksub={[stakeWord(f), r?.status === 'new' ? 'new' : null].filter(Boolean).join(' · ') || undefined}>
          <p className="muted">{f.whoName}{f.lane ? ` · ${seg(v, f.lane)}` : ''} · {fmtDate(f.start)} to {fmtDate(f.end)} · last event {shortDate(f.last)}{inOutbox ? ' · brief in the Outbox' : ''}</p>
          <div className="kt-p">Rule: {ruleLine(f)}. <Info title="Why this is a flag" info={f.info} /></div>
          <Why items={f.why.filter(w => !shown(w))} />
          <p className="pc-ships"><span className="muted">Shipments:</span> {f.shipments.map(s => <ShipLink key={s} v={v} id={s} />)}</p>
          {f.redOrders.length ? <div className="tw"><table className="pb-t"><thead><tr><th>Red order</th><th>Customer</th><th className="n">Slack</th><th className="n">Value</th></tr></thead>
            <tbody>{f.redOrders.map(o => { const ov = v.orders[o]; return <tr key={o}><td><ShipLink v={v} id={o} /></td><td>{whoOf(v, ov.customer)}</td>
              <td className="n"><span className={tone(ov.band) === 'muted' ? '' : `tx-${tone(ov.band)}`}>{signed(ov.slack)}</span><Info title={`Slack on ${o}`} info={ov.info} /></td><td className="n">{usd(ov.value)}</td></tr>; })}</tbody></table></div> : null}
          <div className="kt-links"><Link className="btn pri" href={`/patterns/${encodeURIComponent(f.key)}`} prefetch={false}>Open the brief</Link></div>
        </Line>;
      }) : <p className="muted">Nothing has repeated {P.min} times inside {P.days} days.</p>}
    </Section>

    <Section title="Watching" count={watch.length} hint={`2 or more inside ${P.days} days, counted as the rule counts`}>
      {watch.length ? watch.map(w => <Line key={w.key} id={w.key} tone="warn" code={w.lane ? laneCode(v, w.lane) : 'cause'} title={`${whoOf(v, w.who)}: ${w.causes.map(causeText).join(', ')}`}
        k={`${w.n} of ${P.min}`} ksub={w.need === 1 ? 'one more flags it' : `${w.need} more flag it`}>
        <p className="muted">{w.lane ? `${seg(v, w.lane)} · ` : ''}{fmtDate(w.first)} to {fmtDate(w.last)}</p>
        <p className="pc-ships"><span className="muted">Shipments:</span> {w.ships.map(s => <ShipLink key={s} v={v} id={s} />)}</p>
      </Line>) : <p className="muted">No cluster is one event short.</p>}
    </Section>

    <HowItWorks>
      <p><b>The rule.</b> One carrier on one lane with {P.min} or more misses in {P.days} days, or one cause at one counterparty across {P.min} or more shipments in {P.days} days. A flag stays open {P.openDays} days after its last event.</p>
      <p><b>Carrier on a lane, counted as events.</b> Tender rejected, tender with no response, pickup over {v.C.tender.pickupLateHours} h late, damage claim, reclass charge.</p>
      <p><b>Cause at a counterparty, counted as shipments.</b> Dock wait over {v.C.dock.freeHours} h (the customer), hold opened (the shipper&rsquo;s cargo for <Term k="TSCA" />, still Mstack fault because the importer of record certifies; the broker otherwise), empty back after free time (the <Term k="3PL" />), container pulled after the carrier <Term k="LFD" /> (the dray), document defect (the shipper).</p>
      <p><b>Stake.</b> The value of member orders now red. With none red, the money the events already cost. Watching counts the same way the rule does.</p>
    </HowItWorks>
  </Page>;
}
