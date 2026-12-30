import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Page, Section, Help, Term, shortTitle } from '@/components/Kit';
import { Ico, type IconName } from '@/components/Icons';
import { I, stakeText } from '@/components/Cockpit';
import { getDb } from '@/lib/store';
import { getEngine, usd, pct, fmtDate, rowHref, docsShort, type View, type TodayRow } from '@/lib/selectors';
import { rowTitle } from '@/components/QueueLine';

export const dynamic = 'force-dynamic';

type StepKey = 'origin' | 'ocean' | 'port' | 'customs' | 'dray' | '3pl' | 'truck' | 'plant';
const STEP: { key: StepKey; label: string; icon: IconName; href: string; unit: [string, string] }[] = [
  { key: 'origin', label: 'Origin', icon: 'origin', href: '/documents', unit: ['box', 'boxes'] },
  { key: 'ocean', label: 'Ocean', icon: 'ocean', href: '/lanes', unit: ['box', 'boxes'] },
  { key: 'port', label: 'Port', icon: 'port', href: '/free-time', unit: ['box', 'boxes'] },
  { key: 'customs', label: 'Customs', icon: 'customs', href: '/customs', unit: ['box', 'boxes'] },
  { key: 'dray', label: 'Dray', icon: 'dray', href: '/free-time', unit: ['box', 'boxes'] },
  { key: '3pl', label: '3PL', icon: '3pl', href: '/shipments', unit: ['box', 'boxes'] },
  { key: 'truck', label: 'Truck', icon: 'truck', href: '/trucks', unit: ['load', 'loads'] },
  { key: 'plant', label: 'Plant', icon: 'plant', href: '/trucks', unit: ['POD due', 'PODs due'] },
];
// where a Today row sits on the value chain
const KIND_STEP: Partial<Record<TodayRow['kind'], StepKey>> = { hold: 'customs', isf_late: 'origin', doc_gap: 'ocean', past_lfd: 'port', lfd_soon: 'port', detention: 'dray', tender: 'truck', appt: 'truck', pod: 'plant', osd: 'plant' };
const LEG_STEP: Record<string, StepKey> = { origin: 'origin', export: 'origin', ocean: 'ocean', customs: 'customs', dray: 'dray', devan: '3pl', pickup: 'truck', linehaul: 'truck', dock: 'plant' };
const DOC_SHORT: Record<string, string> = { isf: 'security filing', ci_pl: 'invoice and packing list', coa: 'certificate of analysis', sds: 'safety data sheet', dg_decl: 'dangerous goods declaration', tsca_cert: 'TSCA cert', hts: 'tariff code' };
const CAUSE_STEP: Record<string, StepKey> = { tender_rejected: 'truck', tender_no_response: 'truck', pickup_late: 'truck', reclass: 'truck', osd: 'plant', dock_wait: 'plant', dray_late: 'dray', empty_late: 'dray' };

function stepOf(v: View, r: TodayRow): StepKey | null {
  if (r.kind === 'promise_risk') return r.causeLeg ? LEG_STEP[r.causeLeg] ?? null : null;
  if (r.kind === 'flag') { const f = v.flags.find(x => 'flag:' + x.key === r.subject); return f ? CAUSE_STEP[f.cause] ?? 'customs' : null; }
  return KIND_STEP[r.kind] ?? null;
}

function chain(v: View) {
  const held = new Set(v.holds.filter(h => h.open).flatMap(h => h.containers));
  const n: Record<StepKey, number> = { origin: 0, ocean: 0, port: 0, customs: 0, dray: 0, '3pl': 0, truck: 0, plant: 0 };
  for (const c of v.db.containers) {
    const s = v.containers[c.id]?.board.step ?? null;
    if (held.has(c.id)) n.customs++;
    else if (s == null || s === 'booked' || s === 'cargo_ready' || s === 'gate_in') n.origin++;
    else if (s === 'sailed') n.ocean++;
    else if (s === 'discharged' || s === 'released') n.port++;
    else if (s === 'gate_out') n.dray++;
    else if (s === 'at_3pl' || s === 'devanned') n['3pl']++;
  }
  for (const l of v.db.truck_legs) {
    if (l.pickup_at && !l.delivered_at) n.truck++;
    if (l.delivered_at && !l.pod_at) n.plant++;
  }
  const rows: Record<StepKey, TodayRow[]> = { origin: [], ocean: [], port: [], customs: [], dray: [], '3pl': [], truck: [], plant: [] };
  for (const r of v.today.queue) { const s = stepOf(v, r); if (s) rows[s].push(r); }
  return STEP.map(s => ({ ...s, n: n[s.key], rows: rows[s.key], tone: rows[s.key].length ? (Math.min(...rows[s.key].map(r => r.tier)) <= 2 ? 'bad' : 'warn') : 'good' }));
}

