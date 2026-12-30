/* Kit: the one page skeleton every page shares (rework). Server components; no client JS except the nav.
 *
 * <Page icon="free-time" eyebrow="Free time" meta="data to 28 Dec" title="..." sub="..." right={<button/>} nums={[...]}>
 *   ...sections...
 * </Page>
 *   Order is fixed: eyebrow (icon, page name, meta), title (a finding, max 10 words), one-line sub, the number strip, then sections.
 *   nums: up to 4 { label, value, tone?, sub?, help? }  (help = a <Help> or an engine (i) <I>; sits beside the label)
 *
 * <Section title="Queue" count="12 of 20" hint="short muted line" open id icon="today">...</Section>
 *   Collapsible. Pass `open` on the first section of a page only. `flat` renders it without the toggle (for maps and boards).
 * <HowItWorks>...</HowItWorks>   collapsed "How this works" section for the bottom of a page: rules, tariffs, sources, legends.
 * <Help title="Colour">two short lines</Help>   the ? popover, beside the thing it explains. Phrasing content only inside it
 *   (text, <b>, <span className="kq-l"> for a line); it can sit inside a <p>, an <h1> or a row summary.
 * <Term k="LFD" />  short form with a ? glossary popover the first time it appears on the page (later uses render plain).
 *   <Term k="LFD">carrier LFD</Term> shows custom text; `always` forces the ?; `plain` never shows it (dotted underline + hover title).
 *   GLOSSARY holds every definition; add a key there, never inline.
 * <Line id open tone="bad" code="NSA→HOU" title="TSCA hold, 4 boxes" aside="62/100" k="$2,400" ksub="at stake">detail, action, why, evidence</Line>
 *   One row, one line collapsed: code, short finding, the one number. `aside` is an optional second, muted column (lane health). Everything else goes inside.
 *   Never put a <Term> or <Help> inside a Page title (h1): glossary marks go in the sub and the body.
 * <Why items={[...]} />   a plain evidence list for inside a Line.
 * Icons: <Ico name="customs" /> from components/Icons (lucide-react, 16px, currentColor).
 * Tones: 'good' | 'warn' | 'bad' | 'muted'. CSS lives in globals.css under "rework: kit" (classes kt-*).
 */
import { cache, type ReactNode } from 'react';
import { Ico, type IconName } from './Icons';
import Pop from './Pop';

export type KTone = 'good' | 'warn' | 'bad' | 'muted';

