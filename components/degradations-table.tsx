'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ShieldAlert, Unplug } from 'lucide-react';
import { DataTable, type Column } from './data-table';
import { StatusPill } from './status-pill';
import { formatRupees } from '../lib/format-rupees';
import { DegradationStatCards } from './degradation-stat-cards';
import {
  degradedFor,
  incidentOf,
  isProlonged,
  nowState,
  nowStateLabel,
  pathsSummary,
  priorityTone,
  PROLONGED_HOURS,
  type DegradationFacets,
  type DegradationFilter,
  type DegradationRow,
} from '../services/degradations';

/**
 * Status reads as a dot plus a word, never colour alone.
 *
 * Only two states get colour: a customer with no service at all, and one
 * that has been without redundancy too long. Filter to the active view and
 * every row is degraded, so colouring all of them would distinguish nothing.
 */
function NowBadge({ row }: { row: DegradationRow }) {
  const state = nowState(row);
  const label = nowStateLabel(row);

  const style =
    state === 'no_service'
      ? { ring: 'bg-rose-50 text-rose-800 ring-rose-200', dot: 'bg-rose-600' }
      : state === 'degraded'
        ? isProlonged(row)
          ? { ring: 'bg-rose-50 text-rose-700 ring-rose-200', dot: 'bg-rose-500' }
          : { ring: 'bg-white text-gray-700 ring-gray-300', dot: 'bg-amber-500' }
        : state === 'ok'
          ? { ring: 'bg-white text-gray-600 ring-gray-200', dot: 'bg-emerald-500' }
          : { ring: 'bg-white text-gray-500 ring-gray-200', dot: 'bg-gray-300' };

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap px-2 py-0.5 rounded-full text-xs font-medium ring-1 ring-inset ${style.ring}`}
    >
      <span aria-hidden="true" className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
      {label}
    </span>
  );
}

/** A long exposure is the thing the priority column cannot tell you. */
function durationEmphasis(row: DegradationRow): string {
  if (nowState(row) === 'no_service') return 'text-rose-800 font-semibold';
  if (nowState(row) !== 'degraded') return 'text-gray-500';
  if (row.degradedHours >= PROLONGED_HOURS) return 'text-rose-700 font-semibold';
  if (row.degradedHours >= 12) return 'text-gray-900 font-medium';
  return 'text-gray-700';
}

export function DegradationsTable({
  rows,
  state,
  counts,
  facets,
  showOwner,
  samId,
  priority,
  matched,
}: {
  rows: DegradationRow[];
  state: DegradationFilter;
  counts: { active: number; down: number; unmatched: number; total: number };
  facets: DegradationFacets;
  /** SAM_HEAD and ADMIN look across people; a SAM already knows whose it is. */
  showOwner: boolean;
  samId?: string;
  priority?: string;
  matched?: 'matched' | 'unmatched';
}) {
  const router = useRouter();
  const params = useSearchParams();

  /** One writer for the URL, so filters compose instead of clobbering. */
  function go(changes: Record<string, string | undefined>) {
    const q = new URLSearchParams(params?.toString() ?? '');
    for (const [k, v] of Object.entries(changes)) {
      if (!v) q.delete(k);
      else q.set(k, v);
    }
    router.push(`/degradations${q.toString() ? `?${q}` : ''}`);
  }

  // 'all' stays IN the url. Dropping it as "the default" was wrong: the
  // default is 'active', so a bare /degradations means active, and
  // pressing All tracked just bounced straight back to it.
  const setFilter = (next: DegradationFilter) => go({ state: next });

  const selectClass =
    'rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-sm text-gray-700 ' +
    'hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-brand-500';
  const filtersOn = Boolean(samId || priority || matched);

  const columns: Column<DegradationRow>[] = [
    {
      key: 'customer.clientName',
      header: 'Customer',
      sortable: true,
      cell: (d) =>
        d.customer ? (
          <Link
            href={`/customers/${d.customer.id}`}
            // Without this the row's own click wins and you land on the
            // degradation instead of the customer you aimed at.
            onClick={(e) => e.stopPropagation()}
            className="font-medium text-gray-900 hover:text-brand-700"
          >
            {d.customer.clientName}
          </Link>
        ) : (
          // Unmatched: FMS knows this circuit, SAM holds no customer for
          // it. Their own label is the only clue to who it is.
          <span className="text-gray-500">{d.fmsCustomerName ?? 'Unmatched'}</span>
        ),
      secondary: (d) => {
        const circuit = d.customer?.circuitId ?? d.circuitId;
        return (
          <>
            {circuit && <span className="font-mono">{circuit}</span>}
            {!d.customer && (
              <span className="ml-2 text-[11px] text-amber-700">not matched to a customer</span>
            )}
          </>
        );
      },
    },
    ...(showOwner
      ? [
          {
            key: 'samOwner.name',
            header: 'SAM',
            sortable: true,
            cell: (d: DegradationRow) => d.samOwner?.name ?? '—',
          } satisfies Column<DegradationRow>,
        ]
      : []),
    {
      key: 'livePaths',
      header: 'Paths',
      sortable: true,
      cell: (d) => {
        const paths = pathsSummary(d);
        if (!paths) return <span className="text-xs text-gray-400">—</span>;
        return (
          <span className="text-xs whitespace-nowrap">
            {paths.kind === 'reduced' ? (
              <>
                <span className="text-gray-500">{paths.designed}</span>
                <span className="mx-1 text-gray-400" aria-label="reduced to">
                  →
                </span>
                <span className="font-medium text-gray-900">{paths.live}</span>
              </>
            ) : (
              <span className="text-gray-500">{paths.text}</span>
            )}
          </span>
        );
      },
      secondary: (d) => (d.site ? <span>{d.site}</span> : null),
    },
    {
      key: 'priority',
      header: 'Priority',
      align: 'center',
      sortable: true,
      cell: (d) =>
        d.priority ? (
          <StatusPill tone={priorityTone(d.priority)}>{d.priority}</StatusPill>
        ) : (
          <span className="text-gray-400">—</span>
        ),
    },
    {
      key: 'customer.currentArc',
      header: 'ARC',
      align: 'right',
      sortable: true,
      cell: (d) =>
        d.customer?.currentArc != null ? (
          <span className="tabular-nums text-gray-700">
            {formatRupees(d.customer.currentArc)}
          </span>
        ) : (
          <span className="text-gray-400">—</span>
        ),
    },
    {
      // Sorts on the hours behind the column, not on the rendered string.
      key: 'degradedHours',
      header: 'Exposed for',
      align: 'right',
      sortable: true,
      cell: (d) => (
        <span className={`tabular-nums ${durationEmphasis(d)}`}>
          {degradedFor(d.degradedHours)}
        </span>
      ),
    },
    {
      key: 'nowState',
      header: 'Status',
      align: 'center',
      sortable: true,
      cell: (d) => <NowBadge row={d} />,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {/*
        The KPI row doubles as the state filter, so it lives inside this
        client component: its press handler is a function, and functions do
        not cross the server/client boundary.
      */}
      <DegradationStatCards counts={counts} state={state} onSelect={setFilter} />

      <DataTable<DegradationRow>
      columns={columns}
      rows={rows}
        rowKey={(d) => d.id}
        // Carries the current filter so Back returns to the view you left.
        onRowClick={(d) => router.push(`/degradations/${d.fmsId}?from=${state}`)}
        searchable
      searchAlign="left"
      searchPlaceholder="Search by customer, circuit, site or switch"
      searchKeys={[
        'customer.clientName',
        'customer.companyName',
        'customer.circuitId',
        'circuitId',
        'fmsCustomerName',
        'site',
        'switchName',
        'summary',
      ]}
      pagination
      defaultPageSize={25}
      filters={
        <div className="flex flex-wrap items-center gap-2">
          {showOwner && facets.sams.length > 0 && (
            <label className="flex items-center gap-1.5 text-xs text-gray-500">
              SAM
              <select
                className={selectClass}
                value={samId ?? ''}
                onChange={(e) => go({ samId: e.target.value || undefined })}
              >
                <option value="">Everyone</option>
                {facets.sams.map((s2) => (
                  <option key={s2.id} value={s2.id}>
                    {s2.name} ({s2.count})
                  </option>
                ))}
              </select>
            </label>
          )}

          {facets.priorities.length > 0 && (
            <label className="flex items-center gap-1.5 text-xs text-gray-500">
              Priority
              <select
                className={selectClass}
                value={priority ?? ''}
                onChange={(e) => go({ priority: e.target.value || undefined })}
              >
                <option value="">Any</option>
                {facets.priorities.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.value} ({p.count})
                  </option>
                ))}
              </select>
            </label>
          )}

          {/* Worth its own control: a large share of what FMS sends matches
              no customer, and those rows are a data-quality job rather than
              a customer-health one. */}
          <label className="flex items-center gap-1.5 text-xs text-gray-500">
            Customer
            <select
              className={selectClass}
              value={matched ?? ''}
              onChange={(e) =>
                go({ matched: (e.target.value || undefined) as 'matched' | 'unmatched' | undefined })
              }
            >
              <option value="">Matched or not</option>
              <option value="matched">Matched only</option>
              <option value="unmatched">Unmatched only ({counts.unmatched})</option>
            </select>
          </label>

          {filtersOn && (
            <button
              type="button"
              onClick={() => go({ samId: undefined, priority: undefined, matched: undefined })}
              className="text-xs text-brand-600 hover:text-brand-700 underline underline-offset-2"
            >
              Clear filters
            </button>
          )}
        </div>
      }
      renderExpanded={(d) => {
        const incident = incidentOf(d);
        return (
          <div className="grid gap-x-8 gap-y-2 sm:grid-cols-2 text-sm">
            {d.summary && (
              <p className="sm:col-span-2 text-gray-700">{d.summary}</p>
            )}
            {incident.what && (
              <div>
                <span className="text-xs text-gray-500">Incident</span>
                <p className="text-gray-900">{incident.what}</p>
                {incident.where && <p className="text-xs text-gray-500">{incident.where}</p>}
              </div>
            )}
            <div>
              <span className="text-xs text-gray-500">Where</span>
              <p className="text-gray-900">{d.site ?? '—'}</p>
              <p className="text-xs text-gray-500 font-mono">
                {[d.switchName, d.port].filter(Boolean).join(' · ') || '—'}
              </p>
            </div>
          </div>
        );
      }}
      emptyIcon={state === 'down' ? Unplug : ShieldAlert}
      emptyTitle={
        state === 'active'
          ? 'Every circuit has its designed redundancy'
          : state === 'down'
            ? 'No customer is without service'
            : 'Nothing to show'
      }
        emptySubtitle={
          state === 'all'
            ? 'FMS pushes a degradation the moment an ILL circuit loses a path.'
            : 'FMS reports these as they happen — nothing is pending here.'
        }
      />
    </div>
  );
}
