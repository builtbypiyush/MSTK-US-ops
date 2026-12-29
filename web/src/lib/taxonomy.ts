// Single source of truth for issue types: the owning team and SLA hours. Ingest turns an email into one of these.
export const TEAMS = ['Broker / customs', 'Carrier', 'Dray', '3PL', 'Customer', 'Finance'] as const;
export type Team = (typeof TEAMS)[number];

export const TAXONOMY = {
  customs_hold:   { label: 'Customs hold', owner: 'Broker / customs', slaH: 24 },
  isf_late:       { label: 'ISF filed late', owner: 'Broker / customs', slaH: 4 },
  eta_slip:       { label: 'Vessel ETA slipped', owner: 'Carrier', slaH: 24 },
  tender_rejected:{ label: 'Tender rejected', owner: 'Carrier', slaH: 2 },
  pickup_late:    { label: 'Pickup running late', owner: 'Carrier', slaH: 2 },
  osd_claim:      { label: 'Damage on delivery', owner: 'Carrier', slaH: 48 },
  detention:      { label: 'Detention charged', owner: 'Dray', slaH: 8 },
  empty_late:     { label: 'Empty returned late', owner: '3PL', slaH: 24 },
  dock_refused:   { label: 'Truck turned away', owner: 'Customer', slaH: 8 },
  customer_query: { label: 'Where is my order', owner: 'Customer', slaH: 4 },
  invoice_dispute:{ label: 'Invoice to dispute', owner: 'Finance', slaH: 72 },
} as const satisfies Record<string, { label: string; owner: Team; slaH: number }>;
export type IssueType = keyof typeof TAXONOMY;

/** Email label (what the message is) -> issue type (what someone has to do), or null for a status update with nothing to do. */
export const ISSUE_OF_LABEL: Record<string, IssueType | null> = {
  hold_notice: 'customs_hold', hold_update: 'customs_hold', isf_late: 'isf_late', eta_change: 'eta_slip', tender_rejected: 'tender_rejected',
  pickup_late: 'pickup_late', osd: 'osd_claim', detention_notice: 'detention', empty_return: 'empty_late', dock_refused: 'dock_refused',
  customer_query: 'customer_query', invoice: 'invoice_dispute',
  arrival_notice: null, customs_release: null, hold_release: null, gate_out: null, devan_receipt: null, tender_accepted: null, appointment: null, pod: null, booking: null,
};