// ---------------------------------------------------------------- glossary
export const GLOSSARY: Record<string, [name: string, def: string]> = {
  LFD: ['Last free day', 'After it, the carrier or the terminal charges a fee every day.'],
  BL: ['Bill of lading', "The carrier's receipt for one shipment. One BL can cover several containers."],
  ISF: ['Importer Security Filing (10+2)', 'Due to US Customs 24 hours before the ship loads abroad. Late filing risks a $5,000 penalty.'],
  TSCA: ['Toxic Substances Control Act', 'Every chemical import needs a TSCA certification. A wrong one and Customs holds the cargo.'],
  'D&D': ['Demurrage and detention', 'Daily charges once free time ends: demurrage while the box sits at the port, detention while it is out.'],
  OTD: ['On-time delivery', 'Orders delivered by the promise date, as a share of all orders delivered.'],
  'ETA-5': ['The document gate', 'Five days before the ship arrives. Every paper should be clean by then so Customs can release on arrival.'],
  '3PL': ['Third-party warehouse', 'Containers are unpacked here; orders leave by truck to the plant.'],
  Dray: ['Drayage', 'The short truck move of a container from the port to the 3PL, and the empty back.'],
  L1: ['Escalation level 1', 'The shift desk owns it.'],
  L2: ['Escalation level 2', 'Escalated to the ops lead.'],
  L3: ['Escalation level 3', 'Escalated to the business head.'],
  'L1-L3': ['Escalation', 'L1: the shift desk owns it. L2: the ops lead. L3: the business head.'],
  SOC: ['Shipper-owned container', "A tank the shipper owns or leases. It pays the lessor's daily rate, not the carrier's."],
  POD: ['Proof of delivery', "The signed receipt from the customer's dock."],
  CBP: ['US Customs and Border Protection', 'Releases or holds every import.'],
  EPA: ['Environmental Protection Agency', 'Takes over a TSCA hold CBP cannot clear in 48 hours.'],
  ACE: ['Automated Commercial Environment', 'The US Customs system the broker files in.'],
  'OS&D': ['Over, short and damaged', 'A delivery that did not match the order.'],
  FTL: ['Full truckload', 'One load, one truck.'],
  LTL: ['Less than truckload', 'The load shares a truck. Weight or class can be changed on the invoice later.'],
  SLA: ['Service level', 'The hours the desk has to act before the row counts as late.'],
  Tier: ['Rank group on Today', 'Holds first. Then late orders, cost clocks, paperwork.'],
  Devan: ['Devan', 'Unpack a container at the 3PL.'],
  HTS: ['Harmonized Tariff Schedule code', 'The code that sets the duty.'],
  CoA: ['Certificate of analysis', "The maker's test results for the batch."],
  SDS: ['Safety data sheet', 'Hazards, handling and first aid for the chemical.'],
  'CI/PL': ['Commercial invoice and packing list', 'What was sold, at what price, and how it is packed.'],
  '20DV': ['20 ft dry container', 'The standard box for drums and IBCs.'],
  ISO: ['ISO tank', 'A tank container for bulk liquid.'],
  Health: ['Lane health', 'Score out of 100 from on time, D&D, documents, tenders and invoices. Needs 8 deliveries in 28 days.'],
  'First tender': ['First carrier accepted', 'Loads the first carrier asked took, out of loads offered. Every rejection costs hours.'],
  Slack: ['Slack', 'Days between predicted delivery and the promise. Below 0 means the order lands late.'],
  Promise: ['Promise date', 'The delivery date given to the customer.'],
  'Kept slot': ['Kept slot', 'One of 3 places on Today held for the oldest rows past their SLA.'],
  RCA: ['Root cause analysis', 'Which leg made each late order late, and whose fault it was.'],
  AEEA: ['Aminoethylethanolamine', 'An amine used in coatings and resins. TSCA-subject.'],
  HEDP: ['Etidronic acid', 'A phosphonate for water treatment.'],
  ATMP: ['Amino tris(methylene phosphonic acid)', 'A phosphonate for water treatment.'],
  MEA: ['Monoethanolamine', 'MEA triazine is an H2S scavenger for oilfield use.'],
  DG: ['Dangerous goods declaration', 'UN number, hazard class and packing group for hazmat cargo.'],
  Linehaul: ['Linehaul', 'The truck leg from the 3PL to the plant.'],
  'Rate card': ['Rate card', 'The extra charges a vendor may bill, and the price of each, agreed up front.'],
  Accessorial: ['Accessorial', 'A charge on top of the base rate: chassis days, waiting, hazmat and the like.'],
  Fault: ['Fault', 'Whose doing a late leg or a cost line was: Mstack, the vendor, or external.'],
  Flag: ['Flag', 'One carrier on one lane, or one cause at one counterparty, repeating inside a short window. The count and window are in Settings.'],
  Pts: ['Percentage points', 'Share of all deliveries in the window. 1 point is 1 delivery in every 100.'],
  'Launch gate': ['Launch gate', 'The 8 checks a new lane must pass before it takes its first booking.'],
  Tag: ['Source tag', 'FACT: published. INFERENCE: worked out from facts. HYPOTHESIS: a range to test. ASSUMPTION: picked for the demo.'],
};

/** per request: the terms already explained on this page */
const seen = cache(() => new Set<string>());

/** the ? popover (phrasing content, safe inside a sentence or a row summary) */
export function Help({ title, children, label = '?' }: { title?: ReactNode; children: ReactNode; label?: string }) {
  return <Pop title={title} label={label} aria={typeof title === 'string' ? `What ${title} means` : undefined}>{children}</Pop>;
}

/** short form + glossary ? the first time on a page */
export function Term({ k, children, plain, always }: { k: string; children?: ReactNode; plain?: boolean; always?: boolean }) {
  const g = GLOSSARY[k];
  const text = children ?? k;
  if (!g) return <>{text}</>;
  if (plain) return <span className="kt-term" title={`${g[0]}. ${g[1]}`}>{text}</span>;
  const s = seen();
  if (!always && s.has(k)) return <>{text}</>;
  s.add(k);
  return <span className="kt-term">{text}<Help title={g[0]}>{g[1]}</Help></span>;
}

// ---------------------------------------------------------------- skeleton
export type Num = { label: ReactNode; value: ReactNode; tone?: KTone; sub?: ReactNode; help?: ReactNode };

