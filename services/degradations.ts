import { apiGet, type ApiOpts } from './api-client';

/**
 * ILL degradations, pushed into SAM by FMS.
 *
 * A degradation is a customer running WITHOUT their designed redundancy —
 * a dual-path circuit carrying traffic on one path after a fibre cut. They
 * are still up, which is exactly why it needs showing: the customer often
 * has no idea, and the next fault takes them down with nothing to fall back
 * on. Read-only; FMS owns these records.
 */

export type DegradationRow = {
  id: string;
  /** FMS's own id for this degradation. */
  fmsId: number;
  /** 'open' | 'ended' — their lifecycle, not what the customer is now. */
  state: string;
  /** What the customer is NOW: degraded | ok | no_service | not_tracked. */
  nowState: string;
  degradedSince: string;
  /** When FMS noticed, which is later than when it started. */
  detectedAt: string | null;
  endedAt: string | null;
  /** Hours without redundancy — counts up while open, frozen once ended. */
  degradedHours: number;
  circuitId: string | null;
  /** FMS's label for the customer. Shown when we matched nobody. */
  fmsCustomerName: string | null;
  priority: string | null;
  designedPaths: string | null;
  livePaths: string | null;
  summary: string | null;
  site: string | null;
  switchName: string | null;
  port: string | null;
  faults: unknown;
  incident: unknown;
  customer: {
    id: string;
    clientName: string;
    companyName: string | null;
    circuitId: string | null;
    currentArc: number | null;
  } | null;
  samOwner: { id: string; name: string } | null;
};

export type DegradationFilter = 'active' | 'down' | 'restored' | 'all';

export type DegradationFacets = {
  sams: { id: string; name: string; count: number }[];
  priorities: { value: string; count: number }[];
};

export type DegradationList = {
  degradations: DegradationRow[];
  /** Of everything in scope — these do not shrink as you filter. */
  counts: { active: number; down: number; unmatched: number; total: number };
  /** What the dropdowns may offer, from the whole scope rather than the
   *  rows on screen — so picking one SAM does not strand you there. */
  facets: DegradationFacets;
};

export type DegradationQuery = {
  state?: DegradationFilter;
  accountId?: string;
  samId?: string;
  priority?: string;
  matched?: 'matched' | 'unmatched';
};

const NO_FACETS: DegradationFacets = { sams: [], priorities: [] };
const NO_COUNTS = { active: 0, down: 0, unmatched: 0, total: 0 };

export async function getDegradations(
  filters: DegradationQuery = {},
  opts: ApiOpts = {},
): Promise<DegradationList> {
  const q = new URLSearchParams();
  if (filters.state && filters.state !== 'all') q.set('state', filters.state);
  // Scoped server-side. Fetching the whole list and filtering here would
  // pull hundreds of rows to show one customer's.
  if (filters.accountId) q.set('accountId', filters.accountId);
  if (filters.samId) q.set('samId', filters.samId);
  if (filters.priority) q.set('priority', filters.priority);
  if (filters.matched) q.set('matched', filters.matched);
  const qs = q.toString();
  const res = await apiGet<Partial<DegradationList>>(
    `/degradations${qs ? `?${qs}` : ''}`,
    opts,
  );

  // The frontend deploys on push; the backend is pulled and rebuilt by
  // hand, so for a while the two are different versions. A field this
  // page needs can therefore be absent from a perfectly successful
  // response — and reading through it crashed the whole route, which no
  // try/catch around the fetch would have caught. Every field the page
  // relies on gets a floor here instead of at each use.
  return {
    degradations: res.degradations ?? [],
    counts: { ...NO_COUNTS, ...(res.counts ?? {}) },
    facets: {
      sams: res.facets?.sams ?? NO_FACETS.sams,
      priorities: res.facets?.priorities ?? NO_FACETS.priorities,
    },
  };
}

// ── presentation helpers ───────────────────────────────────────────────

export type NowState = 'degraded' | 'ok' | 'no_service' | 'not_tracked' | 'unknown';

/**
 * What the customer is right now, which is NOT the same as `state`.
 *
 * FMS closes a degradation whatever the reason, so `ended` covers both "the
 * second path came back" and "the second path failed too, they are down".
 * Every label in the UI reads from here rather than from `state`, so the
 * worst case can never be presented as resolved.
 */
export function nowState(row: DegradationRow): NowState {
  const raw = (row.nowState ?? '').toLowerCase();
  if (raw === 'degraded' || raw === 'ok' || raw === 'no_service' || raw === 'not_tracked') {
    return raw;
  }
  // `status` is free text on their side and new values will appear. An
  // unknown one renders as itself rather than being forced into a bucket.
  return 'unknown';
}

export function nowStateLabel(row: DegradationRow): string {
  switch (nowState(row)) {
    case 'degraded':    return 'No redundancy';
    case 'ok':          return 'Restored';
    case 'no_service':  return 'No service';
    case 'not_tracked': return 'Not tracked';
    default:            return row.nowState || 'Unknown';
  }
}

