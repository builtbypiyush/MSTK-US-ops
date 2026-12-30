import Link from 'next/link';
import LaneMap, { type MapPoint, type MapLine, type LatLng } from '@/components/LaneMap';
import { Atlas, Item, KV } from '@/components/Atlas';
import { BandChip } from '@/components/ui';
import { I, placeName, laneShort, stakeText, TIER, HOLD_LABEL, ESC_KEY, escText, legName, plantTowns, freeDayText } from '@/components/Cockpit';
import { seaRoute } from '@/lib/routes';
import { getDb } from '@/lib/store';
import { getEngine, usd, usdShort, pct, fmtDate, rowHref, tone, tierTone, type Rollup, type Tone, type View } from '@/lib/selectors';
import type { HealthKey } from '@/lib/engine';

export const dynamic = 'force-dynamic';

const ll = (p: { lat: number; lng: number }): LatLng => [p.lat, p.lng];
const worstOf = (ts: Tone[]): Tone => (ts.includes('bad') ? 'bad' : ts.includes('warn') ? 'warn' : ts.includes('good') ? 'good' : 'muted');
// Colour rule: health band where the lane is scored; otherwise the worst open exception on it (tier 1-2 red, 3-4 amber, none green)
const laneTone = (r: Rollup): Tone => (r.health.band ? tone(r.health.band) : r.worst ? tierTone(r.worst.tier) : 'good');

const PART: Record<HealthKey, string> = { otd: 'On time vs promise', dd: 'D&D $ per container', docs: 'Docs ready at ETA −5', tender: 'First-tender acceptance', variance: 'Freight invoice variance' };
const partValue = (k: HealthKey, x: number | null) => (x == null ? 'no data' : k === 'dd' ? usd(x) : pct(x));
const partCalc = (calc: string, k: string) => calc.match(new RegExp(`${k} [\\d.]+ x \\d+`))?.[0] ?? calc;

function Health({ r }: { r: Rollup }) {
  const h = r.health;
  return <>
    <div className="la-hh">Health <BandChip band={h.band} score={h.score == null ? null : Math.round(h.score)} />
      <I title="Lane health" info={h.info}>{h.score == null ? `${h.label}: ${h.deliveries} delivered in 28 days, 8 needed.` : `${h.deliveries} deliveries in 28 days.`}</I></div>
    <ul className="la-parts">{(Object.keys(PART) as HealthKey[]).map(k => { const p = h.parts[k];
      return <li key={k}><span>{PART[k]} <span className="muted">· {p.w} pts</span>
        <I title={PART[k]} info={{ f: h.info.f, inputs: { value: p.value, n: p.n, good: p.good, bad: p.bad, weight: p.w }, calc: p.score == null ? `no data (n = ${p.n})` : partCalc(h.info.calc, k) }} /></span>
        <b className={p.score == null ? 'muted' : `tx-${p.score >= 80 ? 'good' : p.score >= 60 ? 'warn' : 'bad'}`}>{partValue(k, p.value)}</b></li>; })}</ul>
  </>;
}

function finding(v: View, r: Rollup) {
  if (r.status === 'proposed') return 'Proposed lane, not launched. See the launch gate in Readiness.';
  if (r.worst) return r.worst.title;
  return r.onWater ? `${r.onWater} on the water, no open exceptions.` : 'No open exceptions.';
}

