// The store takes whatever tables the seed has: compact {cols, rows} become row objects, dates rebase, state tables persist.
import { describe, it, expect, beforeAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ms-store-'));
beforeAll(() => {
  fs.mkdirSync(path.join(dir, 'data', 'seed'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'data', 'seed', 'db.seed.json'), JSON.stringify({
    meta: { seed_as_of: '2026-12-20', mutable: ['launches'] },
    containers: { cols: ['id', 'eta', 'lfd'], rows: [['C1', '2026-12-18', '2026-12-22T17:00'], ['C2', '2026-12-19', null]] },
    lanes: [{ id: 'NSA-HOU', code: '2026-A' }],
    launches: [{ id: 'L1', entered: '2026-12-01' }],
  }));
  process.chdir(dir);
});

describe('store', () => {
  it('normalises and rebases a generic seed', async () => {
    const { getDb, mutate, resetDemo } = await import('../src/lib/store');
    const db = await getDb();
    expect(db.containers).toEqual([{ id: 'C1', eta: '2026-12-18', lfd: '2026-12-22T17:00' }, { id: 'C2', eta: '2026-12-19', lfd: null }]);
    expect(db.launches[0].id).toBe('L1');
    await mutate(s => { (s.issues as unknown[]).push({ id: 'I1' }); });
    expect((await getDb()).issues).toHaveLength(1);
    await resetDemo('2026-12-30');   // data should end on the 29th: +9 days
    const r = await getDb();
    expect(r.meta.seed_as_of).toBe('2026-12-29');
    expect(r.containers[0].lfd).toBe('2026-12-31T17:00');
    expect(r.lanes[0].code).toBe('2026-A');
    expect(r.launches[0].entered).toBe('2026-12-10');
    expect(r.issues).toHaveLength(0);
  });
});
