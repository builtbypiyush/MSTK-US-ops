// Shared bits for the Free time, Documents, Customs, Trucks, Freight audit and RCA pages (pages-B).
import type { ReactNode } from 'react';
import { Explain } from './ui';
import type { Info } from '@/lib/engine';

const words = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
/** 'Four' at the start of a sentence, '4' above ten */
export const Num = (n: number) => (n >= 0 && n <= 10 ? words[n] : String(n));
export const num = (n: number) => (n >= 0 && n <= 10 ? words[n].toLowerCase() : String(n));
export const plural = (n: number, one: string, many = one + 's') => (n === 1 ? one : many);

const label = (k: string) => k.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase();
const show = (x: unknown): string => {
  if (x == null) return 'none';
  if (Array.isArray(x)) return x.map(show).join(', ');
  if (typeof x === 'number') return x.toLocaleString('en-US', { maximumFractionDigits: 2 });
  if (typeof x === 'object') return Object.entries(x as Record<string, unknown>).map(([k, v]) => `${label(k)} ${show(v)}`).join('; ');
  return String(x);
};

/** (i) from the engine's info {f, inputs, calc}; nothing is recomputed here */
export function Ix({ title, info, children }: { title: string; info: Info | null | undefined; children?: ReactNode }) {
  if (!info) return null;
  return <Explain title={title} formula={info.f} inputs={Object.entries(info.inputs || {}).map(([k, v]) => [label(k), show(v)] as [ReactNode, ReactNode])} math={info.calc}>{children}</Explain>;
}

/** collapsible group: a dot, a title, a count and a value on the right */
export function Group({ id, title, sub, count, right, tone = 'none', open, children }: { id?: string; title: ReactNode; sub?: ReactNode; count?: ReactNode; right?: ReactNode;
  tone?: string; open?: boolean; children: ReactNode }) {
  return <details className="pb-grp" id={id} open={open}>
    <summary><i className={`dot ${tone === 'muted' ? 'none' : tone}`} /><span><b>{title}</b>{count != null ? <span className="pb-cnt">{count}</span> : null}{sub ? <small>{sub}</small> : null}</span>
      <span className="pb-r">{right}</span></summary>
    <div className="pb-gb">{children}</div>
  </details>;
}

/** 'today', 'tomorrow', 'in 3 days', 'yesterday', '2 days ago' */
export function whenText(d: number) {
  if (d === 0) return 'today'; if (d === 1) return 'tomorrow'; if (d === -1) return 'yesterday';
  return d > 1 ? `in ${d} days` : `${-d} days ago`;
}

export const LEG_NAME: Record<string, string> = { origin: 'Origin', export: 'Export', ocean: 'Ocean', customs: 'Customs', dray: 'Dray', devan: 'Devan', pickup: 'Pickup',
  linehaul: 'Linehaul', dock: 'Dock' };
export const CAUSE_NAME: Record<string, string> = { cargo_late: 'Cargo not ready', cutoff_missed: 'Cut-off missed', vessel_late: 'Vessel late', wrong_standard: 'Booked on a wrong transit standard',
  broker_slow: 'Broker slow to clear', exam: 'CBP exam', tsca: 'TSCA hold', docs: 'Document hold', dray_late: 'Dray late', devan_slow: 'Devan slow',
  tender_rejected: 'Truck tender rejected', pickup_late: 'Pickup late', transit_late: 'Linehaul transit late', dock_refused: 'Refused at the dock' };
export const FAULT_NAME: Record<string, string> = { mstack: 'Mstack', vendor: 'Vendor', external: 'External' };
