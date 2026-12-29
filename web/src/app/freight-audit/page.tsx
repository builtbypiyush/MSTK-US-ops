import Link from 'next/link';
import { Item, KV } from '@/components/Atlas';
import { Card, Chip, PageHeader } from '@/components/ui';
import { Group, Ix, num, plural } from '@/components/PagesB';
import { getDb } from '@/lib/store';
import { getEngine, fmtDate, laneLabel, pct, usd, vendorName } from '@/lib/selectors';
import type { Audit } from '@/lib/engine';

export const dynamic = 'force-dynamic';

const LINE: Record<string, string> = { base: 'Base rate', chassis_day: 'Chassis, per day', hazmat: 'Hazmat surcharge', prepull: 'Pre-pull', yard_storage_day: 'Yard storage, per day',
  wait_customer_hr: 'Wait at customer, per hour', wait_port_hr: 'Wait at port, per hour', redelivery: 'Redelivery', appointment: 'Appointment', detention_hr: 'Dock detention, per hour',
  fuel_adj: 'Fuel adjustment', congestion: 'Congestion surcharge', reclass: 'Reclass', reweigh: 'Reweigh', lumper: 'Lumper' };
const lineName = (c: string) => LINE[c] ?? c.replace(/_/g, ' ');
const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

export default async function FreightAudit() {
  const v = getEngine(await getDb()), C = v.C, card = C.audit.rateCard;
  const raw = new Map(v.db.invoices.map(i => [i.id, i]));
  const dispute = v.dispute.map(id => v.invoices[id]).sort((a, b) => b.unapprovedUsd - a.unapprovedUsd);
  const review = v.review.filter(id => !v.dispute.includes(id)).map(id => v.invoices[id]).sort((a, b) => b.variance - a.variance);
  const claim = dispute.reduce((s, a) => s + a.unapprovedUsd, 0);
  const top = dispute[0];

  let head: string;
  if (top) head = `${usd(claim)} to claim back on ${num(dispute.length)} open ${plural(dispute.length, 'invoice')}; the biggest is ${vendorName(v, top.vendor)} at ${pct(top.variance, 0)} over quote, for ${list(top.unapproved.map(u => 'a ' + lineName(u.code).toLowerCase()))} off the rate card.`;
  else if (review.length) head = `No charge off the rate card, but ${num(review.length)} open ${plural(review.length, 'invoice runs', 'invoices run')} more than ${pct(C.audit.varianceFlag, 0)} over quote.`;
  else head = 'Every open invoice is within quote and on the rate card.';

  const ref = (a: Audit) => { const r = raw.get(a.id)!; return r.ref_kind === 'container' ? <Link href={`/shipments/${r.ref}`} prefetch={false}>container {r.ref}</Link>
    : (() => { const o = v.db.truck_legs.find(l => l.id === r.ref)?.order; return <Link href={o ? `/shipments?order=${o}` : `/trucks#${r.ref}`} prefetch={false}>leg {r.ref}{o ? `, order ${o}` : ''}</Link>; })(); };
  const whyText = (a: Audit) => { const ws = [...new Set(a.unapproved.map(u => u.why))];
    return ws.length === 1 && a.unapproved.length > 1 && ws[0] === 'Not on the rate card' ? (a.unapproved.length === 2 ? 'neither is on the rate card' : 'none is on the rate card') : ws.map(w => w.toLowerCase()).join('; '); };
  const lines = (a: Audit) => { const r = raw.get(a.id)!;
    return <table className="pb-t fa-l">
      <thead><tr><th>Line</th><th className="n pb-hm">Qty x rate</th><th className="n">Amount</th><th className="n pb-hm">Card or quote</th><th>Check</th></tr></thead>
      <tbody>{r.lines.map((ln, i) => { const bad = ln.code !== 'base' ? a.unapproved.find(u => u.code === ln.code) : undefined;
        return <tr key={i} className={bad ? 'fa-bad' : ''}><td>{lineName(ln.code)}<small className="pb-sub">{ln.desc}</small></td>
          <td className="n pb-hm">{ln.qty} x {usd(ln.rate, 2)}</td><td className="n">{usd(ln.amount, 2)}</td>
          <td className="n pb-hm">{ln.code === 'base' ? `quote ${usd(a.quote, 2)}` : ln.code in card ? usd(card[ln.code], 2) : 'not on card'}</td>
          <td>{bad ? <span className="tx-bad">{bad.why}</span> : ln.code === 'base' ? <span className="muted">base</span> : <span className="tx-good">on the card</span>}</td></tr>; })}</tbody>
    </table>; };
  const inv = (a: Audit, i: number, isDispute: boolean) => <Item key={a.id} id={a.id} open={isDispute && i === 0} dot={isDispute ? 'bad' : 'warn'} code={a.id}
    title={`${vendorName(v, a.vendor)}, ${a.kind}`} sub={`${laneLabel(v, a.lane)} · issued ${fmtDate(a.issued)} · ${a.status}`}
    k={<span className={isDispute ? 'tx-bad' : 'tx-warn'}>+{pct(a.variance)}</span>} ksub={isDispute ? `${usd(a.unapprovedUsd, 2)} to claim` : `${usd(a.varianceUsd, 2)} over`}>
    <KV rows={[['Quote', usd(a.quote, 2)], ['Invoiced', usd(a.invoiced, 2)],
      ['Variance', <span key="v">{usd(a.varianceUsd, 2)}, {pct(a.variance)}<Ix title="Invoice variance" info={a.info} /></span>],
      ['Accessorials', `${pct(a.accessorialShare)} of the invoice`], ['For', ref(a)]]} />
    {lines(a)}
    <p className="why">{isDispute ? `Dispute ${a.unapproved.map(u => `${lineName(u.code).toLowerCase()} ${usd(u.amount, 2)}`).join(' and ')}: ${whyText(a)}.`
      : `Every line is on the rate card. The quote did not include ${list([...new Set(raw.get(a.id)!.lines.filter(l => l.code !== 'base').map(l => lineName(l.code).toLowerCase()))])}: confirm they were ordered before paying.`}</p>
  </Item>;

  return <div className="pb">
    <PageHeader eyebrow={`Freight audit · open invoices to ${fmtDate(v.asOf)}`} title={head}
      sub={<>Each invoice is checked against its quote and each extra line against the rate card. An invoice is flagged when it runs over {pct(C.audit.varianceFlag, 0)} or carries a line the card does not allow.
        A detention line is also checked against the dock record.<span className="pb-src"> (Rate card seeded from Rhenus's published charges. Reclass hits about 4.2% of LTL shipments at about $385: vendor data.)</span></>} />

    <Card title="Dispute queue" sub={`${dispute.length} ${plural(dispute.length, 'invoice')} · ${usd(claim, 2)} off the rate card`}>
      {dispute.length ? dispute.map((a, i) => inv(a, i, true)) : <p className="muted">No charge off the rate card on an open invoice.</p>}
    </Card>

    <Card title={`Review: over ${pct(C.audit.varianceFlag, 0)} on approved lines`} sub={`${review.length} ${plural(review.length, 'invoice')}, highest first`}>
      {review.length ? review.map((a, i) => inv(a, i, false)) : <p className="muted">Nothing over quote.</p>}
    </Card>

    <Card title="Rate card">
      <Group title="Allowed accessorials" count={Object.keys(card).length}>
        <table className="pb-t"><tbody>{Object.entries(card).map(([k, r]) => <tr key={k}><td>{lineName(k)}</td><td className="n">{usd(r, 2)}</td></tr>)}</tbody></table>
        <p className="read">Anything else on an invoice, such as fuel adjustment, reclass or reweigh, goes to the dispute queue until someone approves it.</p>
      </Group>
    </Card>
  </div>;
}
