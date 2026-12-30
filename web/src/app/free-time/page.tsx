import type { ReactNode } from 'react';
import Link from 'next/link';
import { Explain } from '@/components/ui';
import { Page, Section, HowItWorks, Line, Why, Term } from '@/components/Kit';
import { withTerms } from '@/components/Terms';
import { Ix, plural, whenText } from '@/components/PagesB';
import { HOLD_LABEL, holdShort } from '@/components/Cockpit';
import { getDb } from '@/lib/store';
import { getEngine, fmtDate, fmtDateTime, laneLabel, usd, vendorName } from '@/lib/selectors';
import type { Clocks } from '@/lib/engine';

export const dynamic = 'force-dynamic';

type Row = { id: string; bl: string; type: string; carrier: string; port: string; appt: string | null; k: Clocks; returned: string | null };
type Kind = 'held' | 'past' | 'soon' | 'free' | 'out' | 'back';
type Grp = { kind: Kind; bl: string; port: string; rows: Row[] };

const sumOf = (rs: Row[], f: (r: Row) => number | null | undefined) => rs.reduce((a, r) => a + (f(r) || 0), 0);
const $ = (n: number | null | undefined) => (n == null ? 'none' : usd(n));
const d = (s: string | null | undefined) => (s ? fmtDate(s) : 'not set');
const boxes = (n: number) => `${n} ${plural(n, 'box', 'boxes')}`;
const BOX: Record<string, string> = { '20DV': '20 ft dry', ISO: 'ISO tank' };

function classify(r: Row, held: Set<string>): Kind {
  const c = r.k.carrier!;
  if (r.k.atPort && held.has(r.id)) return 'held';   // on a customs hold: it cannot be pulled, so no dray instruction
  if (r.k.atPort) {
    if (c.daysToLfd! < 0) return 'past';
    // same rule as the Today queue: LFD today or tomorrow and no dray appointment on or before the LFD
    if (c.daysToLfd! <= 1 && !(r.appt && r.appt.slice(0, 10) <= c.lfd)) return 'soon';
    return 'free';
  }
  return r.k.detention?.open ? 'out' : 'back';
}

