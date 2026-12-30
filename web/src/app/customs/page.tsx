import type { ReactNode } from 'react';
import Link from 'next/link';
import { Chip } from '@/components/ui';
import { Page, Section, HowItWorks, Line, Facts, Term } from '@/components/Kit';
import { withTerms } from '@/components/Terms';
import { whoShort } from '@/components/Closers';
import { Ix, plural } from '@/components/PagesB';
import { ESC_WHO, hShort, slaText, holdLead, holdShort } from '@/components/Cockpit';
import { getDb } from '@/lib/store';
import { getEngine, customerName, escTone, fmtDate, fmtDateTime, laneLabel, productName, site, usd } from '@/lib/selectors';

export const dynamic = 'force-dynamic';

const TYPE: Record<string, string> = { xray: 'X-ray exam', intensive: 'Intensive exam', tsca: 'TSCA hold', docs: 'Document hold' };
const BOX: Record<string, string> = { '20DV': '20 ft dry', ISO: 'ISO tank' };
const $ = (n: number | null | undefined) => (n == null ? 'none' : usd(n));
const d = (s: string | null | undefined) => (s ? fmtDate(s) : 'not set');
const h = (x: number | null | undefined) => (x == null ? 'n/a' : hShort(x));
const boxes = (n: number) => `${n} ${plural(n, 'box', 'boxes')}`;
/** the engine's held note without the action (holdLead says it first): 'Carrier LFD 29 Dec will pass before release (projected 30 Dec). $2,400 projected. ...' */
const rest = (note: string) => note.replace(/^On \w+ hold: c/, 'C').split('. ').filter(x => !/^Broker files/.test(x) && !/^\$[\d,]+ projected$/.test(x)).join('. ').replace(/\.?$/, '. Release under bond: 19 CFR 12.123(b).');

