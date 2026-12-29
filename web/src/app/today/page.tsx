import Link from 'next/link';
import { Tile, Card, PageHeader, Chip, Explain } from '@/components/ui';
import { PostButton } from '@/components/Actions';
import { I, ct, stakeText, shipHref, TIER, ESC_KEY, ESC_WHO, alsoText, slaText, freeDayText } from '@/components/Cockpit';
import { num } from '@/components/PagesB';
import { getDb } from '@/lib/store';
import { getEngine, usd, usdShort, pct, fmtDate, rowHref, escTone, tierTone, type View } from '@/lib/selectors';
import type { TodayRow } from '@/lib/engine';

export const dynamic = 'force-dynamic';

const dot = (s: string) => (/\.$/.test(s) ? s : s + '.');

function Row({ v, r, pos }: { v: View; r: TodayRow; pos?: number }) {
  const s = stakeText(r), sh = shipHref(r), k = r.clocks, sla = slaText(r), also = alsoText(v, r);
  return <li className={r.keptSlot && pos != null ? 'td-kept' : undefined}>
    <span className="rk">{r.rank}</span>
    <div className="tt"><Link href={rowHref(r)} prefetch={false}>{r.title}</Link>
      <div className="meta">
        <Chip tone={ct(tierTone(r.tier))} plain>Tier {r.tier}</Chip> {TIER[r.tier]}
        {r.keptSlot ? <> · <b className="tx-warn">Kept slot</b></> : null}
        {sla ? <> · <span className={r.pastSla ? 'tx-bad' : ''}>{sla}</span></> : null}
        {sh ? <> · <Link className="more" href={sh} prefetch={false}>shipment</Link></> : null}
      </div>
      {also ? <div className="meta">{also}</div> : null}
      {r.heldNote ? <div className="meta">{dot(r.heldNote)}</div>
        : k ? <div className="meta">Carrier LFD {fmtDate(k.carrierLfd)}, {freeDayText(k)} · terminal LFD {fmtDate(k.terminalLfd)}{k.gate.status ? ` · gate ${k.gate.status} on ${fmtDate(k.gate.date)}` : ''}</div> : null}
      <details><summary>Why ranked here</summary><ul><li><b>{dot(r.rankWhy)}</b></li>{r.why.map((w, j) => <li key={j}>{dot(w)}</li>)}
        {r.folded.length ? <li>Folded in: {r.folded.map(f => f.title).join('; ')}.</li> : null}</ul>
      </details>
    </div>
    <div className="stake">{s ? <span className={r.tier <= 2 ? 'tx-bad' : ''}>{s}</span> : <span className="muted">no $</span>}
      {r.escalation ? <div title={ESC_WHO[r.escalation]}><Chip tone={ct(escTone(r.escalation))}>{r.escalation}</Chip></div> : null}</div>
  </li>;
}

const partLabel = (v: View, key: string, subject: string) => {
  const [k, id] = key.split(':');
  if (k === 'order') return subject.startsWith('flag:') ? `${id}, in the ${v.flags.find(f => 'flag:' + f.key === subject)?.whoName ?? ''} pattern` : `${id} order value`;
  return k === 'bl' ? `BL ${id} exposure` : key;
};

