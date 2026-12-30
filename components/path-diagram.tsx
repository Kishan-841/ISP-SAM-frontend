import { Building2, Router, Zap } from 'lucide-react';
import {
  nowState,
  pathCount,
  type DegradationRow,
} from '../services/degradations';

/**
 * The customer's circuit, drawn.
 *
 * The point of a degradation is a shape: paths designed versus paths
 * actually carrying traffic. A sentence says "dual → single"; a picture
 * shows one of two lines cut and the other carrying everything alone.
 *
 * HTML boxes and rules, not an SVG chart — a schematic of two endpoints
 * and N links, not plotted data.
 *
 * The boxes name ROLES only. They used to carry the site and switch name
 * too, which truncated to "R2-Godrej-Passpor…" directly above a Where card
 * showing the same value in full. The identifiers live there; this shows
 * the topology.
 */
export function PathDiagram({ row }: { row: DegradationRow }) {
  const designed = pathCount(row.designedPaths);
  const live = pathCount(row.livePaths);
  const down = nowState(row) === 'no_service';

  // No service means nothing is carrying traffic, whatever `live_paths`
  // says on the ending event.
  const carrying = down ? 0 : (live ?? 0);

  if (designed === null || designed === 0) {
    return (
      <p className="text-sm text-gray-600">
        {row.designedPaths || 'Unknown'} designed
        {row.livePaths ? `, ${row.livePaths} live` : ''}
      </p>
    );
  }

  // Which link is which is NOT something to infer. I had each dead link
  // labelled with faults[i], but FMS never says its faults are per-path or
  // in path order — that correspondence was invented, and it showed,
  // captioning two different links with the same fault. The diagram states
  // the shape; the Faults section states what is wrong, unpaired.
  const links = Array.from({ length: designed }, (_, i) => i < carrying);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-gray-700">
        <span className="text-base font-semibold text-gray-900 tabular-nums">
          {carrying} of {designed}
        </span>{' '}
        {designed === 1 ? 'path' : 'paths'} carrying traffic
        {carrying === 0
          ? ' — the customer is down.'
          : carrying < designed
            ? ' — no fallback left if this one fails.'
            : '.'}
      </p>

      {/* Bounded: the run between the boxes carries one bit per line, so a
          full-width stretch of dashes was a lot of pixels saying little. */}
      <div className="flex items-stretch gap-2 max-w-xl">
        <Endpoint icon={Building2} label="Customer" />
        <div className="flex-1 flex flex-col justify-center gap-2.5 min-w-0">
          {links.map((up, i) => (
            <Link key={i} up={up} />
          ))}
        </div>
        <Endpoint icon={Router} label="Gazon network" />
      </div>
    </div>
  );
}

function Endpoint({ icon: Icon, label }: { icon: typeof Building2; label: string }) {
  return (
    <div className="w-28 shrink-0 rounded-lg ring-1 ring-gray-200 bg-gray-50/70 px-3 py-3 flex flex-col items-center justify-center text-center gap-1.5">
      <Icon aria-hidden="true" className="w-4 h-4 text-gray-400" />
      <span className="text-[11px] font-medium text-gray-700 leading-tight">{label}</span>
    </div>
  );
}

/**
 * One link.
 *
 * A dead one is dashed AND broken AND labelled, never red alone — the same
 * rule as the status pills. The label sits ON the line rather than off its
 * right end, where it read as belonging to the box beside it.
 */
function Link({ up }: { up: boolean }) {
  return (
    <span
      className="relative flex items-center min-h-[26px]"
      role="img"
      aria-label={up ? 'Path carrying traffic' : 'Path down'}
    >
      <span
        className={`flex-1 border-t-2 ${
          up ? 'border-emerald-500' : 'border-dashed border-rose-300'
        }`}
      />
      <span
        className={`absolute left-1/2 -translate-x-1/2 max-w-full inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${
          up
            ? 'bg-white text-emerald-700 ring-emerald-200'
            : 'bg-white text-rose-700 ring-rose-200'
        }`}
      >
        {!up && <Zap aria-hidden="true" className="w-3 h-3 shrink-0" />}
        {up ? 'Up' : 'Down'}
      </span>
    </span>
  );
}
