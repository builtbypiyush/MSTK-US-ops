import Link from 'next/link';
import { Page, Section, HowItWorks, Line, Facts, Term } from '@/components/Kit';
import { Explain } from '@/components/ui';
import { CAUSE_NAME, FAULT_NAME, Ix, LEG_NAME, Num, num, plural } from '@/components/PagesB';
import { termify } from '@/components/Closers';
import { getDb } from '@/lib/store';
import { getEngine, customerName, fmtDate, laneLabel, pct, usd } from '@/lib/selectors';

export const dynamic = 'force-dynamic';

const pts = (share: number) => (share * 100).toFixed(2);
const causeText = (leg: string | null, code: string | null) => { const c = code ? CAUSE_NAME[code] ?? code : '', g = leg ? LEG_NAME[leg] : '';
  return !g ? c : c.startsWith(g) ? c : `${g}: ${c}`; };
const KIND: Record<string, string> = { demurrage: 'demurrage', detention: 'detention', dock: 'dock waits', isf: 'ISF exposure', invoice: 'invoice lines off the card' };
const FAULTS = ['mstack', 'vendor', 'external'] as const;
const lc = (x: string) => x.toLowerCase().replace(/\btsca\b/g, 'TSCA').replace(/\bcbp\b/g, 'CBP');
const fw = (f: string) => (f === 'mstack' ? 'Mstack' : (FAULT_NAME[f] ?? f).toLowerCase());