function Row({ v, r, open, inland }: { v: View; r: Rollup; open: boolean; inland?: boolean }) {
  const t = laneTone(r), w = r.worst, row = w ? v.today.queue.find(q => q.subject === w.subject) : null;
  const held = row?.hold ? v.holds.find(h => h.id === row.hold)?.containers ?? [] : [];
  const name = inland ? `${legName(v, r.from.id, r.to.id)} · ${plantTowns(v, r.to.id)}` : `${placeName(v, r.from.id)} to ${placeName(v, r.to.id)}`;
  return <Item id={r.key} open={open} dot={r.status === 'proposed' ? 'none' : t === 'muted' ? 'none' : t} code={`${r.from.short}→${r.to.short}`}
    title={finding(v, r)} sub={`${name} · ${r.lanes.length} lane${r.lanes.length > 1 ? 's' : ''}`}
    k={r.usdAtRisk ? usdShort(r.usdAtRisk) : r.health.score != null ? Math.round(r.health.score) : ''} ksub={r.usdAtRisk ? 'at stake' : r.health.score != null ? 'health' : 'not scored'}>
    <Health r={r} />
    <KV rows={[
      [<>Deliveries, 28 days <I title="Deliveries" info={r.info} /></>, r.health.deliveries],
      [r.via.length ? 'Containers in transit' : 'Containers on the water', r.onWater],
      ['$ at stake, open exceptions', r.usdAtRisk ? usd(r.usdAtRisk) : '$0'],
      ['Open exceptions', r.exceptions],
    ]} />
    {w ? <div className="la-worst"><div className="side-h" style={{ marginTop: 4 }}>Worst open exception</div>
      <p className="why"><span className="code">#{w.rank}</span>{w.title}. Tier {w.tier}, {TIER[w.tier].toLowerCase()}{w.escalation ? `, ${escText(w.escalation)}` : ''}{stakeText({ stake: w.stake, stakeKind: w.stakeKind as never, perDay: row?.perDay })
        ? `. ${stakeText({ stake: w.stake, stakeKind: w.stakeKind as never, perDay: row?.perDay })}` : ''}.</p>
      {row?.heldNote ? <p className="why muted">{row.heldNote}.</p>
        : row?.clocks ? <p className="why muted">Carrier LFD {fmtDate(row.clocks.carrierLfd)}, {freeDayText(row.clocks)}; terminal LFD {fmtDate(row.clocks.terminalLfd)}.</p> : null}
      {held.length ? <p className="why muted la-ids"><b>Held:</b> {held.map((c, i) => <span key={c}>{i ? ', ' : ''}<Link href={`/shipments/${c}`} prefetch={false}>{c}</Link></span>)}</p> : null}
      {row ? <Link className="more" href={rowHref(row)} prefetch={false}>Open where it is handled</Link> : null}</div> : null}
    {r.containersOnWater.length ? <p className="why muted la-ids"><b>On the water:</b> {r.containersOnWater.map((c, i) => <span key={c}>{i ? ', ' : ''}<Link href={`/shipments/${c}`} prefetch={false}>{c}</Link></span>)}</p> : null}
    <div className="side-h" style={{ marginTop: 12 }}>Member lanes</div>
    <ul className="la-lanes">{r.lanes.map(l => { const h = v.lanes[l]?.health;
      return <li key={l}><span className="code">{l}</span>{laneShort(v, l)}<span className="muted">{h ? (h.score == null ? `${h.deliveries} deliv.` : `health ${Math.round(h.score)}`) : ''}</span></li>; })}</ul>
  </Item>;
}

