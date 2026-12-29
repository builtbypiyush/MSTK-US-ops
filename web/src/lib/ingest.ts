// Email -> typed issue. Keyword rules over the seed's English emails always work (no key needed); with ANTHROPIC_API_KEY an AI
// path can classify instead and returns the same shape. The seed's `label` is ground truth, so tests score the rules against it.
import type { EngineDb, Issue, Message } from './engine/types';
import { getEngine } from './selectors';
import type { Db } from './store';
import { ISSUE_OF_LABEL, TAXONOMY, type IssueType } from './taxonomy';

/** Ordered: the first rule that matches wins. Matched against subject + body. */
export const RULES: [label: string, re: RegExp][] = [
  ['hold_update', /^re: .*hold|still on hold/i],
  ['hold_release', /hold (on bl \S+ )?(is )?released|hold released/i],
  ['hold_notice', /placed an? .*(exam|hold)|^(tsca |x-ray |exam )?hold on bl|put .* on hold/i],
  ['customs_release', /released by cbp|^released: bl/i],
  ['isf_late', /isf (filed )?late|isf .* went in .* hours before loading/i],
  ['booking', /booking confirmed/i],
  ['eta_change', /schedule change|behind schedule|new eta|transshipment|feeder connection|vessel not yet assigned/i],
  ['arrival_notice', /arrival notice|is due at/i],
  ['invoice', /^invoice (inv-|for )|invoice (inv-\d+ )?attached/i],
  ['detention_notice', /^detention |detention will be invoiced/i],
  ['empty_return', /returned to the depot|^tank \S+ returned/i],
  ['devan_receipt', /devanned and received|^receipt /i],
  ['gate_out', /out-gated|from the terminal at/i],
  ['tender_rejected', /tender declined|decline load/i],
  ['tender_accepted', /tender accepted|accepted load/i],
  ['pickup_late', /running late|running about \d+ hours? late/i],
  ['dock_refused', /turned away/i],
  ['osd', /damage on delivery|with damage/i],
  ['pod', /^pod |signed pod/i],
  ['appointment', /dock appointment/i],
  ['customer_query', /where is (order|my)|send an eta|when will|is a truck booked|is that still right|what can you do/i],
];
export function classify(text: string): { label: string | null; rule: number | null } {
  for (let i = 0; i < RULES.length; i++) if (RULES[i][1].test(text)) return { label: RULES[i][0], rule: i };
  return { label: null, rule: null };
}
export const messageText = (m: Pick<Message, 'subject' | 'body'>) => `${m.subject}\n${m.body}`;

export function toIssue(m: Message, type: IssueType, n: number, source: 'rule' | 'ai' = 'rule', confidence: number | null = null, label?: string): Issue {
  const t = TAXONOMY[type];
  return { id: 'IS' + String(n).padStart(4, '0'), msg: m.id, type, owner: t.owner, slaH: t.slaH, status: 'open', source, confidence, createdAt: m.at.slice(0, 16),
    summary: m.subject, refs: { ...m.refs }, label };
}

/** The issue's subject: one open issue per type and shipment (a hold update folds into the hold's issue). */
const subjectOf = (type: string, r: Message['refs']) => `${type}:${r.invoice || r.leg || r.container || r.bl || r.order || ''}`;

/**
 * Seed: classify every email up to the engine clock and open an issue for the ones that need action. Whether it is still open is
 * read from the data, not guessed: a hold stays open until CBP releases it, a rejected tender until a carrier accepts, a query until
 * the order is delivered, an invoice while the audit still disputes it. Status updates (arrival, release, POD...) open nothing.
 */
