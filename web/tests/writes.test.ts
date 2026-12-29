// Write side without a server: email rules against the seed's labels, seeded issues, Outbox with no keys, Settings paths.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { classify, messageText, seedIssues } from '../src/lib/ingest';
import { ISSUE_OF_LABEL, TAXONOMY } from '../src/lib/taxonomy';
import { sendOutbox, digest, flagBrief } from '../src/lib/outbox';
import { configFrom, settablePath } from '../src/lib/config';
import { getEngine } from '../src/lib/selectors';
import type { Db } from '../src/lib/store';

const db = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../data/seed/db.seed.json'), 'utf8')) as Db;

describe('ingest', () => {
  it('keyword rules label every seed email as the generator did', () => {
    const wrong = (db.messages as { id: string; subject: string; body: string; label: string }[]).filter(m => classify(messageText(m)).label !== m.label)
      .map(m => `${m.id} ${m.label} -> ${classify(messageText(m)).label}: ${m.subject}`);
    expect(wrong).toEqual([]);
  });
  it('every label maps to an issue type or to nothing', () => {
    for (const m of db.messages as { label: string }[]) expect(m.label in ISSUE_OF_LABEL).toBe(true);
  });
  it('seeded issues: typed, owned, and open only while the data says so', () => {
    const is = seedIssues(db);
    expect(is.length).toBeGreaterThan(20);
    for (const i of is) { expect(i.type in TAXONOMY).toBe(true); expect(i.owner).toBe(TAXONOMY[i.type as keyof typeof TAXONOMY].owner); }
    const open = is.filter(i => i.status === 'open');
    const s1 = (db.meta as unknown as { stories: Record<string, { bl: string }> }).stories.s1.bl;
    expect(open.some(i => i.type === 'customs_hold' && i.refs.bl === s1)).toBe(true);           // story 1 hold still open
    expect(is.find(i => i.type === 'customs_hold' && i.refs.bl === s1)!.notes?.length).toBe(1);   // the broker's update folded in
    expect(open.length).toBeLessThan(is.length);
  });
});

describe('outbox and settings', () => {
  it('with no keys, every channel records not_configured', async () => {
    const s = { outbox: [] as unknown[], activity: [] as unknown[] };
    for (const channel of ['slack', 'telegram', 'email'] as const) {
      const r = await sendOutbox(s, '2026-12-28T12:00', { channel, to: 'ops@example.com', subject: 't', body: 'b' });
      expect(r.status).toBe('not_configured');
    }
    expect(s.outbox).toHaveLength(3);
  });
  it('digest and flag brief build from the engine', () => {
    const d = digest(db); expect(d.body).toContain('Top of the queue');
    const key = getEngine(db).flags[0].key; const b = flagBrief(db, key)!;
    expect(b.body).toContain('Ask:'); expect(b.to).toContain('Lonestar');
  });
  it('settings: dotted paths, carrier overrides, nothing else', () => {
    expect(settablePath('carrierDem.dry.freeDays')).toBe(true);
    expect(settablePath('carrierOverrides.V01.dem.dry')).toBe(true);
    expect(settablePath('laneStd.L07.ocean')).toBe(true);
    expect(settablePath('readiness.windows')).toBe(false);
    expect(settablePath('nope')).toBe(false);
    expect(configFrom({ config: { 'carrierOverrides.V01.dem.dry': 6, nope: 3 } }).carrierOverrides).toEqual({ V01: { dem: { dry: 6 } } });
  });
});
