import { Building2, Router, Zap } from 'lucide-react';
import { nowState, pathCount, type DegradationRow } from '../services/degradations';

/**
 * The customer's circuit, drawn.
 *
 * The whole point of a degradation is a shape: paths that were designed
 * versus paths actually carrying traffic. A sentence saying "dual → single"
 * states it; a picture shows that one of two lines is cut and the other is
 * now carrying everything alone.
 *
 * Rendered as HTML boxes and rules rather than an SVG chart — it is a
 * schematic of two endpoints and N links, not plotted data.
 *
 * When FMS sends a word we cannot count, the raw text is shown instead of
 * a guessed number of lines.
 */
export function PathDiagram({ row }: { row: DegradationRow }) {
  const designed = pathCount(row.designedPaths);
  const live = pathCount(row.livePaths);
  const down = nowState(row) === 'no_service';

  // No service means nothing is carrying traffic, whatever `live_paths`
  // happens to say on the ending event.
  const carrying = down ? 0 : (live ?? 0);

  if (designed === null || designed === 0) {
    return (
      <p className="text-sm text-gray-600">
        {row.designedPaths || 'Unknown'} designed
        {row.livePaths ? `, ${row.livePaths} live` : ''}
      </p>
    );
  }

  const links = Array.from({ length: designed }, (_, i) => i < carrying);

  return (
    <div>
      <div className="flex items-stretch gap-3">
        <Endpoint icon={Building2} label="Customer" sub={row.site ?? undefined} />

        <div className="flex-1 flex flex-col justify-center gap-3 py-1 min-w-[120px]">
          {links.map((up, i) => (
            <Link key={i} up={up} />
          ))}
        </div>

        <Endpoint
          icon={Router}
          label="Gazon network"
          sub={row.switchName ?? undefined}
        />
      </div>

      <p className="mt-3 text-xs text-gray-600">
        <span className="font-medium text-gray-900">
          {carrying} of {designed}
        </span>{' '}
        {designed === 1 ? 'path' : 'paths'} carrying traffic
        {carrying === 0
          ? ' — the customer is down.'
          : carrying < designed
            ? ' — no fallback left if this one fails.'
            : '.'}
      </p>
    </div>
  );
}

function Endpoint({
  icon: Icon,
  label,
  sub,
}: {
  icon: typeof Building2;
  label: string;
  sub?: string;
}) {
  return (
    <div className="w-32 shrink-0 rounded-lg ring-1 ring-gray-200 bg-white px-3 py-2.5 flex flex-col justify-center">
      <Icon aria-hidden="true" className="w-4 h-4 text-gray-400" />
      <span className="mt-1 text-xs font-medium text-gray-900 leading-tight">{label}</span>
      {sub && (
        <span className="text-[11px] text-gray-500 leading-tight truncate" title={sub}>
          {sub}
        </span>
      )}
    </div>
  );
}

/**
 * One link. A dead one is dashed AND broken AND labelled, never red alone —
 * the same rule as the status pills.
 */
function Link({ up }: { up: boolean }) {
  return (
    <span className="flex items-center gap-2" role="img"
      aria-label={up ? 'Path carrying traffic' : 'Path down'}>
      <span className="relative flex-1 flex items-center">
        <span
          className={`flex-1 border-t-2 ${
            up ? 'border-emerald-500' : 'border-dashed border-rose-400'
          }`}
        />
        {!up && (
          // The break, drawn where the cut is.
          <span className="absolute left-1/2 -translate-x-1/2 bg-white px-1">
            <Zap aria-hidden="true" className="w-3.5 h-3.5 text-rose-600" />
          </span>
        )}
      </span>
      <span
        className={`text-[10px] font-medium w-10 shrink-0 ${
          up ? 'text-emerald-700' : 'text-rose-700'
        }`}
      >
        {up ? 'Up' : 'Down'}
      </span>
    </span>
  );
}
