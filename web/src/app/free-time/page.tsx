import Link from 'next/link';
import { Card, Explain, PageHeader } from '@/components/ui';
import { Group, Ix, Num, plural, whenText } from '@/components/PagesB';
import { getDb } from '@/lib/store';
import { getEngine, fmtDate, fmtDateTime, site, usd, vendorName, type View } from '@/lib/selectors';
import type { Clocks } from '@/lib/engine';

export const dynamic = 'force-dynamic';

type Row = { id: string; bl: string; type: string; carrier: string; appt: string | null; k: Clocks; returned: string | null };
type Kind = 'held' | 'past' | 'soon' | 'free' | 'out' | 'back';

const sumOf = (rs: Row[], f: (r: Row) => number | null | undefined) => rs.reduce((a, r) => a + (f(r) || 0), 0);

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
  const holdRow = (id: string) => { const h = heldBy.get(id); return h ? v.today.queue.find(q => q.hold === h.id) : undefined; };
  const ports = new Map<string, Record<Kind, Row[]>>();
  for (const c of v.db.containers) {
    const k = v.containers[c.id]?.clocks;
    if (!k || !k.carrier) continue;
    const b = bills.get(c.bl)!, port = lanes.get(b.lane)!.port;
    const r: Row = { id: c.id, bl: c.bl, type: c.type, carrier: b.carrier, appt: c.dray_appt_at, k, returned: back.get(c.id) ?? null };
    const kind = classify(r, held);
    if (kind === 'back' && (!r.returned || r.returned.slice(0, 10) < w0)) continue;
    const p = ports.get(port) ?? { held: [], past: [], soon: [], free: [], out: [], back: [] };
    p[kind].push(r); ports.set(port, p);
  }
  const atN = (g: Record<Kind, Row[]>) => g.held.length + g.past.length + g.soon.length + g.free.length;
  const order = [...ports.entries()].sort((a, b) => sumOf([...b[1].held, ...b[1].past, ...b[1].soon], r => r.k.burnPerDay) - sumOf([...a[1].held, ...a[1].past, ...a[1].soon], r => r.k.burnPerDay)
    || atN(b[1]) - atN(a[1]));
  const city = (p: string) => site(v, p)?.city ?? p;

  // headline: the biggest group of containers sharing a port and a carrier LFD inside the next day, and the $/day once it passes
  const soonGroups = new Map<string, { port: string; lfd: string; d: number; rows: Row[] }>();
  for (const [port, g] of ports) for (const r of g.soon) {
    const key = port + r.k.carrier!.lfd, e = soonGroups.get(key) ?? { port, lfd: r.k.carrier!.lfd, d: r.k.carrier!.daysToLfd!, rows: [] };
    e.rows.push(r); soonGroups.set(key, e);
  }
  const lead = [...soonGroups.values()].sort((a, b) => sumOf(b.rows, r => r.k.burnPerDay) - sumOf(a.rows, r => r.k.burnPerDay))[0];
  const past = [...ports.values()].flatMap(g => g.past);
  const atPort = [...ports.values()].flatMap(g => [...g.held, ...g.past, ...g.soon, ...g.free]);
  // held containers first: the Today rank of their hold row says they come first, and the action is a free-time extension, not dray
  const heldRows = [...ports.values()].flatMap(g => g.held), hr = heldRows.length ? holdRow(heldRows[0].id) : undefined;
  const hh = hr?.hold ? v.holds.find(h => h.id === hr.hold) : undefined;
  const hPort = hh ? lanes.get(bills.get(hh.bl)!.lane)!.port : '';
  const passes = hh && hr?.clocks && hr.clocks.carrierLfd < hh.projectedRelease!;
  let head: string;
  if (hh && hr?.clocks) {
    const n = hh.containers.length;
    head = `${Num(n)} ${city(hPort)} ${plural(n, 'container')} on a ${hh.type === 'tsca' ? 'TSCA' : 'customs'} hold ${passes ? `will pass the carrier's last free day on ${fmtDate(hr.clocks.carrierLfd)} before release on ${fmtDate(hh.projectedRelease)}` : `release on ${fmtDate(hh.projectedRelease)}, inside the carrier LFD`}: ${usd(hh.ddProjected)} projected${passes ? ', unless the broker files the corrected certification today' : ''}.`;
  } else if (lead) {
    const n = lead.rows.length;
    head = `${Num(n)} ${city(lead.port)} ${plural(n, 'container')} ${n === 1 ? 'hits' : 'hit'} the carrier's last free day ${whenText(lead.d)}; ${usd(sumOf(lead.rows, r => r.k.burnPerDay))} a day after that.`;
  } else if (past.length) {
    head = `${Num(past.length)} ${plural(past.length, 'container sits', 'containers sit')} past the carrier's last free day, burning ${usd(sumOf(past, r => r.k.burnPerDay))} a day.`;
  } else if (atPort.length) {
    const next = [...atPort].sort((a, b) => a.k.carrier!.daysToLfd! - b.k.carrier!.daysToLfd!)[0];
    head = `No container is within a day of the carrier's last free day; the next one is ${next.id}, ${whenText(next.k.carrier!.daysToLfd!)}.`;
  } else head = 'No container is at a US port right now.';
  const otherSoon = [...soonGroups.values()].filter(g => g !== lead).flatMap(g => g.rows);
  const also: string[] = [];
  if (hh && lead) also.push(`${Num(lead.rows.length)} other ${city(lead.port)} ${plural(lead.rows.length, 'container')} ${lead.rows.length === 1 ? 'hits' : 'hit'} the carrier LFD ${whenText(lead.d)} with no dray on or before it; ${usd(sumOf(lead.rows, r => r.k.burnPerDay))} a day after that.`);
  if (hh && !lead && past.length) also.push(`${Num(past.length)} ${plural(past.length, 'container is', 'containers are')} already past the carrier LFD, burning ${usd(sumOf(past, r => r.k.burnPerDay))} a day.`);
  if (!hh && lead && past.length) also.push(`${Num(past.length)} more ${plural(past.length, 'is', 'are')} already past it, burning ${usd(sumOf(past, r => r.k.burnPerDay))} a day with ${usd(sumOf(past, r => r.k.total))} accrued.`);
  if (otherSoon.length && !hh) also.push(`${Num(otherSoon.length)} other ${plural(otherSoon.length, 'container reaches', 'containers reach')} the carrier LFD inside a day with no dray on or before it.`);

  const dem = C.carrierDem.dry, det = C.detention.dry, T = C.terminal;
  const carrierFree = dem.freeDays === 4 ? `4 under Maersk's 2026 tariff` : `${dem.freeDays} (set in Settings; Maersk's 2026 tariff gives 4)`;

  const free = (r: Row) => { const c = r.k.carrier!; return c.freeDay! > c.free ? `day ${c.freeDay}, ${c.charged} charged` : `day ${c.freeDay} of ${c.free}`; };
  const appt = (r: Row) => (held.has(r.id) ? <span className="muted">not until release</span> : !r.appt ? <span className="tx-bad">none</span>
    : r.appt.slice(0, 10) > r.k.carrier!.lfd ? <span className="tx-bad">{fmtDateTime(r.appt)}<small className="pb-sub">after the LFD</small></span> : fmtDateTime(r.appt));
  const ContainerCell = ({ r, line }: { r: Row; line: string }) => <td><Link href={`/shipments/${r.id}`} prefetch={false} className="num">{r.id}</Link>
    <small className="pb-sub">{r.type === 'ISO' ? 'ISO tank' : '20ft dry'}<span className="pb-mi"> · BL {r.bl} · {line}</span></small></td>;
  const BlCell = ({ r }: { r: Row }) => <td className="pb-hm"><Link href={`/shipments/${r.bl}`} prefetch={false} className="num">{r.bl}</Link><small className="pb-sub">{vendorName(v, r.carrier)}</small></td>;
  const Burn = ({ r, what }: { r: Row; what: string }) => <>{usd(r.k.burnPerDay)}<Explain title={`$ a day ${what}`} formula="the next charged day, priced at the tier that day falls in" math={r.k.burnInfo} /></>;
  const ToDate = ({ r }: { r: Row }) => <>{usd(r.k.total)}<Ix title="D&D to date" info={r.k.info} /></>;

  const portTable = (rs: Row[]) => <table className="pb-t">
    <thead><tr><th>Container</th><th className="pb-hm">BL</th><th className="pb-hm">Carrier free time</th><th className="n">Carrier LFD</th><th className="n pb-hm">Terminal LFD</th>
      <th className="pb-hm">Dray appointment</th><th className="n">$ a day after</th><th className="n">To date</th></tr></thead>
    <tbody>{rs.map(r => <tr key={r.id}>
      <ContainerCell r={r} line={`free ${free(r)}`} /><BlCell r={r} />
      <td className="pb-hm">{free(r)}</td>
      <td className="n">{fmtDate(r.k.carrier!.lfd)}<Ix title="Carrier LFD" info={r.k.carrier!.info} /></td>
      <td className="n pb-hm">{fmtDate(r.k.terminal!.lfd)}<Ix title="Terminal LFD" info={r.k.terminal!.info} /></td>
      <td className="pb-hm">{appt(r)}</td>
      <td className="n"><Burn r={r} what={r.k.carrier!.daysToLfd! < 0 ? 'now' : 'once LFD passes'} /></td>
      <td className="n"><ToDate r={r} /></td></tr>)}</tbody></table>;
  const outTable = (rs: Row[]) => <table className="pb-t">
    <thead><tr><th>Container</th><th className="pb-hm">BL</th><th className="pb-hm">Out since</th><th className="pb-hm">Detention free time</th><th className="n">Empty due</th>
      <th className="n">$ a day after</th><th className="n">To date</th></tr></thead>
    <tbody>{rs.map(r => { const d = r.k.detention!; const line = d.days > d.free ? `day ${d.days} out, ${d.charged} charged` : `day ${d.days} of ${d.free}`;
      return <tr key={r.id}><ContainerCell r={r} line={`detention ${line}`} /><BlCell r={r} />
        <td className="pb-hm">{fmtDate(String(d.info.inputs.gateOut))}</td><td className="pb-hm">{line}</td>
        <td className="n">{fmtDate(d.lfd)}<Ix title="Detention LFD" info={d.info} /></td>
        <td className="n"><Burn r={r} what={d.daysToLfd! < 0 ? 'now' : 'once the empty is late'} /></td><td className="n"><ToDate r={r} /></td></tr>; })}</tbody></table>;
  const backTable = (rs: Row[]) => <table className="pb-t">
    <thead><tr><th>Container</th><th className="pb-hm">BL</th><th className="n pb-hm">Carrier days charged</th><th className="n pb-hm">Detention days charged</th><th className="n">Returned</th><th className="n">D&D paid</th></tr></thead>
    <tbody>{[...rs].sort((a, b) => (b.k.total || 0) - (a.k.total || 0) || (b.returned! < a.returned! ? -1 : 1)).map(r => <tr key={r.id}>
      <ContainerCell r={r} line={r.k.total ? 'charged' : 'no charge'} /><BlCell r={r} />
      <td className="n pb-hm">{r.k.carrier!.charged}<Ix title="Carrier demurrage" info={r.k.carrier!.info} /></td>
      <td className="n pb-hm">{r.k.detention?.charged ?? 'none'}<Ix title="Detention" info={r.k.detention?.info} /></td>
      <td className="n">{fmtDate(r.returned)}</td><td className={`n ${r.k.total ? 'tx-bad' : ''}`}><ToDate r={r} /></td></tr>)}</tbody></table>;

  return <div className="pb">
    <PageHeader eyebrow={`Free time · data to ${fmtDate(v.asOf)}`} title={head}
      sub={<>{also.length ? <>{also.join(' ')}<br /></> : null}
        <span className="pb-src">Three clocks run on every container: terminal and carrier from discharge, detention from gate-out. Port Houston gives {T.freeDays} free days ({T.examFreeDays} after a CBP exam), then {usd(T.ratePerDay, 2)} a day for a 20ft, plus a {usd(T.dwellFeePerDay, 2)} dwell fee from day {T.dwellFeeFromDay} after that.
          The carrier gives {carrierFree}, then {dem.rates.map(x => usd(x)).join(', ')} a day. Detention starts at gate-out: {det.freeDays} free days for the empty, then {usd(det.rates[0])} a day and up for a dry box. (Port Houston tariff, Sep 2026; Maersk 2026 tariff)</span></>} />
    {order.map(([port, g]) => {
      const n = atN(g);
      const burn = sumOf(g.past, r => r.k.burnPerDay);
      return <Card key={port} id={port} title={city(port)} sub={`${n} at the port · ${g.out.length} out with the empty · ${g.back.length} returned in ${C.windowDays} days`}>
        {g.held.length ? <Group open tone="bad" title="On a customs hold" count={g.held.length} sub="Cannot be pulled until CBP releases them: no dray to book" right={<span className="tx-bad">{usd(sumOf(g.held, r => r.k.burnPerDay))}/day after LFD</span>}>
          {[...new Set(g.held.map(r => holdRow(r.id)).filter(Boolean))].map(t => <p key={t!.subject} className="why"><Link href={`/customs#${t!.hold}`} prefetch={false}>{t!.title}</Link>. {t!.heldNote}. Release under bond is possible while the paperwork is fixed (19 CFR 12.123(b)).</p>)}
          {portTable(g.held)}</Group> : null}
        {g.past.length ? <Group open tone="bad" title="Past the carrier LFD" count={g.past.length} sub="Charged every day until gate-out" right={<span className="tx-bad">{usd(burn)}/day</span>}>{portTable(g.past)}</Group> : null}
        {g.soon.length ? <Group open tone="warn" title="Carrier LFD within a day, no dray before it" count={g.soon.length} sub="Book a hazmat dray appointment on or before the LFD"
          right={<>{usd(sumOf(g.soon, r => r.k.burnPerDay))}/day after</>}>{portTable(g.soon)}</Group> : null}
        {g.free.length ? <Group open tone="good" title="Inside free time" count={g.free.length} sub="More than a day left, or a dray booked before the LFD">{portTable(g.free)}</Group> : null}
        {g.out.length ? <Group open={g.out.length <= 6} tone="muted" title="Out, empty not back" count={g.out.length} sub="The detention clock runs until the empty is returned">{outTable(g.out)}</Group> : null}
        {g.back.length ? <Group tone="muted" title={`Returned in the last ${C.windowDays} days`} count={g.back.length} sub={`${g.back.filter(r => r.k.total).length} paid demurrage or detention`}
          right={usd(sumOf(g.back, r => r.k.total))}>{backTable(g.back)}</Group> : null}
        {!n && !g.out.length && !g.back.length ? <p className="muted">Nothing at this port in {C.windowDays} days.</p> : null}
      </Card>;
    })}
  </div>;
}
