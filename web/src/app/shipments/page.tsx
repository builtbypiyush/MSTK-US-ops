import Link from 'next/link';
import { redirect } from 'next/navigation';
import { PageHeader, Card, Chip } from '@/components/ui';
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
  const w = stuck[0], closed = cards.filter(c => c.step === 'pod').length, live = cards.length - closed;
  const head = w ? `${stuck.length} container${stuck.length > 1 ? 's are' : ' is'} past the step limit, worst ${w.container}: ${w.daysInStep} days ${inStep(w)} against a ${w.limit}-day ${w.step === 'sailed' ? 'standard' : 'limit'}, ${laneShort(v, w.lane)}.`
    : `All ${live} open containers are inside their step limits.`;
  // stuck containers grouped by BL (one hold or one vessel usually explains all of them)
  const groups = [...new Set(stuck.map(c => c.bl))].map(b => ({ bl: b, cs: stuck.filter(c => c.bl === b) }));
  const limitText = (l: unknown) => (typeof l === 'number' ? `≤${l}d` : l === 'ocean' ? 'lane std' : l === 'drayTransit' ? 'transit' : l === 'linehaul' ? 'linehaul' : '');
  return <div className="sb-wide">
    <PageHeader eyebrow={`Shipments · data to ${fmtDate(v.asOf)}`} title={head}
      sub={<>{live} containers in flight, {closed} closed with POD in. A card turns red when it sits in a step longer than the day limit for the next step; the number is days over.</>} />

    <div className="desk">
      <div className="sb-board" role="list" aria-label="Shipment board, one column per step" style={{ gridTemplateColumns: cols.map(c => (c.cs.length ? 'minmax(0,1fr)' : 'minmax(0,.45fr)')).join(' ') }}>
        {cols.map(({ s, cs }, i) => { const n = cs.filter(c => c.stuck).length;
          return <section key={s} className={`sb-col ${cs.length ? '' : 'empty'}`} role="listitem">
            <h3><span className="code">{i + 1}</span>{STEP_LABEL[s]}<small><b className={n ? 'tx-bad' : ''}>{cs.length}</b>{n ? <span className="tx-bad"> · {n} stuck</span> : null}</small>
              <small className="muted">{i + 1 < STEPS.length ? `next ${limitText(v.C.lifecycle.stepLimits[STEPS[i + 1] as keyof typeof v.C.lifecycle.stepLimits])}` : 'closed'}</small></h3>
            <Cards cs={cs} />
          </section>; })}
      </div>
    </div>

    <div className="mob">
      {cols.map(({ s, cs }, i) => { const n = cs.filter(c => c.stuck).length;
        return <details key={s} className="item" open={n > 0}>
          <summary><i className={`dot ${n ? 'bad' : cs.length ? 'good' : 'none'}`} /><span><span className="code">{i + 1}</span><b>{STEP_LABEL[s]}</b></span>
            <span className="k">{cs.length}{n ? <small className="tx-bad">{n} stuck</small> : null}</span></summary>
          <div className="body"><Cards cs={cs} /></div>
        </details>; })}
    </div>

    <Card title="Stuck now" sub={stuck.length ? `${stuck.length} containers on ${groups.length} BL${groups.length > 1 ? 's' : ''}` : 'none'}>
      {groups.length ? <ul className="sb-stuck">{groups.map(g => { const c = g.cs[0], b = bl.get(g.bl)!;
        return <li key={g.bl}>
          <div><Link href={`/shipments/${g.bl}`} prefetch={false}><b>BL {g.bl}</b></Link> <span className="muted">· {laneShort(v, b.lane)}</span>
            <div className="why" style={{ margin: '2px 0 0' }}>{g.cs.length} container{g.cs.length > 1 ? 's' : ''} {c.daysInStep} days {inStep(c)}, limit {c.limit} days before {STEP_LABEL[c.next!]?.toLowerCase()}. <I title="Stuck rule" info={boardInfo(c, v)} /></div>
            <div className="muted sb-ids">{g.cs.map(x => x.container).join(', ')}</div></div>
          <Chip tone="bad">{c.over}d over</Chip>
        </li>; })}</ul> : <p className="read">Nothing is past its step limit.</p>}
    </Card>
    <p className="read muted">Demo data. Step limits are in Settings; the ocean limit is each lane's standard transit.</p>
  </div>;
}
