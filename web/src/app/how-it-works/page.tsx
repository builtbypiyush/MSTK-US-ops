import Link from 'next/link';
import type { ReactNode } from 'react';
import { getDb } from '@/lib/store';
import { getEngine, pct, usd } from '@/lib/selectors';
import { slaText } from '@/components/Cockpit';
import { num } from '@/components/PagesB';
import { getPath } from '@/lib/config';
import { STEPS } from '@/lib/engine/core';
import { Card, PageHeader, Chip } from '@/components/ui';
import { Item } from '@/components/Atlas';
import { onSettings } from '@/components/Closers';

export const dynamic = 'force-dynamic';

const STEP_NAME: Record<string, string> = { booked: 'Booked', cargo_ready: 'Cargo ready at the plant', gate_in: 'Gate-in at the origin port', sailed: 'Sailed', discharged: 'Discharged at the US port',
  released: 'Customs release', gate_out: 'Gate-out on the dray', at_3pl: 'At the 3PL', devanned: 'Devanned', empty_returned: 'Empty returned', delivered: 'Delivered to the plant', pod: 'POD in' };

const PAGE: Record<string, string> = { '/free-time': 'Free time', '/documents': 'Documents', '/customs': 'Customs', '/shipments': 'Shipments', '/trucks': 'Trucks',
  '/freight-audit': 'Freight audit', '/rca': 'RCA', '/lanes': 'Lanes', '/today': 'Today', '/patterns': 'Patterns' };
function Mod({ code, title, sub, href, open, children }: { code: string; title: string; sub: string; href?: string; open?: boolean; children: ReactNode }) {
  return <Item id={code} code={code} open={open} dot="none" title={title} sub={sub} k={href ? <Link className="more pc-pg" href={href} prefetch={false}>{PAGE[href] ?? 'Page'}</Link> : undefined}>
    <div className="pc-mod">{children}</div>
  </Item>;
}
const F = ({ children }: { children: ReactNode }) => <code className="pc-f">{children}</code>;