export function Nums({ items }: { items: Num[] }) {
  return <dl className={`kt-nums n${Math.min(items.length, 4)}`} style={{ ['--n' as string]: Math.min(items.length, 4) }}>{items.slice(0, 4).map((n, i) => <div key={i}>
    <dt>{n.label}{n.help}</dt>
    <dd className={n.tone && n.tone !== 'muted' ? `tx-${n.tone}` : undefined}>{n.value}</dd>
    {n.sub ? <dd className="kt-ns">{n.sub}</dd> : null}
  </div>)}</dl>;
}

export function Page({ icon, eyebrow, meta, title, sub, right, nums, children, className }: {
  icon?: IconName; eyebrow: string; meta?: ReactNode; title: ReactNode; sub?: ReactNode; right?: ReactNode; nums?: Num[]; children?: ReactNode; className?: string;
}) {
  return <div className={`kt ${className ?? ''}`}>
    <header className="kt-h">
      <div className="kt-eye">{icon ? <Ico name={icon} size={15} /> : null}<span>{eyebrow}</span>{meta ? <span className="kt-meta">{meta}</span> : null}</div>
      <div className="kt-tr"><h1>{title}</h1>{right ? <div className="kt-right">{right}</div> : null}</div>
      {sub ? <p className="kt-sub">{sub}</p> : null}
    </header>
    {nums?.length ? <Nums items={nums} /> : null}
    {children}
  </div>;
}

export function Section({ title, count, hint, open, id, icon, flat, children, className }: {
  title: ReactNode; count?: ReactNode; hint?: ReactNode; open?: boolean; id?: string; icon?: IconName; flat?: boolean; children: ReactNode; className?: string;
}) {
  const head = <>{icon ? <Ico name={icon} /> : null}<h2>{title}</h2>{count != null && count !== '' ? <span className="kt-cnt">{count}</span> : null}
    {hint ? <span className="kt-hint">{hint}</span> : null}</>;
  if (flat) return <section className={`kt-sec flat ${className ?? ''}`} id={id}><div className="kt-sh">{head}</div><div className="kt-sb">{children}</div></section>;
  return <details className={`kt-sec ${className ?? ''}`} id={id} open={open}>
    <summary className="kt-sh">{head}<span className="kt-chev" aria-hidden="true" /></summary>
    <div className="kt-sb">{children}</div>
  </details>;
}

export function HowItWorks({ children, id = 'how' }: { children: ReactNode; id?: string }) {
  return <Section title="How this works" id={id} className="kt-how">{children}</Section>;
}

// ---------------------------------------------------------------- rows
export function Line({ id, open, tone = 'muted', code, title, aside, k, ksub, children, className }: {
  id?: string; open?: boolean; tone?: KTone | 'none'; code?: ReactNode; title: ReactNode; aside?: ReactNode; k?: ReactNode; ksub?: ReactNode; children?: ReactNode; className?: string;
}) {
  const head = <><i className={`kt-dot ${tone}`} />{code != null ? <span className="kt-code">{code}</span> : null}<span className="kt-lt">{title}</span>
    {aside != null ? <span className="kt-as">{aside}</span> : null}
    <span className="kt-k">{k}{ksub ? <small>{ksub}</small> : null}</span></>;
  if (!children) return <div className={`kt-line static ${className ?? ''}`} id={id}><div className="kt-ls">{head}</div></div>;
  return <details className={`kt-line ${className ?? ''}`} id={id} open={open}>
    <summary className="kt-ls">{head}<span className="kt-chev" aria-hidden="true" /></summary>
    <div className="kt-lb">{children}</div>
  </details>;
}

export function Why({ items, lead }: { items: ReactNode[]; lead?: ReactNode }) {
  if (!items.length && !lead) return null;
  return <ul className="kt-why">{lead ? <li className="lead">{lead}</li> : null}{items.map((w, i) => <li key={i}>{w}</li>)}</ul>;
}

/** a small label: value list for inside rows (two columns on desktop) */
export function Facts({ rows }: { rows: [ReactNode, ReactNode][] }) {
  return <dl className="kt-facts">{rows.map(([a, b], i) => <div key={i}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>;
}

/** strip a date range and trailing ids from an engine title, for one-line rows: 'Lonestar ... 5 of 11 bulk tenders, Houston to Midland, 14 Dec to 20 Dec' -> '..., Houston to Midland' */
export const shortTitle = (t: string) => t.replace(/, \d+ \w{3} to \d+ \w{3}$/, '');
