// Seed tables (SPEC section 2). Every table is an array of plain row objects after store.normalizeDb.
export type Site = { id: string; kind: 'origin_port' | 'us_port' | '3pl' | 'plant'; name: string; city: string; region: string; code: string | null;
  lat: number; lng: number; vendor: string | null; stock: { product: string; kg: number; note: string }[] };
/** code = the map chip code (PLT for the Houston plants, DLT for Dalton, whose id is ATL) */
export type DemandNode = { id: string; name: string; sites: string[]; code?: string };
export type Customer = { id: string; name: string; node: string; site: string; priority: 'A' | 'B' | 'C'; dock_open: string; dock_close: string; contact: string };
export type LaneRow = { id: string; name: string; origin: string; port: string; node: string; devan_site: string; products: string[]; status: 'live' | 'proposed';
  launch: ({ notes?: Record<string, string> } & Record<string, unknown>) | null };
export type Vendor = { id: string; name: string; type: string; scac: string | null; hazmat_classes: (number | string)[]; region: string; contact: string };
export type Product = { id: string; name: string; un: string | null; hazmat_class: string | null; pg: string | null; tsca_cert: 'positive' | 'negative'; hts: string;
  pack: 'drum' | 'ibc' | 'iso'; equipment: '20DV' | 'ISO'; usd_per_kg: number; origin: string };
export type OrderRow = { id: string; customer: string; product: string; lane: string; source: 'direct' | 'stock'; bl: string | null; qty_kg: number; value_usd: number;
  created_at: string; promise: string };
export type Bill = { id: string; lane: string; carrier: string; forwarder: string; broker: string; shipper: string; product: string; containers: number; kind: 'direct' | 'stock';
  order: string | null; vessel: string; voyage: string; booked_at: string; etd_planned: string; load_at: string; atd: string | null; booked_transit: number;
  eta_planned: string; eta_current: string; ata: string | null; isf_filed_at: string | null; free_days_bl: number | null };
export type Container = { id: string; bl: string; type: '20DV' | 'ISO'; packing: string; kg: number; devan_site: string; dray_vendor: string | null; dray_appt_at: string | null };
export type Step = 'booked' | 'cargo_ready' | 'gate_in' | 'sailed' | 'discharged' | 'released' | 'gate_out' | 'at_3pl' | 'devanned' | 'delivered' | 'pod' | 'empty_returned';
export type Milestone = { container: string; step: Step; seq: number; planned: string; actual: string | null };
export type DocType = 'isf' | 'ci_pl' | 'coa' | 'sds' | 'dg_decl' | 'tsca_cert' | 'hts';
export type DocRow = { id: string; bl: string; type: DocType; received_at: string | null; status: 'ok' | 'defect' | 'pending'; defect: string | null; defect_at: string | null;
  fixed_at: string | null; fields: { un?: string; cls?: string; pg?: string; cert_type?: string; code?: string } };
export type HoldRow = { id: string; bl: string; containers: string[]; type: 'xray' | 'intensive' | 'tsca' | 'docs'; opened_at: string; last_update_at: string | null;
  released_at: string | null; reason: string; fee_usd: number | null };
export type Leg = { id: string; order: string; container: string | null; from_site: string; to_site: string; mode: 'FTL' | 'LTL' | 'bulk'; carrier: string | null; quote_usd: number;
  need_pickup: string | null; pickup_planned_at: string | null; pickup_at: string | null; appt_at: string | null; appt_confirmed_at: string | null; arrived_at: string | null;
  delivered_at: string | null; refused: boolean; pod_at: string | null; osd: string | null; osd_note: string | null; claim_usd: number | null };
export type Tender = { id: string; leg: string; seq: number; carrier: string; sent_at: string; response: 'accepted' | 'rejected' | null; responded_at: string | null;
  minutes: number | null; pickup_offered: string | null };
export type InvoiceLine = { code: string; qty: number; rate: number; amount: number; desc: string };
export type Invoice = { id: string; vendor: string; kind: 'dray' | 'linehaul'; ref_kind: 'container' | 'leg'; ref: string; lane: string; issued_at: string; quote_usd: number;
  invoiced_usd: number; lines: InvoiceLine[]; status: 'open' | 'disputed' | 'paid' | 'credited'; resolved_at: string | null };
export type Message = { id: string; at: string; from_name: string; from_org: string; role: string; vendor: string | null; customer: string | null; subject: string; body: string;
  label: string; refs: { bl?: string; container?: string; order?: string; leg?: string; invoice?: string } };

export type Story = { title: string; bl?: string; order?: string; containers?: string[]; carrier?: string; lane?: string; orders?: string[]; legs?: string[];
  rejected?: string[]; container?: string; leg?: string; invoice?: string };
export type SeedMeta = { seed_as_of: string; now?: string; from?: string; isDemo?: boolean; seed?: number; company?: string; note?: string;
  stories?: Record<string, Story>; rebasedBy?: number; [k: string]: unknown };

/** Runtime state rows (empty in the seed; written by API routes only). */
export type Issue = { id: string; msg: string | null; type: string; owner: string; slaH: number; createdAt: string; status: 'open' | 'resolved';
  resolvedAt?: string; note?: string; notes?: { at: string; text: string }[]; source: 'rule' | 'ai'; confidence: number | null; summary: string;
  refs: Message['refs']; label?: string };
export type FlagRecord = { key: string; status: 'new' | 'cleared'; firstAt: string; lastAt: string; alerted?: boolean };
export type OutboxRow = { id: string; at: string; channel: 'slack' | 'telegram' | 'email'; to: string; subject: string; body: string;
  status: 'sent' | 'failed' | 'not_configured'; error?: string; ref?: string };
export type Activity = { at: string; kind: string; text: string; ref?: string };

export type EngineDb = {
  meta: SeedMeta; sites: Site[]; nodes: DemandNode[]; customers: Customer[]; lanes: LaneRow[]; vendors: Vendor[]; products: Product[];
  orders: OrderRow[]; bills: Bill[]; containers: Container[]; milestones: Milestone[]; documents: DocRow[]; holds: HoldRow[];
  truck_legs: Leg[]; tenders: Tender[]; invoices: Invoice[]; messages: Message[];
  issues?: Issue[]; flags?: FlagRecord[]; outbox?: OutboxRow[]; activity?: Activity[]; settings?: Record<string, unknown>;
};

/** Every computed object carries its (i): the formula, the inputs used, and the arithmetic as a string. */
export type Info = { f: string; inputs: Record<string, unknown>; calc: string };
