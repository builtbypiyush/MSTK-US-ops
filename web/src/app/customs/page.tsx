import Link from 'next/link';
import { Item, KV } from '@/components/Atlas';
import { Card, Chip, PageHeader } from '@/components/ui';
import { Ix, num, plural } from '@/components/PagesB';
import { escText, hShort, slaText } from '@/components/Cockpit';
import { getDb } from '@/lib/store';
import { getEngine, customerName, escTone, fmtDate, fmtDateTime, laneLabel, productName, site, usd } from '@/lib/selectors';

export const dynamic = 'force-dynamic';

const TYPE: Record<string, string> = { xray: 'X-ray exam', intensive: 'Intensive exam', tsca: 'TSCA hold', docs: 'Document hold' };

export default async function Customs() {
  const v = getEngine(await getDb()), C = v.C, H = C.holds;
  const raw = new Map(v.db.holds.map(h => [h.id, h]));
  const bills = new Map(v.db.bills.map(b => [b.id, b]));
  const open = v.holds.filter(h => h.open).sort((a, b) => (b.ageHours ?? 0) - (a.ageHours ?? 0));
  const w0 = v.rca.window.start;
  const done = v.holds.filter(h => !h.open).sort((a, b) => (a.openedAt > b.openedAt ? -1 : 1));
  const port = (bl: string) => site(v, v.db.lanes.find(l => l.id === bills.get(bl)!.lane)!.port)?.city ?? '';
  const who = (bl: string) => { const b = bills.get(bl)!; return b.order ? customerName(v, v.db.orders.find(o => o.id === b.order)?.customer) : 'stock'; };

  let head: string;
  if (open.length) {
    const h = open[0], n = h.containers.length, b = bills.get(h.bl)!;
    const past = h.type === 'tsca' && h.level === 'L3' ? `, past the ${H.l3Hours} hours after which CBP hands TSCA cargo to EPA` : h.level === 'L3' ? `, past ${H.l3Hours} hours` : '';
    head = `The ${TYPE[h.type]} on ${num(n)} ${port(h.bl)} ${plural(n, 'container')} of ${productName(v, b.product)} is ${Math.round(h.ageHours!)} hours old${past}, with ${usd(h.ddProjected)} of D&D projected.`;
  } else head = `No customs hold is open; ${done.filter(h => h.openedAt.slice(0, 10) >= w0).length} cleared in the last ${C.windowDays} days.`;

  return <div className="pb">
    <PageHeader eyebrow={`Customs · data to ${fmtDate(v.asOf)}`} title={head}
      sub={<>A hold goes to L2 (escalated to the ops lead) after {H.l2Hours} hours and L3 (escalated to the business head) after {H.l3Hours}. Expected delay: X-ray +{H.delayDays.xray} days, intensive exam +{H.delayDays.intensive}, TSCA +{H.delayDays.tsca}, documents +{H.delayDays.docs}.
        The D&D projection runs both free-time clocks to release plus {C.lifecycle.drayDays} day of dray.
        <span className="pb-src"> (X-ray 2 to 3 days and intensive 5 to 7 days: Flexport. CBP holds TSCA cargo 48 hours at most, then EPA: 19 CFR 12.122. TSCA +{H.delayDays.tsca} days is a working guess.)</span></>} />

    <Card title="Open holds" sub={`${open.length}, oldest first`}>
      {open.length ? open.map((h, i) => { const r = raw.get(h.id)!, b = bills.get(h.bl)!, g = v.bills[h.bl].gate;
        const tr = v.today.queue.find(q => q.hold === h.id), sla = tr ? slaText(tr) : null;
        return <Item key={h.id} id={h.id} open={i === 0} dot={escTone(h.level) === 'muted' ? 'none' : escTone(h.level)} code={h.id}
          title={`${TYPE[h.type]}: ${h.containers.length} x ${v.db.containers.find(c => c.id === h.containers[0])?.type ?? ''} ${productName(v, b.product)} for ${who(h.bl)}`}
          sub={`BL ${h.bl} · ${port(h.bl)} · opened ${fmtDateTime(h.openedAt)}`} k={<Chip tone={escTone(h.level) as 'bad'}>{h.level}</Chip>} ksub={tr && tr.overSlaHours != null ? (tr.overSlaHours > 0 ? `${hShort(tr.overSlaHours)} over SLA` : `${hShort(-tr.overSlaHours)} to SLA`) : `open ${Math.round(h.ageHours!)}h`}>
          <p className="why">{r.reason}.{h.type === 'tsca' && h.level === 'L3' ? ' Past 48 hours: CBP can hand the cargo to EPA.' : ''} {escText(h.level)}.</p>
          {tr?.heldNote ? <p className="why">{tr.heldNote}. Release under bond is possible while the paperwork is fixed (19 CFR 12.123(b)).</p> : null}
          {sla ? <p className="why muted">SLA clock, the same one Today and Issues show: {sla}{tr ? ` (Today rank ${tr.rank})` : ''}.</p> : null}
          <div className="cus-ladder" aria-label="Escalation level by hours open">{(['L1', 'L2', 'L3'] as const).map(l => <span key={l} className={l === h.level ? 'cur' : ''}>
            <b>{l}</b>{l === 'L1' ? `under ${H.l2Hours}h` : l === 'L2' ? `${H.l2Hours} to ${H.l3Hours}h` : `over ${H.l3Hours}h`}<small>{({ L1: 'shift desk', L2: 'ops lead', L3: 'business head' } as Record<string, string>)[l]}</small></span>)}</div>
          <KV rows={[
            ['Containers', <span key="c" className="cus-cs">{h.containers.map(c => <Link key={c} href={`/shipments/${c}`} prefetch={false}>{c}</Link>)}</span>],
            ['Lane', laneLabel(v, b.lane)],
            ['Last update', fmtDateTime(r.last_update_at)],
            ['Expected delay', `+${h.expectedDelayDays} days`],
            ['Projected release', <span key="r">{fmtDate(h.projectedRelease)}<Ix title="Projected release" info={h.info} /></span>],
            ['Projected gate-out', fmtDate(h.projectedGateOut)],
            ['D&D to date', usd(h.ddToDate)],
            ['D&D projected to gate-out', <span key="d" className="tx-bad">{usd(h.ddProjected)}<Ix title="Projected D&D" info={h.info} /></span>],
            ['Document gate', <Link key="g" href={`/documents#${h.bl}`} prefetch={false}>{g.atGate ? `${g.atGate.status} at the gate on ${fmtDate(g.gateDate)}, ` : ''}{g.now.passing} of 7 now</Link>],
          ]} />
          <Link className="more" href={`/free-time#${v.db.lanes.find(l => l.id === b.lane)!.port}`} prefetch={false}>Free-time clocks for these containers</Link>
        </Item>; }) : <p className="muted">Nothing on hold.</p>}
    </Card>

    <Card title="Cleared holds" sub={`${done.length} in the data, newest first`}>
      <table className="pb-t">
        <thead><tr><th>Hold</th><th>Type</th><th className="pb-hm">BL</th><th className="n pb-hm">Opened</th><th className="n">Took</th><th className="n pb-hm">Expected</th><th className="n pb-hm">Exam fee</th></tr></thead>
        <tbody>{done.map(h => { const r = raw.get(h.id)!, over = h.actualDays! > h.expectedDelayDays;
          return <tr key={h.id} id={h.id}><td className="num">{h.id}<small className="pb-sub pb-mi">BL {h.bl}</small></td><td>{TYPE[h.type]}<small className="pb-sub">{h.containers.length} {plural(h.containers.length, 'container')}</small></td>
            <td className="pb-hm"><Link href={`/shipments/${h.bl}`} prefetch={false} className="num">{h.bl}</Link></td><td className="n pb-hm">{fmtDate(h.openedAt)}</td>
            <td className={`n ${over ? 'tx-warn' : ''}`}>{h.actualDays} d<Ix title="Hold" info={h.info} /></td><td className="n pb-hm">{h.expectedDelayDays} d</td>
            <td className="n pb-hm">{r.fee_usd ? usd(r.fee_usd) : 'none'}</td></tr>; })}</tbody>
      </table>
      <p className="read">{done.filter(h => h.actualDays! > h.expectedDelayDays).length} of {done.length} took longer than expected.</p>
    </Card>
  </div>;
}
