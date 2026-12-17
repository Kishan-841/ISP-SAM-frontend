import { env } from '../lib/env';
import { apiGet, type ApiOpts } from './api-client';

export type AccountOwner = {
  id: string;
  name: string;
  email: string;
  role: 'ADMIN' | 'SAM_HEAD' | 'SAM';
};

/**
 * Risk and ticket load for a customer, mirrored from the retention
 * platform and keyed to the account by circuit id (username as fallback).
 *
 * Absent when the retention sync has never reached this customer — which
 * is not the same as low risk, and must not be shown as such.
 */
export type AccountRisk = {
  riskLevel: string | null;
  riskUrgency: number | null;
  openCount: number;
  last30dCount: number;
  lifetimeCount: number;
  /** Null means never successfully read; the counts above are placeholders. */
  syncedAt: string | null;
};

/** High → 3 … unrated → 0, so a table can sort worst-first. Their levels are
 *  free text, so an unrecognised one ranks above "no rating at all" but
 *  below anything we understand. */
export function riskRank(risk: AccountRisk | null | undefined): number {
  if (!risk || !risk.syncedAt) return 0;
  switch ((risk.riskLevel ?? '').toLowerCase()) {
    case 'critical': return 4;
    case 'high': return 3;
    case 'medium': return 2;
    case 'low': return 1;
    default: return risk.riskLevel ? 1 : 0;
  }
}

export type Account = {
  id: string;
  clientName: string;
  kittyType: 'BASE' | 'NEW';
  /** Annual ₹ — Decimal serialised as a string. */
  currentArc: string;
  contractStatus:
    | 'ACTIVE'
    | 'EXPIRED'
    | 'TERMINATED'
    | 'PENDING'
    | 'PROBABLE_CHURN'
    | 'DISCONNECTING'
    | 'PENDING_QUICK_APPROVAL';
  lastMomDate: string | null;
  lastMeetingDate: string | null;
  onboardingDate: string;
  externalCrmId: string | null;
  // Added in P2.A — populated by Excel import.
  companyName?: string | null;
  email?: string | null;
  mobileNumber?: string | null;
  leadId?: string | null;
  currentPlan?: string | null;
  metadata?: Record<string, unknown> | null;
  /** From the retention platform. Null until the sync has read this one. */
  ticketSummary?: AccountRisk | null;
  // Added in P2.B — auto-generated codes + bandwidth + waterfall snapshot.
  customerCode?: string | null;
  circuitId?: string | null;
  bandwidthMbps?: number | null;
  startOfPeriodArc?: string | null;
  /** Free-form installation/service address. Populated by Excel import. */
  address?: string | null;
  /** City of the service address. Sent by the CRM on activation. */
  city?: string | null;
  /** GSTIN — 15-char Indian tax ID. Populated by Excel import. */
  gstNumber?: string | null;
  /** Primary IT/operations contact at the customer. */
  contactPersonName?: string | null;
  /** Business segmentation (e.g. "IT", "Developers"). */
  industryType?: string | null;
  /** Geographic / network zone (e.g. "Mundhwa"). */
  circle?: string | null;
  /** Internal Account Manager — distinct from `samOwner`. */
  accountManager?: string | null;
  /** Internal slug / username for the customer connection. */
  userName?: string | null;
  /** Comma-separated list of assigned IPs (free text). */
  ipDetails?: string | null;
  /** Current owner — null when the customer is unassigned (CRM-synced, awaiting triage). */
  samOwnerId?: string | null;
  samOwner?: AccountOwner | null;
  /**
   * For TERMINATED accounts, the ARC the customer was paying right
   * before the disconnection took effect (oldArc from the most recent
   * applied DISCONNECTION change). `null` for active accounts — they
   * use `currentArc` instead.
   */
  lastDisconnectionArc?: number | null;
};

export type OwnerFilter = 'mine' | 'unassigned' | 'team' | 'all';

export function getAccounts(
  filters: {
    kittyType?: 'BASE' | 'NEW';
    owner?: OwnerFilter;
    cursor?: string;
    limit?: number;
  } = {},
  opts: ApiOpts = {},
) {
  const params = new URLSearchParams();
  if (filters.kittyType) params.set('kittyType', filters.kittyType);
  if (filters.owner) params.set('owner', filters.owner);
  if (filters.cursor) params.set('cursor', filters.cursor);
  if (filters.limit) params.set('limit', String(filters.limit));
  const qs = params.toString();
  return apiGet<{ accounts: Account[]; nextCursor: string | null }>(
    `/accounts${qs ? `?${qs}` : ''}`,
    opts,
  );
}

export function getAccount(id: string, opts: ApiOpts = {}) {
  return apiGet<{ account: Account }>(`/accounts/${id}`, opts);
}

/**
 * Admin-only partial update of any editable field on a customer. Every
 * changed field is audit-logged on the backend with before/after + IP.
 *  - `undefined` keys are ignored
 *  - `null` clears the field (where nullable)
 */
export type AccountUpdatePatch = {
  clientName?: string;
  companyName?: string | null;
  mobileNumber?: string | null;
  email?: string | null;
  currentArc?: number;
  startOfPeriodArc?: number | null;
  contractStatus?: Account['contractStatus'];
  currentPlan?: string | null;
  bandwidthMbps?: number | null;
  customerCode?: string | null;
  circuitId?: string | null;
  address?: string | null;
  city?: string | null;
  gstNumber?: string | null;
  contactPersonName?: string | null;
  industryType?: string | null;
  circle?: string | null;
  accountManager?: string | null;
  userName?: string | null;
  ipDetails?: string | null;
  leadId?: string | null;
  externalCrmId?: string | null;
  onboardingDate?: string;
};

export async function updateAccount(
  id: string,
  patch: AccountUpdatePatch,
): Promise<{ account: Account; changedFields: string[] }> {
  const base = typeof window === 'undefined' ? env.internalApiBase : env.apiBase;
  const res = await fetch(`${base}/accounts/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
    cache: 'no-store',
  });
  if (!res.ok) {
    let detail = '';
    try {
      const body = (await res.json()) as { error?: string };
      detail = body.error ?? '';
    } catch {
      detail = await res.text();
    }
    throw new Error(detail || `Update failed (${res.status})`);
  }
  return (await res.json()) as { account: Account; changedFields: string[] };
}

/** Browser-side: assign (or unassign with samUserId=null) a customer. */
export async function assignAccount(
  id: string,
  samUserId: string | null,
): Promise<{ account: Account }> {
  const base = typeof window === 'undefined' ? env.internalApiBase : env.apiBase;
  const res = await fetch(`${base}/accounts/${id}/assign`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ samUserId }),
    cache: 'no-store',
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Assign failed (${res.status}): ${body}`);
  }
  return (await res.json()) as { account: Account };
}

export type TeamMember = { id: string; name: string; email: string };

export async function getTeam(opts: ApiOpts = {}): Promise<TeamMember[]> {
  const base = typeof window === 'undefined' ? env.internalApiBase : env.apiBase;
  // Server-side callers must thread the cookie header through — the JWT lives
  // in an httpOnly cookie that a server fetch does not forward on its own.
  const headers: Record<string, string> = {};
  if (opts.cookieHeader) headers.Cookie = opts.cookieHeader;
  const res = await fetch(`${base}/users/team`, { headers, cache: 'no-store' });
  if (!res.ok) throw new Error(`Failed to load team (${res.status})`);
  const json = (await res.json()) as { users: TeamMember[] };
  return json.users;
}
