/**
 * The presentation rules that are easy to get wrong, and were.
 */
import { describe, it, expect, vi } from 'vitest';
import {
  degradedFor,
  isProlonged,
  nowState,
  nowStateLabel,
  pathsSummary,
  PROLONGED_HOURS,
  type DegradationRow,
} from '../services/degradations';

function row(over: Partial<DegradationRow> = {}): DegradationRow {
  return {
    id: 'd1', fmsId: 1, state: 'open', nowState: 'degraded',
    degradedSince: '2026-12-29T09:00:00.000Z', detectedAt: null, endedAt: null,
    degradedHours: 6,
    circuitId: '1100000', fmsCustomerName: 'EXAMPLE', priority: 'P2',
    designedPaths: 'dual', livePaths: 'single', summary: null, site: 'Sangli',
    switchName: null, port: null, faults: null, incident: null,
    customer: null, samOwner: null,
    ...over,
  };
}

describe('what the customer is right now', () => {
  it('never calls a customer with no service "restored"', () => {
    // The trap: no_service arrives on the *ended* event, because the
    // degradation ended when the surviving path died too.
    const r = row({ state: 'ended', nowState: 'no_service', endedAt: '2026-12-29T12:00:00Z' });
    expect(nowState(r)).toBe('no_service');
    expect(nowStateLabel(r)).toBe('No service');
    expect(nowStateLabel(r)).not.toMatch(/restor/i);
  });

  it('labels the ordinary states', () => {
    expect(nowStateLabel(row())).toBe('No redundancy');
    expect(nowStateLabel(row({ nowState: 'ok' }))).toBe('Restored');
    expect(nowStateLabel(row({ nowState: 'not_tracked' }))).toBe('Not tracked');
  });

  it('renders an unknown state as itself rather than guessing', () => {
    // `status` is free text on FMS's side and new values will appear.
    const r = row({ nowState: 'partially_restored' });
    expect(nowState(r)).toBe('unknown');
    expect(nowStateLabel(r)).toBe('partially_restored');
  });
});

describe('paths', () => {
  it('shows the arrow only when paths were actually reduced', () => {
    expect(pathsSummary(row())).toEqual({ kind: 'reduced', designed: 'dual', live: 'single' });
  });

  it('does not claim a loss once the paths are equal again', () => {
    // `dual → dual` beside "No service" reads as though the customer has
    // both paths while they are down.
    const r = row({ state: 'ended', nowState: 'no_service', livePaths: 'dual' });
    expect(pathsSummary(r)).toEqual({ kind: 'plain', text: 'dual' });
  });

  it('copes with either side missing', () => {
    expect(pathsSummary(row({ livePaths: null }))).toEqual({ kind: 'plain', text: 'dual' });
    expect(pathsSummary(row({ designedPaths: null, livePaths: null }))).toBeNull();
  });
});

describe('exposure', () => {
  it('reads in the units a person would say', () => {
    expect(degradedFor(0.4)).toBe('<1h');
    expect(degradedFor(21)).toBe('21h');
    expect(degradedFor(74)).toBe('3d');
  });

  it('refuses to invent a duration', () => {
    expect(degradedFor(Number.NaN)).toBe('—');
    expect(degradedFor(-5)).toBe('—');
  });

  it('counts only a live degradation as prolonged', () => {
    expect(isProlonged(row({ degradedHours: PROLONGED_HOURS + 1 }))).toBe(true);
    expect(isProlonged(row({ degradedHours: 2 }))).toBe(false);
    // Already over: however long it ran, it is not an exposure now.
    expect(
      isProlonged(row({ state: 'ended', nowState: 'ok', degradedHours: 400 })),
    ).toBe(false);
  });
});

describe('surviving a backend that is an older version', () => {
  // The frontend deploys on push; the backend is pulled and rebuilt by
  // hand. A successful response can therefore be missing a field this page
  // needs — which is not a fetch failure, so no try/catch around the fetch
  // sees it, and reading through it took down the whole route in production.
  it('fills in facets and counts the old backend does not send', async () => {
    const mod = await import('../services/degradations');
    const api = await import('../services/api-client');
    vi.spyOn(api, 'apiGet').mockResolvedValue({
      degradations: [],
      counts: { active: 1, down: 0, total: 1 },
    } as never);

    const res = await mod.getDegradations();
    expect(res.facets.sams).toEqual([]);
    expect(res.facets.priorities).toEqual([]);
    expect(res.counts.unmatched).toBe(0);
    expect(res.counts.active).toBe(1);
    vi.restoreAllMocks();
  });
});

describe('reading a path count out of free text', () => {
  // FMS sends words, and the field is theirs to extend. A count we cannot
  // read must not become a guessed number of lines in the diagram.
  it('reads the words FMS actually sends', async () => {
    const { pathCount } = await import('../services/degradations');
    expect(pathCount('dual')).toBe(2);
    expect(pathCount('Single')).toBe(1);
    expect(pathCount(' TRIPLE ')).toBe(3);
  });

  it('reads a leading number', async () => {
    const { pathCount } = await import('../services/degradations');
    expect(pathCount('2')).toBe(2);
    expect(pathCount('4 paths')).toBe(4);
  });

  it('returns null for anything it cannot read, rather than guessing', async () => {
    const { pathCount } = await import('../services/degradations');
    expect(pathCount('mesh')).toBeNull();
    expect(pathCount('')).toBeNull();
    expect(pathCount(null)).toBeNull();
    // Absurd counts are not drawn either.
    expect(pathCount('99')).toBeNull();
  });
});

describe('fault ordering', () => {
  it('puts the newest fault first and sinks undated ones', async () => {
    const { faultsOf } = await import('../services/degradations');
    const r = row({
      faults: [
        { kind: 'link_down', what: 'Old', since: '2026-03-05T11:59:00Z' },
        { kind: 'unreachable', what: 'Undated' },
        { kind: 'unreachable', what: 'Newest', since: '2026-12-29T21:59:00Z' },
      ],
    });
    expect(faultsOf(r).map((f) => f.what)).toEqual(['Newest', 'Old', 'Undated']);
  });

  it('ignores junk in the faults array instead of throwing', async () => {
    const { faultsOf } = await import('../services/degradations');
    expect(faultsOf(row({ faults: null }))).toEqual([]);
    expect(faultsOf(row({ faults: ['nope', 42, null] }))).toEqual([]);
  });
});
