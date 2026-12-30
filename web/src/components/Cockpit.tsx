// Shared bits for the Lanes, Shipments, Today and Readiness pages (pages-A).
// The (i) popover reads the engine's own info {f, inputs, calc}; nothing here does arithmetic on engine numbers.
import type { ReactNode } from 'react';
import { Explain } from '@/components/ui';
import type { TodayRow } from '@/lib/engine';
import { usd, type View, type Tone as MapTone } from '@/lib/selectors';
import type { Tone as UiTone } from '@/components/ui';
/** map/engine tone to a Chip tone */
export const ct = (t: MapTone): UiTone => (t === 'muted' ? 'none' : t);

export type Info = { f: string; inputs: Record<string, unknown>; calc: string };

const show = (x: unknown): string => (x == null ? 'none' : Array.isArray(x) ? x.map(show).join(', ') : typeof x === 'object' ? JSON.stringify(x) : String(x));
/** (i) from an engine info object */
export function I({ title, info, children }: { title: string; info: Info | null | undefined; children?: ReactNode }) {
  if (!info) return null;
  return <Explain title={title} formula={info.f} inputs={Object.entries(info.inputs || {}).map(([k, v]) => [k, show(v)] as [ReactNode, ReactNode])} math={info.calc}>{children}</Explain>;
}

// ---------------------------------------------------------------- names
/** Short place name: origin ports by their port name (Nhava Sheva), US ports by city (Houston), nodes by name (Ship Channel plants) */
export function placeName(v: View, id: string) {
  const p = v.sites[id]; if (!p) return id;
  if (p.kind === 'us_port' || p.kind === '3pl') return p.city;
  return p.name.split(' (')[0];
}
/** 'Jebel Ali → Houston' when the node is the port city, else 'Nhava Sheva → Houston → Chicago' */
export function laneShort(v: View, id: string) {
  const l = v.db.lanes.find(x => x.id === id); if (!l) return id;
  const o = placeName(v, l.origin), p = placeName(v, l.port), n = v.db.nodes.find(x => x.id === l.node)?.name ?? l.node;
  return n === p ? `${o} → ${p}` : `${o} → ${p} → ${n}`;
}

/** US port by its port name ('Port Houston'), for inland legs */
export const portName = (v: View, id: string) => (v.sites[id]?.name ?? id).split(' (')[0];
/** 'Port Houston to Ship Channel plants': an inland leg named by its end point */
export const legName = (v: View, port: string, node: string) => `${portName(v, port)} to ${placeName(v, node)}`;
/** 'plants in Pasadena, Channelview, Baytown, Deer Park' */
export function plantTowns(v: View, node: string) {
  const n = v.db.nodes.find(x => x.id === node); if (!n) return '';
  const towns = [...new Set(n.sites.map(s => v.db.sites.find(x => x.id === s)?.city ?? s))];
  return `${towns.length > 1 ? 'plants' : 'plant'} in ${towns.join(', ')}`;
}

// ---------------------------------------------------------------- escalation and SLA, one wording everywhere
export const ESC_WHO: Record<string, string> = { L1: 'the shift desk owns it', L2: 'escalated to the ops lead', L3: 'escalated to the business head' };
/** 'L3: escalated to the business head' */
export const escText = (e: string | null | undefined) => (e ? `${e}: ${ESC_WHO[e] ?? e}` : '');
/** one line that explains L1 to L3 the first time they appear on a page */
export const ESC_KEY = 'L1: the shift desk owns it. L2: escalated to the ops lead. L3: escalated to the business head.';
/** hours as '51h', or days past 99 hours ('68d') */
export const hShort = (h: number | null | undefined) => (h == null ? '—' : Math.abs(h) < 100 ? `${Math.round(h)}h` : `${Math.round(h / 24)}d`);
/** The one SLA clock (the Today row's): 'open 51h, SLA 24h, 27h over' or 'open 5h, SLA 24h, 19h left' */
export function slaText(r: { ageHours: number | null; slaHours: number; overSlaHours: number | null }) {
  if (r.ageHours == null || r.overSlaHours == null) return null;
  return `open ${hShort(r.ageHours)}, SLA ${hShort(r.slaHours)}, ${r.overSlaHours > 0 ? `${hShort(r.overSlaHours)} over` : `${hShort(-r.overSlaHours)} left`}`;
}

// ---------------------------------------------------------------- Today rows
/** 'free day 3 of 4', or past it: 'day 4, 2 past free time' */
export const freeDayText = (k: { carrierFreeDay: number; carrierFreeDays: number }) => (k.carrierFreeDay > k.carrierFreeDays ? `day ${k.carrierFreeDay}, ${k.carrierFreeDay - k.carrierFreeDays} past free time` : `free day ${k.carrierFreeDay} of ${k.carrierFreeDays}`);
export const TIER: Record<number, string> = { 1: 'Hold', 2: 'Late order', 3: 'Cost clock', 4: 'Paperwork' };
/** '1 hold · 5 late orders · 7 cost clocks · 7 paperwork' */
export const tierWords = (counts: [number, number][]) => counts.map(([t, n]) => `${n} ${t === 4 ? 'paperwork' : TIER[t].toLowerCase() + (n === 1 ? '' : 's')}`).join(' · ');

