import Link from 'next/link';
import LaneMap, { type MapPoint, type MapLine, type LatLng } from '@/components/LaneMap';
import { Atlas } from '@/components/Atlas';
import { BandChip } from '@/components/ui';
import { Page, Section, HowItWorks, Line, Facts, Help, Term, shortTitle } from '@/components/Kit';
import { I, placeName, laneShort, HOLD_LABEL, escText, legName, plantTowns, freeDayText, holdShort } from '@/components/Cockpit';
import { rowWord, rowTitle, stakeParts } from '@/components/QueueLine';
import { withTerms } from '@/components/Terms';
import { seaRoute } from '@/lib/routes';
import { getDb } from '@/lib/store';
import { getEngine, usd, usdShort, pct, fmtDate, rowHref, tone, tierTone, type Rollup, type Tone, type View } from '@/lib/selectors';
import type { HealthKey } from '@/lib/engine';

export const dynamic = 'force-dynamic';

const ll = (p: { lat: number; lng: number }): LatLng => [p.lat, p.lng];
const worstOf = (ts: Tone[]): Tone => (ts.includes('bad') ? 'bad' : ts.includes('warn') ? 'warn' : ts.includes('good') ? 'good' : 'muted');
// Colour: red when a hold (tier 1) or an L3 escalation sits on it; else health where scored; else the worst open row (tiers 1-2 red, 3-4 amber); none green
const laneTone = (r: Rollup): Tone => (r.critical ? 'bad' : r.health.band ? tone(r.health.band) : r.worst ? tierTone(r.worst.tier) : 'good');
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const PART: Record<HealthKey, string> = { otd: 'On time vs promise', dd: 'D&D $ per container', docs: 'Docs ready at ETA-5', tender: 'First carrier accepted', variance: 'Invoice variance' };
const partValue = (k: HealthKey, x: number | null) => (x == null ? 'no data' : k === 'dd' ? usd(x) : pct(x));
const partCalc = (calc: string, k: string) => calc.match(new RegExp(`${k} [\\d.]+ x \\d+`))?.[0] ?? calc;

function Health({ r }: { r: Rollup }) {
  const h = r.health;
  return <>
    <div className="la-hh"><Term k="Health" always>Health</Term> {h.score == null ? <span className="muted">no score yet: {h.deliveries} delivered in 28 days, 8 needed</span> : <BandChip band={h.band} score={Math.round(h.score)} />}
      <I title="Lane health" info={h.info}>{h.score == null ? `${h.label}: ${h.deliveries} delivered in 28 days, 8 needed.` : `${h.deliveries} deliveries in 28 days.`}</I></div>
    {h.score != null ? <ul className="la-parts">{(Object.keys(PART) as HealthKey[]).map(k => { const p = h.parts[k];
      return <li key={k}><span>{PART[k]} <span className="muted">· {p.w} pts</span>
        <I title={PART[k]} info={{ f: h.info.f, inputs: { value: p.value, n: p.n, good: p.good, bad: p.bad, weight: p.w }, calc: p.score == null ? `no data (n = ${p.n})` : partCalc(h.info.calc, k) }} /></span>
        <b className={p.score == null ? 'muted' : `tx-${p.score >= 80 ? 'good' : p.score >= 60 ? 'warn' : 'bad'}`}>{partValue(k, p.value)}</b></li>; })}</ul> : null}
  </>;
}

/** the short finding on a lane row */
function finding(v: View, r: Rollup) {
  if (r.status === 'proposed') return 'Proposed, not launched';
  const w = r.worst; if (!w) return r.onWater ? `Clear, ${r.onWater} on the water` : 'Clear';
  const row = v.today.queue.find(q => q.subject === w.subject);
  if (row?.kind === 'hold') { const h = v.holds.find(x => x.id === row.hold); return h ? `${HOLD_LABEL[h.type]} hold, ${h.containers.length} boxes` : 'Customs hold'; }
  if (row?.kind === 'flag') { const f = v.flags.find(x => 'flag:' + x.key === row.subject); if (f?.cause === 'tender_rejected') return `${(f.whoName ?? '').split(' ')[0]} rejected ${f.events} of its ${f.of} tenders`; }
  if (row && row.kind !== 'flag') return cap(rowWord(v, row));
  return shortTitle(w.title);
}

