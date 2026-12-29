// The store. Big operating tables (shipments, containers, invoices...) come from the seed file, read once per process.
// The small mutable state (issues, flags, outbox, activity, settings, meta, plus any table the seed names in
// meta.mutable) is one JSON blob. Local: data/db.json. On Netlify: a Netlify Blobs store (no keys needed inside Netlify).
// Only API routes call mutate(); pages only read.
// The table list is generic: whatever tables the seed has. A table is an array of row objects, or the compact
// form { cols: string[], rows: unknown[][] }, which normalizeDb turns into row objects.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { addDays, daysBetween } from './util';
import { seedIssues } from './ingest';

export type Row = Record<string, any>;   // eslint-disable-line @typescript-eslint/no-explicit-any
export type Meta = { seed_as_of: string; isDemo?: boolean; rebasedBy?: number; mutable?: string[]; [k: string]: unknown };
export type Db = { meta: Meta; [table: string]: any };   // eslint-disable-line @typescript-eslint/no-explicit-any
export type State = { version: number; offset: number; seedId: string; meta: Meta; [table: string]: unknown };

const ROOT = process.cwd();
const SEED = path.join(ROOT, 'data', 'seed', 'db.seed.json');
const LOCAL = path.join(ROOT, 'data', 'db.json');
// state tables every build has; a seed can add more with meta.mutable: ['launches', ...]
const BASE_MUTABLE = ['issues', 'flags', 'outbox', 'activity', 'settings'];

const g = globalThis as unknown as { __msBig?: { key: string; db: Db; seedId: string }; __msState?: { at: number; s: State }; __msChain?: Promise<unknown> };

const useBlobs = () => !!(process.env.NETLIFY || process.env.NETLIFY_BLOBS_CONTEXT || process.env.DEPLOY_ID);
const T0 = Date.now(), log = (m: string) => console.log(`[store +${Date.now() - T0}ms] ${m}`);
// a Blobs call that hangs must not hang the page: give up after a few seconds and serve the in-memory state
function within<T>(p: Promise<T>, ms: number, what: string): Promise<T | null> {
  let t: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([p, new Promise<null>(res => { t = setTimeout(() => { log(`${what} timed out after ${ms}ms`); res(null); }, ms); })])
    .catch(e => { log(`${what} failed: ${(e as Error).message}`); return null; })
    .finally(() => clearTimeout(t));
}
// eventual reads: on the sister project the first strong read on a cold function took 5 to 10 s on Netlify, while writes took ~70 ms.
// A demo can live with another instance seeing a change up to a minute late; this instance keeps its own write in memory.
async function blobStore() { const { getStore } = await import('@netlify/blobs'); return getStore({ name: 'mstack-us-ops' }); }

// ---- seed: read, normalise, rebase
const yesterday = () => addDays(new Date().toISOString().slice(0, 10), -1);
function readSeed(): { raw: Db; seedId: string } {
  if (!fs.existsSync(SEED)) { log('no seed at ' + SEED + ': serving an empty demo'); return { raw: { meta: { seed_as_of: yesterday(), isDemo: true } }, seedId: 'none' }; }
  const text = fs.readFileSync(SEED, 'utf8');
  return { raw: JSON.parse(text) as Db, seedId: crypto.createHash('sha1').update(text).digest('hex').slice(0, 12) };
}
const isCompact = (v: unknown): v is { cols: string[]; rows: unknown[][] } => !!v && typeof v === 'object' && Array.isArray((v as { cols?: unknown }).cols) && Array.isArray((v as { rows?: unknown }).rows);
// every table becomes an array of row objects; meta gets its defaults
export function normalizeDb(raw: Db): Db {
  const db: Db = { ...raw, meta: { isDemo: true, ...raw.meta, seed_as_of: String(raw.meta?.seed_as_of ?? raw.meta?.as_of ?? raw.meta?.asOf ?? yesterday()) } };
  for (const [k, v] of Object.entries(db)) {
    if (k === 'meta' || !isCompact(v)) continue;
    db[k] = v.rows.map(r => { const o: Row = {}; v.cols.forEach((c, i) => { o[c] = r[i]; }); return o; });
  }
  return db;
}
// rebasing: every ISO date or date-time string anywhere in the data moves by n whole days
const DATE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;
function shiftDates<T>(v: T, n: number, memo = new Map<string, string>()): T {
  if (!n) return v;
  if (typeof v === 'string') { if (!DATE.test(v)) return v; let s = memo.get(v); if (!s) memo.set(v, (s = addDays(v, n))); return s as T; }
  if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) v[i] = shiftDates(v[i], n, memo); return v; }
  if (v && typeof v === 'object') { for (const k of Object.keys(v)) (v as Record<string, unknown>)[k] = shiftDates((v as Record<string, unknown>)[k], n, memo); return v; }
  return v;
}
const mutableKeys = (db: Db) => Array.from(new Set([...BASE_MUTABLE, ...(db.meta.mutable || [])]));