export default async function Overview() {
  const v = getEngine(await getDb()), T = v.today, C = v.C;
  const steps = chain(v);

  // clock 1: carrier free time
  const past = T.queue.filter(r => r.kind === 'past_lfd'), burn = past.reduce((a, r) => a + (r.perDay ?? 0), 0);
  const pastBoxes = past.reduce((a, r) => a + (r.clocks?.containers ?? 0), 0);
  const ahead = v.db.containers.map(c => v.containers[c.id].clocks).filter(k => k.atPort && k.carrier && k.carrier.daysToLfd != null && k.carrier.daysToLfd >= 0);
  const nextLfd = ahead.map(k => k.carrier!.lfd).sort()[0] ?? null, nextN = ahead.filter(k => k.carrier!.lfd === nextLfd).length;
  // clock 2: document gate at ETA - 5
  const short = docsShort(v);   // the same list, in the same order, as the Documents page
  const s0 = short[0], miss = s0 ? s0.g.now.docs.filter(d => !d.ok) : [];
  // clock 3: first-tender acceptance, every live lane, 28 days
  const live = v.db.lanes.filter(l => l.status === 'live').map(l => v.lanes[l.id].tenders);
  const offered = live.reduce((a, t) => a + t.firstTenders, 0), took = live.reduce((a, t) => a + t.firstAccepted, 0);
  const acc = offered ? took / offered : null;
  const accTone = acc == null ? 'muted' : acc >= C.tender.good ? 'good' : acc <= C.tender.bad ? 'bad' : 'warn';
  const tflag = v.flags.find(f => f.cause === 'tender_rejected');

  const top = T.top.slice(0, 3).map(s => T.queue.find(r => r.subject === s)!).filter(Boolean);
  const emails = v.db.messages.length;

  return <Page className="ov" icon="overview" eyebrow="Overview" meta={`data to ${fmtDate(v.asOf)}`}
    title="One desk for every US shipment, port to plant."
    sub={<span className="ov-how">How to read this<Help title="How to read this">
      <span className="kq-l">The strip is the path every box takes. Red or amber means something there is stuck or costing money.</span>
      <span className="kq-l">The three cards below are the clocks that cost money.</span>
      <span className="kq-l">Click anything to open the page that handles it. (i) shows the formula where there is one.</span></Help></span>}>

    <section className="ov-chain" aria-label="Value chain, origin to plant">
      <div className="ov-ch">Where the boxes are now<Help title="The value chain">Each step runs a clock. A clock that runs out costs money. This desk shows which ones are close.</Help></div>
      <ol className="ov-steps">{steps.map(s => <li key={s.key}>
        <Link href={s.href} prefetch={false} className={`ov-st t-${s.tone}`} title={s.rows[0] ? shortTitle(s.rows[0].title) : `${s.label}: nothing open`}>
          <span className="ov-ic"><Ico name={s.icon} size={20} /></span>
          <span className="ov-sl">{s.key === '3pl' ? <Term k="3PL" plain /> : s.key === 'dray' ? <Term k="Dray" plain /> : s.label}</span>
          <b className="num">{s.n}</b><small>{s.n === 1 ? s.unit[0] : s.unit[1]}</small>
          <em className={s.rows.length ? `tx-${s.tone}` : ''}>{s.rows.length ? `${s.rows.length} open` : 'clear'}</em>
        </Link></li>)}</ol>
    </section>

    <section className="ov-clocks" aria-label="The three clocks">
      <div className="ov-clk">
        <div className="ov-cl"><Ico name="free-time" />Free time<Help title="Free time"><Term k="LFD" always /> is the carrier&rsquo;s last free day for its box. After it, every day is billed. The number is what boxes past it cost each day now.</Help></div>
        <b className={`num ${burn ? 'tx-bad' : 'tx-good'}`}>{usd(burn)}/day</b>
        <span>{pastBoxes ? `${pastBoxes} ${pastBoxes === 1 ? 'box' : 'boxes'} past carrier LFD.` : 'No box past carrier LFD.'}{nextLfd ? ` ${nextN} more ${nextN === 1 ? 'hits' : 'hit'} it ${nextLfd === v.asOf ? 'today' : nextLfd === new Date(Date.parse(v.asOf + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10) ? 'tomorrow' : fmtDate(nextLfd)}.` : ''}</span>
        <Link href="/free-time" prefetch={false} className="more ov-go">Open Free time<ArrowRight size={14} /></Link>
      </div>
      <div className="ov-clk">
        <div className="ov-cl"><Ico name="documents" />Documents at ETA-5<Help title="The document gate">Five days before the ship arrives, all 7 papers should pass: importer security filing, commercial invoice and packing list, certificate of analysis, safety data sheet, dangerous goods declaration, TSCA certificate, tariff code. A gap found after arrival means a hold.</Help></div>
        <b className={`num ${short.length ? 'tx-bad' : 'tx-good'}`}>{short.length} {short.length === 1 ? 'BL' : 'BLs'} short now</b>
        <span>{s0 ? <><Term k="BL" /> </> : null}{s0 ? `${s0.b.id}: ${miss.length ? miss.map(d => DOC_SHORT[d.type] ?? d.type).join(', ') : 'a gap'} not clean, gate ${fmtDate(s0.g.gateDate)}.` : 'Every BL on the water passes 7 of 7.'}</span>
        <Link href="/documents" prefetch={false} className="more ov-go">Open Documents<ArrowRight size={14} /></Link>
      </div>
      <div className="ov-clk">
        <div className="ov-cl"><Ico name="trucks" />First carrier accepted<Help title="First carrier accepted">Loads the first carrier asked took, out of loads offered, every lane, last {C.windowDays} days. Good at {pct(C.tender.good, 0)}, bad at {pct(C.tender.bad, 0)}. Each rejection costs hours to re-tender.</Help>
          <I title="First carrier accepted, every lane" info={{ f: `First carrier accepted = loads the first carrier accepted / loads offered, every live lane, ${C.windowDays} days`, inputs: { accepted: took, tendered: offered }, calc: acc == null ? 'no tenders in window' : `${took} / ${offered} = ${pct(acc)}` }} /></div>
        <b className={`num tx-${accTone === 'muted' ? 'none' : accTone}`}>{acc == null ? 'n/a' : pct(acc, 0)}</b>
        <span>{took} of {offered} loads.{tflag ? ` ${(tflag.whoName ?? '').split(' ')[0]} rejected ${tflag.events} of the ${tflag.of} it got, ${fmtDate(tflag.start)} to ${fmtDate(tflag.end)}.` : ''}</span>
        <Link href="/trucks" prefetch={false} className="more ov-go">Open Trucks<ArrowRight size={14} /></Link>
      </div>
    </section>

    <Section flat title="Needs you now" icon="today" count={`top 3 of ${T.queue.length}`}>
      <ol className="ov-need">{top.map(r => <li key={r.subject}><Link href={rowHref(r)} prefetch={false}>
        <span className="rk num">{r.rank}</span><i className={`kt-dot ${r.tier <= 2 ? 'bad' : 'warn'}`} /><span className="tt">{rowTitle(v, r)}</span>
        <b className={`num ${r.tier <= 2 ? 'tx-bad' : ''}`}>{stakeText(r) ?? ''}</b></Link></li>)}</ol>
      <Link className="more ov-all" href="/today" prefetch={false}>All {T.queue.length} on Today<ArrowRight size={14} /></Link>
    </Section>

    <p className="ov-reads">Reads 8 tables and {emails} emails, all demo data. <Link href="/how-it-works" prefetch={false}>How it works</Link></p>
  </Page>;
}