function Row({ v, r, open, inland }: { v: View; r: Rollup; open: boolean; inland?: boolean }) {
  const t = laneTone(r), w = r.worst, row = w ? v.today.queue.find(q => q.subject === w.subject) : null;
  const held = row?.hold ? v.holds.find(h => h.id === row.hold)?.containers ?? [] : [];
  const name = inland ? `${legName(v, r.from.id, r.to.id)}, ${plantTowns(v, r.to.id)}` : `${placeName(v, r.from.id)} to ${placeName(v, r.to.id)}`;
  const s = row ? stakeParts(row) : null;
  const hold = row?.hold ? v.holds.find(h => h.id === row.hold) : undefined, hs = hold ? holdShort(v, hold) : null;
  // the lane's money: each order value once and each exposure once, the same parts as Today's $ at risk
  const set = new Set(r.lanes), parts = v.today.atRisk.filter(p => p.lane != null && set.has(p.lane) && !(inland && (p.rowKind === 'isf_late' || p.rowKind === 'doc_gap')));
  const sc = r.health.score == null ? null : Math.round(r.health.score);
  return <Line id={r.key} open={open} tone={r.status === 'proposed' ? 'none' : t} code={`${r.from.short}→${r.to.short}`}
    title={finding(v, r)}
    aside={sc == null ? <span className="muted">no score yet</span> : `${sc}/100`}
    k={s ? <span className={w && w.tier <= 2 ? 'tx-bad' : ''}>{s[0]}</span> : <span className="muted">no $ at stake</span>} ksub={s ? s[1] : undefined}>
    <p className="muted">{name} · {r.lanes.length} lane{r.lanes.length > 1 ? 's' : ''}</p>
    {w && row ? <>
      <p className="act">Today #{w.rank}: {withTerms(rowTitle(v, row))}{w.escalation ? <span className="muted"> · {escText(w.escalation)}</span> : null}</p>
      {hs ? <p>{withTerms(hs)} <Link href={`/customs#${hold!.bl}`} prefetch={false}>What to do, on Customs</Link></p>
        : row.heldNote ? <p>{withTerms(row.heldNote.split('. ')[0])}. <Link href={`/customs#${row.bl}`} prefetch={false}>What to do, on Customs</Link></p>
        : row.clocks ? <p>Carrier <Term k="LFD" /> {fmtDate(row.clocks.carrierLfd)}, {freeDayText(row.clocks)}; terminal LFD {fmtDate(row.clocks.terminalLfd)}.</p> : null}
      {held.length ? <p className="la-ids">Held: {held.map((c, i) => <span key={c}>{i ? ', ' : ''}<Link href={`/shipments/${c}`} prefetch={false}>{c}</Link></span>)}</p> : null}
      <div className="kt-links"><Link className="more" href={rowHref(row)} prefetch={false}>Open where it is handled</Link></div>
    </> : null}
    <div className="la-sep" />
    <Health r={r} />
    <Facts rows={[
      [<>Deliveries, 28 days <I title="Deliveries" info={r.info} /></>, r.health.deliveries],
      [r.via.length ? 'In transit' : 'On the water', r.onWater],
      ['Open exceptions', r.exceptions],
      ['At stake', parts.length ? <span key="p">{usd(r.usdAtRisk)}{parts.length > 1 ? <small className="pb-sub">{parts.map(p => `${p.key.split(':')[1]} ${usd(p.usd)}`).join(' + ')}</small> : null}</span> : 'no $ at stake'],
    ]} />
    {r.containersOnWater.length ? <p className="la-ids"><span className="muted">{r.via.length ? 'In transit' : 'On the water'}:</span> {r.containersOnWater.map((c, i) => <span key={c}>{i ? ', ' : ''}<Link href={`/shipments/${c}`} prefetch={false}>{c}</Link></span>)}</p> : null}
    <ul className="la-lanes">{r.lanes.map(l => { const h = v.lanes[l]?.health;
      return <li key={l}>{laneShort(v, l)}<span className="muted">{h ? (h.score == null ? `no score yet, ${h.deliveries} delivered` : `${Math.round(h.score)}/100`) : ''}</span></li>; })}</ul>
  </Line>;
}

const KEY = <><span className="la-k"><i className="bad" />stuck or red</span><span className="la-k"><i className="warn" />cost clock or amber</span><span className="la-k"><i className="good" />clear</span><span className="la-k"><i className="dash" />proposed</span></>;
const KIND_NAME: Record<string, string> = { origin_port: 'Origin ports', us_port: 'US ports', '3pl': 'Warehouses (3PL)', node: 'Plants' };
/** the map key's ?: what the colours mean, then every chip code on both maps with its full name */
function keyHelp(v: View, ids: string[]) {
  const by = new Map<string, string[]>();
  for (const id of [...new Set(ids)]) { const p = v.sites[id]; if (!p) continue; const k = p.kind; by.set(k, [...(by.get(k) ?? []), `${p.short} ${p.name}${p.kind === 'node' && (p.sites ?? []).length && v.sites[p.sites![0]]?.city !== p.name ? ` (${v.sites[p.sites![0]]?.city})` : ''}`]); }
  return <Help title="Map key"><span className="kq-l">Red: a hold or an escalation to the business head sits on the lane. Otherwise its health where it has 8 or more deliveries in 28 days; below that, the worst open row: late orders red, cost clocks and paperwork amber, none green.</span>
    {['origin_port', 'us_port', '3pl', 'node'].filter(k => by.has(k)).map(k => <span key={k} className="kq-l"><b>{KIND_NAME[k]}.</b> {by.get(k)!.sort().join(', ')}.</span>)}</Help>;
}

