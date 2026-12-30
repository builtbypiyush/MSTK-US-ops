import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Page, Section, HowItWorks, Line, Term } from '@/components/Kit';
import { I, STEPS, STEP_LABEL, laneShort } from '@/components/Cockpit';
import { getDb } from '@/lib/store';
import { getEngine, fmtDate, type View } from '@/lib/selectors';
import type { Board } from '@/lib/engine';

export const dynamic = 'force-dynamic';

type Card = Board & { bl: string; lane: string; over: number | null };
const SHOWN = 10;   // cards shown per column before "more"

const boardInfo = (c: Card, v: View) => ({
  f: 'Current step = last step with an actual. Stuck = days in the current step > day limit of the next step (ocean and transit use the lane standard)',
  inputs: { step: c.step, entered: v.db.milestones.find(m => m.container === c.container && m.step === c.step)?.actual ?? null, next: c.next, limit: c.limit },
  calc: `${c.daysInStep} d in ${c.step} vs ${c.limit} d limit for ${c.next}: ${c.stuck ? `${c.over} d over` : 'inside the limit'}`,
});
const inStep = (c: Card) => (c.step === 'sailed' ? 'at sea' : `in ${STEP_LABEL[c.step!]?.toLowerCase() ?? c.step}`);

function CardRow({ c }: { c: Card }) {
  return <li><Link href={`/shipments/${c.container}`} prefetch={false} className={`sb-card ${c.stuck ? 'stuck' : ''}`}
    title={`${c.container} · BL ${c.bl} · ${c.daysInStep ?? 0} d ${inStep(c)}${c.limit != null ? `, limit ${c.limit} d` : ''}`}>
    <span>{c.container}</span><b>{c.stuck ? `+${c.over}d` : c.daysInStep != null ? `${c.daysInStep}d` : ''}</b></Link></li>;
}
function Cards({ cs }: { cs: Card[] }) {
  if (!cs.length) return <p className="sb-empty">None</p>;
  return <>
    <ul className="sb-cards">{cs.slice(0, SHOWN).map(c => <CardRow key={c.container} c={c} />)}</ul>
    {cs.length > SHOWN ? <details className="sb-more"><summary>{cs.length - SHOWN} more</summary><ul className="sb-cards">{cs.slice(SHOWN).map(c => <CardRow key={c.container} c={c} />)}</ul></details> : null}
  </>;
}

