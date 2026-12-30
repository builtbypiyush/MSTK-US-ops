// Thresholds and tariffs. Defaults are a copy of reference/config.json (the Python reference reads the same values);
// Settings stores only the overrides, in db.settings.config, as dotted paths ({ 'carrierDem.dry.freeDays': 7 }).
import defaults from './config.defaults.json';

export type Tariff = { freeDays: number; bands: number[]; rates: number[] };
export type LaneStd = { ocean: number; oceanSd: number; drayTransit: number; linehaul: number; ltl: number };
export type HoldType = 'xray' | 'intensive' | 'tsca' | 'docs';
export type Fault = 'vendor' | 'external' | 'mstack';
export type ReadinessWindow = { id: string; name: string; start: string; end: string | null; scope: 'trucks' | 'origin' | 'port'; origins?: string[]; ports?: string[]; holiday?: string; note: string };
export type Config = {
  version: number; windowDays: number; minDeliveries: number;
  lifecycle: { originDays: number; exportDays: number; customsDays: number; drayDays: number; devanDays: number; pickupDays: number; dockDays: number;
    gateOffsetDays: number; isfRuleHours: number; isfBufferHours: number; podHours: number; apptConfirmHours: number; apptUrgentHours: number;
    stepLimits: Record<string, number | 'ocean' | 'drayTransit' | 'linehaul'> };
  laneStd: Record<string, LaneStd>;
  ocean: { atSeaLateShare: number; lateMeanDays: number; carrierEtaFloor: boolean; wrongStandardDays: number };
  slack: { amberDays: number };
  stockLeadDays: Record<'FTL' | 'LTL' | 'bulk', number>;
  holds: { delayDays: Record<HoldType, number>; l2Hours: number; l3Hours: number; tscaLimitHours: number };
  terminal: { freeDays: number; examFreeDays: number; ratePerDay: number; dwellFeeFromDay: number; dwellFeePerDay: number };
  carrierDem: { dry: Tariff; tank: Tariff };
  detention: { dry: Tariff; tank: Tariff };
  /** free days per carrier: { V01: { dem: { dry: 7 }, det: { tank: 5 } } } */
  carrierOverrides: Record<string, { dem?: { dry?: number; tank?: number }; det?: { dry?: number; tank?: number } }>;
  isfPenalty: number;
  tender: { good: number; bad: number; noResponseHours: number; maxRejections: number; bulkLeadDays: number; ftlLeadDays: number; ltlLeadDays: number; pickupLateHours: number };
  spot: Record<string, number>;
  dock: { freeHours: number; ratePerHour: number };
  claimsGood: number;
  audit: { varianceFlag: number; rateCard: Record<string, number> };
  health: Record<'otd' | 'dd' | 'docs' | 'tender' | 'variance', { w: number; good: number; bad: number }>;
  bands: { green: number; amber: number };
  gate: { amberMinPassing: number };
  escalation: { l3SlackDays: number };
  patterns: { days: number; min: number; openDays: number };
  /** escalateAt: tier 3 and 4 rows go L1 past SLA, L2 past L2 x SLA, L3 past L3 x SLA */
  today: { top: number; keptSlots: number; escalateAt: { L1: number; L2: number; L3: number }; slaHours: Record<string, number> };
  fault: Record<string, Fault>;
  readiness: { lookaheadDays: number; windows: ReadinessWindow[] };
  launchGate: string[];
  /** tag and source per dotted key: ['FACT' | 'INFERENCE' | 'HYPOTHESIS' | 'ASSUMPTION', source] */
  _meta: Record<string, [string, string]>;
};

export const DEFAULT_CONFIG = defaults as unknown as Config;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

/** Read a dotted path from the defaults (undefined when it does not exist). */
export function getPath(o: unknown, path: string): unknown {
  let cur: unknown = o;
  for (const k of path.split('.')) { if (!isObj(cur) && !Array.isArray(cur)) return undefined; cur = (cur as Obj)[k]; }
  return cur;
}
function setPath(o: Obj, path: string, v: unknown) {
  const ks = path.split('.'); let cur: Obj = o;
  for (const k of ks.slice(0, -1)) { if (!isObj(cur[k]) && !Array.isArray(cur[k])) cur[k] = {}; cur = cur[k] as Obj; }
  cur[ks[ks.length - 1]] = v;
}
/** Nested override objects become dotted paths: { carrierDem: { dry: { freeDays: 7 } } } -> { 'carrierDem.dry.freeDays': 7 } */
export function flatten(o: Obj, pre = ''): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) { const p = pre ? `${pre}.${k}` : k; if (isObj(v)) Object.assign(out, flatten(v, p)); else out[p] = v; }
  return out;
}
/** A path Settings may change: an existing number or boolean in the defaults, or a carrier free-day override. */
export function settablePath(path: string): boolean {
  if (/^carrierOverrides\.[A-Za-z0-9_-]+\.(dem|det)\.(dry|tank)$/.test(path)) return true;
  if (path.startsWith('_meta')) return false;
  const d = getPath(defaults, path);
  return typeof d === 'number' || typeof d === 'boolean';
}

/** Defaults with the operator's overrides applied. Pure: the same settings give the same config. */
export function configFrom(settings: Record<string, unknown> | undefined): Config {
  const over = settings && isObj(settings.config) ? flatten(settings.config) : {};
  const c = structuredClone(defaults) as unknown as Obj;
  for (const [k, v] of Object.entries(over)) if (settablePath(k)) setPath(c, k, v);
  return c as unknown as Config;
}