// ---- big tables, read once per process (and again when the seed file changes) and shifted by the demo offset
function loadBig(offset: number) {
  const st = fs.existsSync(SEED) ? fs.statSync(SEED) : null, key = `${offset}:${st?.mtimeMs ?? 0}:${st?.size ?? 0}`;
  if (g.__msBig?.key === key) return g.__msBig;
  log('reading seed ' + SEED);
  const { raw, seedId } = readSeed();
  const db = normalizeDb(shiftDates(raw, offset));
  log('seed parsed: ' + Object.keys(db).filter(k => k !== 'meta').map(k => `${k} ${Array.isArray(db[k]) ? db[k].length : typeof db[k]}`).join(', '));
  g.__msBig = { key, db, seedId };
  return g.__msBig;
}

function freshState(offset: number): State {
  const { db: big, seedId } = loadBig(offset);
  const s: State = { version: 1, offset, seedId, meta: { ...big.meta, rebasedBy: offset } };
  for (const k of mutableKeys(big)) s[k] = big[k] !== undefined ? structuredClone(big[k]) : k === 'settings' ? {} : [];
  if (!(s.activity as unknown[]).length) s.activity = [{ at: big.meta.seed_as_of + 'T06:00', kind: 'reset', text: 'Demo data loaded' }];
  // issues come from the seed's emails (keyword rules); whether each is still open is read from the data
  if (!(s.issues as unknown[]).length) { try { s.issues = seedIssues({ ...big, ...s } as Db); } catch (e) { log('seed issues skipped: ' + (e as Error).message); } }
  return s;
}

async function readState(): Promise<State> {
  if (g.__msState && Date.now() - g.__msState.at < (useBlobs() ? 3000 : 600_000) && g.__msState.s.seedId === loadBig(g.__msState.s.offset).seedId) return g.__msState.s;
  let s: State | null = null;
  if (useBlobs()) { s = (await within(blobStore().then(st => st.get('state', { type: 'json' })), 3000, 'blob read')) as State | null; log('state read from blobs: ' + (s ? 'found' : 'none')); }
  else if (fs.existsSync(LOCAL)) { try { s = JSON.parse(fs.readFileSync(LOCAL, 'utf8')); } catch { s = null; } }
  // a new seed (new deploy, or the generator ran again) starts a fresh demo
  if (s && s.seedId !== loadBig(s.offset).seedId) { log(`seed changed (${s.seedId} -> ${loadBig(s.offset).seedId}): fresh state`); s = null; }
  if (!s) { const keep = g.__msState?.s; s = keep && keep.seedId === loadBig(keep.offset).seedId ? keep : freshState(0); log('fresh state built'); await writeState(s); }
  // same version as the copy in memory: keep that object, so anything computed for it (engine, views) is reused
  if (g.__msState && s.version === g.__msState.s.version && s.offset === g.__msState.s.offset && s.seedId === g.__msState.s.seedId) s = g.__msState.s;
  g.__msState = { at: Date.now(), s };
  return s;
}
async function writeState(s: State) {
  if (useBlobs()) { await within(blobStore().then(st => st.setJSON('state', s)), 5000, 'blob write'); log('state written'); }
  else { fs.mkdirSync(path.dirname(LOCAL), { recursive: true }); fs.writeFileSync(LOCAL + '.tmp', JSON.stringify(s)); renameRetry(LOCAL + '.tmp', LOCAL); }
  g.__msState = { at: Date.now(), s };
}
function renameRetry(a: string, b: string) { for (let i = 0; ; i++) { try { fs.renameSync(a, b); return; } catch (e) { if (i > 5) throw e; } } }

const join = (s: State) => { const { db: big } = loadBig(s.offset); const { version, offset, seedId, ...tables } = s; void version; void offset; void seedId; return normalizeDb({ ...big, ...tables } as Db); };
const dbCache = new WeakMap<State, Db>();
export async function getDb(): Promise<Db> {
  const s = await readState();
  let db = dbCache.get(s);
  if (!db) { db = join(s); dbCache.set(s, db); }
  return db;
}

// serialised writes; fn changes the state copy in place (db is the joined view, for lookups)
export async function mutate(fn: (s: State, db: Db) => void | Promise<void>) {
  const run = async () => {
    g.__msState = undefined;
    const s = structuredClone(await readState());
    await fn(s, join(s));
    s.version++;
    await writeState(s);
    return s;
  };
  const p = (g.__msChain || Promise.resolve()).then(run, run);
  g.__msChain = p.catch(() => undefined);
  return p;
}

// Reset demo: shift every date so the last day of data is yesterday (whole days), rebuild state
export async function resetDemo(today: string) {
  const { raw } = readSeed();
  const asOf = normalizeDb(raw).meta.seed_as_of;
  const offset = Math.max(0, daysBetween(asOf, addDays(today, -1)));
  const s = freshState(offset);
  await writeState(s);
  return s;
}
