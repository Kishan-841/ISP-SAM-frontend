import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AlertTriangle, ArrowLeft, ArrowRight } from 'lucide-react';
import { getCookieHeader } from '../../../lib/get-cookie-header';
import {
  getTicketDetail,
  priorityTone,
  riskTone,
  type TicketDetail,
} from '../../../services/tickets';
import { PageHeader } from '../../../components/page-header';
import { StatusPill } from '../../../components/status-pill';
import { formatDateTime } from '../../../lib/format-date';

export default async function TicketDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ complaintNo: string }>;
  searchParams: Promise<{ from?: string }>;
}) {
  const { complaintNo } = await params;
  const { from } = await searchParams;
  const cookieHeader = await getCookieHeader();

  let data: TicketDetail;
  try {
    data = await getTicketDetail(decodeURIComponent(complaintNo), { cookieHeader });
  } catch {
    // The API answers 404 the same way for "no such ticket" and "not yours",
    // so this page cannot be used to probe for complaint numbers either.
    notFound();
  }

  const { ticket: t, detail, detailError } = data;
  const entries = buildThread(data);

  return (
    <div className="px-4 sm:px-6 lg:px-8 py-4 sm:py-6 max-w-5xl flex flex-col gap-5">
      {/* Back to the list the reader actually came from. Without the filter
          they came in on, every return trip dumped them on the default view
          and they had to re-pick it. */}
      <Link
        href={from === 'open' || from === 'closed' ? `/tickets?status=${from}` : '/tickets'}
        className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-brand-600 -mb-2 w-fit"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Support Tickets
      </Link>

      <PageHeader
        title={t.complaintNo}
        subtitle={t.customer ? t.customer.clientName : 'Not matched to a SAM customer'}
        right={
          <div className="flex items-center gap-2">
            {t.priority && <StatusPill tone={priorityTone(t.priority)}>{t.priority}</StatusPill>}
            <StatusPill tone={t.isOpen ? 'amber' : 'gray'}>
              {t.isOpen ? 'Open' : t.status}
            </StatusPill>
          </div>
        }
      />

      {/* The whole life of the ticket in one line, instead of four separate
          date fields the reader has to subtract in their head. */}
      <section className="bg-white rounded-xl ring-1 ring-gray-200 px-5 py-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-sm text-gray-500">Raised</span>
        <span className="text-sm font-medium text-gray-900">{formatDateTime(t.raisedAt)}</span>
        <ArrowRight className="w-3.5 h-3.5 text-gray-300 self-center" aria-hidden="true" />
        {t.isOpen ? (
          <span className="text-sm font-medium text-amber-700">still open</span>
        ) : (
          <>
            <span className="text-sm text-gray-500">closed</span>
            <span className="text-sm font-medium text-gray-900">
              {t.closedAt ? formatDateTime(t.closedAt) : '—'}
            </span>
          </>
        )}
        <span className="ml-auto text-sm text-gray-600">
          {t.isOpen ? 'Open for ' : 'Resolved in '}
          <span className="font-semibold text-gray-900">{elapsed(t)}</span>
        </span>
      </section>

      {detailError && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <p className="text-xs text-amber-900">
            {detailError} The thread below may be missing its latest updates.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_260px] gap-5 items-start">
        {/*
          * The thread: what was reported, every remark, and each status
          * change, in one order — because that is the story of the ticket.
          *
          * Three things, taken from how this is done elsewhere:
          *
          *  - The THREAD is the bounded container, not each event. Atlas's
          *    thread-history puts one border around the whole list and lets
          *    events sit on the rail. Previously there was no container at
          *    all, so long remark bodies floated on the page background with
          *    nothing holding them and ran into each other.
          *  - Title, then time, then body — stacked, not inline. A body with
          *    no dated header above it is what reads as loose text.
          *  - In a MIXED feed, a comment has to look different from a system
          *    event (GitLab's own argument against unboxing everything).
          *    Remarks get a surface and full measure; Raised and status
          *    changes stay single-line and quiet.
          */}
        <section className="flex flex-col gap-3 min-w-0">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500">
            What happened
          </h2>
          <div className="bg-white rounded-xl ring-1 ring-gray-200 p-5">
            <ol className="relative ml-1 border-l border-gray-200">
              {entries.map((e, i) => (
                <li key={i} className="relative pl-6 pb-5 last:pb-0">
                  <span
                    aria-hidden="true"
                    className={`absolute -left-[5px] top-1.5 w-2.5 h-2.5 rounded-full ring-4 ring-white ${e.dot}`}
                  />
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span
                      className={
                        e.body
                          ? 'text-[11px] font-semibold uppercase tracking-wider text-gray-500'
                          : 'text-sm font-medium text-gray-900'
                      }
                    >
                      {e.title}
                    </span>
                    {e.by && <span className="text-xs text-gray-500">{e.by}</span>}
                    {e.at && <span className="text-xs text-gray-400">{formatDateTime(e.at)}</span>}
                  </div>
                  {e.body && (
                    <div className="mt-1.5 rounded-lg bg-gray-50 ring-1 ring-gray-100 px-3.5 py-2.5">
                      {/* ~70 characters a line; past that the eye loses the
                          start of the next one, and these remarks run long. */}
                      <p className="text-sm text-gray-800 leading-relaxed whitespace-pre-wrap max-w-[68ch]">
                        {e.body}
                      </p>
                    </div>
                  )}
                </li>
              ))}
            </ol>
          </div>
        </section>

        <aside className="flex flex-col gap-3">
          <div className="bg-white rounded-xl ring-1 ring-gray-200 divide-y divide-gray-100">
            <Fact label="Category" value={t.category} hint={detail?.subType ?? undefined} />
            <Fact label="Assigned to" value={t.assignedTo} />
            <Fact label="Circuit" value={t.customer?.circuitId} mono />
            <Fact
              label="Bandwidth"
              value={detail?.bandwidthMbps ? `${detail.bandwidthMbps} Mbps` : null}
            />
            <div className="px-4 py-3">
              <p className="text-xs text-gray-500">Customer risk</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <StatusPill tone={riskTone(t.riskLevel)}>{t.riskLevel ?? 'Unknown'}</StatusPill>
                {detail?.riskUrgencyTags && (
                  <span className="text-[11px] text-gray-500">{detail.riskUrgencyTags}</span>
                )}
              </div>
            </div>
          </div>

          {t.customer && (
            <Link
              href={`/customers/${t.customer.id}`}
              className="bg-white rounded-xl ring-1 ring-gray-200 px-4 py-3 hover:bg-gray-50 transition-colors"
            >
              <p className="text-xs text-gray-500">Customer</p>
              <p className="text-sm font-medium text-gray-900 mt-0.5">{t.customer.clientName}</p>
              <span className="text-xs text-brand-600 mt-1 inline-block">Open customer page</span>
            </Link>
          )}
        </aside>
      </div>
    </div>
  );
}