export default async function FreeTime() {
  const v = getEngine(await getDb()), C = v.C;
  const bills = new Map(v.db.bills.map(b => [b.id, b])), lanes = new Map(v.db.lanes.map(l => [l.id, l]));
  const back = new Map(v.db.milestones.filter(m => m.step === 'empty_returned' && m.actual).map(m => [m.container, m.actual as string]));
  const w0 = v.rca.window.start;
  const heldBy = new Map(v.holds.filter(h => h.open).flatMap(h => h.containers.map(c => [c, h] as const)));
  const held = new Set(heldBy.keys());
  const groups = new Map<string, Grp>();
  for (const c of v.db.containers) {
    const k = v.containers[c.id]?.clocks;
    if (!k || !k.carrier) continue;
    const b = bills.get(c.bl)!, port = lanes.get(b.lane)!.port;
    const r: Row = { id: c.id, bl: c.bl, type: c.type, carrier: b.carrier, port, appt: c.dray_appt_at, k, returned: back.get(c.id) ?? null };
    const kind = classify(r, held);
    if (kind === 'back' && (!r.returned || r.returned.slice(0, 10) < w0)) continue;
    const key = kind + c.bl, g = groups.get(key) ?? { kind, bl: c.bl, port, rows: [] };
    g.rows.push(r); groups.set(key, g);
  }
  const all = [...groups.values()];
  const burn = (g: Grp) => sumOf(g.rows, r => r.k.burnPerDay);
  const of = (k: Kind) => all.filter(g => g.kind === k);
  const rowsOf = (k: Kind) => of(k).flatMap(g => g.rows);
  const lfdOf = (g: Grp) => g.rows.map(r => r.k.carrier!.lfd).sort()[0];
  const act = [...of('held'), ...of('past').sort((a, b) => burn(b) - burn(a)), ...of('soon').sort((a, b) => burn(b) - burn(a))];
  const free = of('free').sort((a, b) => (lfdOf(a) < lfdOf(b) ? -1 : 1));
  const out = of('out').sort((a, b) => (a.rows[0].k.detention!.lfd < b.rows[0].k.detention!.lfd ? -1 : 1));
  const done = of('back').sort((a, b) => sumOf(b.rows, r => r.k.total) - sumOf(a.rows, r => r.k.total) || (b.rows[0].returned! < a.rows[0].returned! ? -1 : 1));
  const past = rowsOf('past'), soon = rowsOf('soon'), atPort = [...rowsOf('held'), ...past, ...soon, ...rowsOf('free')], ret = rowsOf('back');
  const city = (p: string) => v.sites[p]?.city ?? p, short = (p: string) => v.sites[p]?.short ?? p;
  const today = (bl: string) => v.today.queue.find(q => q.subject === 'bl:' + bl);
  // one id per BL: the row Today links to (#BL) is the first one for that BL
  const ids = new Set<string>(), idFor = (g: Grp) => { const id = ids.has(g.bl) ? `${g.kind}-${g.bl}` : g.bl; ids.add(id); return id; };

  // title: the hold first (Today ranks it first), then the biggest group hitting the LFD inside a day, then boxes past it
  const hh = v.holds.filter(h => h.open && h.containers.some(c => held.has(c))).sort((a, b) => (b.ddProjected ?? 0) - (a.ddProjected ?? 0))[0];
  const hr = hh ? today(hh.bl) : undefined;
  const lead = [...of('soon')].sort((a, b) => burn(b) - burn(a))[0];
  let title: ReactNode;
  if (hh) {
    const passes = hr?.clocks && hh.projectedRelease && hr.clocks.carrierLfd < hh.projectedRelease;
    title = `${HOLD_LABEL[hh.type]} hold: ${boxes(hh.containers.length)} ${passes ? 'run past free time' : 'clear inside free time'}${hh.ddProjected ? `, ${usd(hh.ddProjected)} projected` : ''}.`;
  } else if (lead) title = `${boxes(lead.rows.length)} at ${city(lead.port)} hit the carrier's last free day ${whenText(lead.rows[0].k.carrier!.daysToLfd!)}.`;
  else if (past.length) title = `${boxes(past.length)} past the carrier's last free day, ${usd(sumOf(past, r => r.k.burnPerDay))} a day.`;
  else if (atPort.length) title = `No box within a day of the carrier's last free day.`;
  else title = 'No box at a US port right now.';

  const dem = C.carrierDem.dry, det = C.detention.dry, T = C.terminal;
  const freeTxt = (r: Row) => { const c = r.k.carrier!; return c.freeDay! > c.free ? `day ${c.freeDay}, ${c.charged} charged` : `day ${c.freeDay} of ${c.free}`; };
  const appt = (r: Row) => (held.has(r.id) ? <span className="muted">after release</span> : !r.appt ? <span className="tx-bad">none</span>
    : r.appt.slice(0, 10) > r.k.carrier!.lfd ? <span className="tx-bad">{fmtDateTime(r.appt)}<small className="pb-sub">after the LFD</small></span> : fmtDateTime(r.appt));
  const Box = ({ r }: { r: Row }) => <td><Link href={`/shipments/${r.id}`} prefetch={false} className="num">{r.id}</Link><small className="pb-sub">{BOX[r.type] ?? r.type}</small></td>;
  const Burn = ({ r, what }: { r: Row; what: string }) => <>{$(r.k.burnPerDay)}{r.k.burnInfo ? <Explain title={`$ a day ${what}`} formula="the next charged day, priced at the tier that day falls in" math={r.k.burnInfo} /> : null}</>;
  const ToDate = ({ r }: { r: Row }) => <>{$(r.k.total)}<Ix title="D&D to date" info={r.k.info} /></>;

  const portTable = (rs: Row[]) => <div className="tw"><table className="pb-t">
    <thead><tr><th>Box</th><th className="pb-hm">Carrier free time</th><th className="n">Carrier LFD</th><th className="n pb-hm">Terminal LFD</th>
      <th className="pb-hm">Dray booked</th><th className="n">$ a day after</th><th className="n">To date</th></tr></thead>
    <tbody>{rs.map(r => <tr key={r.id}><Box r={r} />
      <td className="pb-hm">{freeTxt(r)}</td>
      <td className="n">{d(r.k.carrier!.lfd)}<Ix title="Carrier LFD" info={r.k.carrier!.info} /></td>
      <td className="n pb-hm">{d(r.k.terminal?.lfd)}<Ix title="Terminal LFD" info={r.k.terminal?.info} /></td>
      <td className="pb-hm">{appt(r)}</td>
      <td className="n"><Burn r={r} what={r.k.carrier!.daysToLfd! < 0 ? 'now' : 'once the LFD passes'} /></td>
      <td className="n"><ToDate r={r} /></td></tr>)}</tbody></table></div>;
  const outTable = (rs: Row[]) => <div className="tw"><table className="pb-t">
    <thead><tr><th>Box</th><th className="pb-hm">Out since</th><th className="pb-hm">Detention</th><th className="n">Empty due</th><th className="n">$ a day after</th><th className="n">To date</th></tr></thead>
    <tbody>{rs.map(r => { const x = r.k.detention!;
      return <tr key={r.id}><Box r={r} /><td className="pb-hm">{d(String(x.info.inputs.gateOut ?? ''))}</td>
        <td className="pb-hm">{x.days > x.free ? `day ${x.days} out, ${x.charged} charged` : `day ${x.days} of ${x.free}`}</td>
        <td className="n">{d(x.lfd)}<Ix title="Detention LFD" info={x.info} /></td>
        <td className="n"><Burn r={r} what={x.daysToLfd! < 0 ? 'now' : 'once the empty is late'} /></td><td className="n"><ToDate r={r} /></td></tr>; })}</tbody></table></div>;
  const backTable = (rs: Row[]) => <div className="tw"><table className="pb-t">
    <thead><tr><th>Box</th><th className="n pb-hm">Carrier days charged</th><th className="n pb-hm">Detention days charged</th><th className="n">Returned</th><th className="n">Paid</th></tr></thead>
    <tbody>{rs.map(r => <tr key={r.id}><Box r={r} />
      <td className="n pb-hm">{r.k.carrier!.charged}<Ix title="Carrier demurrage" info={r.k.carrier!.info} /></td>
      <td className="n pb-hm">{r.k.detention?.charged ?? 'none'}<Ix title="Detention" info={r.k.detention?.info} /></td>
      <td className="n">{d(r.returned)}</td><td className={`n ${r.k.total ? 'tx-bad' : ''}`}><ToDate r={r} /></td></tr>)}</tbody></table></div>;

  const where = (g: Grp) => <p className="muted"><Term k="BL" /> <Link href={`/shipments/${g.bl}`} prefetch={false} className="num">{g.bl}</Link> · {vendorName(v, g.rows[0].carrier)} · {laneLabel(v, bills.get(g.bl)!.lane)}</p>;
  const dot = (w: string) => (/[.)]$/.test(w) ? w : w + '.');
  const todayWhy = (g: Grp) => { const t = today(g.bl); return t ? <Why items={t.why.map(dot)} /> : null; };
  const rank = (g: Grp) => { const t = today(g.bl); return t ? <div className="kt-links"><Link className="more" href={`/today#r-${t.rank}`} prefetch={false}>Today rank {t.rank}</Link></div> : null; };

  function row(g: Grp, open = false) {
    const n = g.rows.length, r0 = g.rows[0], c0 = r0.k.carrier!, b = burn(g), id = idFor(g);
    if (g.kind === 'held') {
      const h = heldBy.get(r0.id)!, t = today(g.bl);
      return <Line key={id} id={id} open={open} tone="bad" code={short(g.port)} title={withTerms(`${HOLD_LABEL[h.type]} hold, ${boxes(n)}: release ${d(h.projectedRelease)}, carrier LFD ${d(c0.lfd)}`)}
        k={<span className="tx-bad">{$(h.ddProjected)}</span>} ksub="projected">
        {where(g)}
        <p className="act">{withTerms(holdShort(v, h) ?? `${HOLD_LABEL[h.type]} hold, release projected ${d(h.projectedRelease)}.`)} <Link href={`/customs#${h.bl}`} prefetch={false}>What to do, on Customs</Link></p>
        <div className="kt-p">No <Term k="Dray">dray</Term> until <Term k="CBP" /> releases the boxes. {$(b)} a day once the carrier <Term k="LFD" /> passes.</div>
        {portTable(g.rows)}{rank(g)}
      </Line>;
    }
    if (g.kind === 'past') return <Line key={id} id={id} open={open} tone="bad" code={short(g.port)} title={`${boxes(n)} past the carrier LFD of ${d(c0.lfd)}`}
      k={<span className="tx-bad">{usd(b)}/day</span>} ksub={`${$(sumOf(g.rows, r => r.k.total))} so far`}>
      {where(g)}<p className="act">Charged every day until gate-out.</p>{todayWhy(g)}{portTable(g.rows)}{rank(g)}
    </Line>;
    if (g.kind === 'soon') return <Line key={id} id={id} open={open} tone="warn" code={short(g.port)} title={`${boxes(n)} ${n === 1 ? 'hits' : 'hit'} the carrier LFD ${whenText(c0.daysToLfd!)}, no dray before it`}
      k={`${usd(b)}/day`} ksub="after the LFD">
      {where(g)}<p className="act">Book a hazmat <Term k="Dray">dray</Term> on or before {d(c0.lfd)}.</p>{todayWhy(g)}{portTable(g.rows)}{rank(g)}
    </Line>;
    if (g.kind === 'free') return <Line key={id} id={id} tone="good" code={short(g.port)} title={`${boxes(n)} inside free time, carrier LFD ${d(c0.lfd)}`}
      k={`${c0.daysToLfd} ${plural(c0.daysToLfd!, 'day')}`} ksub="left">{where(g)}{portTable(g.rows)}</Line>;
    if (g.kind === 'out') { const x = r0.k.detention!;
      return <Line key={id} id={id} tone={x.daysToLfd! < 0 ? 'bad' : x.daysToLfd! <= 1 ? 'warn' : 'muted'} code={short(g.port)}
        title={`${n === 1 ? '1 empty' : `${n} empties`} out, due back ${d(x.lfd)}`} k={`${usd(b)}/day`} ksub={x.daysToLfd! < 0 ? 'now' : 'once late'}>
        {where(g)}{todayWhy(g)}{outTable(g.rows)}{rank(g)}</Line>; }
    const paid = sumOf(g.rows, r => r.k.total);
    return <Line key={id} id={id} tone={paid ? 'warn' : 'muted'} code={short(g.port)} title={`${boxes(n)} returned ${d(g.rows.map(r => r.returned!).sort().at(-1))}`}
      k={paid ? <span className="tx-bad">{usd(paid)}</span> : 'no charge'} ksub={paid ? 'paid' : undefined}>{where(g)}{backTable(g.rows)}</Line>;
  }

  const paidN = ret.filter(r => r.k.total).length, paid = sumOf(ret, r => r.k.total);
  return <Page icon="free-time" eyebrow="Free time" meta={`data to ${fmtDate(v.asOf)}`} title={title}
    sub="Each box runs three clocks. Terminal and carrier start at discharge, detention at gate-out."
    nums={[
      { label: 'At a US port', value: atPort.length, sub: held.size ? `${rowsOf('held').length} on a customs hold` : `${rowsOf('free').length} inside free time` },
      { label: <span>Past carrier <Term k="LFD" /></span>, value: past.length, tone: past.length ? 'bad' : 'good', sub: past.length ? `${usd(sumOf(past, r => r.k.burnPerDay))} a day` : 'none' },
      { label: 'LFD within a day', value: soon.length, tone: soon.length ? 'warn' : 'good', sub: soon.length ? 'no dray booked before it' : 'every box has time or a dray' },
      { label: <span><Term k="D&D">D&amp;D</Term> paid, {C.windowDays} days</span>, value: usd(paid), tone: paid ? 'bad' : 'good', sub: `${paidN} of ${ret.length} returned boxes` },
    ]}>
    <Section open title="Act now" count={act.length ? boxes(act.reduce((a, g) => a + g.rows.length, 0)) : 'none'} hint="on hold, past the LFD, or the LFD within a day">
      {act.length ? act.map((g, i) => row(g, i === 0)) : <p className="muted">No box is past the carrier LFD or within a day of it.</p>}
    </Section>
    {free.length ? <Section title="Inside free time" count={boxes(free.reduce((a, g) => a + g.rows.length, 0))} hint="more than a day left, or a dray booked before the LFD">
      {free.map(g => row(g))}</Section> : null}
    <Section title="Out, empty not back" count={out.length ? `${out.reduce((a, g) => a + g.rows.length, 0)} empties` : 'none'} hint="detention runs until the empty is returned">
      {out.length ? out.map(g => row(g)) : <p className="muted">Every empty is back.</p>}
    </Section>
    <Section title={`Returned, last ${C.windowDays} days`} count={boxes(ret.length)} hint={`${paidN} paid, ${usd(paid)} in all`}>
      {done.length ? done.map(g => row(g)) : <p className="muted">No box returned in {C.windowDays} days.</p>}
    </Section>
    <HowItWorks>
      <p><b>Terminal.</b> Port Houston gives {T.freeDays} free days from discharge ({T.examFreeDays} after a CBP exam), then {usd(T.ratePerDay, 2)} a day for a 20 ft box, plus a {usd(T.dwellFeePerDay, 2)} dwell fee from day {T.dwellFeeFromDay}. (Port Houston tariff, Sep 2026)</p>
      <p><b>Carrier.</b> {dem.freeDays} free days from discharge{dem.freeDays === 4 ? '' : " (set in Settings; Maersk's 2026 tariff gives 4)"}, then {dem.rates.map(x => usd(x)).join(', ')} a day for a dry box. (Maersk 2026 tariff)</p>
      <p><b>Detention.</b> Starts at gate-out: {det.freeDays} free days for the empty, then {usd(det.rates[0])} a day and up for a dry box.</p>
      <p><b>Groups.</b> Act now: on a customs hold, past the carrier LFD, or the LFD today or tomorrow with no dray booked on or before it. The same rule feeds Today. The number on a row is what the boxes cost each day once the clock runs out, or what they paid.</p>
      <p>Demo data. Every company, carrier and number here is made up.</p>
    </HowItWorks>
  </Page>;
}
