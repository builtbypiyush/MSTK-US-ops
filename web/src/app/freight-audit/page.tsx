import Link from 'next/link';
import { Page, Section, HowItWorks, Line, Facts, Term } from '@/components/Kit';
import { Ix, plural } from '@/components/PagesB';
import { termify } from '@/components/Closers';
import { getDb } from '@/lib/store';
import { getEngine, fmtDate, laneLabel, pct, usd, vendorName } from '@/lib/selectors';
import type { Audit } from '@/lib/engine';

export const dynamic = 'force-dynamic';

const LINE: Record<string, string> = { base: 'Base rate', chassis_day: 'Chassis, per day', hazmat: 'Hazmat surcharge', prepull: 'Pre-pull', yard_storage_day: 'Yard storage, per day',
  wait_customer_hr: 'Wait at customer, per hour', wait_port_hr: 'Wait at port, per hour', redelivery: 'Redelivery', appointment: 'Appointment', detention_hr: 'Dock detention, per hour',
  fuel_adj: 'Fuel adjustment', congestion: 'Congestion surcharge', reclass: 'Reclass', reweigh: 'Reweigh', lumper: 'Lumper' };
const lineName = (c: string) => LINE[c] ?? c.replace(/_/g, ' ');
const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default async function FreightAudit() {
  const v = getEngine(await getDb()), C = v.C, card = C.audit.rateCard;
  const raw = new Map(v.db.invoices.map(i => [i.id, i]));
  const live = v.db.invoices.filter(i => i.status === 'open' || i.status === 'disputed').length;
  const dispute = v.dispute.map(id => v.invoices[id]).sort((a, b) => b.unapprovedUsd - a.unapprovedUsd);
  const review = v.review.filter(id => !v.dispute.includes(id)).map(id => v.invoices[id]).sort((a, b) => b.variance - a.variance);
  const claim = dispute.reduce((s, a) => s + a.unapprovedUsd, 0);
  const top = dispute[0];
  const flagPct = pct(C.audit.varianceFlag, 0);

  const title = top ? `${usd(claim)} off the rate card on ${dispute.length} ${plural(dispute.length, 'invoice')}.`
    : review.length ? `${review.length} ${plural(review.length, 'invoice')} over ${flagPct}, none off the card.` : 'Every open invoice inside quote and on the card.';
  const offLines = (a: Audit) => list([...new Set(a.unapproved.map(u => lineName(u.code).toLowerCase()))]);

  const ref = (a: Audit) => { const r = raw.get(a.id)!; return r.ref_kind === 'container' ? <Link href={`/shipments/${r.ref}`} prefetch={false}>container {r.ref}</Link>
    : (() => { const o = v.db.truck_legs.find(l => l.id === r.ref)?.order; return <Link href={o ? `/shipments?order=${o}` : `/trucks#${r.ref}`} prefetch={false}>leg {r.ref}{o ? `, order ${o}` : ''}</Link>; })(); };
  const whyText = (a: Audit) => { const ws = [...new Set(a.unapproved.map(u => u.why))];
    return ws.length === 1 && a.unapproved.length > 1 && ws[0] === 'Not on the rate card' ? (a.unapproved.length === 2 ? 'neither is on the rate card' : 'none is on the rate card') : ws.map(w => w.toLowerCase()).join('; '); };
  const lines = (a: Audit) => { const r = raw.get(a.id)!;
    return <div className="tw"><table className="pb-t fa-l">
      <thead><tr><th>Line</th><th className="n pb-hm">Qty x rate</th><th className="n">Amount</th><th className="n pb-hm">Card or quote</th><th>Check</th></tr></thead>
      <tbody>{r.lines.map((ln, i) => { const bad = ln.code !== 'base' ? a.unapproved.find(u => u.code === ln.code) : undefined;
        return <tr key={i} className={bad ? 'fa-bad' : ''}><td>{lineName(ln.code)}<small className="pb-sub">{termify(ln.desc)}</small></td>
          <td className="n pb-hm">{ln.qty} x {usd(ln.rate, 2)}</td><td className="n">{usd(ln.amount, 2)}</td>
          <td className="n pb-hm">{ln.code === 'base' ? `quote ${usd(a.quote, 2)}` : ln.code in card ? usd(card[ln.code], 2) : 'not on card'}</td>
          <td>{bad ? <span className="tx-bad">{bad.why}</span> : ln.code === 'base' ? <span className="muted">base</span> : <span className="tx-good">on the card</span>}</td></tr>; })}</tbody>
    </table></div>; };
  const inv = (a: Audit, i: number, isDispute: boolean) => <Line key={a.id} id={a.id} open={isDispute && i === 0} tone={isDispute ? 'bad' : 'warn'} code={a.id}
    title={isDispute ? `${vendorName(v, a.vendor)}: ${offLines(a)} off the card` : `${vendorName(v, a.vendor)}, ${a.kind}: extras not in the quote`}
    k={<span className={isDispute ? 'tx-bad' : 'tx-warn'}>{isDispute ? usd(a.unapprovedUsd, 2) : `+${pct(a.variance)}`}</span>} ksub={isDispute ? 'to claim' : `${usd(a.varianceUsd, 2)} over`}>
    <p className="act">{isDispute ? `Dispute ${a.unapproved.map(u => `${lineName(u.code).toLowerCase()} ${usd(u.amount, 2)}`).join(' and ')}: ${whyText(a)}.`
      : `Every line is on the rate card. The quote did not include ${list([...new Set(raw.get(a.id)!.lines.filter(l => l.code !== 'base').map(l => lineName(l.code).toLowerCase()))])}: confirm they were ordered before paying.`}</p>
    <p className="muted">{cap(a.kind)} · {termify(laneLabel(v, a.lane))} · issued {fmtDate(a.issued)} · {a.status}</p>
    <Facts rows={[['Quote', usd(a.quote, 2)], ['Invoiced', usd(a.invoiced, 2)],
      ['Variance', <span key="v">{usd(a.varianceUsd, 2)}, {pct(a.variance)} <Ix title="Invoice variance" info={a.info} /></span>],
      [<Term key="a" k="Accessorial">Accessorials</Term>, `${pct(a.accessorialShare)} of the invoice`], ['For', ref(a)]]} />
    {lines(a)}
  </Line>;

  return <Page className="rw2b" icon="freight-audit" eyebrow="Freight audit" meta={`open invoices to ${fmtDate(v.asOf)}`} title={title}
    sub={<>Each invoice against its quote, each extra line against the <Term k="Rate card">rate card</Term>.</>}
    nums={[
      { label: 'To claim back', value: usd(claim), tone: claim ? 'bad' : 'good', sub: `${usd(claim, 2)} exact` },
      { label: 'Biggest', value: top ? usd(top.unapprovedUsd) : 'none', sub: top ? `${top.id}, ${offLines(top)}` : undefined },
      { label: `Over ${flagPct}, on the card`, value: review.length, tone: review.length ? 'warn' : 'good', sub: 'to confirm before paying' },
      { label: 'Open invoices', value: live, sub: 'dray and linehaul' },
    ]}>
    <Section open title="Dispute queue" icon="freight-audit" count={dispute.length} hint="biggest first">
      {dispute.length ? dispute.map((a, i) => inv(a, i, true)) : <p className="muted">No charge off the rate card on an open invoice.</p>}
    </Section>

    <Section title={`Over ${flagPct} on approved lines`} count={review.length} hint="highest first">
      {review.length ? review.map((a, i) => inv(a, i, false)) : <p className="muted">Nothing over quote.</p>}
    </Section>

    <Section title="Rate card" count={`${Object.keys(card).length} allowed`}>
      <div className="tw"><table className="pb-t fa-card"><tbody>{Object.entries(card).map(([k, r]) => <tr key={k}><td>{lineName(k)}</td><td className="n">{usd(r, 2)}</td></tr>)}</tbody></table></div>
    </Section>

    <HowItWorks>
      <p><b>Flag.</b> An invoice is flagged when it runs over {flagPct} of its quote or carries a line the card does not allow. A line off the card goes to the dispute queue until someone approves it.</p>
      <p><b>Dock detention.</b> A detention line is also checked against the measured dock wait. Billed hours above it are disputed.</p>
      <p><b>Sources.</b> Rate card seeded from Rhenus&rsquo;s published charges. Reclass hits about 4.2% of <Term k="LTL" /> shipments at about $385: vendor data. Demo data.</p>
    </HowItWorks>
  </Page>;
}
