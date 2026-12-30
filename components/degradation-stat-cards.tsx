'use client';

import { CircleCheck, Cable, Unplug, Layers, type LucideIcon } from 'lucide-react';
import type { DegradationFilter } from '../services/degradations';

/**
 * The state filter, as a KPI row rather than a row of pills.
 *
 * These are the headline numbers AND the primary filter: a count you can
 * read at a glance and press to narrow to. Status colour never carries the
 * meaning on its own — every card has an icon and a label beside it.
 *
 * Only the two cards that mean something is wrong take a status colour.
 * Colouring all four would rank nothing, which is the same mistake as
 * tinting every open ticket.
 */

type Card = {
  key: DegradationFilter;
  label: string;
  hint: string;
  icon: LucideIcon;
  tone: 'critical' | 'serious' | 'quiet';
};

const CARDS: Card[] = [
  {
    key: 'down',
    label: 'No service',
    hint: 'Both paths gone — these customers are down',
    icon: Unplug,
    tone: 'critical',
  },
  {
    key: 'active',
    label: 'No redundancy',
    hint: 'Running on one path, one fault from down',
    icon: Cable,
    tone: 'serious',
  },
  {
    key: 'restored',
    label: 'Restored',
    hint: 'Redundancy is back',
    icon: CircleCheck,
    tone: 'quiet',
  },
  {
    key: 'all',
    label: 'All tracked',
    hint: 'Everything FMS reports to SAM',
    icon: Layers,
    tone: 'quiet',
  },
];

const TONE = {
  critical: {
    idle: 'ring-rose-200 bg-rose-50/50 hover:bg-rose-50',
    on: 'ring-rose-500 bg-rose-50 ring-2',
    figure: 'text-rose-700',
    icon: 'text-rose-600',
  },
  serious: {
    idle: 'ring-amber-200 bg-amber-50/40 hover:bg-amber-50',
    on: 'ring-amber-500 bg-amber-50 ring-2',
    figure: 'text-amber-800',
    icon: 'text-amber-600',
  },
  quiet: {
    idle: 'ring-gray-200 bg-white hover:bg-gray-50',
    on: 'ring-brand-500 bg-brand-50/40 ring-2',
    figure: 'text-gray-900',
    icon: 'text-gray-400',
  },
} as const;

export function DegradationStatCards({
  counts,
  state,
  onSelect,
}: {
  counts: { active: number; down: number; unmatched: number; total: number };
  state: DegradationFilter;
  onSelect: (next: DegradationFilter) => void;
}) {
  const value = (k: DegradationFilter) =>
    k === 'down'
      ? counts.down
      : k === 'active'
        ? counts.active
        : k === 'restored'
          ? Math.max(0, counts.total - counts.active - counts.down)
          : counts.total;

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {CARDS.map((c) => {
        const on = c.key === state;
        const tone = TONE[c.tone];
        const Icon = c.icon;
        return (
          <button
            key={c.key}
            type="button"
            aria-pressed={on}
            onClick={() => onSelect(c.key)}
            className={`text-left rounded-xl ring-1 ring-inset p-4 transition-colors ${
              on ? tone.on : tone.idle
            }`}
          >
            <span className="flex items-center gap-2">
              <Icon aria-hidden="true" className={`w-4 h-4 ${tone.icon}`} />
              <span className="text-xs font-medium text-gray-700">{c.label}</span>
            </span>
            {/* Hero figure: tabular so the row of numbers aligns. */}
            <span className={`mt-2 block text-3xl font-semibold tabular-nums ${tone.figure}`}>
              {value(c.key)}
            </span>
            <span className="mt-0.5 block text-[11px] leading-tight text-gray-500">
              {c.hint}
            </span>
          </button>
        );
      })}
    </div>
  );
}
