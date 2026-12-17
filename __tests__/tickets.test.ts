/**
 * Ticket presentation helpers. The age calculation is the one with a real
 * trap in it, so it gets most of the attention here.
 */
import { describe, it, expect } from 'vitest';
import { priorityTone, riskTone, ticketAge, type TicketRow } from '../services/tickets';

function row(over: Partial<TicketRow> = {}): TicketRow {
  return {
    id: 't1', complaintNo: 'COMP-1', status: 'Open', isOpen: true,
    priority: 'P2', category: 'Link Down', description: null, assignedTo: null,
    raisedAt: '2026-12-17T06:00:00.000Z', lastUpdatedAt: null, closedAt: null,
    ageHours: 1, riskLevel: 'Low', isRepeat: false, customer: null, samOwner: null,
    ...over,
  };
}

describe('ticketAge', () => {
  it('counts an OPEN ticket from now, not from the last sync', () => {
    // Their age_hours was computed when the sync ran, so trusting it would
    // understate the wait by up to the sync interval.
    const r = row({ isOpen: true, raisedAt: '2026-12-17T00:00:00.000Z', ageHours: 1 });
    expect(ticketAge(r, new Date('2026-12-17T06:00:00.000Z'))).toBe('6h');
  });

  it('uses their final figure for a CLOSED ticket', () => {
    const r = row({ isOpen: false, ageHours: 22.6, raisedAt: '2026-08-06T16:58:54.000Z' });
    expect(ticketAge(r, new Date('2026-12-17T06:00:00.000Z'))).toBe('23h');
  });

  it('switches to days past 48 hours', () => {
    const r = row({ isOpen: true, raisedAt: '2026-12-10T06:00:00.000Z' });
    expect(ticketAge(r, new Date('2026-12-17T06:00:00.000Z'))).toBe('7d');
  });

  it('shows minutes for something just raised, never "0h"', () => {
    const r = row({ isOpen: true, raisedAt: '2026-12-17T05:40:00.000Z' });
    expect(ticketAge(r, new Date('2026-12-17T06:00:00.000Z'))).toBe('20m');
  });

  it('never renders a negative or nonsense age', () => {
    expect(ticketAge(row({ isOpen: false, ageHours: null }), new Date())).toBe('—');
    // A clock skew that puts raisedAt in the future must not print "-3h".
    const future = row({ isOpen: true, raisedAt: '2027-01-01T00:00:00.000Z' });
    expect(ticketAge(future, new Date('2026-12-17T06:00:00.000Z'))).toBe('—');
  });
});

describe('tone helpers', () => {
  it('escalates P1 hardest and leaves unknown tiers neutral', () => {
    expect(priorityTone('P1')).toBe('red');
    expect(priorityTone('P2')).toBe('orange');
    expect(priorityTone('P3')).toBe('amber');
    expect(priorityTone('P4')).toBe('gray');
    expect(priorityTone(null)).toBe('gray');
    // Their tiers are free text; a new one must not throw or look alarming.
    expect(priorityTone('P9')).toBe('gray');
  });

  it('maps risk level case-insensitively', () => {
    expect(riskTone('High')).toBe('red');
    expect(riskTone('medium')).toBe('amber');
    expect(riskTone('LOW')).toBe('emerald');
    expect(riskTone(null)).toBe('gray');
  });
});

describe('staleHours', () => {
  it('reports how long ago the last successful pull was', async () => {
    const { staleHours } = await import('../services/tickets');
    expect(staleHours('2026-12-17T00:00:00.000Z', new Date('2026-12-17T06:00:00.000Z'))).toBe(6);
  });

  it('is null when there has never been a successful pull', async () => {
    const { staleHours } = await import('../services/tickets');
    // null syncedAt is the signal that the counts shown were never real.
    expect(staleHours(null)).toBeNull();
    expect(staleHours(undefined)).toBeNull();
    expect(staleHours('not a date')).toBeNull();
  });
});
