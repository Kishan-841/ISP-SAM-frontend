import Link from 'next/link';
import { Cable } from 'lucide-react';
import {
  degradedFor,
  incidentOf,
  isProlonged,
  nowState,
  nowStateLabel,
  pathsSummary,
  type DegradationRow,
} from '../services/degradations';

/**
 * Link degradations on a customer page.
 *
 * Renders NOTHING when the customer has none. Unlike tickets — where "0
 * open of 127" is itself information — a customer with full redundancy is
 * the normal case, and a permanent empty card for it would be noise on
 * every one of 742 customer pages.
 *
 * A server component: it holds no `cell` functions and needs no client
 * state, so there is nothing to send across the boundary.
 */
export function CustomerDegradationsPanel({ rows }: { rows: DegradationRow[] }) {
  // Anything live comes first; a history of resolved ones is context.
  const live = rows.filter((d) => {
    const s = nowState(d);
    return s === 'degraded' || s === 'no_service';
  });
  if (rows.length === 0) return null;

  const worst = live.find((d) => nowState(d) === 'no_service') ?? live[0] ?? null;
  const tone = worst
    ? nowState(worst) === 'no_service'
      ? 'ring-rose-200 bg-rose-50'
      : isProlonged(worst)
        ? 'ring-rose-200 bg-rose-50/60'
        : 'ring-amber-200 bg-amber-50/60'
    : 'ring-gray-200 bg-white';

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500">
          Link Degradations
        </h2>
        <Link href="/degradations" className="text-xs text-brand-600 hover:text-brand-700">
          All degradations →
        </Link>
      </div>

      <div className={`rounded-xl ring-1 p-4 flex flex-col gap-3 ${tone}`}>
        {live.length === 0 && (
          <p className="text-sm text-gray-600">
            Redundancy is intact. {rows.length} past{' '}
            {rows.length === 1 ? 'degradation' : 'degradations'} on record.
          </p>
        )}

        {live.map((d) => {
          const incident = incidentOf(d);
          const down = nowState(d) === 'no_service';
          return (
            <div key={d.id} className="flex items-start gap-3">
              <Cable
                aria-hidden="true"
                className={`w-4 h-4 mt-0.5 shrink-0 ${down ? 'text-rose-700' : 'text-amber-700'}`}
              />
              <div className="min-w-0 text-sm">
                <p className={`font-medium ${down ? 'text-rose-900' : 'text-gray-900'}`}>
                  {nowStateLabel(d)}
                  {(() => {
                    const paths = pathsSummary(d);
                    if (!paths) return null;
                    return (
                      <span className="ml-2 font-normal text-gray-600">
                        {paths.kind === 'reduced'
                          ? `${paths.designed} → ${paths.live}`
                          : paths.text}
                      </span>
                    );
                  })()}
                  <span className="ml-2 font-normal text-gray-500">
                    · {degradedFor(d.degradedHours)}
                  </span>
                </p>
                {d.summary && <p className="text-gray-700 mt-0.5">{d.summary}</p>}
                {incident.what && (
                  <p className="text-xs text-gray-500 mt-0.5">
                    {incident.what}
                    {incident.where && ` — ${incident.where}`}
                  </p>
                )}
              </div>
            </div>
          );
        })}

        {live.length > 0 && rows.length > live.length && (
          <p className="text-xs text-gray-500 border-t border-black/5 pt-2">
            {rows.length - live.length} earlier{' '}
            {rows.length - live.length === 1 ? 'degradation' : 'degradations'} on record.
          </p>
        )}
      </div>
    </section>
  );
}
