import { apiGet, type ApiOpts } from './api-client';

/**
 * Support tickets, mirrored into SAM from the retention platform.
 *
 * Read-only everywhere: the retention team owns these records. SAM shows
 * them against the customer they belong to and to the SAM who owns that
 * customer; nothing here writes back.
 */

export type TicketRow = {
  id: string;
  /** Their id, e.g. "COMP260806332822". */
  complaintNo: string;
  status: string;
  isOpen: boolean;
  priority: string | null;
  category: string | null;
  description: string | null;
  assignedTo: string | null;
  raisedAt: string;
  lastUpdatedAt: string | null;
  closedAt: string | null;
  ageHours: number | null;
  riskLevel: string | null;
  /** Their `repeat` block flagged this as a repeat or a reopen. */
  isRepeat: boolean;
  customer: {
    id: string;
    clientName: string;
    companyName: string | null;
    circuitId: string | null;
  } | null;
  samOwner: { id: string; name: string } | null;
};

export type TicketStatusFilter = 'open' | 'closed' | 'all';

export type TicketList = {
  status: TicketStatusFilter;
  rows: TicketRow[];
  /** Counts are of everything in scope — they do not shrink as you filter. */
  counts: { open: number; total: number };
};

export type AccountTicketView = {
  summary: {
    openCount: number;
    last30dCount: number;
    lifetimeCount: number;
    lastRaisedAt: string | null;
    riskLevel: string | null;
    theirPriority: string | null;
    theirPlan: string | null;
    accountManager: string | null;
    expiryDate: string | null;
    /** Null means we have never successfully pulled — counts aren't real. */
    syncedAt: string | null;
    syncError: string | null;
  } | null;
  tickets: TicketRow[];
};

export function getTickets(
  filters: { status?: TicketStatusFilter } = {},
  opts: ApiOpts = {},
) {
  const qs = filters.status ? `?status=${filters.status}` : '';
  return apiGet<TicketList>(`/tickets${qs}`, opts);
}

export type TicketRemark = {
  type: string | null;
  remark: string;
  addedBy: string | null;
  addedOn: string | null;
  assignedTo: string | null;
};

export type TicketStatusChange = {
  oldStatus: string | null;
  newStatus: string | null;
  observedAt: string | null;
};

export type TicketDetail = {
  /** From SAM's mirror — always present, so the page renders even when the
   *  retention platform is unreachable. */
  ticket: TicketRow;
  /** Fetched live: remarks and history are not mirrored. */
  detail: {
    remarks: TicketRemark[];
    statusHistory: TicketStatusChange[];
    bandwidthMbps: number | null;
    subType: string | null;
    riskUrgencyTags: string | null;
  } | null;
  /** Why `detail` is null — shown instead of an empty panel. */
  detailError: string | null;
};

export function getTicketDetail(complaintNo: string, opts: ApiOpts = {}) {
  return apiGet<TicketDetail>(`/tickets/${encodeURIComponent(complaintNo)}`, opts);
}

export function getAccountTickets(accountId: string, opts: ApiOpts = {}) {
  return apiGet<AccountTicketView>(`/tickets/account/${accountId}`, opts);
}

// ── presentation helpers ───────────────────────────────────────────────

/** P1 is their most urgent. Unknown tiers render neutral rather than alarming. */
export function priorityTone(priority: string | null): 'red' | 'orange' | 'amber' | 'gray' {
  switch ((priority ?? '').toUpperCase()) {
    case 'P1': return 'red';
    case 'P2': return 'orange';
    case 'P3': return 'amber';
    default:   return 'gray';
  }
}

export function riskTone(level: string | null): 'red' | 'amber' | 'emerald' | 'gray' {
  switch ((level ?? '').toLowerCase()) {
    case 'high':   return 'red';
    case 'medium': return 'amber';
    case 'low':    return 'emerald';
    default:       return 'gray';
  }
}

/**
 * How long a ticket has been open, from its raised time.
 *
 * Deliberately not their `age_hours`: for an open ticket that number was
 * computed when the sync ran, so it would quietly understate the wait by up
 * to half an hour. For a closed ticket it IS the final figure, so that one
 * is used as given.
 */
export function ticketAge(row: TicketRow, now: Date = new Date()): string {
  // A closed ticket with no age from them is unknown, not zero — "1m" would
  // be a number we invented.
  if (!row.isOpen && row.ageHours === null) return '—';
  const hours = row.isOpen
    ? (now.getTime() - new Date(row.raisedAt).getTime()) / 3_600_000
    : (row.ageHours ?? 0);
  if (!Number.isFinite(hours) || hours < 0) return '—';
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))}m`;
  if (hours < 48) return `${Math.round(hours)}h`;
  return `${Math.round(hours / 24)}d`;
}

/**
 * Hours since the last successful pull, or null if there has never been one.
 *
 * Lives here rather than in a component because reading the clock during
 * render is impure: the value would differ between the server HTML and the
 * first client render, and drift on every re-render after that. Callers read
 * it once, where they fetch.
 */
export function staleHours(syncedAt: string | null | undefined, now: Date = new Date()): number | null {
  if (!syncedAt) return null;
  const then = new Date(syncedAt).getTime();
  if (Number.isNaN(then)) return null;
  return (now.getTime() - then) / 3_600_000;
}