export default async function Lanes() {
  const v = getEngine(await getDb());
  const ocean = Object.values(v.oceanLanes), inland = Object.values(v.inlandLegs);
  // Lanes agree with Today: lists run by the Today rank of their worst open row, so the first ocean lane is the lane of Today's rank 1 row
  const sev = (r: Rollup) => (r.worst ? r.worst.rank : 9999);
  const order = (rs: Rollup[]) => [...rs].sort((a, b) => sev(a) - sev(b) || b.usdAtRisk - a.usdAtRisk || a.key.localeCompare(b.key));
  const oc = order(ocean), inl = order(inland);
  const r1 = v.today.queue[0], first = r1 ? oc.find(r => r.worst?.subject === r1.subject) : undefined;
  const fh = r1?.hold ? v.holds.find(h => h.id === r1.hold) : null;
  const what = fh ? `${HOLD_LABEL[fh.type]} hold on ${fh.containers.length} container${fh.containers.length > 1 ? 's' : ''}` : r1?.title.replace(/: /, ', ');
  const limit = fh && fh.type === 'tsca' && r1?.hoursLeft != null ? (r1.hoursLeft < 0 ? `, ${Math.round(-r1.hoursLeft)}h past the ${v.C.holds.tscaLimitHours}h EPA limit` : `, ${Math.round(r1.hoursLeft)}h before the ${v.C.holds.tscaLimitHours}h EPA limit`) : '';
  const head = r1 && first
    ? `${placeName(v, first.from.id)} to ${placeName(v, first.to.id)} needs you first: ${what}${limit}${r1.escalation ? `, ${escText(r1.escalation)}` : ''}.`
    : r1 ? `Today's first row sits on no single lane (${r1.title}); the reddest lane is ${oc[0] ? `${placeName(v, oc[0].from.id)} to ${placeName(v, oc[0].to.id)}` : 'none'}.`
    : `No open exceptions on any of the ${ocean.length} ocean lanes.`;
  const openKey = first?.key ?? oc[0]?.key;

  const line = (r: Rollup, sea: boolean): MapLine => ({
    from: ll(r.from), to: ll(r.to), tone: laneTone(r), dashed: r.status === 'proposed', href: '#' + r.key,
    via: sea ? seaRoute(ll(r.from) as [number, number], ll(r.to) as [number, number]).via : r.via.map(ll),
    weight: 1.5 + Math.min(3, (r.health.deliveries + r.onWater) / 10),
    label: `${sea ? `${placeName(v, r.from.id)} to ${placeName(v, r.to.id)}` : legName(v, r.from.id, r.to.id)}: ${r.health.score == null ? `${r.health.deliveries} delivered, not scored` : `health ${Math.round(r.health.score)}`}, ${r.onWater} ${sea ? 'on the water' : 'in transit'}${r.worst ? `, worst: ${r.worst.title}` : ''}`,
  });
  const points = (rs: Rollup[], withVia: boolean): MapPoint[] => {
    const m = new Map<string, { p: Rollup['from']; tones: Tone[]; key: string }>();
    for (const r of rs) for (const p of [r.from, r.to, ...(withVia ? r.via : [])]) {   // rs is sorted most urgent first, so a port opens its most urgent lane
      const e = m.get(p.id) ?? { p, tones: [], key: r.key }; e.tones.push(laneTone(r)); m.set(p.id, e);
    }
    return [...m.values()].map(({ p, tones, key }) => ({ id: p.id, lat: p.lat, lng: p.lng, label: p.short, name: p.name, tone: worstOf(tones), href: '#' + key }));
  };
  const scored = ocean.filter(r => r.health.score != null).length;
  const KEY = 'Colour: red for any lane carrying a tier 1 row or an L3 escalation. Otherwise lane health where a lane has 8 or more deliveries in 28 days, or the worst open exception on it: red for tier 1 or 2, amber for tier 3 or 4, green for none. Dashed: proposed. Tap a lane or port to open it.';
  return <Atlas map={<LaneMap view="world" points={points(oc, false)} lines={oc.map(r => line(r, true))} legend={KEY} />}
    below={<section className="la-us" id="us">
      <div className="la-us-h"><h2>Inside the US: port to 3PL to plant</h2>
        <p className="read">{inland.length} inland legs, coloured by the same rule. {inland.filter(r => r.health.score != null).length} have enough deliveries to score.</p></div>
      <div className="la-us-g">
        <div className="la-us-map"><LaneMap view="us" points={points(inl, true)} lines={inl.map(r => line(r, false))} height={460} /></div>
        <div className="la-us-list">{inl.map(r => <Row key={r.key} v={v} r={r} open={false} inland />)}</div>
      </div>
    </section>}>
    <h1>{head}</h1>
    <p className="lede">{ocean.length} ocean lanes, origin port to US port. {scored} have enough deliveries to score; the rest take the colour of their worst open exception. Ordered by the Today rank of their worst open row. {ESC_KEY}</p>
    {oc.map(r => <Row key={r.key} v={v} r={r} open={r.key === openKey} />)}
    <p className="read la-foot">Demo data. Ocean lines follow the sea lanes: India and the Gulf drawn via Suez (carriers split between Suez and the Cape), China and Korea via Panama to the Gulf Coast.</p>
  </Atlas>;
}
