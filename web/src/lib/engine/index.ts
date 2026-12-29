// run(db, config, now): every number the cockpit shows, in the shape of reference/acceptance.json. Pure: no I/O, no clock.
import type { Config } from '../config';
import { makeCtx } from './core';
import { type Audit, audit } from './audit';
import { type Flag, flags } from './flags';
import { type LaneHealth, laneHealth } from './health';
import { type Place, type Rollup, mapRollups } from './map';
import { type LastMile, type LegAlert, type OrderView, type TenderLane, lastmileLane, legAlerts, orderView, tenderLane } from './orders';
import { type Board, type Clocks, type Gate, type HoldView, type Isf, board, clocks, gate, holdView, isf } from './port';
import { type Rca, rca } from './rca';
import { type Readiness, readiness } from './readiness';
import { type Today, today } from './today';
import type { EngineDb } from './types';

export type Engine = {
  asOf: string; now: string;
  lanes: Record<string, { health: LaneHealth; tenders: TenderLane; lastMile: LastMile }>;
  containers: Record<string, { clocks: Clocks; board: Board }>;
  bills: Record<string, { gate: Gate; isf: Isf }>;
  orders: Record<string, OrderView>;
  holds: HoldView[];
  invoices: Record<string, Audit>;
  /** invoice ids for the Freight audit review list and the dispute queue */
  review: string[]; dispute: string[];
  /** leg id -> tender / pickup alerts (M6) */
  legAlerts: Record<string, LegAlert[]>;
  flags: Flag[];
  rca: Rca;
  today: Today;
  readiness: Readiness;
  /** map endpoints and rollups */
  sites: Record<string, Place>; oceanLanes: Record<string, Rollup>; inlandLegs: Record<string, Rollup>;
};

export function run(db: EngineDb, C: Config, now: string): Engine {
  const x = makeCtx(db, C, now);
  const lanes: Engine['lanes'] = {};
  for (const l of db.lanes) lanes[l.id] = { health: laneHealth(x, l.id), tenders: tenderLane(x, l.id), lastMile: lastmileLane(x, l.id) };
  const containers: Engine['containers'] = {};
  for (const c of db.containers) containers[c.id] = { clocks: clocks(x, c), board: board(x, c) };
  const bills: Engine['bills'] = {};
  for (const b of db.bills) bills[b.id] = { gate: gate(x, b.id), isf: isf(x, b.id) };
  const orders: Engine['orders'] = {};
  for (const o of db.orders) orders[o.id] = orderView(x, o.id);
  const invoices: Engine['invoices'] = {};
  for (const v of db.invoices) invoices[v.id] = audit(x, v);
  const alerts: Engine['legAlerts'] = {};
  for (const l of db.truck_legs) { const a = legAlerts(x, l); if (a.length) alerts[l.id] = a; }
  const ids = Object.keys(invoices).sort();
  const T = today(x);
  const m = mapRollups(x, T);
  return { asOf: db.meta.seed_as_of, now, lanes, containers, bills, orders, holds: x.holds.map(h => holdView(x, h)), invoices,
    review: ids.filter(k => invoices[k].review), dispute: ids.filter(k => invoices[k].dispute), legAlerts: alerts, flags: flags(x), rca: rca(x), today: T,
    readiness: readiness(x), sites: m.sites, oceanLanes: m.oceanLanes, inlandLegs: m.inlandLegs };
}

export type { Audit, Board, Clocks, Flag, Gate, HoldView, Isf, LaneHealth, LastMile, LegAlert, OrderView, Place, Rca, Readiness, Rollup, TenderLane, Today };
export type { TodayRow, BlClocks, RowKind } from './today';
export type { Health, HealthPart, HealthKey } from './health';
export type { ReadinessWin, WindowLane, LaunchGate } from './readiness';
export type { Point } from './map';
export * from './types';
