'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { LifeBuoy, RefreshCw } from 'lucide-react';
import { DataTable, type Column } from './data-table';
import { StatusPill } from './status-pill';
import {
  priorityTone,
  ticketAge,
  type TicketRow,
  type TicketStatusFilter,
} from '../services/tickets';

/** Days after which an open ticket stops being routine. */
const STALE_DAYS = 7;

function openDays(t: TicketRow): number {
  return (Date.now() - new Date(t.raisedAt).getTime()) / 86_400_000;
}

/**
 * Status reads as a dot plus a word, never colour alone, and stays quiet.
 *
 * It was a solid red lozenge, which looked decisive until you filtered to
 * Open and every row shouted — and shouting on every row says nothing. The
 * strongest colour belongs to the exception, not to the commonest state.
 */
function OpenBadge({ stale }: { stale: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium ring-1 ring-inset ${
        stale
          ? 'bg-rose-50 text-rose-700 ring-rose-200'
          : 'bg-white text-gray-700 ring-gray-300'
      }`}
    >
      <span
        aria-hidden="true"
        className={`w-1.5 h-1.5 rounded-full ${stale ? 'bg-rose-500' : 'bg-emerald-500'}`}
      />
      Open
    </span>
  );
}

/**
 * A ticket open for weeks is a different problem from one open for minutes,
 * and the priority column does not say so — the 51-day P3 in this book is
 * worse than most P1s. Closed tickets stay quiet whatever their age.
 */
function ageEmphasis(t: TicketRow): string {
  if (!t.isOpen) return 'text-gray-700';
  const days = openDays(t);
  if (days >= STALE_DAYS) return 'text-rose-700 font-semibold';
  if (days >= 2) return 'text-gray-900 font-medium';
  return 'text-gray-700';
}

const FILTERS: { key: TicketStatusFilter; label: string }[] = [
  { key: 'open', label: 'Open' },
  { key: 'closed', label: 'Closed' },
  { key: 'all', label: 'All' },
];

export function TicketsTable({
  rows,
  status,
  counts,
  showOwner,
}: {
  rows: TicketRow[];
  status: TicketStatusFilter;
  counts: { open: number; total: number };
  /** SAM_HEAD and ADMIN look across people; a SAM already knows whose it is. */
  showOwner: boolean;
}) {
  const router = useRouter();
  const params = useSearchParams();

  function setFilter(next: TicketStatusFilter) {
    const q = new URLSearchParams(params?.toString() ?? '');
    // 'all' is the default, so it stays out of the URL.
    if (next === 'all') q.delete('status');
    else q.set('status', next);
    router.push(`/tickets${q.toString() ? `?${q}` : ''}`);
  }

  const columns: Column<TicketRow>[] = [
    {
      key: 'complaintNo',
      header: 'Ticket',
      sortable: true,
      cell: (t) => <span className="font-mono text-xs text-gray-900">{t.complaintNo}</span>,
      secondary: (t) => (
        <>
          {t.description && <span className="line-clamp-2 max-w-[320px]">{t.description}</span>}
          {t.isRepeat && (
            <span className="inline-flex items-center gap-1 mt-1 text-[11px] text-amber-700">
              <RefreshCw className="w-3 h-3" />
              Repeat / reopened
            </span>
          )}
        </>
      ),
    },
    {
      key: 'customer.clientName',
      header: 'Customer',
      sortable: true,
      cell: (t) =>
        t.customer ? (
          <Link
            href={`/customers/${t.customer.id}`}
            // Without this the row's own click wins and you land on the
            // ticket instead of the customer you aimed at.
            onClick={(e) => e.stopPropagation()}
            className="font-medium text-gray-900 hover:text-brand-700"
          >
            {t.customer.clientName}
          </Link>
        ) : (
          <span className="text-gray-400">Unmatched</span>
        ),
      secondary: (t) =>
        t.customer?.circuitId ? <span className="font-mono">{t.customer.circuitId}</span> : null,
    },
    ...(showOwner
      ? [
          {
            key: 'samOwner.name',
            header: 'SAM',
            sortable: true,
            cell: (t: TicketRow) => t.samOwner?.name ?? '—',
          } satisfies Column<TicketRow>,
        ]
      : []),
    {
      key: 'category',
      header: 'Category',
      sortable: true,
      cell: (t) => t.category ?? '—',
    },
    {
      key: 'priority',
      header: 'Priority',
      align: 'center',
      // P1 < P2 < P3 sorts correctly as plain text, so no custom comparator.
      sortable: true,
      cell: (t) =>
        t.priority ? (
          <StatusPill tone={priorityTone(t.priority)}>{t.priority}</StatusPill>
        ) : (
          <span className="text-gray-400">—</span>
        ),
    },
    {
      // Sorts on raisedAt, not on the rendered age: age is derived, and the
      // table sorts by the value behind the column key.
      key: 'raisedAt',
      header: 'Age',
      align: 'right',
      sortable: true,
      cell: (t) => (
        <span className={`tabular-nums ${ageEmphasis(t)}`}>{ticketAge(t)}</span>
      ),
    },
    {
      key: 'isOpen',
      header: 'Status',
      align: 'center',
      sortable: true,
      cell: (t) =>
        t.isOpen ? (
          <OpenBadge stale={openDays(t) >= STALE_DAYS} />
        ) : (
          <StatusPill tone="gray">{t.status}</StatusPill>
        ),
    },
  ];

  return (
    <DataTable<TicketRow>
      columns={columns}
      rows={rows}
      rowKey={(t) => t.id}
      onRowClick={(t) =>
        router.push(`/tickets/${encodeURIComponent(t.complaintNo)}?from=${status}`)
      }
      searchable
      searchAlign="left"
      searchPlaceholder="Search by ticket no, customer, circuit, category"
      searchKeys={[
        'complaintNo',
        'customer.clientName',
        'customer.companyName',
        'customer.circuitId',
        'category',
        'description',
        'assignedTo',
      ]}
      pagination
      defaultPageSize={25}
      filters={
        <div className="flex flex-wrap items-center gap-2">
          {FILTERS.map((f) => {
            const active = f.key === status;
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => setFilter(f.key)}
                className={`px-3 py-1.5 rounded-full text-sm transition-colors ${
                  active
                    ? 'bg-brand-600 text-white font-medium'
                    : 'bg-white text-gray-700 ring-1 ring-gray-200 hover:bg-gray-50'
                }`}
              >
                {f.label}
                {f.key === 'open' && counts.open > 0 && (
                  <span className={`ml-1.5 ${active ? 'text-white/80' : 'text-brand-700'}`}>
                    {counts.open}
                  </span>
                )}
              </button>
            );
          })}
          <span className="text-xs text-gray-400">
            {counts.open} open of {counts.total} in your book
          </span>
        </div>
      }
      /*
       * A row marker for the EXCEPTION only — open past a week — not for
       * every open ticket. Filter to Open and all of them are open, so
       * marking all of them distinguishes nothing; the filter already said
       * it. What a SAM cannot see at a glance is which of these has been
       * sitting for weeks, so that is what gets the ribbon.
       *
       * Applied to the first <td> because a border on a <tr> is unreliable
       * under border-collapse.
       */
      rowClassName={(t) =>
        t.isOpen && openDays(t) >= STALE_DAYS
          ? '[&>td:first-child]:border-l-[3px] [&>td:first-child]:border-l-rose-500'
          : ''
      }
      emptyIcon={LifeBuoy}
      emptyTitle={status === 'open' ? 'No open tickets' : 'No tickets to show'}
      emptySubtitle={
        status === 'open'
          ? 'Nothing is currently open against your customers.'
          : 'Tickets arrive from the retention platform every 30 minutes.'
      }
    />
  );
}
