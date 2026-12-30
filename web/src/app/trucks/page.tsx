import type { ReactNode } from 'react';
import Link from 'next/link';
import { Explain, toneOf } from '@/components/ui';
import { Page, Section, HowItWorks, Line, Facts, Why, Help, Term, shortTitle } from '@/components/Kit';
import { I } from '@/components/Cockpit';
import { flagShort, seg, whoShort } from '@/components/Closers';
import { QueueLine } from '@/components/QueueLine';
import { Ix, plural } from '@/components/PagesB';
import { getDb } from '@/lib/store';
import { getEngine, customerName, fmtDate, fmtDateTime, laneLabel, pct, productName, site, usd, vendorName } from '@/lib/selectors';

export const dynamic = 'force-dynamic';

const ALERT: Record<string, string> = { no_response: 'no response in 2 h', rejections: 'rejected twice', bulk_not_booked: 'bulk tank not booked 7 days ahead', pickup_late: 'pickup over 2 h late' };
const MODE: Record<string, string> = { bulk: 'Bulk tank', FTL: 'FTL', LTL: 'LTL' };
const p0 = (x: number | null | undefined) => (x == null ? 'n/a' : pct(x, 0));
const $ = (n: number | null | undefined) => (n == null ? 'n/a' : usd(n));
const d = (s: string | null | undefined) => (s ? fmtDate(s) : 'not set');
const whoS = (n: string | null | undefined) => (n ?? 'The carrier').split(' ')[0];