export default async function Customs() {
  const v = getEngine(await getDb()), C = v.C, H = C.holds;
  const raw = new Map(v.db.holds.map(x => [x.id, x]));
  const bills = new Map(v.db.bills.map(b => [b.id, b]));
  const open = v.holds.filter(x => x.open).sort((a, b) => (b.ageHours ?? 0) - (a.ageHours ?? 0));
  const w0 = v.rca.window.start;
  const done = v.holds.filter(x => !x.open).sort((a, b) => (a.openedAt > b.openedAt ? -1 : 1));
  const slow = done.filter(x => (x.actualDays ?? 0) > x.expectedDelayDays).length;
  const portOf = (bl: string) => v.db.lanes.find(l => l.id === bills.get(bl)!.lane)!.port;
  const city = (bl: string) => site(v, portOf(bl))?.city ?? '';
  const who = (bl: string) => { const b = bills.get(bl)!; return b.order ? customerName(v, v.db.orders.find(o => o.id === b.order)?.customer) : 'stock'; };
  const boxType = (id: string) => { const t = v.db.containers.find(c => c.id === id)?.type ?? ''; return BOX[t] ?? t; };
  const rowOf = (id: string) => v.today.queue.find(q => q.hold === id);

  const top = open[0], tr = top ? rowOf(top.id) : undefined;
  let title: ReactNode, sub: ReactNode;
  if (top) {
    title = `${TYPE[top.type]}: ${boxes(top.containers.length)} at ${city(top.bl)}, ${Math.round(top.ageHours ?? 0)} hours${top.ddProjected ? `, ${usd(top.ddProjected)} projected` : ''}.`;
    const hs = holdShort(v, top);
    sub = hs ? <>{withTerms(`TSCA ${hs}`)}</>
      : top.level ? <>{top.level === 'L1' ? 'The shift desk owns it.' : `Escalated: ${ESC_WHO[top.level].replace('escalated to ', '')} owns it.`} Projected release {d(top.projectedRelease)}.</> : null;
  } else {
    title = `No hold open; ${done.filter(x => x.openedAt.slice(0, 10) >= w0).length} cleared in ${C.windowDays} days.`;
    sub = <>Every <Term k="CBP" /> hold and exam, and what it costs until release.</>;
  }
  const levelLabel = <Term k="L1-L3">Owner</Term>;

  return <Page icon="customs" eyebrow="Customs" meta={`data to ${fmtDate(v.asOf)}`} title={title} sub={sub}
    nums={[
      { label: 'Open holds', value: open.length, tone: open.length ? 'bad' : 'good', sub: open.length ? `${open.reduce((a, x) => a + x.containers.length, 0)} boxes stopped` : 'nothing stopped' },
      { label: 'Oldest open', value: top ? h(top.ageHours) : 'none', tone: top?.level === 'L3' ? 'bad' : top?.level === 'L2' ? 'warn' : undefined,
        sub: top ? <>{top.level ? <Term k={top.level} /> : null}{tr?.overSlaHours != null ? <>, {tr.overSlaHours > 0 ? `${h(tr.overSlaHours)} over` : `${h(-tr.overSlaHours)} to`} <Term k="SLA" /></> : null}</> : undefined },
      { label: <span><Term k="D&D">D&amp;D</Term> projected</span>, value: top ? $(top.ddProjected) : usd(0), tone: top?.ddProjected ? 'bad' : 'good',
        sub: top ? `to gate-out ${d(top.projectedGateOut)}` : undefined, help: top ? <Ix title="Projected D&D" info={top.info} /> : undefined },
      { label: 'Cleared', value: done.length, sub: `${slow} took longer than expected` },
    ]}>

    <Section open title="Open holds" count={open.length || 'none'} hint="oldest first; the action, the clock and the cost inside">
      {open.length ? open.map((x, i) => { const r = raw.get(x.id)!, b = bills.get(x.bl)!, g = v.bills[x.bl].gate, t = rowOf(x.id), sla = t ? slaText(t) : null;
        return <Line key={x.id} id={x.bl} open={i === 0} tone={escTone(x.level) === 'muted' ? 'warn' : escTone(x.level)} code={x.id}
          title={withTerms(`${TYPE[x.type]}: ${boxes(x.containers.length)} ${productName(v, b.product)} for ${whoShort(who(x.bl))}`)}
          k={<Chip tone={escTone(x.level) as 'bad'}>{x.level ?? 'open'}</Chip>} ksub={t?.overSlaHours != null ? (t.overSlaHours > 0 ? `${h(t.overSlaHours)} over SLA` : `${h(-t.overSlaHours)} to SLA`) : `open ${h(x.ageHours)}`}>
          <p className="muted">BL <Link href={`/shipments/${x.bl}`} prefetch={false} className="num">{x.bl}</Link> · {city(x.bl)} · opened {fmtDateTime(x.openedAt)}</p>
          {holdLead(v, x, true) ? <><p className="act">{withTerms(holdLead(v, x, true)!)}</p>
            {t?.heldNote ? <p>{withTerms(rest(t.heldNote))}</p> : null}</>
            : t?.heldNote ? <p className="act">{withTerms(t.heldNote)}.</p> : null}
          <p>{r.reason}.</p>
          {sla ? <p className="muted">The same <Term k="SLA">SLA</Term> clock as Today: {sla}{t ? `, rank ${t.rank}` : ''}.</p> : null}
          <div className="cus-ladder" aria-label="Escalation level by hours open">{(['L1', 'L2', 'L3'] as const).map(l => <span key={l} className={l === x.level ? 'cur' : ''}>
            <b>{l}</b>{l === 'L1' ? `under ${H.l2Hours}h` : l === 'L2' ? `${H.l2Hours} to ${H.l3Hours}h` : `over ${H.l3Hours}h`}<small>{({ L1: 'shift desk', L2: 'ops lead', L3: 'business head' } as Record<string, string>)[l]}</small></span>)}</div>
          <Facts rows={[
            ['Boxes', <span key="c" className="cus-cs">{x.containers.map(c => <Link key={c} href={`/shipments/${c}`} prefetch={false}>{c}</Link>)}</span>],
            ['Lane', laneLabel(v, b.lane)],
            ['Last update', r.last_update_at ? fmtDateTime(r.last_update_at) : 'none'],
            ['Expected delay', `+${x.expectedDelayDays} days`],
            [<>Projected release<Ix title="Projected release" info={x.info} /></>, d(x.projectedRelease)],
            ['Projected gate-out', d(x.projectedGateOut)],
            ['D&D to date', $(x.ddToDate)],
            [<>D&amp;D to gate-out<Ix title="Projected D&D" info={x.info} /></>, <span key="d" className="tx-bad">{$(x.ddProjected)}</span>],
            ['Document gate', <Link key="g" href={`/documents#${x.bl}`} prefetch={false}>{g.atGate ? `${g.atGate.status} at the gate ${d(g.gateDate)}, ` : ''}{g.now.passing} of 7 now</Link>],
          ]} />
          <div className="kt-links"><Link className="more" href={`/free-time#${x.bl}`} prefetch={false}>Free-time clocks for these boxes</Link>
            {t ? <Link className="more" href={`/today#r-${t.rank}`} prefetch={false}>Today rank {t.rank}</Link> : null}</div>
        </Line>; }) : <p className="muted">Nothing on hold.</p>}
    </Section>

    <Section title="Cleared holds" count={done.length} hint={`newest first; ${slow} of ${done.length} took longer than expected`}>
      {done.map(x => { const r = raw.get(x.id)!, over = (x.actualDays ?? 0) > x.expectedDelayDays;
        return <Line key={x.id} id={x.id} tone={over ? 'warn' : 'good'} code={x.id} title={`${TYPE[x.type]}, ${boxes(x.containers.length)}, opened ${d(x.openedAt)}`}
          k={<span className={over ? 'tx-warn' : ''}>{x.actualDays ?? 'n/a'} d</span>} ksub={`${x.expectedDelayDays} d expected`}>
          <Facts rows={[
            ['BL', <Link key="b" href={`/shipments/${x.bl}`} prefetch={false} className="num">{x.bl}</Link>],
            ['Port', city(x.bl)],
            [<>Took<Ix title="Hold" info={x.info} /></>, `${x.actualDays ?? 'n/a'} days`],
            ['Expected', `${x.expectedDelayDays} days`],
            ['Exam fee', r.fee_usd ? usd(r.fee_usd) : 'none'],
            ['Reason', r.reason],
          ]} />
        </Line>; })}
    </Section>

    <HowItWorks>
      <p><b>{levelLabel}.</b> A hold starts at L1 with the shift desk, goes to L2 (the ops lead) after {H.l2Hours} hours and L3 (the business head) after {H.l3Hours}.</p>
      <p><b>Expected delay.</b> X-ray +{H.delayDays.xray} days, intensive exam +{H.delayDays.intensive}, TSCA +{H.delayDays.tsca}, documents +{H.delayDays.docs}. X-ray 2 to 3 days and intensive 5 to 7 days come from Flexport. TSCA +{H.delayDays.tsca} days is a working guess.</p>
      <p><b>TSCA.</b> CBP holds TSCA cargo {H.tscaLimitHours} hours at most. After that it can send the cargo to EPA, the Administrator (19 CFR 12.122(d)). It can release the cargo under bond while the paperwork is fixed (19 CFR 12.123(b)).</p>
      <p><b>D&amp;D projection.</b> Runs the terminal and carrier clocks to the projected release plus {C.lifecycle.drayDays} day of dray.</p>
      <p>Demo data. Every company, carrier and number here is made up.</p>
    </HowItWorks>
  </Page>;
}
