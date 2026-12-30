import type { ReactNode } from 'react';

export type Tone = 'good' | 'warn' | 'bad' | 'info' | 'none';
// map tones: muted is for idle or context items
// one place that maps every engine band to a tone
export function toneOf(kind: 'band' | 'higher' | 'lower', v: number | string | null | undefined, good?: number, bad?: number): Tone {
  if (v == null) return 'none';
  if (kind === 'band') return v === 'green' ? 'good' : v === 'amber' ? 'warn' : v === 'red' ? 'bad' : 'none';
  const x = Number(v);
  if (kind === 'higher') return x >= good! ? 'good' : x <= bad! ? 'bad' : 'warn';
  return x <= good! ? 'good' : x >= bad! ? 'bad' : 'warn';
}
const BAND_WORD: Record<string, string> = { good: 'green', warn: 'amber', bad: 'red' };
export function Chip({ tone = 'none', children, plain }: { tone?: Tone; children: ReactNode; plain?: boolean }) {
  return <span className={`chip ${tone !== 'none' ? 't-' + tone : ''} ${plain ? 'plain' : ''}`}>{children}</span>;
}
export function BandChip({ band, score }: { band: string | null; score: number | null }) {
  if (band == null) return <Chip>no score yet</Chip>;
  const t = toneOf('band', band);
  return <Chip tone={t}>{BAND_WORD[t]}, {score}/100</Chip>;
}
// (i) text shows dates as people say them: 2026-12-24 -> 24 Dec, 2026-12-26T09:00 -> 26 Dec 09:00 (display only; engine strings stay ISO)
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const humanDates = (s: string) => s.replace(/\b(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}:\d{2})(?::\d{2})?)?\b/g,
  (_m, _y, mo, d, t) => `${Number(d)} ${MON[Number(mo) - 1] ?? mo}${t && t !== '00:00' ? ' ' + t : ''}`);
const hd = (x: ReactNode) => (typeof x === 'string' ? humanDates(x) : x);
// (i) disclosure: what a number means, the formula, the inputs and the arithmetic with this row's values
export function Explain({ title, formula, inputs, math, children }: { title: string; formula?: string; inputs?: [ReactNode, ReactNode][]; math?: string; children?: ReactNode }) {
  return <details className="ex"><summary aria-label={`How ${title} is worked out`}>i</summary>
    <div className="pop"><b>{title}</b>{children ? <div>{hd(children)}</div> : null}{formula ? <code>{humanDates(formula.replace(/First-tender acceptance/g, 'First carrier accepted'))}</code> : null}
      {inputs?.length ? <dl className="kv">{inputs.map(([a, b], i) => <div key={i} style={{ display: 'contents' }}><dt>{hd(a)}</dt><dd>{hd(b)}</dd></div>)}</dl> : null}
      {math ? <code className="math">{humanDates(math)}</code> : null}</div></details>;
}
export function Tile({ label, value, sub, explain, tone }: { label: string; value: ReactNode; sub?: ReactNode; explain?: ReactNode; tone?: Tone }) {
  return <div className="tile"><div className="l">{label}{explain}</div><div className={`v ${tone && tone !== 'none' ? 'tx-' + tone : ''}`}>{value}</div>{sub ? <div className="s">{sub}</div> : null}</div>;
}
export function Card({ title, sub, children, id }: { title?: ReactNode; sub?: ReactNode; children: ReactNode; id?: string }) {
  return <section className="card" id={id}>{title ? <h2>{title}{sub ? <small>{sub}</small> : null}</h2> : null}{children}</section>;
}
export function PageHeader({ eyebrow, title, sub, right }: { eyebrow: string; title: string; sub?: ReactNode; right?: ReactNode }) {
  return <header className="ph"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1>{sub ? <p>{sub}</p> : null}</div>{right ? <div>{right}</div> : null}</header>;
}
export function Bar({ parts }: { parts: { v: number; color: string; label?: string }[] }) {
  const t = parts.reduce((a, p) => a + p.v, 0) || 1;
  return <div className="bar" role="img" aria-label={parts.map(p => `${p.label || ''} ${Math.round(p.v / t * 100)}%`).join(', ')}>{parts.map((p, i) => <i key={i} style={{ width: `${p.v / t * 100}%`, background: p.color }} />)}</div>;
}
export function Hours({ rows, max, min = 0, color, label, fmt, target, targetLabel, values }: { rows: { h: number; v: number | null; tip: string; tone?: Tone }[]; max: number; min?: number; color?: string; label: string;
  fmt?: (n: number) => string; target?: number; targetLabel?: string; values?: boolean }) {
  const f = fmt || ((n: number) => String(Math.round(n * 10) / 10)), span = (max - min) || 1;
  const ht = (v: number) => Math.max(3, Math.min(100, (v - min) / span * 100));
  return <div role="img" aria-label={label} className="hrs">
    <div className="hrs-y"><span>{f(max)}</span><span>{f(min)}</span></div>
    <div className="hrs-p">
      <div className="hours">{rows.map(r => <div key={r.h} title={r.tip} style={{ height: `${r.v == null ? 2 : ht(r.v)}%`, background: r.tone && r.tone !== 'none' ? `var(--${r.tone})` : color || 'var(--seq-400)', opacity: r.v == null ? 0.3 : 1 }}>
        {values && r.v != null ? <b>{f(r.v)}</b> : null}</div>)}
        {target != null ? <i className="hrs-t" style={{ bottom: `${ht(target)}%` }}><span>{targetLabel || f(target)}</span></i> : null}</div>
      <div className="hours-l">{rows.map(r => <span key={r.h}>{r.h % 3 === 0 ? String(r.h % 24).padStart(2, '0') : ''}</span>)}</div>
    </div>
  </div>;
}