export default async function How() {
  const v = getEngine(await getDb()), ex = v.today.queue.map(r => slaText(r)).find(Boolean), C = v.C, L = C.lifecycle, H = C.health, T = C.tender, P = C.patterns;
  const std = Object.values(C.laneStd), oceanMin = Math.min(...std.map(s => s.ocean)), oceanMax = Math.max(...std.map(s => s.ocean));
  const lateness = C.ocean.atSeaLateShare * C.ocean.lateMeanDays;
  const limit = (next: string) => {
    const x = L.stepLimits[next];
    if (x === 'ocean') return `lane ocean standard, ${oceanMin} to ${oceanMax} days`;
    if (x === 'drayTransit') return `dray transit, 0 days local, up to ${Math.max(...std.map(s => s.drayTransit))} over the road`;
    if (x === 'linehaul') return `direct: pickup ${L.pickupDays} + linehaul (0 to ${Math.max(...std.map(s => s.linehaul))} days); stock orders: 0`;
    return `${x} ${x === 1 ? 'day' : 'days'}`;
  };
  const tables: [string, number][] = [['bills', v.db.bills.length], ['containers', v.db.containers.length], ['milestones', v.db.milestones.length], ['documents', v.db.documents.length],
    ['holds', v.db.holds.length], ['truck legs', v.db.truck_legs.length], ['tenders', v.db.tenders.length], ['invoices', v.db.invoices.length]];
  const tagged = Object.entries(C._meta);
  const nAssume = tagged.filter(([, [t]]) => t === 'ASSUMPTION' || t === 'HYPOTHESIS').length;

  // every real-world number the cockpit uses
  const SRC: [string, string, string, string, string, string?][] = [
    ['Terminal free time, loaded import', `${C.terminal.freeDays} days (${C.terminal.examFreeDays} with a CBP exam)`, 'Port Houston Tariff 15, Sub. 095', 'Sep 2026', 'FACT', 'terminal.freeDays'],
    ['Terminal demurrage, 20ft', `${usd(C.terminal.ratePerDay, 2)} a day`, 'Port Houston Tariff 15, Sub. 095', 'Sep 2026', 'FACT'],
    ['Sustained import dwell fee', `${usd(C.terminal.dwellFeePerDay, 2)} a day from day ${C.terminal.dwellFeeFromDay} after free time`, 'Port Houston Tariff 15, Sub. 095A', 'Sep 2026', 'FACT (stacking on top of demurrage: ASSUMPTION)'],
    ['Port Houston import dwell, median', '3.85 days', 'Port Houston terminal status report', 'Nov 2025', 'FACT'],
    ['Carrier demurrage, dry', `${C.carrierDem.dry.freeDays} free days, then ${C.carrierDem.dry.rates.map(r => usd(r)).join(' / ')} (days 5 to 8 / 9 to 13 / 14+)`, 'Maersk US import demurrage tariff', '1 Jan 2026', 'FACT (applied to every demo carrier: ASSUMPTION)', 'carrierDem.dry.freeDays'],
    ['Carrier demurrage, special equipment', `${C.carrierDem.tank.freeDays} free days, then ${C.carrierDem.tank.rates.map(r => usd(r)).join(' / ')}`, 'Maersk US import demurrage tariff', '1 Jan 2026', 'FACT', 'carrierDem.tank.freeDays'],
    ['Detention, dry', `${C.detention.dry.freeDays} free days, then ${C.detention.dry.rates.map(r => usd(r)).join(' / ')}`, 'Maersk US import detention tariff', '1 Jan 2026', 'FACT (day bands copied from demurrage: ASSUMPTION)', 'detention.dry.freeDays'],
    ['Detention, ISO tank', `${C.detention.tank.freeDays} free days, then about ${C.detention.tank.rates.map(r => usd(r)).join(' / ')}`, 'Hapag-Lloyd import detention tariff', 'Oct 2025', 'FACT (grid mapping unclear)', 'detention.tank.freeDays'],
    ['Schedule reliability', `${pct(1 - C.ocean.atSeaLateShare)} on time; late vessels ${C.ocean.lateMeanDays} days late on average`, 'Sea-Intelligence Global Liner Performance 183', 'Oct 2026 (published 30 Nov)', 'FACT'],
    ['Expected lateness while at sea', `${C.ocean.atSeaLateShare} × ${C.ocean.lateMeanDays} = ${lateness.toFixed(2)} days`, 'From the Sea-Intelligence figures above', 'Oct 2026', 'INFERENCE'],
    ['Shanghai to Houston, Busan to Houston', `${C.laneStd.L02.ocean} and ${C.laneStd.L06.ocean} days`, 'ONE transpacific schedule (EC4)', 'Jun 2026', 'FACT'],
    ['Nhava Sheva to Norfolk', `${C.laneStd.L13.ocean} days`, 'ONE schedule (WIN, via the Cape)', 'Jun 2026', 'FACT'],
    ['Nhava Sheva to Savannah', `${C.laneStd.L15.ocean} days`, 'Maersk MECL, via FreightWaves', 'Sep 2026', 'FACT'],
    ['Nhava Sheva to Houston', `${C.laneStd.L01.ocean} days`, 'Maersk MECL Savannah time plus the extra leg', 'Sep 2026', 'INFERENCE'],
    ['Jebel Ali to Houston', `${C.laneStd.L07.ocean} days, plus or minus ${C.laneStd.L07.oceanSd}`, 'Feeder plus mainline while Hormuz is disrupted', 'Aug 2026', 'HYPOTHESIS'],
    ['Jebel Ali volume, Q2', 'down 90.1%; Hormuz throttled since late Feb 2026', 'DP World H1 results via Seatrade; Splash; Kuehne+Nagel', 'Aug 2026', 'FACT'],
    ['TSCA hold custody', `CBP holds at most ${C.holds.l3Hours} h, then EPA`, '19 CFR 12.122', 'current', 'FACT', 'holds.l3Hours'],
    ['Customs exams', `X-ray 2 to 3 days (${C.holds.delayDays.xray} used), intensive 5 to 7 days (${C.holds.delayDays.intensive} used)`, 'Flexport, customs holds and exams', '2026', 'FACT'],
    ['TSCA hold delay', `3 to 5 days (${C.holds.delayDays.tsca} used)`, 'No published figure', 'n/a', 'HYPOTHESIS'],
    ['ISF penalty and deadline', `${usd(C.isfPenalty)} per violation; due ${L.isfRuleHours} h before loading`, 'CBP ISF rule, via FreightWaves', 'Dec 2026', 'FACT', 'isfPenalty'],
    ['Dock detention start and rate', `billing starts at ${C.dock.freeHours} h for 67% of carriers; median $50/h truckload, $80/h specialized`, 'ATRI, Costs and Consequences of Truck Driver Detention', 'Sep 2024', `FACT (${usd(C.dock.ratePerHour)}/h with a hazmat uplift: ASSUMPTION)`, 'dock.freeHours'],
    ['National truck tender rejection', '15.87%, against a 13.8% 2026 average', 'FreightWaves', '18 Dec 2026', 'FACT'],
    ['Houston tender rejection', '10.47%', 'FreightWaves', 'Sep 2026', 'FACT'],
    ['Dry van spot rate', '$3.22 a mile all-in', 'DAT, via AJOT', '12 to 18 Dec 2026', 'FACT'],
    ['Hazmat spot estimate', `Houston to Midland about ${usd(C.spot.MID)}, to Chicago about ${usd(C.spot.CHI)}`, 'DAT anchors plus a hazmat premium', 'Dec 2026', 'INFERENCE'],
    ['Bulk tank booking lead time', `7 to 10 days (${T.bulkLeadDays} used)`, 'Trucking Dive; Uber Freight Chemical Current', 'Sep 2026', 'FACT', 'tender.bulkLeadDays'],
    ['Drayage accessorials', 'chassis $45/day, hazmat $200, prepull $150, yard $50/day, waiting $85/h or $115/h', 'Rhenus standard accessorial charges', '2026', 'FACT'],
    ['On-time benchmark', `APQC median 90%; 95% OTIF target (good line ${pct(H.otd.good, 0)})`, 'APQC; Walmart OTIF targets via Beancount', 'Oct 2026', 'FACT (secondary source)', 'health.otd.good'],
  ];
  const tagChip = (t: string) => <Chip plain>{t.split(' ')[0]}</Chip>;
  const short = (x: unknown): string => {
    if (typeof x === 'number' || typeof x === 'boolean' || typeof x === 'string') return String(x);
    if (Array.isArray(x)) return x.length > 4 ? `${x.length} items` : x.map(short).join(', ');
    if (x && typeof x === 'object') { const e = Object.entries(x as Record<string, unknown>); return e.length > 4 ? `${e.length} values` : e.map(([k, y]) => `${k} ${short(y)}`).join(', '); }
    return 'none';
  };
  const editable = onSettings;
  const clean = (w: string) => w.replace(/^Blueprint (s|M)\d+:?\s*/, '').replace(/\s*\(GB s\d+[^)]*\)/g, '').replace(/^GB s\d+:\s*/, '').replace(/^Blueprint (s|M)\d+$/, 'Picked for the demo').replace(/, modelled on the Mysore launch checklist/i, '').replace(/\bmy default\b/g, 'a default').replace(/\bmy ASSUMPTION\b/g, 'an ASSUMPTION');
  const assumed = tagged.filter(([, [t]]) => t === 'ASSUMPTION' || t === 'HYPOTHESIS');

  return <>
    <PageHeader eyebrow="How it works" title={`It reads ${tables.length} shipment tables and ${v.db.messages.length} emails, and every number on every page comes from a formula on this page.`}
      sub={<>{tagged.length} thresholds carry a source tag. {nAssume} of them are defaults picked for the demo (ASSUMPTION or HYPOTHESIS), and {tagged.filter(([k, [t]]) => (t === 'ASSUMPTION' || t === 'HYPOTHESIS') && onSettings(k)).length} of those can be changed in <Link className="more" href="/settings" prefetch={false}>Settings</Link>. All Mstack shipments, carriers and people here are demo data.</>} />

    <Card title="Flow">
      <div className="flow">
        <div>{[['Bills and containers', `${v.db.bills.length} BLs, ${v.db.containers.length} containers`], ['Milestones', 'planned and actual, 12 steps'], ['Documents and ISF', '7 per BL'], ['Customs holds', 'opened, updated, released'],
          ['Truck legs and tenders', `${v.db.truck_legs.length} legs, ${v.db.tenders.length} tenders`], ['Invoices', `${v.db.invoices.length} dray and linehaul`], ['Emails', 'broker, carrier, dray, 3PL, customer']].map(([t, x]) => <div key={t} className="fb"><b>{t}</b><span>{x}</span></div>)}</div>
        <i aria-hidden>→</i>
        <div><div className="fb big"><b>Engine</b><span>Free-time clocks, document gate, customs holds, order slack, tenders, last mile, freight audit, RCA, lane health. Pure maths with no clock of its own; the TypeScript engine is checked number for number against a Python copy.</span></div>
          <div className="fb"><b>Settings</b><span>thresholds and tariffs, applied on the next page load</span></div></div>
        <i aria-hidden>→</i>
        <div>{[['Today', `strict tiers, top ${C.today.top}, up to ${num(C.today.keptSlots)} kept slots`], ['Patterns', `${P.min}+ in ${P.days} days becomes a flag with a brief`], ['Issues', 'typed emails with owner and SLA'], ['Outbox', 'alerts, briefs, digest, issue updates'], ['CSV export', 'rows the existing control tower can take in']].map(([t, x]) => <div key={t} className="fb"><b>{t}</b><span>{x}</span></div>)}</div>
      </div>
    </Card>

    <Card title="The five jobs">
      <div className="tw"><table><thead><tr><th>Job</th><th>Here</th><th>What it does</th></tr></thead><tbody>
        <tr><td>Pipeline</td><td><Link href="/shipments" prefetch={false}>Shipment board</Link></td><td>Every container walks the same 12 steps. Each step has a day limit; past it, the card is stuck. The document gate at ETA −{L.gateOffsetDays} is the entry check for clearance.</td></tr>
        <tr><td>Health</td><td><Link href="/lanes" prefetch={false}>Lane health</Link></td><td>A 0 to 100 score per lane from five parts, plus the dollars lost, split by whose fault.</td></tr>
        <tr><td>Pattern catcher</td><td><Link href="/patterns" prefetch={false}>Patterns</Link>, <Link href="/issues" prefetch={false}>Issues</Link></td><td>Emails become typed issues. One carrier on one lane {P.min} times in {P.days} days, or one cause across {P.min} shipments, becomes a flag with a draft brief.</td></tr>
        <tr><td>Loop closer</td><td><Link href="/outbox" prefetch={false}>Outbox</Link></td><td>US-shift handover digest, L1 to L3 escalation, issue updates to the owner team, all in one Outbox. CSV exports feed the existing tower.</td></tr>
        <tr><td>Seasonal</td><td><Link href="/readiness" prefetch={false}>Readiness</Link></td><td>Event windows (Q4 truck capacity, Hormuz, Chinese New Year, hurricane season) and a gate a new lane must pass before it goes live.</td></tr>
      </tbody></table></div>
    </Card>

    <Card title="The 12 steps" sub="days a container may sit in a step before the next is due">
      <ol className="pc-life">{STEPS.map((s, i) => <li key={s}><span className="pc-n">{i + 1}</span><b>{STEP_NAME[s]}</b>
        {i < STEPS.length - 1 ? <span className="pc-lim">next within {limit(STEPS[i + 1])}</span> : <span className="pc-lim">closes the shipment</span>}</li>)}</ol>
      <p className="read" style={{ fontSize: 13.5 }}>Current step = the last step with an actual date. Stuck = days since that actual are more than the limit for the next step. Gate-in 1 to 2 days before sailing is a FACT; the other limits are assumptions you can read in the config.</p>
    </Card>

    <Card title="Formulas" sub="open one; the link on the right goes to the page that shows it">
      <div className="pc-mods">
      <Mod code="M2" title="Free-time clocks" sub="terminal and carrier clocks start at discharge; detention starts at gate-out" href="/free-time" open>
        <p><b>Terminal.</b> LFD = discharge + {C.terminal.freeDays} days ({C.terminal.examFreeDays} with an exam). Charged days × {usd(C.terminal.ratePerDay, 2)}, plus {usd(C.terminal.dwellFeePerDay, 2)} a day from charged day {C.terminal.dwellFeeFromDay}.</p>
        <p><b>Carrier demurrage.</b> LFD = discharge + carrier free days (dry {C.carrierDem.dry.freeDays}, tank {C.carrierDem.tank.freeDays}, or the carrier's own number in Settings). Charged days priced in tiers: the first {C.carrierDem.dry.bands[0]} at {usd(C.carrierDem.dry.rates[0])}, the next {C.carrierDem.dry.bands[1]} at {usd(C.carrierDem.dry.rates[1])}, the rest at {usd(C.carrierDem.dry.rates[2])} (dry).</p>
        <p><b>Detention.</b> Starts at gate-out: LFD = gate-out + {C.detention.dry.freeDays} days dry, {C.detention.tank.freeDays} tank; tiers {C.detention.dry.rates.map(r => usd(r)).join(' / ')} dry, {C.detention.tank.rates.map(r => usd(r)).join(' / ')} tank, until the empty is back.</p>
        <F>D&D = terminal + carrier demurrage + detention</F>
        <F>Burn per day = carrier rate on the first charged day + the terminal rate if terminal free time is also over</F>
        <p>Alert: carrier LFD within 1 day, container not out, no dray appointment on or before the LFD, and not on a customs hold. A held container cannot be pulled, so its free time sits on the hold: the broker files the corrected document in ACE the same day and asks about release under bond (19 CFR 12.123(b)). A free-time extension is a long shot when the paperwork is the importer’s.</p>
      </Mod>
      <Mod code="M3" title="Pre-arrival document gate" sub={`7 documents per BL, all due at ETA −${L.gateOffsetDays}`} href="/documents">
        <p>ISF, invoice and packing list, CoA, SDS, DG declaration, TSCA certification, HTS code. A document passes when it is in, has no open defect, and its fields match the product master (UN, class and packing group; TSCA cert type; HTS code).</p>
        <F>Gate date = current ETA − {L.gateOffsetDays} days · readiness = documents passing ÷ 7</F>
        <p>Green with 7, amber with {C.gate.amberMinPassing}, red below. Any fixable gap at the gate blocks “ready for clearance”.</p>
        <F>ISF hours = load time − ISF filed · violation under {L.isfRuleHours} h ({usd(C.isfPenalty)}) · buffer miss under {L.isfBufferHours} h</F>
      </Mod>
      <Mod code="M4" title="Customs holds" sub="age, level and the D&D a hold will cost" href="/customs">
        <F>Level: L1 to {C.holds.l2Hours} h, L2 to {C.holds.l3Hours} h, L3 after</F>
        <p>L1: the shift desk owns it. L2: escalated to the ops lead. L3: escalated to the business head.</p>
        <p>{C.holds.l3Hours} h is where CBP hands TSCA cargo to EPA (19 CFR 12.122). Expected delay: X-ray {C.holds.delayDays.xray} days, intensive {C.holds.delayDays.intensive}, TSCA {C.holds.delayDays.tsca}, documents {C.holds.delayDays.docs}.</p>
        <F>Projected release = max(opened + expected delay, today) · gate-out = release + 1 · projected D&D = the M2 clocks run to that gate-out</F>
      </Mod>
      <Mod code="M5" title="Order slack" sub="will the order make its promise date" href="/shipments">
        <p>Walk the order's legs in order. A finished leg ends on its actual date; an unfinished one ends at the previous end + its standard days, never before today.</p>
        <div className="tw"><table><thead><tr><th>Leg</th><th>Standard used</th></tr></thead><tbody>
          <tr><td>Origin</td><td>{L.originDays} days, order to cargo ready</td></tr>
          <tr><td>Export</td><td>{L.exportDays} days, cargo ready to sailed</td></tr>
          <tr><td>Ocean</td><td>Lane standard ({oceanMin} to {oceanMax} days), plus {lateness.toFixed(2)} days while at sea; never earlier than the carrier's latest ETA</td></tr>
          <tr><td>Customs</td><td>{L.customsDays} days, or the open hold's expected delay</td></tr>
          <tr><td>Dray</td><td>{L.drayDays} day + dray transit</td></tr>
          <tr><td>Devan</td><td>{L.devanDays} days</td></tr>
          <tr><td>Pickup</td><td>Direct {L.pickupDays} day; stock FTL {C.stockLeadDays.FTL}, LTL {C.stockLeadDays.LTL}, bulk {C.stockLeadDays.bulk}; no truck yet: today + {T.bulkLeadDays} days bulk, {T.ftlLeadDays} FTL</td></tr>
          <tr><td>Linehaul and dock</td><td>Lane linehaul (FTL, bulk) or LTL days, then {L.dockDays} at the dock</td></tr>
        </tbody></table></div>
        <F>Slack = promise − predicted delivery (whole days)</F>
        <p>Red below 0 (L2), amber 0 to {C.slack.amberDays} days (L1), L3 at {Math.abs(C.escalation.l3SlackDays)} or more days short. Cause leg = the leg with the biggest overrun against its standard.</p>
      </Mod>
      <Mod code="M6" title="Tenders and pickups" sub="is a truck coming" href="/trucks">
        <F>First-tender acceptance = legs whose first tender was accepted ÷ legs with a first tender, last {C.windowDays} days</F>
        <p>Good {pct(T.good, 0)}, bad {pct(T.bad, 0)}. Alerts: no response in {T.noResponseHours} h, {T.maxRejections} rejections, bulk not booked {T.bulkLeadDays} days before the pickup date, pickup more than {T.pickupLateHours} h late. Each alert lists the backup carriers not yet tried and a spot estimate.</p>
      </Mod>
      <Mod code="M7" title="Appointments, POD and damage" sub="the last mile at the plant" href="/trucks">
        <p>Appointment confirmed {L.apptConfirmHours} h ahead. Dock wait over {C.dock.freeHours} h is billed at {usd(C.dock.ratePerHour)}/h in half hours. POD within {L.podHours} h. Claims ratio = legs with damage ÷ delivered legs (good {pct(C.claimsGood, 2)}).</p>
      </Mod>
      <Mod code="M8" title="Freight audit" sub="invoice against quote and the rate card" href="/freight-audit">
        <F>Variance = (invoiced − quote) ÷ quote · accessorial share = extra lines ÷ invoiced</F>
        <p>A line is unapproved when its code is not on the rate card, its rate differs from the card, or billed dock hours exceed the measured wait. Flagged over {pct(C.audit.varianceFlag, 0)} or with any unapproved line; an unapproved line goes to the dispute queue.</p>
      </Mod>
      <Mod code="M9" title="Root cause" sub="one cause per late order" href="/rca">
        <F>Buffer = promise − (start + planned days) · cause = the first leg where the running overrun passes the buffer</F>
        <p>Each cause is coded Mstack, vendor or external. A TSCA hold is Mstack: certification is the importer of record's duty. The waterfall goes from 100% down to on-time delivery by leg, summed to the basis point. Money lost by fault: demurrage, detention, dock detention and unapproved invoice lines. ISF exposure is shown apart: it could be charged and has not been.</p>
      </Mod>
      <Mod code="LH" title="Lane health" sub={`0 to 100 per lane, last ${C.windowDays} days`} href="/lanes">
        <F>Part = clamp((value − bad) ÷ (good − bad), 0, 1) × 100 · score = Σ weight × part ÷ Σ weight</F>
        <div className="tw"><table><thead><tr><th>Part</th><th className="n">Weight</th><th className="n">Good</th><th className="n">Bad</th></tr></thead><tbody>
          <tr><td>On time vs promise</td><td className="n">{H.otd.w}</td><td className="n">{pct(H.otd.good, 0)}</td><td className="n">{pct(H.otd.bad, 0)}</td></tr>
          <tr><td>D&D per container</td><td className="n">{H.dd.w}</td><td className="n">{usd(H.dd.good)}</td><td className="n">{usd(H.dd.bad)}</td></tr>
          <tr><td>Docs ready at ETA −{L.gateOffsetDays}</td><td className="n">{H.docs.w}</td><td className="n">{pct(H.docs.good, 0)}</td><td className="n">{pct(H.docs.bad, 0)}</td></tr>
          <tr><td>First-tender acceptance</td><td className="n">{H.tender.w}</td><td className="n">{pct(H.tender.good, 0)}</td><td className="n">{pct(H.tender.bad, 0)}</td></tr>
          <tr><td>Invoice variance</td><td className="n">{H.variance.w}</td><td className="n">{pct(H.variance.good, 0)}</td><td className="n">{pct(H.variance.bad, 0)}</td></tr>
        </tbody></table></div>
        <p>Green {C.bands.green}+, amber {C.bands.amber}+, red below. A part with no data drops out and the weights renormalise. Under {C.minDeliveries} delivered orders: “Not enough data”, never a score of 0.</p>
      </Mod>
      <Mod code="M1" title="Today tiers" sub={`top ${C.today.top}, strict tiers`} href="/today">
        <ol className="pc-tiers">
          <li><b>Cargo stopped by compliance</b>: open customs and TSCA holds, and document gate failures still fixable before ETA. Sorted by hours left to the hard limit (TSCA: {C.holds.tscaLimitHours} h after the hold opens, when CBP turns the cargo over to EPA under 19 CFR 12.122; others: the carrier LFD), then by $.</li>
          <li><b>Promise at risk</b>: open orders with slack below 0, most days short first, then by order value.</li>
          <li><b>Money clocks</b>: charges already running (past the carrier LFD, empties past free time) first, then free time ending within a day, then other $ such as damage claims.</li>
          <li><b>Hygiene</b>: POD missing, appointment not confirmed {L.apptConfirmHours} h ahead, invoices to dispute, truck tender alerts, and a late ISF that is already filed (log the exposure, fix the origin cut-off). Oldest first.</li>
        </ol>
        <p>Rows are merged per BL, order, invoice or flag. A pattern is not a tier of its own: it sits in the tier of its highest member row and folds its member orders in, so each order and its value count once. Up to {num(C.today.keptSlots)} slots are kept for the oldest rows past SLA; they sit after tier 3 and before the rest of tier 4, and never push out a tier 1 to 3 row. A big dollar number in a small problem never jumps a tier.</p>
        <p>SLA: hours open counts from when the exception opened (the hold, the ISF filing, the delivery). Today, Issues, Customs and the shipment page read the same clock{ex ? <>, for example the top row: {ex}</> : null}.</p>
      </Mod>
      <Mod code="PT" title="Pattern rules" sub={`${P.min} in ${P.days} days`} href="/patterns">
        <p><b>Carrier on a lane:</b> tender rejected, no response, pickup late, damage, reclass, counted as events. <b>Cause at a counterparty:</b> dock wait (customer), hold (the shipper's cargo for TSCA, still Mstack fault as importer of record; the broker otherwise), empty late (3PL), pulled after LFD (dray), document defect (shipper), counted as distinct shipments.</p>
        <F>Flag when the densest {P.days}-day window has {P.min} or more, and its last event is within {P.openDays} days</F>
        <p>Stake = value of member orders now red, else the dollars the events cost. A tender flag also says how many tenders went to that carrier in the window (“5 of 11”).</p>
      </Mod>
      </div>
    </Card>

    <Card title="Sources" sub="every real-world number used">
      <div className="tw"><table className="pc-src"><thead><tr><th>Number</th><th>Value used</th><th>Source</th><th>Date</th><th>Tag</th></tr></thead>
        <tbody>{SRC.map(([a, b, c, d, t, k]) => <tr key={a}><td>{a}{k && onSettings(k) ? <div className="muted" style={{ fontSize: 12 }}>in Settings</div> : null}</td><td>{b}</td><td>{c}</td><td className="num" style={{ whiteSpace: 'nowrap', fontSize: 13 }}>{d}</td>
          <td>{tagChip(t)}{t.includes('(') ? <div className="muted" style={{ fontSize: 12 }}>{t.slice(t.indexOf('(') + 1, -1)}</div> : null}</td></tr>)}</tbody></table></div>
      <p className="read" style={{ fontSize: 13.5 }}>FACT: from a published source. INFERENCE: worked out from facts. HYPOTHESIS: a range to test. ASSUMPTION: a default picked for the demo. Tariffs from one port and one carrier are applied to every port and every demo carrier.</p>
    </Card>

    <Card title="Assumptions" sub={`${assumed.length} defaults picked for the demo, ${assumed.filter(([k]) => editable(k)).length} of them in Settings`}>
      <p className="read" style={{ marginTop: 0, marginBottom: 8, fontSize: 13.5 }}>These are not sourced. They are starting values. The ones marked “in Settings” change on the <Link className="more" href="/settings" prefetch={false}>Settings</Link> page; the rest are fixed in the config for this build. They include terminal dwell-fee stacking, the {L.gateOffsetDays}-day document gate, the health weights and lines, the {P.min}-in-{P.days}-days pattern rule.</p>
      <details className="pc-grp"><summary><b style={{ fontSize: 15 }}>All {assumed.length}</b><span className="muted">threshold, value now, why</span></summary>
      <div className="tw"><table><thead><tr><th>Threshold</th><th>Now</th><th>Why this value</th><th></th></tr></thead>
        <tbody>{assumed.map(([k, [t, why]]) => <tr key={k}><td className="num" style={{ fontSize: 12.5 }}>{k}</td><td className="num" style={{ fontSize: 13 }}>{short(getPath(C, k))}</td>
          <td>{clean(why)}<div className="muted" style={{ fontSize: 12 }}>{t}</div></td><td style={{ whiteSpace: 'nowrap' }}>{editable(k) ? <Chip plain>in Settings</Chip> : <span className="muted" style={{ fontSize: 12 }}>fixed</span>}</td></tr>)}</tbody></table></div>
      </details>
    </Card>
  </>;
}
