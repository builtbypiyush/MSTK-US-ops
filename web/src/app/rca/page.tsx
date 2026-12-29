import Link from 'next/link';
import { Item, KV } from '@/components/Atlas';
import { Card, Explain, PageHeader } from '@/components/ui';
import { CAUSE_NAME, FAULT_NAME, Group, Ix, LEG_NAME, Num, num, plural } from '@/components/PagesB';
import { getDb } from '@/lib/store';
import { getEngine, customerName, fmtDate, laneLabel, pct, usd } from '@/lib/selectors';

export const dynamic = 'force-dynamic';

const pts = (share: number) => (share * 100).toFixed(2);
const causeText = (leg: string | null, code: string | null) => { const c = code ? CAUSE_NAME[code] ?? code : '', g = leg ? LEG_NAME[leg] : '';
  return !g ? c : c.startsWith(g) ? c : `${g}: ${c}`; };
const KIND: Record<string, string> = { demurrage: 'demurrage', detention: 'detention', dock: 'dock waits', isf: 'ISF exposure', invoice: 'invoice lines off the card' };

export default async function Rca() {
  const v = getEngine(await getDb()), R = v.rca, C = v.C;
  const orders = new Map(v.db.orders.map(o => [o.id, o]));
  const hit = R.bars.filter(b => b.late).sort((a, b) => b.share - a.share);
  const faults = [...new Set(R.late.map(l => l.fault))];
  let head: string;
  if (R.otd == null) head = `Not enough data: no deliveries in ${C.windowDays} days.`;
  else if (!hit.length) head = `${C.windowDays}-day OTD is ${pct(R.otd)}: every one of ${R.delivered} deliveries was on time.`;
  else head = `${C.windowDays}-day OTD is ${pct(R.otd)}: ` + hit.slice(0, 2).map((b, i) => `late ${LEG_NAME[b.leg].toLowerCase()} ${i ? '' : 'cost '}${pts(b.share)}${i ? '' : ' points'}`).join(' and ') +
    `${faults.length === 1 && faults[0] ? `, all ${FAULT_NAME[faults[0]].toLowerCase()} fault` : ''}.`;

  // axis: from 100% down to the next 10 below OTD, so small bars stay readable; the floor is labelled
  const floor = R.otd == null ? 0 : Math.max(0, Math.floor((R.otd * 100 - 1) / 10) * 10);
  const X = (p: number) => `${((p - floor) / (100 - floor)) * 100}%`;
  let top = 100;
  const steps = R.bars.map(b => { const from = top; top = from - b.share * 100; return { ...b, from, to: top }; });
  const maxFault = Math.max(1, ...Object.values(R.usdByFault));

  return <div className="pb">
    <PageHeader eyebrow={`RCA · ${fmtDate(R.window.start)} to ${fmtDate(R.window.end)}`} title={head}
      sub={<>Every late delivery gets one cause: the first leg whose overrun used up the order's slack. Each cause is coded to a fault: Mstack, vendor or external.
        The bars run from 100% down to the OTD and add up exactly.</>} />

    <Card title="Waterfall by leg" sub={`${R.onTime} of ${R.delivered} delivered on time`}>
      {R.otd == null ? <p className="muted">Not enough data: {R.delivered} delivered in {C.windowDays} days.</p> : <div className="rca-w" role="img" aria-label={`Waterfall from 100% to ${pct(R.otd)}`}>
        <div className="rca-row"><span className="rca-l">Delivered</span><span className="rca-track"><i className="rca-all" style={{ left: 0, width: '100%' }} /></span><span className="rca-v num">100.00%</span></div>
        {steps.map(s => <div key={s.leg} className={`rca-row ${s.late ? '' : 'rca-zero'}`}><span className="rca-l">{LEG_NAME[s.leg]}{s.late ? <small> {s.late} late</small> : null}</span>
          <span className="rca-track">{s.late ? <i className="rca-step" style={{ left: X(s.to), width: `calc(${X(s.from)} - ${X(s.to)})` }} /> : <i className="rca-tick" style={{ left: X(s.from) }} />}</span>
          <span className="rca-v num">{s.late ? `−${pts(s.share)}` : '0'}</span></div>)}
        <div className="rca-row rca-end"><span className="rca-l"><b>On time</b></span><span className="rca-track"><i className="rca-otd" style={{ left: 0, width: X(R.otd * 100) }} /></span>
          <span className="rca-v num"><b>{pct(R.otd, 2)}</b><Ix title="RCA waterfall" info={R.info} /></span></div>
        <div className="rca-row rca-ax"><span /><span className="rca-track"><em style={{ left: 0 }}>{floor}%</em><em style={{ left: '50%' }}>{(floor + 100) / 2}%</em><em style={{ right: 0 }}>100%</em></span><span /></div>
        <p className="read pb-src">Points are percentage points of deliveries. The axis starts at {floor}%, not zero.</p>
      </div>}
    </Card>

    <div className="grid g2">
      <Card title="Top causes" sub={R.topCauses.length < 3 ? `only ${num(R.topCauses.length)} this window` : 'by late deliveries'}>
        {R.topCauses.length ? <ol className="rca-c">{R.topCauses.map(c => <li key={c.code}><span><b>{CAUSE_NAME[c.code] ?? c.code}</b>
          <small className="pb-sub">{FAULT_NAME[c.fault]} fault</small></span><span className="rca-cn num">{c.n} late<small>{usd(c.value)} of orders</small></span></li>)}</ol>
          : <p className="muted">No late deliveries.</p>}
      </Card>
      <Card title="Money lost by fault" sub={`cost lines dated in ${C.windowDays} days`}>
        {(['mstack', 'vendor', 'external'] as const).map(f => { const k = R.usdByFaultKind[f] || {};
          return <div key={f} className="rca-f"><div className="rca-fh"><b>{FAULT_NAME[f]}</b><span className="num">{usd(R.usdByFault[f])}</span></div>
            <div className="bar"><i style={{ width: `${(R.usdByFault[f] / maxFault) * 100}%`, background: f === 'mstack' ? 'var(--brand-primary)' : f === 'vendor' ? 'var(--seq-400)' : 'var(--seq-200)' }} /></div>
            <small className="pb-sub">{Object.entries(k).sort((a, b) => b[1] - a[1]).map(([kind, u]) => `${KIND[kind] ?? kind} ${usd(u)}`).join(' · ') || 'nothing'}</small></div>; })}
        {R.exposure.length ? <p className="read">Not counted as lost: {R.exposure.map(e => `${usd(e.usd)} ${KIND[e.kind] ?? e.kind} on BL ${e.ref}`).join(', ')}, {FAULT_NAME[R.exposure[0].fault]} fault. It could be charged and has not been.</p> : null}
        <div className="read pb-src">Every cost line carries its own fault: demurrage by its port cause (a TSCA hold is Mstack: certification is the importer of record's duty), detention to the 3PL, dock waits external, off-card invoice lines to the vendor.
          <Explain title="Money by fault" formula="sum of cost lines in the window, grouped by the fault of each line's cause" inputs={(['mstack', 'vendor', 'external'] as const).map(f => [FAULT_NAME[f], usd(R.usdByFault[f], 2)])} /></div>
      </Card>
    </div>

    <Card title="Late deliveries" sub={`${R.late.length} in ${C.windowDays} days`}>
      {R.late.length ? R.late.map(l => { const o = v.orders[l.order], od = orders.get(l.order)!;
        return <Item key={l.order} id={l.order} dot="bad" code={l.order} title={`${customerName(v, od.customer)}: ${l.daysLate} ${plural(l.daysLate ?? 0, 'day')} late`}
          sub={`${laneLabel(v, l.lane)} · ${causeText(l.causeLeg, l.causeCode)}`} k={l.fault ? FAULT_NAME[l.fault] : 'none'} ksub="fault">
          <KV rows={[['Promise', fmtDate(o.promise)], ['Delivered', <span key="d">{fmtDate(o.delivered)}<Ix title="Delivery vs promise" info={o.info} /></span>], ['Buffer at plan', `${o.buffer} d`]]} />
          <table className="pb-t rca-legs"><thead><tr><th>Leg</th><th className="n">Plan</th><th className="n">Took</th><th className="n">Over</th></tr></thead>
            <tbody>{o.legs.map(g => <tr key={g.leg} className={g.leg === l.causeLeg ? 'rca-cause' : ''}><td>{LEG_NAME[g.leg]}{g.leg === l.causeLeg ? <small className="pb-sub">cause leg</small> : null}</td>
              <td className="n">{g.plan} d</td><td className="n">{g.days} d</td><td className={`n ${g.overrun > 0 ? 'tx-bad' : ''}`}>{g.overrun > 0 ? '+' : ''}{g.overrun} d</td></tr>)}</tbody></table>
          <Link className="more" href={`/shipments?order=${l.order}`} prefetch={false}>Open the shipment</Link>
        </Item>; }) : <p className="muted">Nothing late.</p>}
    </Card>

    <Card title="Last 4 weeks" sub="OTD by week and the legs that made it late">
      <table className="pb-t">
        <thead><tr><th>Week</th><th className="n">Delivered</th><th className="n">On time</th><th className="rca-wb">OTD</th><th className="pb-hm">Late by leg</th></tr></thead>
        <tbody>{R.weeks.map(w => <tr key={w.start}><td>{fmtDate(w.start)} to {fmtDate(w.end)}<small className="pb-sub pb-mi">{Object.entries(w.byLeg).map(([g, n]) => `${LEG_NAME[g]} ${n}`).join(', ') || 'none late'}</small></td>
          <td className="n">{w.delivered}</td><td className="n">{w.onTime}</td>
          <td className="rca-wb"><span className="num">{w.otd == null ? 'Not enough data' : pct(w.otd)}</span>{w.otd != null ? <div className="bar"><i style={{ width: `${w.otd * 100}%`, background: 'var(--seq-400)' }} /></div> : null}</td>
          <td className="pb-hm">{Object.entries(w.byLeg).map(([g, n]) => `${LEG_NAME[g]} ${n}`).join(', ') || <span className="muted">none late</span>}</td></tr>)}</tbody>
      </table>
      <Group title="How the cause is picked" tone="muted">
        <p className="read">Each leg has a plan in days. For a late delivery, overruns are added leg by leg from origin; the leg where the running total passes the order&apos;s buffer is the cause. {Num(R.late.length)} late {plural(R.late.length, 'delivery', 'deliveries')} this window.</p>
      </Group>
    </Card>
  </div>;
}