export default async function Shipments({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  const { order } = await searchParams;
  const v = getEngine(await getDb());
  if (order && v.orders[order]) redirect(`/shipments/${order}`);
  const bl = new Map(v.db.bills.map(b => [b.id, b]));
  const cards: Card[] = v.db.containers.map(c => { const b = v.containers[c.id].board, B = bl.get(c.bl)!;
    return { ...b, step: b.step ?? 'booked', bl: c.bl, lane: B.lane, over: b.stuck && b.daysInStep != null && b.limit != null ? b.daysInStep - b.limit : null }; });
  const col = (s: string) => cards.filter(c => c.step === s).sort((a, b) => Number(b.stuck) - Number(a.stuck) || (b.over ?? 0) - (a.over ?? 0) || (b.daysInStep ?? 0) - (a.daysInStep ?? 0) || a.container.localeCompare(b.container));
  const cols = STEPS.map(s => ({ s, cs: col(s), limit: v.C.lifecycle.stepLimits[s as keyof typeof v.C.lifecycle.stepLimits] }));
  const stuck = cards.filter(c => c.stuck).sort((a, b) => (b.over ?? 0) - (a.over ?? 0) || a.container.localeCompare(b.container));
  const w = stuck[0], closed = cards.filter(c => c.step === 'pod' || c.step === 'empty_returned').length, live = cards.length - closed;
  const title = w ? `${stuck.length} ${stuck.length === 1 ? 'box' : 'boxes'} past the step limit, worst ${w.over} ${w.over === 1 ? 'day' : 'days'} over.` : `All ${live} open boxes inside their step limits.`;
  // stuck containers grouped by BL (one hold or one vessel usually explains all of them)
  const groups = [...new Set(stuck.map(c => c.bl))].map(b => ({ bl: b, cs: stuck.filter(c => c.bl === b) }));
  const limitText = (l: unknown) => (typeof l === 'number' ? `≤${l}d` : l === 'ocean' ? 'lane std' : l === 'drayTransit' ? 'transit' : l === 'linehaul' ? 'linehaul' : '');
  const L = v.C.lifecycle.stepLimits as Record<string, unknown>;
  return <Page className="sb-wide" icon="shipments" eyebrow="Shipments" meta={`data to ${fmtDate(v.asOf)}`} title={title}
    sub={<>Every box by step, origin to <Term k="POD" />. Red cards sit past the limit.</>}
    nums={[
      { label: 'In flight', value: live, sub: 'booked to devanned' },
      { label: 'Past the limit', value: stuck.length, tone: stuck.length ? 'bad' : 'good', sub: `on ${groups.length} ${groups.length === 1 ? 'BL' : 'BLs'}` },
      { label: 'Worst', value: w ? `+${w.over}d` : 'none', tone: w ? 'bad' : 'good', sub: w ? `${w.container}, ${inStep(w)}` : undefined, help: w ? <I title="Stuck rule" info={boardInfo(w, v)} /> : undefined },
      { label: 'Through the 3PL', value: closed, sub: 'empty back or POD in' },
    ]}>
    <Section open title="Board" count={`${cols.filter(c => c.cs.length).length} of ${STEPS.length} steps in use`} hint="tap a card to open the box">
      <div className="desk">
        <div className="sb-board" role="list" aria-label="Shipment board, one column per step" style={{ gridTemplateColumns: cols.map(c => (c.cs.length ? 'minmax(0,1fr)' : 'minmax(0,.45fr)')).join(' ') }}>
          {cols.map(({ s, cs }, i) => { const n = cs.filter(c => c.stuck).length;
            return <section key={s} className={`sb-col ${cs.length ? '' : 'empty'}`} role="listitem">
              <h3><span className="code">{i + 1}</span>{STEP_LABEL[s]}<small><b className={n ? 'tx-bad' : ''}>{cs.length}</b>{n ? <span className="tx-bad"> · {n} stuck</span> : null}</small>
                <small className="muted">{i + 1 < STEPS.length ? `next ${limitText(L[STEPS[i + 1]])}` : 'closed'}</small></h3>
              <Cards cs={cs} />
            </section>; })}
        </div>
      </div>
      <div className="mob">
        {cols.filter(c => c.cs.length).map(({ s, cs }) => { const n = cs.filter(c => c.stuck).length, i = STEPS.indexOf(s);
          return <Line key={s} id={`step-${s}`} open={n > 0} tone={n ? 'bad' : 'good'} code={i + 1} title={STEP_LABEL[s]}
            k={cs.length} ksub={n ? `${n} stuck` : 'boxes'}><Cards cs={cs} /></Line>; })}
      </div>
    </Section>

    <Section title="Past the limit" count={stuck.length ? `${stuck.length} boxes on ${groups.length} ${groups.length === 1 ? 'BL' : 'BLs'}` : 'none'} hint="grouped by BL">
      {groups.length ? groups.map(g => { const c = g.cs[0], b = bl.get(g.bl)!;
        return <Line key={g.bl} id={`bl-${g.bl}`} tone="bad" code={<Term k="BL" plain>BL</Term>} title={`${g.bl}: ${g.cs.length} ${g.cs.length === 1 ? 'box' : 'boxes'} ${c.daysInStep} days ${inStep(c)}`}
          k={<span className="tx-bad">+{c.over}d</span>} ksub="over">
          <p className="muted">{laneShort(v, b.lane)}</p>
          <div className="kt-p">Limit {c.limit} days before {STEP_LABEL[c.next!]?.toLowerCase()}. <I title="Stuck rule" info={boardInfo(c, v)} /></div>
          <p className="la-ids">{g.cs.map((x, j) => <span key={x.container}>{j ? ', ' : ''}<Link href={`/shipments/${x.container}`} prefetch={false}>{x.container}</Link></span>)}</p>
          <div className="kt-links"><Link className="more" href={`/shipments/${g.bl}`} prefetch={false}>Open BL {g.bl}</Link></div>
        </Line>; }) : <p className="muted">Nothing is past its step limit.</p>}
    </Section>

    <HowItWorks>
      <p><b>Steps.</b> 12 steps from booking to <Term k="POD" />. A box sits in the last step with an actual date.</p>
      <p><b>Past the limit.</b> A card turns red when the box has spent longer in its step than the day limit for the next step. The number on a card is days in the step, or days over the limit when red.</p>
      <p><b>Limits.</b> Column heads show the limit for the next step. The ocean limit is each lane&rsquo;s standard transit; dray and linehaul use the lane&rsquo;s transit days. All limits are in Settings. Demo data.</p>
    </HowItWorks>
  </Page>;
}
