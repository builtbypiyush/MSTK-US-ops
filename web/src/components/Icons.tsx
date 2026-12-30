// One icon per page, per value-chain step and per clock (lucide-react). Small and monochrome: wayfinding, not decoration.
// Server and client components both import from here, so the nav and the page eyebrow always show the same icon.
import {
  LayoutGrid, Map as MapIcon, Boxes, ListOrdered, Hourglass, FileCheck2, ShieldCheck, Truck, Receipt, GitBranch, Repeat, Inbox, Send, ClipboardCheck, BookOpen, Settings,
  Package, Ship, Anchor, Container, Warehouse, Factory, type LucideIcon,
} from 'lucide-react';

export const ICONS = {
  // pages
  overview: LayoutGrid, lanes: MapIcon, shipments: Boxes, today: ListOrdered,
  'free-time': Hourglass, documents: FileCheck2, customs: ShieldCheck, trucks: Truck,
  'freight-audit': Receipt, rca: GitBranch,
  patterns: Repeat, issues: Inbox, outbox: Send, readiness: ClipboardCheck, 'how-it-works': BookOpen, settings: Settings,
  // value chain, port to plant
  origin: Package, ocean: Ship, port: Anchor, dray: Container, '3pl': Warehouse, truck: Truck, plant: Factory,
} satisfies Record<string, LucideIcon>;
export type IconName = keyof typeof ICONS;

/** <Ico name="free-time" /> : 16px line icon in the current text colour */
export function Ico({ name, size = 16, className }: { name: IconName; size?: number; className?: string }) {
  const C = ICONS[name];
  return <C size={size} strokeWidth={1.75} aria-hidden="true" className={`ico ${className ?? ''}`} />;
}