export default async function Rca() {
  const v = getEngine(await getDb()), R = v.rca, C = v.C;
  const orders = new Map(v.db.orders.map(o => [o.id, o]));
  const hit = R.bars.filter(b => b.late).sort((a, b) => b.share - a.share);
  const faults = [...new Set(R.late.map(l => l.fault))];
  const title = R.otd == null ? `Not enough data: no deliveries in ${C.windowDays} days.`
    : !hit.length ? `${pct(R.otd)} on time: all ${R.delivered} deliveries made it.`
    : `${pct(R.otd, 0)} on time. ${hit.slice(0, 2).map((b, i) => (i ? `${LEG_NAME[b.leg].toLowerCase()} ${b.late}` : `${LEG_NAME[b.leg]} made ${b.late} late`)).join(', ')}.`;
  const worstFault = [...FAULTS].sort((a, b) => R.usdByFault[b] - R.usdByFault[a])[0];

  // axis: from 100% down to the next 10 below OTD, so small bars stay readable; the floor is labelled
  const floor = R.otd == null ? 0 : Math.max(0, Math.floor((R.otd * 100 - 1) / 10) * 10);
  const X = (p: number) => `${((p - floor) / (100 - floor)) * 100}%`;
  let top = 100;
  const steps = R.bars.map(b => { const from = top; top = from - b.share * 100; return { ...b, from, to: top }; });
  const maxFault = Math.max(1, ...Object.values(R.usdByFault));

  // one tile per fault: what each one's cost lines add up to in the window, and what they were
  const faultTile = (f: (typeof FAULTS)[number]) => { const k = Object.entries(R.usdByFaultKind[f] || {}).sort((a, b) => b[1] - a[1]);
    return { label: <>Lost, {fw(f)} fault</>, value: usd(R.usdByFault[f]), tone: R.usdByFault[f] ? 'bad' as const : 'good' as const,
      sub: k.length ? k.map(([kind]) => KIND[kind] ?? kind).join(', ') : 'nothing',
      help: <Explain title={`Lost, ${fw(f)} fault`} formula="sum of cost lines dated in the window whose cause is this fault" inputs={k.map(([kind, u]) => [KIND[kind] ?? kind, usd(u, 2)])} math={`${k.map(([, u]) => usd(u, 2)).join(' + ') || '0'} = ${usd(R.usdByFault[f], 2)}`} /> }; };
  return <Page className="rw2b" icon="rca" eyebrow="Why late" meta={`${fmtDate(R.window.start)} to ${fmtDate(R.window.end)}`} title={title}
    sub={<><Term k="RCA">Root cause</Term> per late delivery: one leg, one <Term k="Fault">fault</Term>.</>}
    nums={[
      { label: <>On time, <Term k="OTD" /></>, value: R.otd == null ? 'n/a' : pct(R.otd), tone: R.otd == null ? undefined : R.otd >= C.health.otd.good ? 'good' : R.otd <= C.health.otd.bad ? 'bad' : 'warn',
        sub: `${R.onTime} of ${R.delivered} delivered, ${R.late.length} late`, help: <Ix title="On time" info={R.info} /> },
      ...FAULTS.map(faultTile),
    ]}>
    <Section open title="Waterfall by leg" hint={<>in <Term k="Pts">points</Term> of deliveries, axis from {floor}%</>}>
      {R.otd == null ? <p className="muted">Not enough data: {R.delivered} delivered in {C.windowDays} days.</p> : <div className="rca-w" role="img" aria-label={`Waterfall from 100% to ${pct(R.otd)}`}>
        <div className="rca-row"><span className="rca-l">Delivered</span><span className="rca-track"><i className="rca-all" style={{ left: 0, width: '100%' }} /></span><span className="rca-v num">100.00%</span></div>
        {steps.map(s => <div key={s.leg} className={`rca-row ${s.late ? '' : 'rca-zero'}`}><span className="rca-l">{LEG_NAME[s.leg]}{s.late ? <small> {s.late} late</small> : null}</span>
          <span className="rca-track">{s.late ? <i className="rca-step" style={{ left: X(s.to), width: `calc(${X(s.from)} - ${X(s.to)})` }} /> : <i className="rca-tick" style={{ left: X(s.from) }} />}</span>
          <span className="rca-v num">{s.late ? `−${pts(s.share)}` : '0'}</span></div>)}
        <div className="rca-row rca-end"><span className="rca-l"><b>On time</b></span><span className="rca-track"><i className="rca-otd" style={{ left: 0, width: X(R.otd * 100) }} /></span>
          <span className="rca-v num"><b>{pct(R.otd, 2)}</b><Ix title="On time" info={R.info} /></span></div>
        <div className="rca-row rca-ax"><span /><span className="rca-track"><em style={{ left: 0 }}>{floor}%</em><em style={{ left: '50%' }}>{(floor + 100) / 2}%</em><em style={{ right: 0 }}>100%</em></span><span /></div>
      </div>}
    </Section>

    <Section title="Late deliveries" count={R.late.length} hint="one row per order, cause leg inside">
      {R.late.length ? R.late.map(l => { const o = v.orders[l.order], od = orders.get(l.order)!;
        return <Line key={l.order} id={l.order} tone="bad" code={l.order} title={`${customerName(v, od.customer)}: ${l.daysLate} ${plural(l.daysLate ?? 0, 'day')} late, ${lc(causeText(l.causeLeg, l.causeCode))}`}
          k={l.fault ? FAULT_NAME[l.fault] : 'none'} ksub="fault">
          <p className="muted">{laneLabel(v, l.lane)}</p>
          <Facts rows={[['Promise', fmtDate(o.promise)], ['Delivered', <span key="d">{fmtDate(o.delivered)} <Ix title="Delivery vs promise" info={o.info} /></span>], ['Buffer at plan', `${o.buffer} d`], ['Cause leg', LEG_NAME[l.causeLeg ?? ''] ?? 'none']]} />
          <div className="tw"><table className="pb-t rca-legs"><thead><tr><th>Leg</th><th className="n">Plan</th><th className="n">Took</th><th className="n">Over</th></tr></thead>
            <tbody>{o.legs.map(g => <tr key={g.leg} className={g.leg === l.causeLeg ? 'rca-cause' : ''}><td>{LEG_NAME[g.leg]}{g.leg === l.causeLeg ? <small className="pb-sub">cause leg</small> : null}</td>
              <td className="n">{g.plan} d</td><td className="n">{g.days} d</td><td className={`n ${g.overrun > 0 ? 'tx-bad' : ''}`}>{g.overrun > 0 ? '+' : ''}{g.overrun} d</td></tr>)}</tbody></table></div>
          <div className="kt-links"><Link className="more" href={`/shipments?order=${l.order}`} prefetch={false}>Open the shipment</Link></div>
        </Line>; }) : <p className="muted">Nothing late.</p>}
    </Section>

    <Section title="Top causes" count={R.topCauses.length < 3 ? `only ${num(R.topCauses.length)} this window` : R.topCauses.length} hint="by late deliveries">
      {R.topCauses.length ? R.topCauses.map(c => <Line key={c.code} tone="bad" code={c.n} title={`${CAUSE_NAME[c.code] ?? c.code}, ${fw(c.fault)} fault`}
        k={usd(c.value)} ksub="of orders" />) : <p className="muted">No late deliveries.</p>}
    </Section>

    <Section title="Money lost by fault" count={usd(FAULTS.reduce((a, f) => a + R.usdByFault[f], 0))} hint={`cost lines dated in ${C.windowDays} days`}>
      <div className="rca-fs">{FAULTS.map(f => { const k = R.usdByFaultKind[f] || {};
        return <div key={f} className="rca-f"><div className="rca-fh"><b>{FAULT_NAME[f]}</b><span className="num">{usd(R.usdByFault[f])}</span></div>
          <div className="bar"><i style={{ width: `${(R.usdByFault[f] / maxFault) * 100}%`, background: f === 'mstack' ? 'var(--brand-primary)' : f === 'vendor' ? 'var(--seq-400)' : 'var(--seq-200)' }} /></div>
          <small className="pb-sub">{Object.entries(k).sort((a, b) => b[1] - a[1]).map(([kind, u]) => `${KIND[kind] ?? kind} ${usd(u)}`).join(' · ') || 'nothing'}</small></div>; })}</div>
      {R.exposure.length ? <p className="muted">{termify(`Not counted as lost: ${R.exposure.map(e => `${usd(e.usd)} ${KIND[e.kind] ?? e.kind} on BL ${e.ref}`).join(', ')}, ${fw(R.exposure[0].fault)} fault. It could be charged and has not been.`)}</p> : null}
    </Section>

    <Section title="Last 4 weeks" count={R.weeks.length} hint="on time by week">
      <div className="tw"><table className="pb-t">
        <thead><tr><th>Week</th><th className="n">Delivered</th><th className="n">On time</th><th className="rca-wb">Share</th><th className="pb-hm">Late by leg</th></tr></thead>
        <tbody>{R.weeks.map(w => <tr key={w.start}><td>{fmtDate(w.start)} to {fmtDate(w.end)}<small className="pb-sub pb-mi">{Object.entries(w.byLeg).map(([g, n]) => `${LEG_NAME[g]} ${n}`).join(', ') || 'none late'}</small></td>
          <td className="n">{w.delivered}</td><td className="n">{w.onTime}</td>
          <td className="rca-wb"><span className="num">{w.otd == null ? 'Not enough data' : pct(w.otd)}</span>{w.otd != null ? <div className="bar"><i style={{ width: `${w.otd * 100}%`, background: 'var(--seq-400)' }} /></div> : null}</td>
          <td className="pb-hm">{Object.entries(w.byLeg).map(([g, n]) => `${LEG_NAME[g]} ${n}`).join(', ') || <span className="muted">none late</span>}</td></tr>)}</tbody>
      </table></div>
    </Section>

    <HowItWorks>
      <p><b>Cause leg.</b> Each leg has a plan in days. For a late delivery, overruns are added leg by leg from origin; the leg where the running total passes the order&rsquo;s buffer is the cause. {Num(R.late.length)} late {plural(R.late.length, 'delivery', 'deliveries')} this window{faults.length === 1 && faults[0] ? `, all ${fw(faults[0])} fault` : ''}.</p>
      <p><b>Fault.</b> Every cost line carries its own fault. Demurrage by its port cause (a <Term k="TSCA" /> hold is Mstack: certification is the importer of record&rsquo;s duty), detention to the <Term k="3PL" />, dock waits external, off-card invoice lines to the vendor.</p>
      <p><b>Axis.</b> Bars run from 100% down to the on-time share and add up exactly. The axis starts at {floor}%, not zero, so small bars stay readable.</p>
      <p><b>Exposure.</b> ISF penalties are shown apart from money lost: they could be charged and have not been. Demo data.</p>
    </HowItWorks>
  </Page>;
}
