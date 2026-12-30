// One Today row as a one-line collapsible: rank, short finding, the stake. Detail, action, why and evidence inside.
// Used by Today, the shipment page and anywhere a Today row is listed. Engine text only; no arithmetic.
import Link from 'next/link';
import { Line, Why, Term } from './Kit';
import { withTerms } from './Terms';
import { whoShort, flagShort, seg } from './Closers';
import { escText, slaText, freeDayText, alsoText, shipHref, holdShort, HOLD_LABEL } from './Cockpit';
import { usd, fmtDate, rowHref, type View, type TodayRow } from '@/lib/selectors';

const KIND_WORD: Record<string, string> = { exposure: 'exposure', at_risk: 'at risk', lost: 'lost' };
const dot = (s: string) => (/[.)]$/.test(s) ? s : s + '.');

/** the one number of a row, split for the Line: ['$1,200/day', 'lost'] */
export function stakeParts(r: Pick<TodayRow, 'stake' | 'stakeKind' | 'perDay'>): [string, string] | null {
  if (r.stakeKind === 'none') return null;
  return [`${usd(r.stake)}${r.perDay != null && r.perDay === r.stake ? '/day' : ''}`, KIND_WORD[r.stakeKind]];
}

/** 2 to 4 words for a row, for titles: 'TSCA hold', 'SO-10076 11 days short' */
export function rowWord(v: View, r: TodayRow) {
  switch (r.kind) {
    case 'hold': { const h = v.holds.find(x => x.id === r.hold); return `${h ? HOLD_LABEL[h.type] : 'Customs'} hold`; }
    case 'promise_risk': return `${r.order ?? r.subject.split(':')[1]} ${r.slack != null ? `${-r.slack} days short` : 'at risk'}`;
    case 'flag': { const f = v.flags.find(x => 'flag:' + x.key === r.subject); return f?.whoName ? `${f.whoName.split(' ')[0]} pattern` : 'a pattern'; }
    case 'past_lfd': return 'past carrier LFD';
    case 'lfd_soon': return 'LFD today';
    case 'detention': return 'empty due back';
    case 'tender': return 'truck not covered';
    case 'appt': return 'dock appointment';
    case 'pod': return 'POD missing';
    case 'osd': return 'OS&D claim';
    case 'isf_late': return 'late ISF';
    case 'doc_gap': return 'document gap';
    case 'invoice': return 'invoice over quote';
    default: return r.kind;
  }
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const TIER_GROUP: Record<number, string> = { 1: 'holds', 2: 'late orders', 3: 'cost clocks', 4: 'paperwork' };
/** engine why lines without the facts the row already says once ('Open 51h, L3' sits in the SLA line) */
const trimWhy = (w: string) => w.replace(/\. Open \d+(\.\d+)?h, L\d$/, '');
/** the rank rule in the tier words used everywhere: 'Tier 1, holds: ...' */
const rankRule = (r: TodayRow) => r.rankWhy.replace(/Tier (\d), [^:.]+:/g, (_, t) => `Tier ${t}, ${TIER_GROUP[+t]}:`);

/** A row title with the action first where there is one: 'Pull the dray to today or pay $300: booked a day after the LFD' */
export function rowTitle(v: View, r: TodayRow): string {
  const t = r.title.replace(/, \d+ \w{3} to \d+ \w{3}$/, ''), id = r.subject.split(':').slice(1).join(':');
  switch (r.kind) {
    case 'hold': {
      const h = v.holds.find(x => x.id === r.hold); if (!h) return t;
      const b = v.db.bills.find(x => x.id === h.bl), city = b ? v.sites[v.db.lanes.find(l => l.id === b.lane)?.port ?? '']?.city ?? '' : '';
      const prod = b ? (v.db.products.find(p => p.id === b.product)?.name ?? '').split(' (')[0] : '';
      const n = h.containers.length, what = `${n}${prod ? ` ${prod}` : ''} ${n === 1 ? 'box' : 'boxes'} at ${city}`;
      return h.type === 'tsca' ? `Refile the TSCA cert: ${what}` : h.type === 'docs' ? `Send the broker clean papers: ${what}` : `Get the exam date: ${what}`;
    }
    case 'promise_risk': {
      const st = r.why.map(w => w.match(/^(.+?) 3PL holds (\d+ \w+) .*ship part of the order from stock/)).find(Boolean);
      return st ? `Ship ${st[2]} from ${st[1]} stock: ${r.order ?? id}, ${r.slack != null ? `${-r.slack} days short` : 'at risk'}` : t;
    }
    case 'flag': {
      const f = v.flags.find(x => 'flag:' + x.key === r.subject); if (!f) return t;
      const who = whoShort(f.whoName), what = f.cause === 'tender_rejected' ? `rejected ${f.events}${f.of ? ` of its ${f.of}` : ''} tenders${f.lane ? `, ${seg(v, f.lane)}` : ''}`
        : flagShort(f).split(' ').slice(0, -(who.split(' ').length + 1)).join(' ');
      return `Brief ${who}: ${what}`;
    }
    case 'past_lfd': { const n = r.clocks?.containers ?? 1; return `Pull ${n === 1 ? 'the box' : `${n} boxes`} now: past carrier LFD, BL ${r.bl ?? id}`; }
    case 'lfd_soon': {
      const m = t.match(/^(.*): (pull .*)$/i);
      return m ? `${cap(m[2].replace(/^pull it/i, 'pull the dray'))}: ${m[1].replace(/^Dray booked [^,]+, /, 'booked ')}` : `Book a dray before the LFD: BL ${r.bl ?? id}`;
    }
    case 'detention': { const due = r.why.map(w => w.match(/^Detention LFD (.+)$/)).find(Boolean); return `Return the empty${due ? ` by ${due[1]}` : ''}: BL ${r.bl ?? id}`; }
    case 'appt': { const m = t.match(/^Appointment not confirmed, ([^:]+): (.*)$/); return m ? `Confirm the dock appointment, ${m[1]}: ${m[2]}` : t; }
    case 'pod': return t.replace(/^POD missing: /, 'Chase the POD: ');
    case 'isf_late': return t.replace(/^ISF filed late: /, 'Log the late ISF with the broker: ');
    case 'invoice': { const m = t.match(/^Invoice (\S+) from (.+): (.+)$/); return m ? `Dispute ${m[1]}: ${m[2]}, ${m[3]}` : t; }
    default: return t;
  }
}

/** the detail lines of a row (no rank, no title): the SLA clock and owner once, the action, the evidence, the rank rule once */
export function RowBody({ v, r, here }: { v: View; r: TodayRow; here?: boolean }) {
  const sla = slaText(r), k = r.clocks, also = alsoText(v, r), sh = shipHref(r);
  const h = r.kind === 'hold' ? v.holds.find(x => x.id === r.hold) : undefined;
  const hs = h ? holdShort(v, h) : null;
  const holdLine = r.heldNote ? (hs ?? r.heldNote.split('. ').slice(0, 2).join('. ')) : null;
  const skip = (w: string) => (!!r.heldNote && dot(w) === dot(r.heldNote)) || (!!hs && /^Hard limit: /.test(w));
  return <>
    {sla || r.escalation || r.keptSlot ? <p className="muted">{r.keptSlot ? <><Term k="Kept slot">Kept slot</Term> · </> : null}{sla ? <span className={r.pastSla ? 'tx-bad' : ''}>{cap(sla)}</span> : null}{sla && r.escalation ? ' · ' : ''}{r.escalation ? escText(r.escalation) : ''}</p> : null}
    {holdLine ? <p className="act">{withTerms(dot(holdLine))} {h ? <Link href={`/customs#${h.bl}`} prefetch={false}>What to do, on Customs</Link> : null}</p>
      : k ? <p className="act">Carrier <Term k="LFD" /> {fmtDate(k.carrierLfd)}, {freeDayText(k)}. Terminal LFD {fmtDate(k.terminalLfd)}.</p> : null}
    {also ? <p>{dot(also)}</p> : null}
    <Why items={[...r.why.filter(w => !skip(w)).map(w => withTerms(dot(trimWhy(holdLine || !k ? w : w.replace(/, carrier LFD \d+ \w{3}(?=;|$)/, ''))))), ...(r.folded.length && !r.members?.length ? [`Folded in: ${r.folded.map(f => f.title).join('; ')}.`] : [])]} />
    <p className="kt-rank">Why rank {r.rank}: {dot(rankRule(r))}</p>
    <div className="kt-links"><Link className="more" href={rowHref(r)} prefetch={false}>Open where it is handled</Link>
      {sh && !here ? <Link className="more" href={sh} prefetch={false}>Shipment</Link> : null}</div>
  </>;
}

/** here: the row is shown on its own shipment page (no Shipment link) */
export function QueueLine({ v, r, open, title, here }: { v: View; r: TodayRow; open?: boolean; title?: string; here?: boolean }) {
  const s = stakeParts(r);
  return <Line id={`r-${r.rank}`} open={open} tone={r.tier <= 2 ? 'bad' : 'warn'} code={r.rank} className={r.keptSlot ? 'kt-kept' : undefined}
    title={withTerms(title ?? rowTitle(v, r))}
    k={s ? <span className={r.tier <= 2 ? 'tx-bad' : ''}>{s[0]}</span> : <span className="muted">no $</span>}
    ksub={[s?.[1], r.keptSlot ? 'kept' : null].filter(Boolean).join(' · ') || undefined}>
    <RowBody v={v} r={r} here={here} />
  </Line>;
}