export default async function Today() {
  const v = getEngine(await getDb()), T = v.today, t = T.tiles;
  const bySubject = new Map(T.queue.map(r => [r.subject, r]));
  const top = T.top.map(s => bySubject.get(s)!).filter(Boolean), topSet = new Set(T.top);
  const rest = T.queue.filter(r => !topSet.has(r.subject));
  const pastLfdRows = T.queue.filter(r => r.kind === 'past_lfd');
  const f = top[0];
  const nOrders = T.atRisk.filter(p => p.kind === 'at_risk').length, exp = T.atRisk.filter(p => p.kind !== 'at_risk');
  const head = f ? `${t.exceptions} exceptions open, ${usd(t.usdAtRisk)} at risk in tiers 1 and 2. First: ${f.title.replace(/, \d+ \w{3} to \d+ \w{3}$/, '')}.` : 'Nothing is open on the US shift.';
  const tiers = [1, 2, 3, 4].map(n => [n, T.queue.filter(r => r.tier === n).length]);
  const kept = T.queue.filter(r => r.keptSlot).length;
  return <>
    <PageHeader eyebrow={`Today · US shift · data to ${fmtDate(v.asOf)}`} title={head}
      sub={<>Strict tiers: cargo stopped by compliance, then promises at risk, then money clocks, then hygiene. A pattern sits in the tier of its worst member order. Up to {num(v.C.today.keptSlots)} slots are kept for the oldest rows past SLA, after tier 3 and before the rest of tier 4. {ESC_KEY}</>}
      right={<PostButton url="/api/digest" primary done="Handover written to the Outbox">Send shift handover</PostButton>} />
    <div className="grid g4 td-tiles">
      <Tile label="Exceptions open" value={t.exceptions} sub={tiers.map(([n, c]) => `T${n} ${c}`).join(' · ')}
        explain={<Explain title="Exceptions" formula="one row per BL, order, invoice or pattern; other kinds on the same subject, and a pattern's member orders, fold into it" inputs={tiers.map(([n, c]) => [`tier ${n}`, c])} />} />
      <Tile label="$ at risk, tiers 1 and 2" value={usdShort(t.usdAtRisk)} tone={t.usdAtRisk ? 'bad' : 'good'}
        sub={`${nOrders} ${nOrders === 1 ? 'order' : 'orders'} at risk${exp.length ? ` plus ${usd(exp.reduce((a, p) => a + p.usd, 0))} exposure` : ''}, each counted once`}
        explain={<Explain title="$ at risk" formula="each order value once (a pattern's orders count once) + each exposure once, tiers 1 and 2" inputs={T.atRisk.map(p => [partLabel(v, p.key, p.subject), usd(p.usd)])} math={`${T.atRisk.map(p => usd(p.usd)).join(' + ')} = ${usd(t.usdAtRisk)}`} />} />
      <Tile label="On time, 28 days" value={t.otd28 == null ? 'n/a' : pct(t.otd28)} tone={t.otd28 == null ? 'none' : t.otd28 >= v.C.health.otd.good ? 'good' : t.otd28 <= v.C.health.otd.bad ? 'bad' : 'warn'}
        sub={t.otd28 == null ? `Not enough data: ${v.rca.delivered} delivered in 28 days` : `${v.rca.onTime} of ${v.rca.delivered} orders by the promise date`}
        explain={<I title="On-time delivery" info={v.rca.info} />} />
      <Tile label="Past carrier LFD" value={t.pastLfd} tone={t.pastLfd ? 'bad' : 'good'} sub={pastLfdRows.length ? pastLfdRows.map(r => `${stakeText(r)}`).join(', ') : 'none at the terminal past LFD'}
        explain={<Explain title="Past carrier LFD" formula="containers at the terminal after the carrier's last free day, not gated out" inputs={pastLfdRows.map(r => [r.bl ?? r.subject, r.why[0] ?? ''])} />} />
    </div>
    <Card title="Queue" sub={`top ${top.length} of ${T.queue.length}`}>
      <ol className="q">{top.map((r, i) => <Row key={r.subject} v={v} r={r} pos={i} />)}</ol>
      {rest.length ? <details className="td-all"><summary>Show all {T.queue.length}{kept && rest.some(r => r.keptSlot) ? `, including ${kept} kept ${kept === 1 ? 'slot' : 'slots'}` : ''}</summary><ol className="q">{rest.map(r => <Row key={r.subject} v={v} r={r} />)}</ol></details> : null}
    </Card>
    <p className="read muted">Demo data. The number on the left is the row&apos;s rank in the full queue. Kept slots sit after tier 3, so they never push out a tier 1 to 3 row.</p>
  </>;
}
