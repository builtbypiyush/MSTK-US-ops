import { Page, Section, HowItWorks, Help, Term } from '@/components/Kit';
import { Explain } from '@/components/ui';
import { PostButton } from '@/components/Actions';
import { I, ESC_WHO, tierWords } from '@/components/Cockpit';
import { QueueLine, rowWord, stakeParts } from '@/components/QueueLine';
import { num } from '@/components/PagesB';
import { getDb } from '@/lib/store';
import { getEngine, usd, usdShort, pct, fmtDate, type View } from '@/lib/selectors';

export const dynamic = 'force-dynamic';

const partLabel = (v: View, key: string, subject: string) => {
  const [k, id] = key.split(':');
  if (k === 'order') return subject.startsWith('flag:') ? `${id}, in the ${v.flags.find(f => 'flag:' + f.key === subject)?.whoName ?? ''} pattern` : `${id} order value`;
  return k === 'bl' ? `BL ${id} exposure` : key;
};

export default async function Today() {
  const v = getEngine(await getDb()), T = v.today, t = T.tiles, C = v.C;
  const bySubject = new Map(T.queue.map(r => [r.subject, r]));
  const top = T.top.map(s => bySubject.get(s)!).filter(Boolean), topSet = new Set(T.top);
  const rest = T.queue.filter(r => !topSet.has(r.subject));
  const pastLfdRows = T.queue.filter(r => r.kind === 'past_lfd');
  const f = top[0];
  const nOrders = T.atRisk.filter(p => p.kind === 'at_risk').length, exp = T.atRisk.filter(p => p.kind !== 'at_risk');
  const title = f ? `${t.exceptions} open, ${usdShort(t.usdAtRisk)} at risk. ${rowWord(v, f).replace(/^./, c => c.toUpperCase())} first.` : 'Nothing open on the US shift.';
  const tiers = [1, 2, 3, 4].map(n => [n, T.queue.filter(r => r.tier === n).length]);
  const otdTone = t.otd28 == null ? 'muted' : t.otd28 >= C.health.otd.good ? 'good' : t.otd28 <= C.health.otd.bad ? 'bad' : 'warn';
  const burn = pastLfdRows.map(r => stakeParts(r)?.[0]).filter(Boolean).join(', ');

  return <Page icon="today" eyebrow="Today" meta={`US shift · data to ${fmtDate(v.asOf)}`} title={title}
    sub={<>Holds first. Then late orders, cost clocks, paperwork.<Help title="The order"><span className="kq-l">Holds: cargo stopped by customs or a paper gap. Late orders: a promise at risk.</span><span className="kq-l">Cost clocks: charges running or free time ending within a day. Paperwork: POD, appointments, invoices, late filings.</span></Help></>}
    right={<PostButton url="/api/digest" primary done="Handover written to the Outbox">Send shift handover</PostButton>}
    nums={[
      { label: 'Exceptions open', value: t.exceptions, sub: tierWords(tiers as [number, number][]),
        help: <Explain title="Exceptions" formula="one row per BL, order, invoice or pattern; other kinds on the same subject, and a pattern's member orders, fold into it" inputs={tiers.map(([n, c]) => [`tier ${n}`, c])} /> },
      { label: 'At risk, holds and late orders', value: usdShort(t.usdAtRisk), tone: t.usdAtRisk ? 'bad' : 'good', sub: `${nOrders} orders${exp.length ? ` + ${usdShort(exp.reduce((a, p) => a + p.usd, 0))} exposure` : ''}`,
        help: <Explain title="$ at risk" formula="each order value once (a pattern's orders count once) + each exposure once, holds and late orders" inputs={T.atRisk.map(p => [partLabel(v, p.key, p.subject), usd(p.usd)])} math={`${T.atRisk.map(p => usd(p.usd)).join(' + ')} = ${usd(t.usdAtRisk)}`} /> },
      { label: <>On time, 28 days</>, value: t.otd28 == null ? 'n/a' : pct(t.otd28), tone: otdTone,
        sub: t.otd28 == null ? `Not enough data: ${v.rca.delivered} delivered` : `${v.rca.onTime} of ${v.rca.delivered} by the promise`, help: <I title="On-time delivery" info={v.rca.info} /> },
      { label: <>Past carrier <Term k="LFD" /></>, value: t.pastLfd, tone: t.pastLfd ? 'bad' : 'good', sub: burn ? `${burn} lost` : 'none at the terminal',
        help: <Explain title="Past carrier LFD" formula="containers at the terminal after the carrier's last free day, not gated out" inputs={pastLfdRows.map(r => [r.bl ?? r.subject, r.why[0] ?? ''])} /> },
    ]}>
    <Section title="Queue" count={`top ${top.length} of ${T.queue.length}`} hint="tap a row for the action and why" open>
      {top.map(r => <QueueLine key={r.subject} v={v} r={r} />)}
    </Section>
    {rest.length ? <Section title="Rest of the queue" count={rest.length} hint="paperwork and older rows">
      {rest.map(r => <QueueLine key={r.subject} v={v} r={r} />)}
    </Section> : null}
    <HowItWorks>
      <p><b>Tiers, strict order.</b> 1, holds: cargo stopped by customs, or a paper gap still fixable before arrival. 2, late orders: a customer promise at risk. 3, cost clocks: charges running, or free time ending within a day. 4, paperwork: <Term k="POD" />, appointments, invoices, late filings already made.</p>
      <p><b>Inside a tier.</b> Holds by hours left to the hard limit, then dollars. Late orders by days short, then order value. Paperwork oldest first. A pattern sits in the tier of its worst member order and counts that order once.</p>
      <p><b>Kept slots.</b> Up to {num(C.today.keptSlots)} slots after the cost clocks hold the oldest rows past their <Term k="SLA" />, so a stale row cannot sink out of sight. They never push out a tier 1 to 3 row.</p>
      <p><b>Owner.</b> <Term k="L1-L3">L1 to L3</Term>: {Object.entries(ESC_WHO).map(([k, w]) => `${k} ${w.replace('the shift desk owns it', 'shift desk').replace('escalated to the ', '')}`).join(', ')}.</p>
      <p><b>The number on a row.</b> Exposure: could be charged. At risk: order value whose promise is red. Lost: already spent or burning. The number on the left is the rank.</p>
    </HowItWorks>
  </Page>;
}
