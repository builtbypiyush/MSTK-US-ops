// Every outbound message goes through here: try the channel, then record sent / failed / not_configured.
// not_configured is the demo path (no keys set): the Outbox page shows exactly what would have gone out.
import type { Activity, OutboxRow } from './engine/types';
import { fmtDate, getEngine, laneLabel, usd } from './selectors';
import type { Db } from './store';
import { TAXONOMY, type IssueType } from './taxonomy';

export type OutboxState = { outbox?: unknown; activity?: unknown; [k: string]: unknown };
type Req = { channel: OutboxRow['channel']; to: string; subject: string; body: string; ref?: string };

async function deliver(r: Req): Promise<{ status: OutboxRow['status']; error?: string }> {
  try {
    if (r.channel === 'slack') {
      const url = process.env.SLACK_WEBHOOK_URL; if (!url) return { status: 'not_configured' };
      const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: `*${r.subject}*\n${r.body}` }) });
      return res.ok ? { status: 'sent' } : { status: 'failed', error: `Slack ${res.status}` };
    }
    if (r.channel === 'telegram') {
      const tok = process.env.TELEGRAM_BOT_TOKEN, chat = process.env.TELEGRAM_ALERT_CHAT_ID; if (!tok || !chat) return { status: 'not_configured' };
      const res = await fetch(`https://api.telegram.org/bot${tok}/sendMessage`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chat_id: chat, text: `${r.subject}\n\n${r.body}` }) });
      return res.ok ? { status: 'sent' } : { status: 'failed', error: `Telegram ${res.status}` };
    }
    if (r.channel === 'email') {
      const key = process.env.RESEND_API_KEY, from = process.env.EMAIL_FROM; if (!key || !from || !r.to.includes('@')) return { status: 'not_configured' };
      const res = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ from, to: r.to, subject: r.subject, text: r.body }) });
      return res.ok ? { status: 'sent' } : { status: 'failed', error: `Email ${res.status}` };
    }
  } catch (e) { return { status: 'failed', error: String(e) }; }
  return { status: 'not_configured' };
}

export async function sendOutbox(state: OutboxState, at: string, r: Req) {
  const out = await deliver(r);
  const ob = (state.outbox ||= []) as OutboxRow[], act = (state.activity ||= []) as Activity[];
  const row: OutboxRow = { id: 'OB' + String(ob.length + 1).padStart(4, '0'), at, ...r, ...out };
  ob.unshift(row);
  act.unshift({ at, kind: 'outbox', text: `${r.channel} to ${r.to}: ${r.subject} (${out.status.replace('_', ' ')})`, ref: row.id });
  return row;
}

// ---------------------------------------------------------------- message builders (plain text; same content whatever the channel)
/** US-shift handover: what the next shift inherits, top of the queue first. */
export function digest(db: Db) {
  const v = getEngine(db), T = v.today, t = T.tiles;
  const top = T.top.map(s => T.queue.find(r => r.subject === s)!).filter(Boolean);
  const open = v.issues.filter(i => i.status === 'open'), breached = open.filter(i => i.breached);
  const lines = [
    `US shift handover, ${fmtDate(v.now, true)} ${v.now.slice(11, 16)} Central.`,
    `${t.exceptions} exceptions, ${usd(t.usdAtRisk)} at risk (holds and late orders), ${t.pastLfd} ${t.pastLfd === 1 ? "container" : "containers"} past carrier LFD, on-time ${t.otd28 == null ? 'n/a' : (t.otd28 * 100).toFixed(1) + '%'} over ${v.C.windowDays} days.`,
    '', 'Top of the queue:',
    ...top.slice(0, 8).map((r, i) => `${i + 1}. [T${r.tier}] ${r.title} (${r.stake ? usd(r.stake) + ' ' + r.stakeKind.replace('_', ' ') : 'no $'})`),
    '', 'Systemic flags:',
    ...(v.flags.length ? v.flags.map(f => `- ${f.title}`) : ['- none']),
    '', 'Holds open:',
    ...(v.holds.filter(h => h.open).map(h => `- ${h.type.toUpperCase()} ${h.bl}: ${Math.round(h.ageHours!)} h (${h.level}), expected release ${fmtDate(h.projectedRelease)}`)),
    '', `${open.length} issues open, ${breached.length} past SLA.`,
  ];
  return { subject: `US shift handover, ${fmtDate(v.now, true)}`, body: lines.join('\n') };
}

/** The brief a flag sends to its counterparty: what, the evidence, the ask. */
export function flagBrief(db: Db, key: string) {
  const v = getEngine(db), f = v.flags.find(x => x.key === key);
  if (!f) return null;
  const vend = f.who ? v.db.vendors.find(x => x.id === f.who) : undefined;
  const to = vend ? `${vend.name} (${vend.contact})` : f.whoName || 'ops';
  const ask = f.cause === 'tender_rejected' ? `Confirm tank capacity for the open loads this week, and a named dispatcher for ${f.lane ? laneLabel(v, f.lane) : 'the lane'} through 15 Jan.`
    : f.cause === 'dock_wait' ? 'Agree fixed unload slots for hazmat drops, or a detention waiver for waits we did not cause.'
    : f.cause === 'dray_late' ? 'Pull every container before the carrier LFD; send the daily pull plan by 16:00 Central.'
    : f.cause === 'empty_late' ? 'Return empties inside detention free time; confirm wash bay capacity.'
    : f.cause === 'doc_defect' ? 'Send the corrected documents and confirm the pack is checked against the product master before sailing.'
    : 'Reply with the cause and a fix date.';
  const body = [`What: ${f.title}`, f.lane ? `Lane: ${laneLabel(v, f.lane)}` : '', f.stake ? `At stake: ${usd(f.stake)} (${f.stakeKind.replace('_', ' ')})` : '', '',
    'Why this was raised:', ...f.why.map(w => `- ${w}`), '', 'Ask:', `- ${ask}`, '', `Shipments: ${f.shipments.join(', ')}`].filter((l, i, a) => l !== '' || (a[i - 1] ?? '') !== '');
  return { channel: (vend ? 'email' : 'slack') as OutboxRow['channel'], to, subject: f.title, body: body.join('\n') };
}

/** The note an issue owner gets when it is resolved. */
export function issueUpdate(db: Db, id: string) {
  const v = getEngine(db), i = v.issues.find(x => x.id === id); if (!i) return null;
  const t = TAXONOMY[i.type as IssueType]; if (!t) return null;
  const ref = i.refs.order || i.refs.bl || i.refs.leg || i.refs.invoice || i.refs.container || '';
  return { channel: 'slack' as const, to: `#us-ops-${t.owner.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, subject: `${t.label} resolved${ref ? ': ' + ref : ''}`,
    body: `${i.summary}\nResolved${i.note ? `: ${i.note}` : ''}.` };
}
