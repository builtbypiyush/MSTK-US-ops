import type { ReactNode } from 'react';
// Map-first page: the map takes about 70% of the width, the places sit in a list beside it.
export function Atlas({ map, children, below }: { map: ReactNode; children: ReactNode; below?: ReactNode }) {
  return <>
    <div className="atlas"><div className="atlas-map">{map}</div><aside className="atlas-side">{children}</aside></div>
    {below ? <div className="atlas-below">{below}</div> : null}
  </>;
}
export function Item({ id, open, dot, code, title, sub, k, ksub, children }: { id: string; open?: boolean; dot: string; code?: string; title: ReactNode; sub?: ReactNode; k?: ReactNode; ksub?: ReactNode; children: ReactNode }) {
  return <details className="item" id={id} open={open}>
    <summary><i className={`dot ${dot}`} /><span>{code ? <span className="code">{code}</span> : null}<b>{title}</b>{sub ? <small>{sub}</small> : null}</span><span className="k">{k}{ksub ? <small>{ksub}</small> : null}</span></summary>
    <div className="body">{children}</div>
  </details>;
}
export function KV({ rows }: { rows: [ReactNode, ReactNode][] }) {
  return <dl className="kv">{rows.map(([a, b], i) => <div key={i} style={{ display: 'contents' }}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>;
}