/**
 * How long without redundancy, in the units a person would say it in.
 *
 * Computed on the server and sent as a number, so this does no clock
 * reading: rendering from Date.now() would differ between the server HTML
 * and the first client render.
 */
export function degradedFor(hours: number): string {
  if (!Number.isFinite(hours) || hours < 0) return '—';
  if (hours < 1) return '<1h';
  if (hours < 48) return `${Math.round(hours)}h`;
  return `${Math.round(hours / 24)}d`;
}

/**
 * Hours after which running on a single path stops being a repair in
 * progress and starts being a customer who has been exposed for too long.
 *
 * A day: a fibre cut is normally fixed within one, so past 24 hours
 * something has stalled and the SAM should be telling the customer rather
 * than waiting for FMS.
 */
export const PROLONGED_HOURS = 24;

export function isProlonged(row: DegradationRow): boolean {
  return nowState(row) === 'degraded' && row.degradedHours >= PROLONGED_HOURS;
}

/**
 * How to render the path pair.
 *
 * The arrow means "reduced to". Once a degradation is over, live is back
 * to designed, and `dual → dual` claims a loss that is not happening —
 * worst beside "No service", where it reads as though the customer has
 * both paths while they are in fact down.
 *
 * One helper so the table and the customer panel cannot drift apart on it.
 */
export function pathsSummary(
  row: DegradationRow,
): { kind: 'reduced'; designed: string; live: string } | { kind: 'plain'; text: string } | null {
  const designed = row.designedPaths?.trim() || null;
  const live = row.livePaths?.trim() || null;
  if (!designed && !live) return null;
  if (designed && live && designed !== live) return { kind: 'reduced', designed, live };
  return { kind: 'plain', text: (designed ?? live)! };
}

/** P1 is their most urgent; unknown tiers stay neutral. */
export function priorityTone(priority: string | null): 'red' | 'orange' | 'amber' | 'gray' {
  switch ((priority ?? '').toUpperCase()) {
    case 'P1': return 'red';
    case 'P2': return 'orange';
    case 'P3': return 'amber';
    default:   return 'gray';
  }
}

/**
 * How many paths a free-text count means.
 *
 * FMS sends words ("dual", "single"), and the field is theirs to extend.
 * A word we do not know returns null, which the diagram renders as the
 * raw text rather than inventing a number of lines.
 */
const PATH_WORDS: Record<string, number> = {
  none: 0, zero: 0,
  single: 1, one: 1, simplex: 1,
  dual: 2, two: 2, double: 2, diverse: 2, redundant: 2,
  triple: 3, three: 3,
  quad: 4, four: 4,
};

export function pathCount(raw: string | null | undefined): number | null {
  const text = (raw ?? '').trim().toLowerCase();
  if (!text) return null;
  const word = PATH_WORDS[text];
  if (word !== undefined) return word;
  // "2", "2 paths", "2x" — take a leading integer if there is one.
  const n = /^(\d+)/.exec(text);
  if (!n) return null;
  const parsed = Number(n[1]);
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 8 ? parsed : null;
}

/** Their `incident` block, read defensively — its shape is theirs to change. */
export function incidentOf(row: DegradationRow): {
  what: string | null;
  where: string | null;
  status: string | null;
  estimatedRepairAt: string | null;
} {
  const i = row.incident;
  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
  if (!i || typeof i !== 'object') {
    return { what: null, where: null, status: null, estimatedRepairAt: null };
  }
  const o = i as Record<string, unknown>;
  return {
    what: str(o.what),
    where: str(o.where),
    status: str(o.status),
    estimatedRepairAt: str(o.estimated_repair_at) ?? str(o.estimatedRepairAt),
  };
}

export type DegradationFault = {
  kind: string | null;
  what: string | null;
  since: string | null;
};

/**
 * Their `faults` array, read defensively — shape is theirs to change.
 *
 * Newest first. FMS sends them in its own order, which put a fault from
 * February between two from December.
 */
export function faultsOf(row: DegradationRow): DegradationFault[] {
  if (!Array.isArray(row.faults)) return [];
  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
  return row.faults
    .filter((f): f is Record<string, unknown> => Boolean(f) && typeof f === 'object')
    .map((f) => ({ kind: str(f.kind), what: str(f.what), since: str(f.since) }))
    .sort((a, b) => {
      // Undated faults sink rather than sorting as the epoch.
      const at = a.since ? Date.parse(a.since) : Number.NEGATIVE_INFINITY;
      const bt = b.since ? Date.parse(b.since) : Number.NEGATIVE_INFINITY;
      return bt - at;
    });
}

export function getDegradation(fmsId: number | string, opts: ApiOpts = {}) {
  return apiGet<{ degradation: DegradationRow }>(
    `/degradations/${encodeURIComponent(String(fmsId))}`,
    opts,
  );
}