// ---------------------------------------------------------------- customs holds, one wording everywhere
/** The fact that matters on a hold, first. TSCA: the 48h limit (past tense once it has passed). Full = with the action (Customs only). */
export function holdLead(v: View, h: { type: string; ageHours: number | null; bl: string }, full = false) {
  if (h.type !== 'tsca') return null;
  const L = v.C.holds.tscaLimitHours, age = h.ageHours ?? 0, left = Math.round(L - age);
  const fact = left < 0 ? `${L}h limit passed ${-left}h ago. CBP can now send the cargo to EPA (the Administrator) under 19 CFR 12.122(d).`
    : left === 0 ? `${L}h limit reached. CBP can now send the cargo to EPA (the Administrator) under 19 CFR 12.122(d).`
    : `${left}h left on the ${L}h limit. After it, CBP can send the cargo to EPA (the Administrator) under 19 CFR 12.122(d).`;
  return full ? `${fact} Broker refiles the TSCA cert today and asks for release under bond.` : fact;
}
/** short line for pages other than Customs: the 48h fact, no action paragraph */
export function holdShort(v: View, h: { type: string; ageHours: number | null; bl: string }) {
  if (h.type !== 'tsca') return null;
  const L = v.C.holds.tscaLimitHours, left = Math.round(L - (h.ageHours ?? 0));
  return left <= 0 ? `${L}h limit passed${left < 0 ? ` ${-left}h ago` : ''}; CBP can now send the cargo to EPA.` : `${left}h left on the ${L}h limit before CBP can send the cargo to EPA.`;
}
/** 'HOU→MID': a lane as its US port and demand node chip codes, never its id */
export function laneCode(v: View, id: string | null | undefined) {
  const l = id ? v.db.lanes.find(x => x.id === id) : null; if (!l) return '';
  return `${v.sites[l.port]?.short ?? l.port}→${v.sites[l.node]?.short ?? l.node}`;
}
/** what a folded row was, in words: 'Also: Carrier free time ends tomorrow, no dray booked'; a pattern lists the orders it folded in */
export function alsoText(v: View, r: Pick<TodayRow, 'members' | 'folded' | 'subject'>) {
  if (r.members?.length) {
    const ids = r.members.map(m => m.split(':')[1]);
    return `Includes ${ids.map(id => { const o = v.orders[id]; return o && o.slack < 0 ? `${id} (${-o.slack} days short)` : id; }).join(' and ')}, each counted once`;
  }
  const own = (r.folded || []).filter(f => f.subject === r.subject).map(f => f.title.replace(/: (BL|TL-|INV-)\S*.*$/, '').replace(/:\s*$/, ''));
  return own.length ? `Also: ${[...new Set(own)].join('; ')}` : null;
}
const KIND_WORD: Record<string, string> = { exposure: 'exposure', at_risk: 'at risk', lost: 'lost' };
/** "$1,200/day lost", "$54,675 at risk", "$5,000 exposure", or null when the row carries no money */
export function stakeText(r: Pick<TodayRow, 'stake' | 'stakeKind' | 'perDay'>) {
  if (r.stakeKind === 'none') return null;
  const perDay = r.perDay != null && r.perDay === r.stake;
  return `${usd(r.stake)}${perDay ? '/day' : ''} ${KIND_WORD[r.stakeKind]}`;
}
/** Detail page for a Today row's subject: a BL or an order */
export function shipHref(r: Pick<TodayRow, 'subject'>) {
  const [k, ...rest] = r.subject.split(':');
  return k === 'bl' || k === 'order' ? `/shipments/${rest.join(':')}` : null;
}

// ---------------------------------------------------------------- board steps and order legs
export const STEP_LABEL: Record<string, string> = {
  booked: 'Booked', cargo_ready: 'Cargo ready', gate_in: 'Gate-in', sailed: 'At sea', discharged: 'Discharged', released: 'Released',
  gate_out: 'Gate-out', at_3pl: 'At 3PL', devanned: 'Devanned', empty_returned: 'Empty back', delivered: 'Delivered', pod: 'POD in',
};
export const STEPS = Object.keys(STEP_LABEL);
export const LEG_LABEL: Record<string, string> = {
  origin: 'Cargo ready at origin', export: 'Export and sailing', ocean: 'Ocean', customs: 'Customs release', dray: 'Dray to 3PL', devan: 'Devan at 3PL',
  pickup: 'Truck pickup', linehaul: 'Linehaul', dock: 'Customer dock',
};
export const DOC_LABEL: Record<string, string> = { isf: 'ISF 10+2', ci_pl: 'Commercial invoice and packing list', coa: 'Certificate of analysis', sds: 'Safety data sheet', dg_decl: 'DG declaration (UN, class, PG)', tsca_cert: 'TSCA certification', hts: 'HTS code' };
export const HOLD_LABEL: Record<string, string> = { xray: 'X-ray exam', intensive: 'Intensive exam', tsca: 'TSCA', docs: 'Documents' };