export default async function Lanes() {
  const v = getEngine(await getDb()), H = v.C.health;
  const ocean = Object.values(v.oceanLanes), inland = Object.values(v.inlandLegs);
  // lists run by the Today rank of their worst open row, so the first ocean lane holds Today's rank 1 row
  const sev = (r: Rollup) => (r.worst ? r.worst.rank : 9999);
  const order = (rs: Rollup[]) => [...rs].sort((a, b) => sev(a) - sev(b) || b.usdAtRisk - a.usdAtRisk || a.key.localeCompare(b.key));
  const oc = order(ocean), inl = order(inland);
  const r1 = v.today.queue[0], first = r1 ? oc.find(r => r.worst?.subject === r1.subject) : undefined;
  const lead = first ?? oc.find(r => r.worst);
  const title = lead ? `${placeName(v, lead.from.id)} to ${placeName(v, lead.to.id)} first: ${finding(v, lead).replace(/, \d+ boxes$/, '')}.` : 'Every ocean lane is clear.';
  const scored = ocean.filter(r => r.health.score != null).length;
  const KEY_HELP = keyHelp(v, [...ocean, ...inland].flatMap(r => [r.from.id, r.to.id, ...r.via.map(p => p.id)]));
  const red = ocean.filter(r => laneTone(r) === 'bad').length;

  const line = (r: Rollup, sea: boolean): MapLine => ({
    from: ll(r.from), to: ll(r.to), tone: laneTone(r), dashed: r.status === 'proposed', href: '#' + r.key,
    via: sea ? seaRoute(ll(r.from) as [number, number], ll(r.to) as [number, number]).via : r.via.map(ll),
    weight: 1.5 + Math.min(3, (r.health.deliveries + r.onWater) / 10),
    label: `${sea ? `${placeName(v, r.from.id)} to ${placeName(v, r.to.id)}` : legName(v, r.from.id, r.to.id)}: ${finding(v, r)}`,
  });
  const points = (rs: Rollup[], withVia: boolean): MapPoint[] => {
    const m = new Map<string, { p: Rollup['from']; tones: Tone[]; key: string }>();
    for (const r of rs) for (const p of [r.from, r.to, ...(withVia ? r.via : [])]) {   // rs is sorted most urgent first, so a port opens its most urgent lane
      const e = m.get(p.id) ?? { p, tones: [], key: r.key }; e.tones.push(laneTone(r)); m.set(p.id, e);
    }
    // every end point a row names (its chip code is in the row code) must show; 3PL chips give way when there is no room
    const ends = new Set(rs.flatMap(r => [r.from.id, r.to.id]));
    return [...m.values()].map(({ p, tones, key }) => ({ id: p.id, lat: p.lat, lng: p.lng, label: p.short, name: p.name, tone: worstOf(tones), href: '#' + key, must: ends.has(p.id) }));
  };
  return <Atlas
    map={<><LaneMap view="world" points={points(oc, false)} lines={oc.map(r => line(r, true))} /><aside className="la-key" aria-label="Map key">{KEY}{KEY_HELP}</aside></>}
    below={<>
      <section className="la-us" id="us">
        <Section flat icon="dray" title="Inside the US: port to 3PL to plant" count={`${inland.length} legs`} hint={<>{inland.filter(r => r.health.score != null).length} of {inland.length} scored, same colours{KEY_HELP}</>}>
          <div className="la-us-g">
            <div className="la-us-map"><LaneMap view="us" points={points(inl, true)} lines={inl.map(r => line(r, false))} height={460} /></div>
            <div className="la-us-list">{inl.map(r => <Row key={r.key} v={v} r={r} open={false} inland />)}</div>
          </div>
        </Section>
        <HowItWorks>
          <p><b>Order.</b> Lanes run by the Today rank of their worst open row, so the top lane holds Today&rsquo;s first row.</p>
          <p><b>Colour.</b> Red when a hold or an <Term k="L3" /> escalation sits on the lane. Otherwise lane health where the lane has 8 or more deliveries in 28 days; below that, the worst open row: late orders red, cost clocks and paperwork amber, none green. Dashed: proposed.</p>
          <p><b>Health.</b> Out of 100: on time {H.otd.w} points, D&amp;D per container {H.dd.w}, documents ready at ETA-5 {H.docs.w}, first carrier accepted {H.tender.w}, invoice variance {H.variance.w}. Each lane shows its parts and the (i) shows the sum.</p>
          <p><b>Routes.</b> India and the Gulf are drawn via Suez (carriers split between Suez and the Cape); China and Korea via Panama to the Gulf Coast. Demo data.</p>
        </HowItWorks>
      </section></>}>
    <Page icon="lanes" eyebrow="Lanes" meta={`data to ${fmtDate(v.asOf)}`} title={title}
      sub={<>Worst first. {scored} of {ocean.length} have a <Term k="Health">health score</Term>.</>}
      nums={[
        { label: 'Ocean lanes', value: ocean.length, sub: `${red} red` , tone: red ? 'bad' : 'good' },
        { label: 'On the water', value: ocean.reduce((a, r) => a + r.onWater, 0), sub: 'boxes' },
        { label: 'Open exceptions', value: ocean.reduce((a, r) => a + r.exceptions, 0), sub: 'on ocean lanes' },
      ]}>
      <div className="la-list">{oc.map(r => <Row key={r.key} v={v} r={r} open={false} />)}</div>
    </Page>
  </Atlas>;
}