export function seedIssues(db: Db): Issue[] {
  const e = db as unknown as EngineDb;
  if (!e.messages?.length || !e.bills) return [];
  const v = getEngine({ ...db, issues: [] } as Db);
  const now = v.now, out: Issue[] = [], open = new Map<string, Issue>();
  const close = (i: Issue, at: string | null | undefined, note: string) => { i.status = 'resolved'; i.resolvedAt = (at && at < now ? at : now).slice(0, 16); i.note = note; };
  for (const m of [...e.messages].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))) {
    if (m.at > now) continue;
    const { label } = classify(messageText(m));
    const type = label ? ISSUE_OF_LABEL[label] : null;
    if (!type) continue;
    const r = m.refs, key = subjectOf(type, r), prev = open.get(key);
    if (prev && prev.status === 'open' && (label === 'hold_update' || type !== 'customs_hold')) { (prev.notes ||= []).push({ at: m.at.slice(0, 16), text: m.subject }); continue; }
    const is = toIssue(m, type, out.length + 1, 'rule', null, label!);
    const legOf = r.leg ? e.truck_legs.find(l => l.id === r.leg) : undefined;
    const ord = r.order ? v.orders[r.order] : undefined;
    if (type === 'customs_hold') { const h = e.holds.find(h => h.bl === r.bl && h.opened_at <= now); if (h?.released_at && h.released_at <= now) close(is, h.released_at, 'Released by CBP'); }
    else if (type === 'isf_late') { if (v.today.queue.every(q => !(q.kind === 'isf_late' && q.bl === r.bl))) close(is, null, 'BL released; cause noted with the broker'); }
    else if (type === 'eta_slip') {
      const cs = e.containers.filter(c => c.bl === r.bl).map(c => c.id);
      const dis = e.milestones.find(x => cs.includes(x.container) && x.step === 'discharged' && x.actual && x.actual <= now)?.actual;
      const red = e.orders.some(o => o.bl === r.bl && v.orders[o.id].status === 'open' && v.orders[o.id].slack < 0);
      if (dis) close(is, dis, 'Vessel arrived');
      else if (!red) close(is, m.at, 'Slip absorbed by slack; customer promise holds');
    }
    else if (type === 'tender_rejected') { const ts = e.tenders.filter(t => t.leg === r.leg); if (legOf?.pickup_at || ts.some(t => t.response === 'accepted')) close(is, legOf?.pickup_at || ts.find(t => t.response === 'accepted')?.responded_at, 'Covered by another carrier'); }
    else if (type === 'pickup_late') { if (legOf?.pickup_at) close(is, legOf.pickup_at, 'Picked up'); }
    else if (type === 'dock_refused') { if (legOf?.delivered_at) close(is, legOf.delivered_at, 'Rebooked and delivered'); }
    else if (type === 'customer_query') { if (ord?.status === 'delivered') close(is, null, `Delivered ${ord.delivered}`); }
    else if (type === 'invoice_dispute') { const a = r.invoice ? v.invoices[r.invoice] : undefined; if (!a?.unapproved.length) continue;   // an invoice email is only an issue when the audit finds a line to claim back
      if (!a.dispute) close(is, m.at, `Invoice ${a.status}`); }
    else if (type === 'osd_claim') { if (m.at.slice(0, 10) < v.rca.window.start) close(is, null, 'Claim filed with the carrier'); }
    else if (type === 'detention') { if (Date.parse(now + ':00Z') - Date.parse(m.at.slice(0, 16) + ':00Z') > 7 * 864e5) close(is, null, 'Checked against the carrier invoice'); }
    out.push(is); open.set(key, is);
  }
  return out;
}

// ---- optional AI path (same output shape); rules are the fallback on any error
const MODEL_FAST = process.env.AI_MODEL_FAST || 'claude-haiku-5-5';
export async function analyseMessage(subject: string, body: string): Promise<{ label: string | null; type: IssueType | null; source: 'rule' | 'ai'; confidence: number | null }> {
  const rule = classify(`${subject}\n${body}`);
  const ruleOut = { label: rule.label, type: rule.label ? ISSUE_OF_LABEL[rule.label] ?? null : null, source: 'rule' as const, confidence: null };
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return ruleOut;
  const labels = Object.keys(ISSUE_OF_LABEL).join(', ');
  const sys = `You triage emails for a US import operations team (chemicals, ocean freight into US ports, dray, 3PLs, tank and FTL trucks). Labels: ${labels}, or none. Respond with only a JSON object: {"label": string|null, "confidence": number 0..1}`;
  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: MODEL_FAST, max_tokens: 100, system: sys, messages: [{ role: 'user', content: `${subject}\n\n${body}` }] }) });
    const j = await res.json(); const o = JSON.parse(String(j.content?.[0]?.text || '').replace(/```(json)?/g, '').trim());
    const label = o.label && o.label in ISSUE_OF_LABEL ? String(o.label) : null;
    return { label, type: label ? ISSUE_OF_LABEL[label] : null, source: 'ai', confidence: typeof o.confidence === 'number' ? o.confidence : null };
  } catch { return ruleOut; }
}
