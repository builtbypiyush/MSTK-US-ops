import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader, Card, Chip } from '@/components/ui';
import { I, ct, laneShort, placeName, stakeText, TIER, STEPS, STEP_LABEL, LEG_LABEL, DOC_LABEL, HOLD_LABEL, ESC_WHO, escText, slaText } from '@/components/Cockpit';
import { CAUSE_NAME } from '@/components/PagesB';
import { getDb } from '@/lib/store';
import { getEngine, usd, pct, fmtDate, fmtDateTime, signed, rowHref, tone, escTone, tierTone, vendorName, customerName, productName, type View } from '@/lib/selectors';
import type { OrderView, TodayRow } from '@/lib/engine';

export const dynamic = 'force-dynamic';

const ALERT: Record<string, string> = { no_response: 'Tender with no response', rejections: 'Tender rejections', bulk_not_booked: 'Bulk tank not booked', pickup_late: 'Pickup late' };
const FAULT: Record<string, string> = { mstack: 'Mstack', vendor: 'vendor', external: 'external' };
const od = (s: string) => Date.parse(s.slice(0, 10) + 'T00:00:00Z') / 864e5;

function Timeline({ v, o }: { v: View; o: OrderView }) {
  const L = o.legs; if (!L.length) return null;
  const today = v.now.slice(0, 10), endAt = o.delivered ?? o.predicted ?? L[L.length - 1].end;
  const t0 = od(L[0].start), t1 = Math.max(od(endAt), od(o.promise), od(today)) + 1, span = t1 - t0 || 1;
  const x = (d: string) => `${((od(d) - t0) / span) * 100}%`;
  const w = (a: number) => `${(a / span) * 100}%`;
  // axis labels: keep them inside the track (left-aligned near the start, right-aligned near the end)
  const pos = (d: string) => (od(d) - t0) / span, al = (d: string) => (pos(d) > 0.8 ? 'r' : pos(d) < 0.15 ? 'l' : '');
  const cause = o.causeLeg;
  return <div className="sd-tl" role="table" aria-label="Legs against standard">
    <div className="sd-tl-r sd-tl-h" role="row"><span role="columnheader">Leg</span><span role="columnheader" className="desk-only">Dates</span>
      <span role="columnheader" className="sd-tl-axis"><i className={al(today)} style={{ left: x(today) }}>today {fmtDate(today)}</i><i className={`pr ${al(o.promise)}`} style={{ left: x(o.promise) }}>promise {fmtDate(o.promise)}</i></span>
      <span role="columnheader" className="n">Days vs std</span></div>
    {L.map(g => <div key={g.leg} className={`sd-tl-r ${g.leg === cause ? 'cause' : ''}`} role="row">
      <span role="cell"><b>{LEG_LABEL[g.leg] ?? g.leg}</b>{g.leg === cause ? <Chip tone={o.status === 'open' && o.slack < 0 ? 'bad' : 'warn'}>cause leg</Chip> : null}
        {g.note ? <small>{g.note.replace(/\btsca\b/, 'TSCA').replace(/\bxray\b/, 'X-ray').replace(/\bdocs\b/, 'document')}</small> : null}</span>
      <span role="cell" className="desk-only muted num">{fmtDate(g.start)} to {fmtDate(g.end)}</span>
      <span role="cell" className="sd-tl-bar">
        <i className="std" style={{ left: x(g.start), width: w(Math.max(g.plan, 0.25)) }} />
        <i className={`act ${g.predicted ? 'pred' : ''}`} style={{ left: x(g.start), width: w(Math.max(Math.min(g.days, g.plan), 0.25)) }} />
        {g.overrun > 0 ? <i className="over" style={{ left: `calc(${x(g.start)} + ${w(g.plan)})`, width: w(g.overrun) }} /> : null}
        <i className="now" style={{ left: x(today) }} /><i className="prom" style={{ left: x(o.promise) }} />
      </span>
      <span role="cell" className="n num" title={`${g.days} d against a ${g.plan} d standard`}>{Math.round(g.days)}d / {g.plan}{g.overrun >= 0.5 ? <b className="tx-bad"> +{Math.round(g.overrun)}</b> : g.overrun <= -0.5 ? <span className="tx-good"> {Math.round(g.overrun)}</span> : null}</span>
    </div>)}
    <div className="legend"><span><i style={{ background: 'var(--border-intense)' }} />standard</span><span><i style={{ background: 'var(--seq-500)' }} />actual</span>
      <span><i style={{ background: 'var(--seq-300)' }} />predicted</span><span><i style={{ background: 'var(--bad)' }} />over standard</span></div>
  </div>;
}

