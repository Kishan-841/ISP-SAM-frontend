'use client';

// Client, because the column definitions below hold `cell` render
// functions and DataTable is a client component — functions cannot cross
// the server/client boundary. Everything this takes as props (the fetched
// ticket JSON and a plain number of hours) stays serializable.
import { AlertTriangle, LifeBuoy } from 'lucide-react';
import { StatusPill } from './status-pill';
import { DataTable, type Column } from './data-table';
import {
  priorityTone,
  riskTone,
  ticketAge,
  type AccountTicketView,
  type TicketRow,
} from '../services/tickets';

/**
 * The Tickets panel on a customer page.
 *
 * Counts come from the retention platform's own rollup rather than from
 * counting the rows below: they know about every ticket ever raised, while
 * SAM only mirrors what it has pulled. Showing "3 of 127" from two different
 * sources is honest; recomputing 127 from 40 stored rows would not be.
 */
export function CustomerTicketsPanel({
  data,
  staleHours,
}: {
  data: AccountTicketView | null;
  /** Hours since the last successful pull, read once where the data was
   *  fetched. Reading the clock inside a component is impure: it differs
   *  between the server HTML and the first client render. */
  staleHours: number | null;
}) {
  if (!data || (!data.summary && data.tickets.length === 0)) {
    return (
      <div className="bg-white rounded-xl ring-1 ring-gray-200 p-8 text-center">
        <LifeBuoy className="w-8 h-8 text-gray-300 mx-auto mb-3" />
        <p className="text-sm font-medium text-gray-700">No ticket data for this customer</p>
        <p className="text-xs text-gray-500 mt-1">
          The retention platform has nothing matching this circuit ID yet.
        </p>
      </div>
    );
  }

  const s = data.summary;

  // Every open ticket, then a handful of recent closed ones. One customer in
  // the live book has 127 lifetime tickets; rendering them all made this
  // panel ten thousand pixels tall and buried the journey timeline beneath
  // it. The counts above already say how many there are.
  const RECENT_CLOSED = 5;
  const open = data.tickets.filter((t) => t.isOpen);
  const closed = data.tickets
    .filter((t) => !t.isOpen)
    .sort((a, b) => new Date(b.raisedAt).getTime() - new Date(a.raisedAt).getTime())
    .slice(0, RECENT_CLOSED);
  const shown = [...open, ...closed];
  const hidden = data.tickets.length - shown.length;

  const columns: Column<TicketRow>[] = [
    {
      key: 'complaintNo',
      header: 'Ticket',
      cell: (t) => <span className="font-mono text-xs text-gray-900">{t.complaintNo}</span>,
      secondary: (t) =>
        t.description ? <span className="line-clamp-2 max-w-[380px]">{t.description}</span> : null,
    },
    { key: 'category', header: 'Category', cell: (t) => t.category ?? '—' },
    {
      key: 'priority',
      header: 'Priority',
      align: 'center',
      cell: (t) =>
        t.priority ? (
          <StatusPill tone={priorityTone(t.priority)}>{t.priority}</StatusPill>
        ) : (
          <span className="text-gray-400">—</span>
        ),
    },
    { key: 'assignedTo', header: 'Assigned to', cell: (t) => t.assignedTo ?? '—' },
    {
      key: 'raisedAt',
      header: 'Age',
      align: 'right',
      cell: (t) => <span className="tabular-nums">{ticketAge(t)}</span>,
    },
    {
      key: 'isOpen',
      header: 'Status',
      align: 'center',
      cell: (t) => (
        <StatusPill tone={t.isOpen ? 'amber' : 'gray'}>{t.isOpen ? 'Open' : t.status}</StatusPill>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {s?.syncError && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
          <p className="text-xs text-amber-900">
            <span className="font-medium">Last refresh failed:</span> {s.syncError}
          </p>
        </div>
      )}
      {s && <TicketsStale hours={staleHours} />}

      {s && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Stat label="Open now" value={s.openCount} tone={s.openCount > 0 ? 'amber' : 'gray'} />
          <Stat label="Last 30 days" value={s.last30dCount} />
          <Stat label="Lifetime" value={s.lifetimeCount} />
          <div className="bg-white rounded-xl ring-1 ring-gray-200 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">Support risk</p>
            <div className="mt-1.5 flex items-center gap-2">
              <StatusPill tone={riskTone(s.riskLevel)}>{s.riskLevel ?? 'Unknown'}</StatusPill>
              {s.theirPriority && <StatusPill tone="gray">{s.theirPriority}</StatusPill>}
            </div>
          </div>
        </div>
      )}

      {data.tickets.length === 0 ? (
        <p className="text-sm text-gray-500">
          No individual tickets mirrored yet — counts above come from the retention platform.
        </p>
      ) : (
        <>
          {/* Shared table, with search and pagination left off: this list is
              capped to a handful of rows on purpose, so both would be noise. */}
          <DataTable<TicketRow>
            columns={columns}
            rows={shown}
            rowKey={(t) => t.id}
            rowClassName={(t) => (t.isOpen ? 'bg-amber-50/40' : '')}
          />
          {hidden > 0 && (
            <p className="text-xs text-gray-500">
              Showing {shown.length} of {data.tickets.length} mirrored tickets
              {s ? ` (${s.lifetimeCount} lifetime)` : ''} — open ones first, then the most recent.
            </p>
          )}
        </>
      )}
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: 'amber' | 'gray' }) {
  return (
    <div className="bg-white rounded-xl ring-1 ring-gray-200 p-4">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">{label}</p>
      <p className={`text-2xl font-bold mt-1 ${tone === 'amber' ? 'text-amber-700' : 'text-gray-900'}`}>
        {value}
      </p>
    </div>
  );
}

function TicketsStale({ hours }: { hours: number | null }) {
  // The sync runs every 30 minutes; past two hours something is wrong, and a
  // SAM acting on stale counts is worse than one told they are stale.
  if (hours === null || hours < 2) return null;
  const age = hours < 48 ? `${Math.round(hours)} hours` : `${Math.round(hours / 24)} days`;
  return (
    <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-center gap-2">
      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
      <p className="text-xs text-amber-900">
        Ticket data last refreshed {age} ago. The retention sync may be down.
      </p>
    </div>
  );
}