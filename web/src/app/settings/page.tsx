import type { ReactNode } from 'react';
import Link from 'next/link';
import { getDb } from '@/lib/store';
import { getEngine } from '@/lib/selectors';
import { DEFAULT_CONFIG, flatten, getPath } from '@/lib/config';
import { Chip } from '@/components/ui';
import { Page, Section, Term, Help } from '@/components/Kit';
import { PostButton } from '@/components/Actions';
import { SettingsGroup, CarrierDays, type Field } from '@/components/ClosersForms';
import { termify } from '@/components/Closers';

export const dynamic = 'force-dynamic';

export default async function Settings() {
  const db = await getDb(); const v = getEngine(db), C = v.C, M = C._meta;
  const over = flatten(((v.db.settings as Record<string, unknown> | undefined)?.config as Record<string, unknown>) || {});
  const overridden = Object.keys(over);
  // the tag of a threshold: its own _meta entry, else its parent's; weights and bands are picked, so ASSUMPTION
  const tagOf = (p: string) => { if (/\.w$/.test(p)) return 'ASSUMPTION'; let k = p; while (k) { if (M[k]) return M[k][0]; k = k.includes('.') ? k.slice(0, k.lastIndexOf('.')) : ''; } return undefined; };
  const f = (path: string, label: ReactNode, step?: number): Field => ({ path, label, value: Number(getPath(C, path)), def: Number(getPath(DEFAULT_CONFIG, path)), tag: tagOf(path), step });
  const group = (fields: Field[]) => <SettingsGroup key={fields.map(x => x.path + '=' + x.value).join('|')} fields={fields} overridden={overridden} />;
  // per-group hint: how many numbers, how many changed
  const hint = (fields: Field[], extra?: string[]) => { const ch = [...fields.map(x => x.path), ...(extra ?? [])].filter(p => overridden.includes(p)).length;
    return `${fields.length} numbers${ch ? `, ${ch} changed` : ''}`; };
  const H = ['otd', 'dd', 'docs', 'tender', 'variance'] as const;
  const HN: Record<string, [string, string]> = { otd: ['On time vs promise', 'share'], dd: ['D&D per container', '$'], docs: ['Docs ready at ETA-5', 'share'], tender: ['First carrier accepted', 'share'], variance: ['Invoice variance', 'share'] };
  const carriers = v.db.vendors.filter(x => x.type === 'ocean_carrier').map(x => ({ id: x.id, name: x.name }));
  const cur: Record<string, number | null> = {};
  for (const c of carriers) for (const k of ['dem.dry', 'dem.tank', 'det.dry', 'det.tank']) { const p = `carrierOverrides.${c.id}.${k}`; cur[p] = over[p] == null ? null : Number(over[p]); }
  const carrierSet = Object.values(cur).filter(x => x != null).length;
  const defs = { 'dem.dry': C.carrierDem.dry.freeDays, 'dem.tank': C.carrierDem.tank.freeDays, 'det.dry': C.detention.dry.freeDays, 'det.tank': C.detention.tank.freeDays };
  const keys: [string, boolean][] = [['SLACK_WEBHOOK_URL', !!process.env.SLACK_WEBHOOK_URL], ['TELEGRAM_BOT_TOKEN + TELEGRAM_ALERT_CHAT_ID', !!(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_ALERT_CHAT_ID)],
    ['RESEND_API_KEY + EMAIL_FROM', !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM)], ['ANTHROPIC_API_KEY', !!process.env.ANTHROPIC_API_KEY]];
  const tables: [string, string][] = [['bills', 'Bills of lading'], ['containers', 'Containers'], ['milestones', 'Milestones'], ['documents', 'Documents'], ['holds', 'Customs holds'], ['orders', 'Orders'],
    ['truck_legs', 'Truck legs'], ['tenders', 'Tenders'], ['invoices', 'Invoices'], ['messages', 'Emails'], ['issues', 'Issues'], ['outbox', 'Outbox']];
  const views: [string, string, number][] = [['queue', 'Today queue, ranked', v.today.queue.length], ['orders-slack', 'Slack per order', Object.keys(v.orders).length],
    ['clocks', 'Free-time clocks per container', Object.keys(v.containers).length], ['audit', 'Freight audit per invoice', Object.keys(v.invoices).length]];
  const rows = (t: string) => (Array.isArray(v.db[t as keyof typeof v.db]) ? (v.db[t as keyof typeof v.db] as unknown[]).length : 0);
  const nKeys = keys.filter(([, on]) => on).length;

  const free = [f('terminal.freeDays', 'Terminal free days, loaded import', 1), f('terminal.examFreeDays', <>Terminal free days with a <Term k="CBP" /> exam</>, 1),
    f('carrierDem.dry.freeDays', 'Carrier demurrage free days, dry', 1), f('carrierDem.tank.freeDays', <>Carrier demurrage free days, <Term k="ISO">ISO tank</Term></>, 1),
    f('detention.dry.freeDays', 'Detention free days, dry', 1), f('detention.tank.freeDays', 'Detention free days, ISO tank', 1)];
  const gate = [f('lifecycle.gateOffsetDays', 'Doc gate: days before ETA', 1), f('gate.amberMinPassing', 'Docs passing (of 7) for amber', 1),
    f('lifecycle.isfBufferHours', 'ISF buffer: hours before load', 1), f('lifecycle.isfRuleHours', 'ISF rule: hours before load (CBP)', 1), f('isfPenalty', 'ISF penalty per violation, $', 1)];
  const esc = [f('holds.l2Hours', <>Hold open: hours to <Term k="L2" /></>, 1), f('holds.l3Hours', <>Hold open: hours to <Term k="L3" /></>, 1), f('slack.amberDays', <>Order <Term k="Slack">slack</Term> counted amber up to, days</>, 1)];
  const tend = [f('tender.good', 'Tender acceptance, good (0.9 = 90%)', 0.01), f('tender.bad', 'Tender acceptance, bad', 0.01),
    f('tender.noResponseHours', 'No response alert after, hours', 1), f('tender.maxRejections', 'Rejections before an alert', 1),
    f('tender.bulkLeadDays', 'Bulk tank booking lead time, days', 1), f('tender.pickupLateHours', 'Pickup late after, hours', 1)];
  const health = [...H.flatMap(k => [f(`health.${k}.w`, termify(`${HN[k][0]}: weight`), 1), f(`health.${k}.good`, `${HN[k][0]}: good (${HN[k][1]})`, k === 'dd' ? 50 : 0.01), f(`health.${k}.bad`, `${HN[k][0]}: bad (${HN[k][1]})`, k === 'dd' ? 50 : 0.01)]),
    f('bands.green', 'Green from score', 1), f('bands.amber', 'Amber from score', 1), f('minDeliveries', 'Deliveries needed for a score', 1)];
  const pat = [f('patterns.min', 'Events that raise a flag', 1), f('patterns.days', 'Inside this many days', 1), f('patterns.openDays', 'Flag stays open after last event, days', 1),
    f('today.top', 'Rows in the Today top list', 1), f('today.keptSlots', 'Top-list slots kept for SLA breaches', 1)];

  return <Page className="rw2b" icon="settings" eyebrow="Settings" meta={v.db.meta.isDemo !== false ? 'demo data' : 'imported data'}
    title={overridden.length ? `${overridden.length} ${overridden.length === 1 ? 'threshold differs' : 'thresholds differ'} from the defaults.` : 'Every threshold is at its default.'}
    sub={<>Change a number and every page recomputes on the next load.<Help title="Tags on each field">
      <span className="kq-l">FACT and INFERENCE: sourced. ASSUMPTION and HYPOTHESIS: picked for the demo.</span>
      <span className="kq-l">Every source is on How it works.</span></Help></>}
    nums={[
      { label: 'Changed', value: overridden.length, tone: overridden.length ? 'warn' : 'good', sub: 'from the defaults' },
      { label: 'Carrier contracts', value: carrierSet, sub: `of ${carriers.length * 4} free-day cells set` },
      { label: 'Channel keys', value: `${nKeys} of ${keys.length}`, sub: nKeys ? 'set' : 'sends kept in the Outbox' },
    ]}>
    <Section open title="Free time" icon="free-time" count={hint(free)} hint="days before the money clock starts">
      {group(free)}
      <h3 className="pc-h3">Per ocean carrier</h3>
      <p className="muted">A contract can give more than the tariff. Leave a cell empty to use the tariff number above.</p>
      <CarrierDays key={JSON.stringify(cur) + JSON.stringify(defs)} carriers={carriers} defs={defs} current={cur} />
    </Section>
    <Section title={<>Document gate and <Term k="ISF" /></>} icon="documents" count={hint(gate)} hint={`papers due ${C.lifecycle.gateOffsetDays} days before arrival`}>{group(gate)}</Section>
    <Section title="Escalation" icon="customs" count={hint(esc)} hint="when a hold or an order moves up a level">
      {group(esc)}
      <p className="muted">An order goes to L2 when its slack drops below 0 and to L3 when it is {Math.abs(C.escalation.l3SlackDays)} or more days short (fixed in this build). Issue <Term k="SLA" /> hours per type are on <Link className="more" href="/issues#how" prefetch={false}>Issues</Link>.</p>
    </Section>
    <Section title="Truck tenders" icon="trucks" count={hint(tend)}>{group(tend)}</Section>
    <Section title="Lane health" icon="lanes" count={hint(health)} hint="weights, and the good and bad line for each part">{group(health)}</Section>
    <Section title="Patterns and Today" icon="patterns" count={hint(pat)}>{group(pat)}</Section>
    <Section title="Data" icon="shipments" count={`${tables.length} tables`} hint="CSV exports and demo reset">
      <div className="grid g2">
        <div className="tw"><table className="pb-t"><thead><tr><th>Table</th><th className="n">Rows</th><th></th></tr></thead>
          <tbody>{tables.map(([t, l]) => <tr key={t}><td>{l}<div className="muted num" style={{ fontSize: 12 }}>{t}</div></td><td className="n">{rows(t).toLocaleString('en-US')}</td><td className="n"><a className="more" href={`/api/export/${t}`}>CSV</a></td></tr>)}</tbody></table></div>
        <div className="tw"><table className="pb-t"><thead><tr><th>Computed view</th><th className="n">Rows</th><th></th></tr></thead>
          <tbody>{views.map(([t, l, n]) => <tr key={t}><td>{l}<div className="muted num" style={{ fontSize: 12 }}>{t}</div></td><td className="n">{n.toLocaleString('en-US')}</td><td className="n"><a className="more" href={`/api/export/${t}`}>CSV</a></td></tr>)}</tbody></table></div>
      </div>
      <div className="row" style={{ marginTop: 16 }}>
        <PostButton url="/api/reset-demo" confirm="Reset the demo? Issues, the Outbox and every threshold change go back to the start.">Reset demo</PostButton>
        <span className="muted" style={{ fontSize: 13 }}>Moves every date so the data ends yesterday, rebuilds issues from the emails, clears the Outbox and the threshold changes.</span>
      </div>
    </Section>
    <Section title="Channels" icon="outbox" count={`${nKeys} of ${keys.length} set`} hint="optional; everything works without them">
      <div className="tw"><table className="pb-t"><tbody>{keys.map(([k, on]) => <tr key={k}><td className="num" style={{ fontSize: 13 }}>{k}</td><td className="n">{on ? <Chip tone="good">set</Chip> : <Chip>not set</Chip>}</td></tr>)}</tbody></table></div>
      <p className="muted">Without keys, emails are read by keyword rules and every send is kept in the Outbox, marked held.</p>
    </Section>
  </Page>;
}