export default async function Shipment({ params }: { params: Promise<{ id: string }> }) {
  const { id: raw } = await params, id = decodeURIComponent(raw);
  const v = getEngine(await getDb());
  // a BL, a container or an order id all open this page
  const cont = v.db.containers.find(c => c.id === id);
  const ord0 = v.orders[id] ? v.db.orders.find(o => o.id === id)! : null;
  const blId = v.db.bills.some(b => b.id === id) ? id : cont ? cont.bl : ord0?.bl ?? null;
  const bill = blId ? v.db.bills.find(b => b.id === blId)! : null;
  if (!bill && !ord0) notFound();
  const conts = bill ? v.db.containers.filter(c => c.bl === bill.id) : [];
  const orderIds = ord0 ? [ord0.id] : bill ? v.db.orders.filter(o => o.bl === bill.id || o.id === bill.order).map(o => o.id) : [];
  const orders = [...new Set(orderIds)].map(o => v.orders[o]);
  const o = orders[0] ?? null, orow = o ? v.db.orders.find(x => x.id === o.id)! : null;
  const laneId = bill?.lane ?? o!.lane;
  const legs = v.db.truck_legs.filter(l => orderIds.includes(l.order));
  const gate = bill ? v.bills[bill.id].gate : null, isf = bill ? v.bills[bill.id].isf : null;
  const holds = bill ? v.holds.filter(h => h.bl === bill.id) : [], hold = holds.find(h => h.open) ?? null;
  const clocks = conts.map(c => ({ c, k: v.containers[c.id].clocks, b: v.containers[c.id].board }));
  const ids = new Set([...(bill ? [bill.id] : []), ...orderIds, ...conts.map(c => c.id), ...legs.map(l => l.id)]);
  const invoices = Object.values(v.invoices).filter(a => { const r = v.db.invoices.find(i => i.id === a.id)!; return ids.has(r.ref); });
  const invIds = new Set(invoices.map(a => a.id));
  const rows: TodayRow[] = v.today.queue.filter(r => { const [k, ...rest] = r.subject.split(':'), s = rest.join(':');
    if (k === 'bl' || k === 'order') return ids.has(s);
    if (k === 'inv') return invIds.has(s);
    const f = v.flags.find(x => x.key === s); return !!f && f.shipments.some(x => ids.has(x)); });
  const blRow = rows.find(r => r.subject === `bl:${bill?.id}` && r.clocks) ?? null, bc = blRow?.clocks ?? null;
  const holdRow = hold ? v.today.queue.find(r => r.hold === hold.id) ?? null : null, holdSla = holdRow ? slaText(holdRow) : null;
  const prodId = bill?.product ?? orow!.product, cust = o ? customerName(v, o.customer) : null;
  const atPort = clocks.filter(x => x.k.atPort && x.k.carrier);

  // headline: the one thing about this shipment that costs time or money now
  const burn = bc ? `${usd(bc.burnPerDay)} a day` : atPort[0]?.k.burnPerDay != null ? `${usd(atPort[0].k.burnPerDay)} a day${atPort.length > 1 ? ' per container' : ''}` : null;
  const lfd = bc?.carrierLfd ?? atPort[0]?.k.carrier?.lfd ?? null;
  const past = atPort.filter(x => x.k.carrier!.daysToLfd != null && x.k.carrier!.daysToLfd < 0);
  const det = clocks.find(x => x.k.detention?.open);
  const cg = o ? o.legs.find(g => g.leg === o.causeLeg) : null;
  const dis = invoices.find(a => a.dispute) ?? null;
  const ddc = [...clocks].sort((a, b) => (b.k.total ?? 0) - (a.k.total ?? 0)).find(x => (x.k.total ?? 0) > 0) ?? null;
  const stockStep = (st: string | null) => (st === 'pod' || st === 'delivered' || st === 'empty_returned' ? 'received into 3PL stock' : st ? STEP_LABEL[st].toLowerCase() : 'booked');
  let head: string;
  if (hold) head = `${HOLD_LABEL[hold.type]} hold open ${Math.round(hold.ageHours ?? 0)} hours, ${escText(hold.level)}` + (lfd && lfd < hold.projectedRelease! ? `; carrier LFD ${fmtDate(lfd)} will pass before release on ${fmtDate(hold.projectedRelease)}, ${usd(hold.ddProjected)} projected.` : lfd ? `; release projected ${fmtDate(hold.projectedRelease)}, carrier LFD ${fmtDate(lfd)}.` : '.');
  else if (isf?.violation) head = `ISF filed ${isf.hoursBefore} hours before load, under the 24-hour rule: ${usd(isf.exposure)} exposure.`
  else if (o && o.status === 'open' && o.slack < 0) head = `${cust} order is ${-o.slack} days short of the ${fmtDate(o.promise)} promise${cg ? `; ${LEG_LABEL[cg.leg].toLowerCase()} runs ${Math.round(cg.overrun)} days over standard` : ''}.`;
  else if (past.length) head = `${past.length} container${past.length > 1 ? 's' : ''} still at the terminal after carrier LFD ${fmtDate(past[0].k.carrier!.lfd)}${burn ? `, burning ${burn}` : ''}.`;
  else if (atPort.length && lfd) head = `At the terminal: carrier LFD ${fmtDate(lfd)}${burn ? `, then ${burn}` : ''}${o?.predicted ? `; delivers ${fmtDate(o.predicted)}` : ''}.`;
  else if (det) head = `Empty due back by ${fmtDate(det.k.detention!.lfd)}, then ${usd(det.k.burnPerDay)} a day detention.`;
  else if (gate && !gate.readyForClearance && !bill?.ata && gate.now.status !== 'green') head = `Document gate ${gate.now.status}, ${gate.now.passing} of 7 by ${fmtDate(gate.gateDate)}: ${gate.now.docs.find(d => !d.ok)?.why ?? 'a document is missing'}.`
  else if (dis) head = `${o?.status === 'delivered' ? `Delivered ${fmtDate(o.delivered)}, but invoice` : 'Invoice'} ${dis.id} is ${pct(dis.variance)} over quote with ${dis.unapproved.length} line${dis.unapproved.length > 1 ? 's' : ''} off the rate card.`
  else if (o && o.status === 'open') head = `On plan: delivers ${fmtDate(o.predicted)}, ${o.slack} days inside the ${fmtDate(o.promise)} promise.`;
  else if (o) head = `Delivered ${fmtDate(o.delivered)}, ${o.onTime ? 'on time' : `${o.daysLate} day${o.daysLate === 1 ? '' : 's'} late`}${!o.onTime && cg ? `; ${LEG_LABEL[cg.leg].toLowerCase()} cost it` : ''}.`;
  else if (ddc) head = `Stock BL, ${stockStep(ddc.b.step)}; ${ddc.c.id} ran up ${usd(ddc.k.total)} in D&D${ddc.k.detention?.charged ? `, ${ddc.k.detention.charged} days of detention` : ''}.`
  else { const b = clocks[0]?.b; head = b?.step ? `Stock BL, ${stockStep(b.step)}${b.stuck ? `, ${b.daysInStep} days against a ${b.limit}-day limit` : ''}.` : 'Stock BL, booked.'; }

  // a red order with matching stock at its 3PL gets the "ship from stock" option
  const devan = v.db.lanes.find(l => l.id === laneId)?.devan_site, stock = devan ? v.db.sites.find(s => s.id === devan)?.stock.find(s => s.product === prodId && s.kg > 0) : null;
  const eyebrow = [bill ? `BL ${bill.id}` : `Order ${o!.id}`, laneShort(v, laneId), cust].filter(Boolean).join(' · ');
  const step = (c: string) => v.containers[c].board;
  const ms = (c: string) => v.db.milestones.filter(m => m.container === c).sort((a, b) => a.seq - b.seq);
  const focus = cont?.id ?? conts[0]?.id ?? null;

  return <div className="sd">
    <PageHeader eyebrow={eyebrow} title={head} sub={<>{productName(v, prodId)}{bill ? `, ${conts.length} x ${conts[0]?.type ?? ''} from ${bill.shipper ? vendorName(v, bill.shipper) : placeName(v, v.db.lanes.find(l => l.id === laneId)!.origin)}` : ', ships from 3PL stock'}.
      {bill ? ` ${vendorName(v, bill.carrier)}, ${bill.vessel} ${bill.voyage}. ETA ${fmtDate(bill.eta_current)}${bill.ata ? `, arrived ${fmtDate(bill.ata)}` : ''}.` : ''}</>} />

    <dl className="sd-facts">
      {o ? <>
        <div><dt>Customer</dt><dd>{cust}</dd></div>
        <div><dt>Order</dt><dd>{o.id}, {usd(o.value)}</dd></div>
        <div><dt>Promise</dt><dd>{fmtDate(o.promise)}</dd></div>
        <div><dt>{o.status === 'open' ? 'Predicted' : 'Delivered'}</dt><dd>{fmtDate(o.predicted ?? o.delivered)}</dd></div>
        <div><dt>Slack <I title="Order slack" info={o.info} /></dt><dd className={`tx-${tone(o.band)}`}>{o.status === 'open' ? signed(o.slack) : o.onTime ? 'on time' : `${o.daysLate} d late`}</dd></div>
        <div><dt>Escalation</dt><dd>{o.escalation ? <><Chip tone={ct(escTone(o.escalation))}>{o.escalation}</Chip> <small className="muted">{ESC_WHO[o.escalation]}</small></> : hold ? <><Chip tone={ct(escTone(hold.level))}>{hold.level} hold</Chip> <small className="muted">{ESC_WHO[hold.level!]}</small></> : 'none'}</dd></div>
      </> : <div><dt>Kind</dt><dd>Stock BL, refills the 3PL</dd></div>}
    </dl>

    {o && o.status === 'open' && o.slack < 0 && stock ? <p className="by pin">Option: split the order and cover the first part from {placeName(v, devan!)} 3PL stock: {stock.note}.</p> : null}

    {orders.map(x => <Card key={x.id} title="Legs against standard" sub={`${x.id}${x.source === 'stock' ? ', from stock' : ''} · plan vs ${x.status === 'open' ? 'actual and predicted' : 'actual'}`}>
      <Timeline v={v} o={x} />
      <div className="read">{x.causeLeg ? <>Cause leg: <b>{LEG_LABEL[x.causeLeg].toLowerCase()}</b>{x.causeCode ? `, ${(CAUSE_NAME[x.causeCode] ?? x.causeCode).toLowerCase().replace('tsca', 'TSCA').replace('cbp', 'CBP')}` : ''}{x.fault ? `, ${FAULT[x.fault] ?? x.fault} fault` : ''}{x.causeCode === 'tsca' ? " (TSCA certification is the importer of record's duty)" : ''}. </> : 'No leg over standard. '}
        Buffer at booking {x.buffer} days. <I title="Predicted delivery and slack" info={x.info} /></div>
    </Card>)}

    {focus ? <Card title="Container steps" sub={conts.length > 1 ? `${conts.length} containers move together; showing ${focus}` : focus}>
      <ol className="sd-steps">{ms(focus).map(m => { const b = step(focus), cur = m.step === b.step;
        return <li key={m.step} className={m.actual ? (cur ? `cur ${b.stuck ? 'late' : ''}` : 'done') : ''}>
          <b>{STEP_LABEL[m.step]}</b><span className="num">{m.actual ? fmtDate(m.actual) : `plan ${fmtDate(m.planned)}`}</span></li>; })}</ol>
      {conts.length > 1 ? <p className="read sd-ids">{conts.map((c, i) => <span key={c.id}>{i ? ', ' : ''}{c.id === focus ? <b>{c.id}</b> : <Link href={`/shipments/${c.id}`} prefetch={false}>{c.id}</Link>}</span>)}
        {' · '}on step {step(focus).seq ?? 0} of {STEPS.length}{step(focus).stuck ? `, ${step(focus).daysInStep} days in it against a ${step(focus).limit}-day limit` : ''}.</p> : null}
    </Card> : null}

    {gate ? <Card title="Document gate" sub={`ETA −5 = ${fmtDate(gate.gateDate)}`}>
      <div className="why">{gate.atGate ? <>At the gate: <Chip tone={ct(tone(gate.atGate.status))}>{gate.atGate.passing} of 7, {gate.atGate.status}</Chip> </> : 'Gate date not reached. '}
        Now: <Chip tone={ct(tone(gate.now.status))}>{gate.now.passing} of 7, {gate.now.status}</Chip> {gate.readyForClearance ? 'Ready for clearance.' : 'Not ready for clearance.'} <I title="Document readiness" info={gate.info} /></div>
      <ul className="gate">{gate.now.docs.map(d => <li key={d.type} className={d.ok ? 'ok' : 'no'}>{DOC_LABEL[d.type] ?? d.type}{d.why ? <span className="tx-bad">: {d.why}</span> : null}</li>)}</ul>
      {isf ? <div className="read">ISF {isf.filed ? `filed ${fmtDateTime(isf.filed)}, ${isf.hoursBefore} h before load` : 'not filed'}{isf.violation ? <span className="tx-bad">: under 24 h, {usd(isf.exposure)} exposure</span> : isf.bufferMiss ? <span className="tx-warn">: inside the 48 h buffer</span> : ''}. <I title="ISF timing" info={isf.info} /></div> : null}
    </Card> : null}

    {bill ? <Card title="Free time and D&D" sub="terminal, carrier and detention clocks">
      {bc ? <p className="why">{bc.carrierFreeDay > bc.carrierFreeDays ? <><b>{bc.carrierFreeDays} free days ended {fmtDate(bc.carrierLfd)}, {bc.carrierFreeDay - bc.carrierFreeDays} {bc.carrierFreeDay - bc.carrierFreeDays === 1 ? 'day' : 'days'} charged</b>,</> : <>Carrier free day <b>{bc.carrierFreeDay} of {bc.carrierFreeDays}</b>, carrier LFD <b>{fmtDate(bc.carrierLfd)}</b>,</>} terminal LFD {fmtDate(bc.terminalLfd)}. {usd(bc.burnPerDay)} a day once LFD passes; {usd(bc.ddToDate)} accrued so far.</p> : null}
      {holdRow?.heldNote ? <p className="why"><b>{holdRow.heldNote}.</b></p> : null}
      {hold ? <div className="sd-hold"><b>{HOLD_LABEL[hold.type]} hold</b>, opened {fmtDateTime(hold.openedAt)}, {holdSla ?? `open ${Math.round(hold.ageHours ?? 0)}h`}, <Chip tone={ct(escTone(hold.level))}>{hold.level}</Chip> <small className="muted">{ESC_WHO[hold.level!]}</small>
        <div className="why">{v.db.holds.find(h => h.id === hold.id)?.reason}. Projected release {fmtDate(hold.projectedRelease)}, gate-out {fmtDate(hold.projectedGateOut)}, D&D by then {usd(hold.ddProjected)}. <I title="Hold projection" info={hold.info} /></div>
        {hold.type === 'tsca' ? <div className="muted" style={{ fontSize: 12.5 }}>CBP holds TSCA cargo up to 48h, then turns it over to EPA (19 CFR 12.122). Release under bond is possible while the certification is fixed (19 CFR 12.123(b)).</div> : null}</div> : null}
      {clocks.some(x => x.k.terminal) ? <div className="tw"><table>
        <thead><tr><th>Container</th><th>Terminal LFD</th><th>Carrier LFD</th><th className="hide-m">Detention LFD</th><th className="n">D&D to date</th><th className="n">Next day</th></tr></thead>
        <tbody>{clocks.map(({ c, k }) => <tr key={c.id} className={c.id === cont?.id ? 'sd-sel' : ''}>
          <td><Link href={`/shipments/${c.id}`} prefetch={false}>{c.id}</Link> <span className="muted">{c.type}</span></td>
          <td className="num">{k.terminal ? <>{fmtDate(k.terminal.lfd)} <span className="muted">{k.terminal.free} free</span><I title="Terminal clock" info={k.terminal.info} /></> : <span className="muted">at sea</span>}</td>
          <td className="num">{k.carrier ? <>{fmtDate(k.carrier.lfd)} <span className={k.carrier.daysToLfd != null && k.carrier.daysToLfd <= 1 ? 'tx-bad' : 'muted'}>{k.carrier.freeDay != null && k.atPort ? (k.carrier.freeDay > k.carrier.free ? `${k.carrier.free} free days ended, ${k.carrier.charged} charged` : `free day ${k.carrier.freeDay} of ${k.carrier.free}`) : `${k.carrier.free} free`}</span><I title="Carrier clock" info={k.carrier.info} /></> : <span className="muted">at sea</span>}</td>
          <td className="num hide-m">{k.detention ? <>{fmtDate(k.detention.lfd)} <span className="muted">{k.detention.open ? 'out' : 'back'}</span><I title="Detention clock" info={k.detention.info} /></> : <span className="muted">not out yet</span>}</td>
          <td className="n">{usd(k.total)}<I title="D&D total" info={k.info} /></td>
          <td className="n">{k.burnPerDay != null && (k.atPort || k.detention?.open) ? <>{usd(k.burnPerDay)}{k.burnInfo ? <I title="Next charged day" info={{ f: 'The $ for the next charged day; inside free time, the $ a day once LFD passes', inputs: {}, calc: k.burnInfo }} /> : null}</> : <span className="muted">none</span>}</td>
        </tr>)}</tbody></table></div> : <p className="read">Clocks start at discharge. {bill.ata ? '' : `Due ${fmtDate(bill.eta_current)}.`}</p>}
      <p className="read muted" style={{ fontSize: 12.5 }}>Terminal: 7 free days, then $35.79 a day for a 20ft (Port Houston tariff). Carrier: free days per Settings, then $300, $345, $395 a day for dry boxes, or the tank rate in the table (Maersk 2026 tariff). Tank rates assume carrier equipment; a shipper-owned tank (SOC) pays the lessor&rsquo;s per diem instead.</p>
    </Card> : null}

    {legs.length ? <Card title="Truck legs" sub={`${legs.length} from the 3PL to the customer`}>
      <div className="tw"><table><thead><tr><th>Leg</th><th>Carrier</th><th className="hide-m">Pickup</th><th>Appointment</th><th className="hide-m">POD</th></tr></thead>
        <tbody>{legs.map(l => { const al = v.legAlerts[l.id] || [], ov = v.orders[l.order];
          const pk = ov && ov.status === 'open' ? ov.legs.find(g => g.leg === 'pickup') : undefined;   // the order's predicted pickup, so the table and the timeline agree
          return <tr key={l.id}><td><Link href={`/trucks#${l.id}`} prefetch={false}>{l.id}</Link> <span className="muted">{l.mode}</span>{al.length ? <div className="tx-bad" style={{ fontSize: 12.5 }}>{al.map(a => ALERT[a.kind] ?? a.kind).join(', ')}</div> : null}</td>
            <td>{l.carrier ? vendorName(v, l.carrier) : <span className="tx-bad">not covered</span>}</td>
            <td className="num hide-m">{l.pickup_at ? fmtDateTime(l.pickup_at) : pk?.predicted ? `predicted ${fmtDate(pk.start)}` : l.pickup_planned_at ? `plan ${fmtDate(l.pickup_planned_at)}` : l.need_pickup ? `need ${fmtDate(l.need_pickup)}` : 'not set'}</td>
            <td className="num">{l.appt_at ? fmtDateTime(l.appt_at) : <span className="muted">not set</span>}{l.appt_at ? <span className="muted">{l.appt_confirmed_at ? ' confirmed' : ' unconfirmed'}</span> : null}</td>
            <td className="num hide-m">{l.pod_at ? fmtDate(l.pod_at) : l.delivered_at ? <span className="tx-warn">missing</span> : <span className="muted">not yet</span>}</td></tr>; })}</tbody></table></div>
    </Card> : null}

    <Card title="Invoices" sub={invoices.length ? `${invoices.length} on this shipment` : 'none yet'}>
      {invoices.length ? <div className="tw"><table><thead><tr><th>Invoice</th><th className="hide-m">Vendor</th><th className="n">Quote</th><th className="n">Invoiced</th><th className="n">Variance</th><th>Status</th></tr></thead>
        <tbody>{invoices.map(a => <tr key={a.id}><td><Link href={`/freight-audit#${a.id}`} prefetch={false}>{a.id}</Link> <span className="muted">{a.kind}</span></td>
          <td className="hide-m">{vendorName(v, a.vendor)}</td><td className="n">{usd(a.quote)}</td><td className="n">{usd(a.invoiced)}</td>
          <td className={`n ${a.flagged ? 'tx-bad' : ''}`}>{pct(a.variance)}<I title="Invoice variance" info={a.info} /></td>
          <td>{a.dispute ? <Chip tone="bad">dispute</Chip> : a.review ? <Chip tone="warn">review</Chip> : <span className="muted">{a.status}</span>}</td></tr>)}</tbody></table></div>
        : <p className="read">No dray or linehaul invoice has come in for this shipment.</p>}
    </Card>

    <Card title="On Today" sub={rows.length ? `${rows.length} open row${rows.length > 1 ? 's' : ''}` : 'nothing open'}>
      {rows.length ? <ol className="q">{rows.map(r => <li key={r.subject}>
        <span className="rk">{r.rank}</span>
        <div className="tt"><Link href={rowHref(r)} prefetch={false}>{r.title}</Link>
          <div className="meta"><Chip tone={ct(tierTone(r.tier))} plain>Tier {r.tier}</Chip> {TIER[r.tier]}{r.escalation ? ` · ${escText(r.escalation)}` : ''}{slaText(r) ? ` · ${slaText(r)}` : ''}</div></div>
        <div className="stake">{stakeText(r) ?? ''}</div></li>)}</ol> : <p className="read">No open exception on this shipment.</p>}
    </Card>
    <p className="read muted">Demo data. Every company, vessel and number here is made up.</p>
  </div>;
}
