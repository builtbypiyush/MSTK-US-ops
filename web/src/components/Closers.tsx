// pages-C shared pieces: Patterns, Issues, Outbox, Settings, How it works. Server-side only (no 'use client').
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Explain } from '@/components/ui';
import { makeCtx, ms, od } from '@/lib/engine/core';
import { CAUSE_TEXT, events, type Event } from '@/lib/engine/flags';
import type { Info as EngineInfo } from '@/lib/engine';
import { fmtDate, site, type View } from '@/lib/selectors';

// (i) from an engine info object: formula, inputs, arithmetic. Nothing recomputed here.
const val = (x: unknown): string => (x == null ? 'none' : Array.isArray(x) ? x.map(val).join(' to ') : typeof x === 'object' ? JSON.stringify(x) : String(x));
export function Info({ title, info }: { title: string; info: EngineInfo }) {
  return <Explain title={title} formula={info.f} inputs={Object.entries(info.inputs || {}).map(([k, v]) => [k, val(v)] as [ReactNode, ReactNode])} math={info.calc} />;
}

/** 'Houston to Midland' (US port city to demand node), the way flag titles name a lane */
export function seg(v: View, laneId: string | null) {
  const L = laneId ? v.db.lanes.find(l => l.id === laneId) : null; if (!L) return laneId || '';
  const a = site(v, L.port)?.city ?? L.port, b = v.db.nodes.find(n => n.id === L.node)?.name ?? L.node;
  return a === b ? `${a} local` : `${a} to ${b}`;
}

/** Link any shipment id the engine hands out: order, BL or container. BLs and containers open the shipment page. */
export function ShipLink({ v, id }: { v: View; id: string }) {
  if (v.orders[id]) return <Link href={`/shipments?order=${encodeURIComponent(id)}`} prefetch={false} className="num pc-nw">{id}</Link>;
  if (v.bills[id] || v.containers[id]) return <Link href={`/shipments/${encodeURIComponent(id)}`} prefetch={false} className="num pc-nw">{id}</Link>;
  return <span className="num">{id}</span>;
}
export function RefLinks({ v, refs }: { v: View; refs: { bl?: string; container?: string; order?: string; leg?: string; invoice?: string } }) {
  const out: ReactNode[] = [];
  if (refs.order) out.push(<span key="o">Order <ShipLink v={v} id={refs.order} /></span>);
  if (refs.bl) out.push(<span key="b">BL <ShipLink v={v} id={refs.bl} /></span>);
  if (refs.container) out.push(<span key="c">Container <ShipLink v={v} id={refs.container} /></span>);
  if (refs.leg) out.push(<span key="l">Leg <Link href={`/trucks#${refs.leg}`} prefetch={false} className="num">{refs.leg}</Link></span>);
  if (refs.invoice) out.push(<span key="i">Invoice <Link href={`/freight-audit#${refs.invoice}`} prefetch={false} className="num">{refs.invoice}</Link></span>);
  return out.length ? <span className="pc-refs">{out}</span> : null;
}

// ---------------------------------------------------------------- the pattern rule's evidence and near misses
// The engine exports the raw events and the flags that passed the rule. Two things the pages need are not in the engine
// output: the event lines behind a flag, and the clusters one or two events short of the rule ("Watching"). Both are
// read here from the engine's own events(), grouped by the same key the engine uses. (Better placed in the engine: see report.)
type Group = { key: string; rule: Event['rule']; cause: string; who: string | null; lane: string | null; es: Event[] };
function groups(v: View): Group[] {
  const g = new Map<string, Group>();
  for (const e of events(makeCtx(v.db, v.C, v.now))) {
    const key = e.rule === 'carrier_lane' ? `carrier_lane:${e.who ?? ''}:${e.lane}` : `cause:${e.who ?? ''}:${e.cause}`;
    let x = g.get(key); if (!x) g.set(key, (x = { key, rule: e.rule, cause: e.cause, who: e.who, lane: e.rule === 'carrier_lane' ? e.lane : null, es: [] }));
    x.es.push(e);
  }
  for (const x of g.values()) x.es.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.ref < b.ref ? -1 : 1));
  return [...g.values()];
}
const densest = (v: View, x: Group) => {
  const P = v.C.patterns; let best: { n: number; span: Event[] } | null = null;
  for (let i = 0; i < x.es.length; i++) {
    const t0 = ms(x.es[i].at), span = x.es.slice(i).filter(e => (ms(e.at) - t0) / 1000 < P.days * 86400);
    const n = x.rule === 'carrier_lane' ? span.length : new Set(span.map(e => e.ship)).size;
    if (!best || n > best.n) best = { n, span };
  }
  return best!;
};
/** The events behind one live flag (the flag's 7-day window). */
export function flagEvents(v: View, key: string): Event[] {
  const f = v.flags.find(x => x.key === key); if (!f) return [];
  const x = groups(v).find(g => g.key === key); if (!x) return [];
  return x.es.filter(e => e.at.slice(0, 10) >= f.start && e.at.slice(0, 10) <= f.end);
}
export type Watch = { key: string; rule: Event['rule']; cause: string; causes: string[]; who: string | null; lane: string | null; n: number; need: number; first: string; last: string; ships: string[] };
/** Clusters inside a 7-day window that have 2 or more events but have not reached the rule, last event inside the open period. */
export function watching(v: View): Watch[] {
  const P = v.C.patterns, live = new Set(v.flags.map(f => f.key)), today = od(v.now), out: Watch[] = [];
  for (const x of groups(v)) {
    if (live.has(x.key)) continue;
    const { n, span } = densest(v, x);
    if (n < 2 || n >= P.min) continue;
    const last = span[span.length - 1].at;
    if (od(last) < today - P.openDays) continue;
    out.push({ key: x.key, rule: x.rule, cause: x.cause, causes: [...new Set(span.map(e => e.cause))], who: x.who, lane: x.lane, n, need: P.min - n,
      first: span[0].at, last, ships: [...new Set(span.map(e => e.ship))] });
  }
  return out.sort((a, b) => (a.last < b.last ? 1 : -1));
}
export const causeText = (c: string) => CAUSE_TEXT[c] ?? c.replace(/_/g, ' ');
export const whoOf = (v: View, w: string | null) => (w ? v.db.vendors.find(x => x.id === w)?.name ?? v.db.customers.find(x => x.id === w)?.name ?? w : 'Unknown');
export const shortDate = (s: string) => `${fmtDate(s)}${s.length >= 16 ? ' ' + s.slice(11, 16) : ''}`;

/** Thresholds the Settings page shows (dotted paths or prefixes). How it works uses it to say which assumptions are editable there. */
export const ON_SETTINGS = ['terminal.freeDays', 'terminal.examFreeDays', 'carrierDem.dry.freeDays', 'carrierDem.tank.freeDays', 'detention.dry.freeDays', 'detention.tank.freeDays', 'carrierOverrides',
  'lifecycle.gateOffsetDays', 'gate.amberMinPassing', 'lifecycle.isfBufferHours', 'lifecycle.isfRuleHours', 'isfPenalty', 'holds.l2Hours', 'holds.l3Hours', 'slack.amberDays',
  'tender.good', 'tender.bad', 'tender.noResponseHours', 'tender.maxRejections', 'tender.bulkLeadDays', 'tender.pickupLateHours', 'health', 'bands', 'minDeliveries', 'patterns', 'today.top', 'today.keptSlots'];
export const onSettings = (k: string) => ON_SETTINGS.some(p => p === k || p.startsWith(k + '.') || k.startsWith(p + '.'));
