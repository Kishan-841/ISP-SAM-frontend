import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Cable } from 'lucide-react';
import { getCookieHeader } from '../../../lib/get-cookie-header';
import {
  degradedFor,
  faultsOf,
  incidentOf,
  nowStateLabel,
  type DegradationRow,
} from '../../../services/degradations';
import { getDegradation } from '../../../services/degradations';
import { formatDateTime } from '../../../lib/format-date';
import { formatRupees } from '../../../lib/format-rupees';
import { PathDiagram } from '../../../components/path-diagram';
import { StatusPill } from '../../../components/status-pill';

export default async function DegradationDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ fmsId: string }>;
  searchParams: Promise<{ from?: string }>;
}) {
  const { fmsId } = await params;
  const { from } = await searchParams;
  const cookieHeader = await getCookieHeader();

  let row: DegradationRow;
  try {
    row = (await getDegradation(fmsId, { cookieHeader })).degradation;
  } catch {
    // 404 for "no such degradation" and "not yours" alike, and the same
    // page for a backend that does not serve this route yet.
    notFound();
  }

  const incident = incidentOf(row);
  const faults = faultsOf(row);
  // Carry the list's filter back, so Back lands where you left.
  const backHref = `/degradations${from ? `?state=${encodeURIComponent(from)}` : ''}`;

  return (
    <div className="px-4 sm:px-6 lg:px-8 py-4 sm:py-6 max-w-5xl flex flex-col gap-6">
      <div>
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to degradations
        </Link>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">
            {row.customer?.clientName ?? row.fmsCustomerName ?? 'Unmatched circuit'}
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            {row.circuitId && <span className="font-mono">{row.circuitId}</span>}
            {row.customer && (
              <>
                {' · '}
                <Link
                  href={`/customers/${row.customer.id}`}
                  className="text-brand-600 hover:text-brand-700"
                >
                  Open customer
                </Link>
              </>
            )}
            {!row.customer && (
              <span className="ml-2 text-amber-700">not matched to a SAM customer</span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {row.priority && <StatusPill tone="gray">{row.priority}</StatusPill>}
          <StatusPill tone={row.state === 'open' ? 'amber' : 'gray'}>
            {nowStateLabel(row)}
          </StatusPill>
        </div>
      </div>

      {/* The shape of the circuit — the reason this page exists. */}
      <section className="rounded-xl ring-1 ring-gray-200 bg-white p-5 flex flex-col gap-1">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-3">
          Paths
        </h2>
        <PathDiagram row={row} />
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <Facts
          title="This degradation"
          rows={[
            ['Status', nowStateLabel(row)],
            ['Exposed for', degradedFor(row.degradedHours)],
            ['Started', formatDateTime(row.degradedSince)],
            ['Detected by FMS', row.detectedAt ? formatDateTime(row.detectedAt) : null],
            ['Ended', row.endedAt ? formatDateTime(row.endedAt) : 'Still running'],
            ['Priority', row.priority],
          ]}
        />
        <Facts
          title="Where"
          rows={[
            ['Site', row.site],
            ['Switch', row.switchName],
            ['Port', row.port],
            ['Circuit ID', row.circuitId],
            ['SAM', row.samOwner?.name ?? null],
            [
              'ARC',
              row.customer?.currentArc != null
                ? formatRupees(row.customer.currentArc)
                : null,
            ],
          ]}
        />
      </section>

      {(incident.what || incident.where || incident.status) && (
        <section className="rounded-xl ring-1 ring-gray-200 bg-white p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-3">
            Incident
          </h2>
          {incident.what && <p className="text-sm text-gray-900">{incident.what}</p>}
          {incident.where && <p className="text-sm text-gray-600 mt-0.5">{incident.where}</p>}
          <dl className="mt-3 grid gap-x-8 gap-y-1 sm:grid-cols-2 text-sm">
            {incident.status && (
              <Row label="Status" value={incident.status} />
            )}
            {incident.estimatedRepairAt && (
              <Row label="Estimated repair" value={formatDateTime(incident.estimatedRepairAt)} />
            )}
          </dl>
        </section>
      )}

      {faults.length > 0 && (
        <section className="rounded-xl ring-1 ring-gray-200 bg-white p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-3">
            Faults
          </h2>
          <ul className="flex flex-col gap-3">
            {faults.map((f, i) => (
              <li key={i} className="flex items-start gap-3 text-sm">
                <Cable aria-hidden="true" className="w-4 h-4 mt-0.5 text-gray-400 shrink-0" />
                <span>
                  <span className="text-gray-900">{f.what ?? f.kind ?? 'Fault'}</span>
                  {f.since && (
                    <span className="block text-xs text-gray-500">
                      since {formatDateTime(f.since)}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {row.summary && (
        <p className="text-sm text-gray-600">{row.summary}</p>
      )}
    </div>
  );
}

function Facts({
  title,
  rows,
}: {
  title: string;
  rows: [string, string | null | undefined][];
}) {
  const shown = rows.filter(([, v]) => v);
  if (shown.length === 0) return null;
  return (
    <div className="rounded-xl ring-1 ring-gray-200 bg-white p-5">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-3">
        {title}
      </h2>
      <dl className="flex flex-col gap-1.5 text-sm">
        {shown.map(([k, v]) => (
          <Row key={k} label={k} value={v as string} />
        ))}
      </dl>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-3 justify-between">
      <dt className="text-gray-500 shrink-0">{label}</dt>
      <dd className="text-gray-900 text-right">{value}</dd>
    </div>
  );
}