export default async function Trucks() {
  const v = getEngine(await getDb()), C = v.C, TC = C.tender;
  const legs = new Map(v.db.truck_legs.map(l => [l.id, l])), orders = new Map(v.db.orders.map(o => [o.id, o]));
  const nodeName = (id: string) => v.db.nodes.find(n => n.id === id)?.name ?? id;
  const tenderFlags = v.flags.filter(f => f.rule === 'carrier_lane' && f.cause === 'tender_rejected').sort((a, b) => b.redOrders.length - a.redOrders.length || b.stake - a.stake);
  const flag = tenderFlags[0];
  const flagLane = flag?.lane ? v.db.lanes.find(l => l.id === flag.lane) : null;
  const alerts = Object.entries(v.legAlerts).sort((a, b) => (a[1][0].since < b[1][0].since ? -1 : 1));
  const laneRows = v.db.lanes.filter(l => l.status === 'live').map(l => ({ l, t: v.lanes[l.id].tenders, m: v.lanes[l.id].lastMile }));
  const scored = laneRows.filter(r => r.t.firstTenders).sort((a, b) => a.t.firstAcceptance! - b.t.firstAcceptance! || b.t.rejections - a.t.rejections);
  const idle = laneRows.filter(r => !r.t.firstTenders);
  const below = scored.filter(r => r.t.firstAcceptance! < TC.bad);
  // every live lane, the same sum the Overview clock shows
  const offered = laneRows.reduce((a, r) => a + r.t.firstTenders, 0), took = laneRows.reduce((a, r) => a + r.t.firstAccepted, 0);
  const acc = offered ? took / offered : null;
  const lastMileRows = v.today.queue.filter(r => r.kind === 'appt' || r.kind === 'pod' || r.kind === 'osd' || r.also.some(k => k === 'appt' || k === 'pod' || k === 'osd'));

  let title: string, sub: ReactNode;
  if (flag) {
    const who = (flag.whoName ?? 'One carrier').split(' ')[0], n = flag.redOrders.length;
    title = `${who} rejected ${flag.events} of its ${flag.of} tenders${n ? `; ${n} ${plural(n, 'order')} red` : ''}.`;
    sub = <>{usd(flag.stake)} of order value at risk{flagLane ? ` on the ${nodeName(flagLane.node)} loads` : ''}, {fmtDate(flag.start)} to {fmtDate(flag.end)}.</>;
  } else if (alerts.length) {
    title = `${alerts.length} truck ${plural(alerts.length, 'leg has', 'legs have')} no carrier yet.`;
    sub = <>Oldest: {alerts[0][0]}, {ALERT[alerts[0][1][0].kind]}.</>;
  } else if (below.length) {
    title = `${below.length} ${plural(below.length, 'lane', 'lanes')} below ${pct(TC.bad, 0)} first carrier accepted.`;
    sub = <>Worst: {laneLabel(v, below[0].l.id)} at {p0(below[0].t.firstAcceptance)}.</>;
  } else {
    title = `Every lane at or above ${pct(TC.bad, 0)} first carrier accepted.`;
    sub = <>Loads the first carrier asked took, by lane, last {C.windowDays} days.</>;
  }

  const bar = (x: number | null) => <div className="trk-bar" role="img" aria-label={`first carrier accepted ${p0(x)}`}>
    <i className={`tx-${toneOf('higher', x, TC.good, TC.bad)}`} style={{ width: `${(x ?? 0) * 100}%` }} />
    <b style={{ left: `${TC.bad * 100}%` }} /><b style={{ left: `${TC.good * 100}%` }} /></div>;

  return <Page icon="trucks" eyebrow="Trucks" meta={`last ${C.windowDays} days to ${fmtDate(v.asOf)}`} title={title} sub={sub}
    nums={[
      { label: <Term k="First tender">First carrier accepted</Term>, value: p0(acc), tone: acc == null ? undefined : (toneOf('higher', acc, TC.good, TC.bad) as 'good' | 'warn' | 'bad'),
        sub: `${took} of ${offered} loads, every lane`,
        help: <I title="First carrier accepted, every lane" info={{ f: `First carrier accepted = loads the first carrier accepted / loads offered, every live lane, ${C.windowDays} days`, inputs: { accepted: took, tendered: offered }, calc: acc == null ? 'no tenders in window' : `${took} / ${offered} = ${pct(acc)}` }} /> },
      { label: 'Legs with no truck', value: alerts.length, tone: alerts.length ? 'bad' : 'good', sub: alerts.length ? `oldest since ${fmtDateTime(alerts[0][1][0].since)}` : 'every open leg covered' },
      { label: `Lanes below ${pct(TC.bad, 0)}`, value: below.length, tone: below.length ? 'bad' : 'good', sub: `of ${scored.length} with tenders` },
      { label: 'Open at the dock', value: lastMileRows.length, tone: lastMileRows.length ? 'warn' : 'good', sub: <>appointments, <Term k="POD">PODs</Term>, claims</> },
    ]}>

    <Section open title="Act now" count={tenderFlags.length + alerts.length || 'none'} hint="carrier patterns, then legs with no truck">
      {tenderFlags.map((f, i) => <Line key={f.key} id={f.key} open={i === 0} tone="bad" code="pattern" title={`${flagShort(f)}${f.lane ? `, ${seg(v, f.lane)}` : ''}`}
        k={<span className="tx-bad">{f.events} of {f.of}</span>} ksub={`rejected, ${fmtDate(f.start)} to ${fmtDate(f.end)}`}>
        {f.lane ? <p className="muted">{laneLabel(v, f.lane)}</p> : null}
        {f.lane ? (() => { const t = v.lanes[f.lane!].tenders; return <p>{whoS(f.whoName)} rejected {f.events} of the {f.of} tenders it got in those 7 days. Over {C.windowDays} days the first carrier accepted {t.firstAccepted} of {t.firstTenders} loads on the lane, every carrier: {pct(t.firstAcceptance)}.</p>; })() : null}
        <Why items={f.why.filter(w => !(f.redOrders.length && f.redOrders.every(o => w.includes(o))) && !/^\d+ tender rejections in \d+ days/.test(w))} />
        {f.redOrders.length ? <ul className="trk-red">{f.redOrders.map(o => { const ov = v.orders[o], od = orders.get(o)!;
          return <li key={o}><Link href={`/shipments/${o}`} prefetch={false}><b className="num">{o}</b> {customerName(v, od.customer)} · {productName(v, od.product)}</Link>
            <span className="tx-bad num"> {ov.slack} d slack</span><Ix title="Order slack" info={ov.info} /></li>; })}</ul> : null}
        <div className="kt-p">{usd(f.stake)} of order value at risk<Ix title="Flag" info={f.info} /></div>
        <div className="kt-links"><Link className="more" href={`/patterns#${encodeURIComponent(f.key)}`} prefetch={false}>Carrier brief on Patterns</Link></div>
      </Line>)}
      {alerts.map(([lid, as], i) => { const l = legs.get(lid)!, o = orders.get(l.order)!, ov = v.orders[o.id];
        const ts = v.db.tenders.filter(t => t.leg === lid).sort((a, b) => a.seq - b.seq);
        return <Line key={lid} id={lid} open={!tenderFlags.length && i === 0} tone="bad" code={lid} title={`Cover the ${(MODE[l.mode] ?? l.mode).toLowerCase().replace('ftl', 'FTL').replace('ltl', 'LTL')} for ${whoShort(customerName(v, o.customer))}: ${as.map(a => ALERT[a.kind].replace(/^bulk tank not booked/, 'not booked')).join(', ')}`}
          k={<span className={ov.slack < 0 ? 'tx-bad' : ''}>{ov.slack} d</span>} ksub={<Term k="Slack">slack</Term>}>
          <Facts rows={[
            ['Order', <Link key="o" href={`/shipments/${o.id}`} prefetch={false}>{o.id} · {productName(v, o.product)}</Link>],
            ['Mode', l.mode === 'bulk' ? 'Bulk tank' : <Term key="m" k={l.mode} />],
            ['Route', `${site(v, l.from_site)?.name ?? l.from_site} to ${site(v, l.to_site)?.name ?? l.to_site}`],
            ['Needed at pickup', d(l.need_pickup)],
            ['Tenders', ts.map(t => `${vendorName(v, t.carrier)} ${t.response ?? 'no answer'}`).join('; ') || 'none sent'],
            ['Alert since', fmtDateTime(as[0].since)],
            ['Backup carriers', as[0].backups.length ? as[0].backups.map(b => vendorName(v, b)).join(', ') : 'None left: every bulk carrier on file has been asked'],
            ['Spot estimate', as[0].spot != null ? `${usd(as[0].spot)} (quote ${l.quote_usd != null ? usd(l.quote_usd) : 'none'})` : 'Not set for this lane'],
            [<>Slack<Ix title="Order slack" info={ov.info} /></>, <span key="s" className={ov.slack < 0 ? 'tx-bad' : ''}>{ov.slack} d</span>],
          ]} />
        </Line>; })}
      {!tenderFlags.length && !alerts.length ? <p className="muted">No carrier pattern and every open leg has a carrier.</p> : null}
    </Section>

    <Section title="First carrier accepted, by lane" count={`${scored.length} lanes`} hint="worst first">
      <div className="kt-p muted">Bars marked at {pct(TC.bad, 0)} and {pct(TC.good, 0)}.<Help title="Bands">Green at {pct(TC.good, 0)} or more. Red at {pct(TC.bad, 0)} or less. Amber between.</Help></div>
      <div className="tw"><table className="pb-t trk-t">
        <thead><tr><th>Lane</th><th className="n pb-hm">Loads</th><th className="n pb-hm">Accepted</th><th className="trk-bh">First carrier accepted</th><th className="n">Rejections</th></tr></thead>
        <tbody>{scored.map(({ l, t }) => <tr key={l.id} className={flag?.lane === l.id ? 'trk-hit' : ''}>
          <td>{laneLabel(v, l.id)}{t.firstTenders < 5 ? <small className="pb-sub">only {t.firstTenders} {plural(t.firstTenders, 'load')}</small> : null}</td>
          <td className="n pb-hm">{t.firstTenders}</td><td className="n pb-hm">{t.firstAccepted}</td>
          <td className="trk-bh"><span className={`num tx-${toneOf('higher', t.firstAcceptance, TC.good, TC.bad)}`}>{pct(t.firstAcceptance)}</span><Ix title="First carrier accepted" info={t.info} />{bar(t.firstAcceptance)}</td>
          <td className="n">{t.rejections}<small className="pb-sub">of {t.tenders} sent</small></td></tr>)}</tbody>
      </table></div>
      {idle.length ? <p className="muted">No tenders in {C.windowDays} days: {idle.map(r => laneLabel(v, r.l.id)).join('; ')}.</p> : null}
    </Section>

    <Section title="At the dock" count={lastMileRows.length ? `${lastMileRows.length} open` : 'none open'} hint="appointments, waits, PODs and damage by lane">
      {lastMileRows.map(r => <QueueLine key={r.subject + r.kind} v={v} r={r} />)}
      <div className="tw"><table className="pb-t">
        <thead><tr><th>Lane</th><th className="n pb-hm">Delivered</th><th className="n">Appointment 48 h ahead</th><th className="n">Dock over 2 h</th><th className="n pb-hm">Dock $</th><th className="n">POD in 24 h</th><th className="n pb-hm">Claims</th></tr></thead>
        <tbody>{laneRows.filter(r => r.m.delivered).sort((a, b) => (b.m.dockOver2hShare ?? 0) - (a.m.dockOver2hShare ?? 0)).map(({ l, m }) => <tr key={l.id}>
          <td>{laneLabel(v, l.id)}<small className="pb-sub pb-mi">{m.delivered} delivered · {$(m.dockUsd)} dock</small></td>
          <td className="n pb-hm">{m.delivered}</td>
          <td className="n">{p0(m.apptConfirmed)}</td>
          <td className={`n ${(m.dockOver2hShare ?? 0) >= 0.5 ? 'tx-bad' : ''}`}>{m.dockOver2h}<small className="pb-sub">{p0(m.dockOver2hShare)}</small></td>
          <td className="n pb-hm">{$(m.dockUsd)}</td>
          <td className="n">{p0(m.pod24)}</td>
          <td className="n pb-hm">{m.claims == null ? 'n/a' : pct(m.claims, 1)}</td></tr>)}</tbody>
      </table></div>
      <div className="kt-p muted">Counted on legs delivered in {C.windowDays} days.<Explain title="Dock and POD measures" formula={`Appointment 48 h ahead = appointments confirmed ${C.lifecycle.apptConfirmHours} h or more before the slot / legs with an appointment\nDock over 2 h = arrival to unload over ${C.dock.freeHours} h; $ = hours past ${C.dock.freeHours}, to the half hour, x ${usd(C.dock.ratePerHour)}\nPOD in 24 h = PODs back within ${C.lifecycle.podHours} h / legs delivered over ${C.lifecycle.podHours} h ago\nClaims = legs with OS&D / legs delivered`} /></div>
    </Section>

    <HowItWorks>
      <p><b>First carrier accepted.</b> The share of loads the first carrier asked took. Good at {pct(TC.good, 0)}, bad at {pct(TC.bad, 0)}. National tender rejections were 15.87% on 18 Dec 2026 (FreightWaves).</p>
      <p><b>Leg alerts.</b> A leg alerts after {TC.noResponseHours} h with no answer, after {TC.maxRejections} rejections, when a bulk tank is not booked {TC.bulkLeadDays} days before it is needed, or when pickup runs {TC.pickupLateHours} h late. Bulk tank carriers book 7 to 10 days ahead.</p>
      <p><b>Dock.</b> Dock detention is usually billed after 2 hours, and trucks wait longer than that at 39.3% of stops (ATRI). A good <Term k="LTL" /> claims ratio is {pct(C.claimsGood, 2)}.</p>
      <p>Demo data. Every company, carrier and number here is made up.</p>
    </HowItWorks>
  </Page>;
}
