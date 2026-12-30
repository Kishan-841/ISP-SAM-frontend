import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Cable } from 'lucide-react';
import { getCookieHeader } from '../../../lib/get-cookie-header';
import {
  degradedFor,
  faultsOf,
  incidentOf,
  nowState,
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

  const state = nowState(row);
  const banner =
    state === 'no_service'
      ? { box: 'ring-rose-200 bg-rose-50', text: 'text-rose-800', dot: 'bg-rose-600' }
      : state === 'degraded'
        ? { box: 'ring-amber-200 bg-amber-50/70', text: 'text-amber-900', dot: 'bg-amber-500' }
        : { box: 'ring-gray-200 bg-white', text: 'text-gray-900', dot: 'bg-emerald-500' };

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
        <div className="min-w-0">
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
        {row.priority && <StatusPill tone="gray">{row.priority}</StatusPill>}
      </div>

      {/*
        One banner carrying the state and how long it has run, instead of a
        small pill in the corner. This is the thing the page is about, and
        it is what a SAM needs before any of the detail below.
      */}
      <section className={`rounded-xl ring-1 ring-inset p-4 sm:p-5 ${banner.box}`}>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className={`inline-flex items-center gap-2 text-base font-semibold ${banner.text}`}>
            <span aria-hidden="true" className={`w-2 h-2 rounded-full ${banner.dot}`} />
            {nowStateLabel(row)}
          </span>
          <span className="text-sm text-gray-600">
            {row.state === 'open' ? 'for' : 'lasted'}{' '}
            <span className="font-medium text-gray-900 tabular-nums">
              {degradedFor(row.degradedHours)}
            </span>
          </span>
        </div>
        <div className="mt-4">
          <PathDiagram row={row} />
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <Facts
          title="This degradation"
          rows={[
            // Status and duration are the banner's job — repeating them
            // here just made the reader check whether they agreed.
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
          {/*
            A rule down the left instead of the same icon repeated on every
            row: four copies of one glyph distinguished nothing, and the
            list is a sequence in time, which a rule shows and an icon does
            not.
          */}
          <ol className="flex flex-col gap-3 border-l border-gray-200 pl-4">
            {faults.map((f, i) => (
              <li key={i} className="relative text-sm">
                <span
                  aria-hidden="true"
                  className="absolute -left-[21px] top-1.5 w-1.5 h-1.5 rounded-full bg-gray-300"
                />
                <span className="text-gray-900">{f.what ?? f.kind ?? 'Fault'}</span>
                {f.since && (
                  <span className="block text-xs text-gray-500">
                    since {formatDateTime(f.since)}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}

      {row.summary && (
        <section className="rounded-xl ring-1 ring-gray-200 bg-white p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">
            What FMS reported
          </h2>
          {/*
            Attributed, not floating. It is FMS's own wording and it
            describes the degradation as it was WHEN RAISED — so on an
            ended one it can read "running on one path" under a heading
            saying No service. Said plainly, that is history; left bare at
            the foot of the page it looked like a contradiction.
          */}
          <p className="text-sm text-gray-700 max-w-[75ch]">{row.summary}</p>
          {row.state !== 'open' && (
            <p className="mt-1.5 text-xs text-gray-500">
              As reported when the degradation was raised.
            </p>
          )}
        </section>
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

/**
 * A fact. Label left, value right.
 *
 * The value wraps and breaks rather than being pushed off: switch names
 * here run to "R2-Godrej-Passport-Sales-Office-Hu-57.48", which with a
 * fixed label column either overflowed or squeezed the label.
 */
function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-4 justify-between items-baseline">
      <dt className="text-gray-500 shrink-0">{label}</dt>
      <dd className="text-gray-900 text-right min-w-0 break-words">{value}</dd>
    </div>
  );
}