// ── the thread ─────────────────────────────────────────────────────────

type Entry = { title: string; body?: string; by?: string; at?: string; dot: string };

/**
 * Merge what was reported, the remarks and the status changes into one
 * chronological list.
 *
 * They arrive as three separate shapes but they are one conversation, and
 * reading them as three stacked lists means reconstructing the order by
 * hand. Remarks often carry no timestamp of their own, so an untimed entry
 * inherits the time of the last timed one before it — that keeps the given
 * order intact rather than dumping every undated remark at one end.
 */
function buildThread(data: TicketDetail): Entry[] {
  const { ticket: t, detail } = data;
  const remarks = detail?.remarks ?? [];

  // `description` is NOT the original report — it mirrors the most recent
  // remark, so a resolved ticket carries "the issue has been resolved" there.
  // Shown under "Raised" it would claim the problem was fixed before it was
  // reported, and repeat whichever remark it was copied from. When we have
  // the thread it tells the story properly; the description is only needed
  // as a fallback when the remarks could not be loaded.
  const raised: Entry = {
    title: 'Raised',
    body: remarks.length === 0 ? (t.description ?? undefined) : undefined,
    at: t.raisedAt,
    dot: 'bg-brand-500',
  };

  const remarkEntries: Entry[] = remarks
    .map((r) => ({
      title: r.type ?? 'Remark',
      body: r.remark,
      by: [r.addedBy, r.assignedTo && `→ ${r.assignedTo}`].filter(Boolean).join(' ') || undefined,
      at: r.addedOn ?? undefined,
      dot: 'bg-gray-300',
    }));

  const statusEntries: Entry[] = (detail?.statusHistory ?? []).map((h) => ({
    title: `${h.oldStatus ?? 'Unknown'} → ${h.newStatus ?? 'Unknown'}`,
    at: h.observedAt ?? undefined,
    dot: h.newStatus === 'Closed' ? 'bg-gray-400' : 'bg-amber-400',
  }));

  const ordered = [raised, ...remarkEntries, ...statusEntries];

  // Give every entry a sort time: its own, or the last one known before it.
  //
  // Raised is the anchor and nothing in a ticket's story predates it. Their
  // timestamps do not always agree: one ticket carries a Close remark at
  // 10:32 against a raised time of 10:37, which sorted the closure above
  // the report. A stamp earlier than raisedAt is therefore not trusted for
  // ordering — the entry keeps its given position instead.
  const raisedMs = new Date(t.raisedAt).getTime();
  let carried = raisedMs;
  const keyed = ordered.map((e, i) => {
    if (e.at) {
      const ms = new Date(e.at).getTime();
      if (Number.isFinite(ms) && ms >= raisedMs) carried = ms;
    }
    return { e, ms: carried, i };
  });
  keyed.sort((a, b) => a.ms - b.ms || a.i - b.i);
  return keyed.map((k) => k.e);
}

/** Open: time since raised. Closed: their final figure. */
function elapsed(t: TicketDetail['ticket']): string {
  const hours = t.isOpen
    ? (Date.now() - new Date(t.raisedAt).getTime()) / 3_600_000
    : (t.ageHours ?? NaN);
  if (!Number.isFinite(hours) || hours < 0) return '—';
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
  if (hours < 48) return `${Math.round(hours)} hours`;
  return `${Math.round(hours / 24)} days`;
}

function Fact({
  label,
  value,
  hint,
  mono,
}: {
  label: string;
  value: string | null | undefined;
  hint?: string;
  mono?: boolean;
}) {
  return (
    <div className="px-4 py-3">
      <p className="text-xs text-gray-500">{label}</p>
      <p className={`text-sm text-gray-900 mt-0.5 break-words ${mono ? 'font-mono text-xs' : ''}`}>
        {value || '—'}
      </p>
      {hint && hint !== value && <p className="text-[11px] text-gray-400">{hint}</p>}
    </div>
  );
}
