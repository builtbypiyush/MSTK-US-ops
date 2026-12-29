import Link from 'next/link';
import { Item, KV } from '@/components/Atlas';
import { Card, Chip, Explain, PageHeader, toneOf } from '@/components/ui';
import { Group, Ix, num, plural } from '@/components/PagesB';
import { getDb } from '@/lib/store';
import { getEngine, customerName, fmtDate, fmtDateTime, laneLabel, pct, productName, rowHref, site, usd, vendorName } from '@/lib/selectors';

export const dynamic = 'force-dynamic';

const ALERT: Record<string, string> = { no_response: 'No response in 2 h', rejections: 'Rejected twice', bulk_not_booked: 'Bulk tank not booked 7 days before need date', pickup_late: 'Pickup over 2 h late' };
const MODE: Record<string, string> = { bulk: 'Bulk tank', FTL: 'FTL', LTL: 'LTL' };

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

  let head: string;
  if (flag) head = `${flag.title}${flag.redOrders.length ? `; ${num(flag.redOrders.length)} ${flagLane ? nodeName(flagLane.node) + ' ' : ''}${plural(flag.redOrders.length, 'order is', 'orders are')} now red` : ''}.`;
  else if (alerts.length) head = `${alerts.length} truck ${plural(alerts.length, 'leg has', 'legs have')} no carrier: ${ALERT[alerts[0][1][0].kind].toLowerCase()} on ${alerts[0][0]}.`;
  else if (below.length) head = `${below.length} ${plural(below.length, 'lane is', 'lanes are')} below ${pct(TC.bad, 0)} first-tender acceptance, led by ${laneLabel(v, below[0].l.id)} at ${pct(below[0].t.firstAcceptance)}.`;
  else head = `Every lane with tenders is at or above ${pct(TC.bad, 0)} first-tender acceptance.`;

  const lastMileRows = v.today.queue.filter(r => r.kind === 'appt' || r.kind === 'pod' || r.kind === 'osd' || r.also.some(k => k === 'appt' || k === 'pod' || k === 'osd'));
  const bar = (x: number | null) => <div className="trk-bar" role="img" aria-label={`first-tender acceptance ${pct(x)}`}>
    <i className={`tx-${toneOf('higher', x, TC.good, TC.bad)}`} style={{ width: `${(x ?? 0) * 100}%` }} />
    <b style={{ left: `${TC.bad * 100}%` }} /><b style={{ left: `${TC.good * 100}%` }} /></div>;

  return <div className="pb">
    <PageHeader eyebrow={`Trucks · last ${C.windowDays} days to ${fmtDate(v.asOf)}`} title={head}
      sub={<>First-tender acceptance is the share of loads the first carrier asked takes. Good at {pct(TC.good, 0)}, bad at {pct(TC.bad, 0)}. A leg alerts after {TC.noResponseHours} h with no answer, after {TC.maxRejections} rejections,
        when a bulk tank is not booked {TC.bulkLeadDays} days before it is needed, or when pickup runs {TC.pickupLateHours} h late.
        <span className="pb-src"> (Bulk tank carriers book 7 to 10 days ahead. National tender rejections were 15.87% on 18 Dec 2026: FreightWaves.)</span></>} />

    {flag ? <section className="trk-flag" id={flag.key}>
      <div className="trk-fh"><Chip tone="bad">Systemic</Chip> <b>{flag.whoName}</b> <span className="muted">· {flag.lane ? laneLabel(v, flag.lane) : ''}</span>
        <span className="trk-fk">{flag.events} of {flag.of}<small>tenders rejected</small></span></div>
      <ul className="why">{flag.why.map((w, i) => <li key={i}>{w}</li>)}</ul>
      {flag.redOrders.length ? <div className="trk-red">{flag.redOrders.map(o => { const ov = v.orders[o], od = orders.get(o)!;
        return <div key={o}><Link href={`/shipments?order=${o}`} prefetch={false}><b className="num">{o}</b> {customerName(v, od.customer)} · {productName(v, od.product)}</Link>
          <span className="tx-bad num"> {ov.slack} d slack</span><Ix title="Order slack" info={ov.info} /></div>; })}</div> : null}
      <div className="row" style={{ marginTop: 8 }}><span className="muted" style={{ fontSize: 13.5 }}>{usd(flag.stake)} of order value at risk<Ix title="Flag" info={flag.info} /></span>
        <Link className="more" href={`/patterns#${encodeURIComponent(flag.key)}`} prefetch={false}>Carrier brief on Patterns</Link></div>
      {tenderFlags.length > 1 ? <p className="read">Also flagged: {tenderFlags.slice(1).map(f => f.title).join('; ')}.</p> : null}
    </section> : null}

    <Card title="Legs with no truck" sub={`${alerts.length} live ${plural(alerts.length, 'alert')}`}>
      {alerts.length ? alerts.map(([lid, as], i) => { const l = legs.get(lid)!, o = orders.get(l.order)!, ov = v.orders[o.id];
        const ts = v.db.tenders.filter(t => t.leg === lid).sort((a, b) => a.seq - b.seq);
        return <Item key={lid} id={lid} open={i < 2} dot="bad" code={lid} title={`${MODE[l.mode]} for ${customerName(v, o.customer)}`}
          sub={as.map(a => ALERT[a.kind]).join(' · ')} k={<span className={ov.slack < 0 ? 'tx-bad' : ''}>{ov.slack} d</span>} ksub="slack">
          <KV rows={[
            ['Order', <Link key="o" href={`/shipments?order=${o.id}`} prefetch={false}>{o.id} · {productName(v, o.product)}</Link>],
            ['Route', `${site(v, l.from_site)?.name ?? l.from_site} to ${site(v, l.to_site)?.name ?? l.to_site}`],
            ['Needed at pickup', fmtDate(l.need_pickup)],
            ['Tenders', ts.map(t => `${vendorName(v, t.carrier)} ${t.response ?? 'no answer'}`).join('; ') || 'none sent'],
            ['Alert since', fmtDateTime(as[0].since)],
            ['Backup carriers', as[0].backups.length ? as[0].backups.map(b => vendorName(v, b)).join(', ') : 'None left: every bulk carrier on file has been asked'],
            ['Spot estimate', as[0].spot != null ? `${usd(as[0].spot)} (quote ${usd(l.quote_usd)})` : 'Not set for this lane'],
            ['Slack', <span key="s" className={ov.slack < 0 ? 'tx-bad' : ''}>{ov.slack} d<Ix title="Order slack" info={ov.info} /></span>],
          ]} />
        </Item>; }) : <p className="muted">Every open leg has a carrier.</p>}
    </Card>

    <Card title="First-tender acceptance by lane" sub={`worst first · lines at ${pct(TC.bad, 0)} and ${pct(TC.good, 0)}`}>
      <table className="pb-t trk-t">
        <thead><tr><th>Lane</th><th className="n pb-hm">Loads</th><th className="n pb-hm">Accepted first</th><th className="trk-bh">Acceptance</th><th className="n">Rejections</th></tr></thead>
        <tbody>{scored.map(({ l, t }) => <tr key={l.id} className={flag?.lane === l.id ? 'trk-hit' : ''}>
          <td><span className="code">{l.id}</span>{laneLabel(v, l.id)}{t.firstTenders < 5 ? <small className="pb-sub">only {t.firstTenders} {plural(t.firstTenders, 'load')}</small> : null}</td>
          <td className="n pb-hm">{t.firstTenders}</td><td className="n pb-hm">{t.firstAccepted}</td>
          <td className="trk-bh"><span className={`num tx-${toneOf('higher', t.firstAcceptance, TC.good, TC.bad)}`}>{pct(t.firstAcceptance, 0)}</span><Ix title="First-tender acceptance" info={t.info} />{bar(t.firstAcceptance)}</td>
          <td className="n">{t.rejections}<small className="pb-sub">of {t.tenders} sent</small></td></tr>)}</tbody>
      </table>
      {idle.length ? <p className="read">No tenders in {C.windowDays} days: {idle.map(r => `${r.l.id} ${laneLabel(v, r.l.id)}`).join('; ')}.</p> : null}
    </Card>

    <Card title="At the dock" sub="appointments, waits, POD and damage by lane">
      {lastMileRows.length ? <Group open title="Open now" count={lastMileRows.length} tone="warn" sub="appointments not confirmed, PODs missing, damage on POD">
        <ul className="trk-open">{lastMileRows.map(r => <li key={r.subject + r.kind}><Link href={rowHref(r)} prefetch={false}>{r.title}</Link><small className="pb-sub">{r.why[0]}</small></li>)}</ul>
      </Group> : null}
      <table className="pb-t">
        <thead><tr><th>Lane</th><th className="n pb-hm">Delivered</th><th className="n">Appointment 48 h ahead</th><th className="n">Dock over 2 h</th><th className="n pb-hm">Dock $</th><th className="n">POD in 24 h</th><th className="n pb-hm">Claims</th></tr></thead>
        <tbody>{laneRows.filter(r => r.m.delivered).sort((a, b) => (b.m.dockOver2hShare ?? 0) - (a.m.dockOver2hShare ?? 0)).map(({ l, m }) => <tr key={l.id}>
          <td><span className="code">{l.id}</span>{laneLabel(v, l.id)}<small className="pb-sub pb-mi">{m.delivered} delivered · {usd(m.dockUsd)} dock</small></td>
          <td className="n pb-hm">{m.delivered}</td>
          <td className="n">{pct(m.apptConfirmed, 0)}</td>
          <td className={`n ${(m.dockOver2hShare ?? 0) >= 0.5 ? 'tx-bad' : ''}`}>{m.dockOver2h}<small className="pb-sub">{pct(m.dockOver2hShare, 0)}</small></td>
          <td className="n pb-hm">{usd(m.dockUsd)}</td>
          <td className="n">{pct(m.pod24, 0)}</td>
          <td className="n pb-hm">{pct(m.claims, 1)}</td></tr>)}</tbody>
      </table>
      <div className="read">Counted on legs delivered in {C.windowDays} days.<Explain title="Dock and POD measures" formula={`Appointment 48 h ahead = appointments confirmed ${C.lifecycle.apptConfirmHours} h or more before the slot / legs with an appointment\nDock over 2 h = arrival to unload over ${C.dock.freeHours} h; $ = hours past ${C.dock.freeHours}, to the half hour, x ${usd(C.dock.ratePerHour)}\nPOD in 24 h = PODs back within ${C.lifecycle.podHours} h / legs delivered over ${C.lifecycle.podHours} h ago\nClaims = legs with OS&D / legs delivered`} />
        <span className="pb-src"> Dock detention is usually billed after 2 hours, and trucks wait longer than that at 39.3% of stops (ATRI). A good LTL claims ratio is {pct(C.claimsGood, 2)}.</span></div>
    </Card>
  </div>;
}
