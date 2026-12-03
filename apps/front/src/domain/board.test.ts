import { describe, expect, it } from 'vitest';
import { COLUMNS, groupByColumn, sinceLabel, type Card } from './board';
import { STATUSES, STATUS_LABELS, nextStatuses } from './statuses';

const card = (
  id: string,
  status: Card['status'],
  updatedAt = '2026-12-01T10:00:00.000Z',
): Card => ({
  id,
  status,
  company: 'Acme',
  title: 'Dev web',
  updatedAt,
});

describe('kanban', () => {
  it('R406: columns in order, the three final statuses together in "terminées"', () => {
    expect(COLUMNS.map((c) => c.id)).toEqual([
      'draft',
      'sent',
      'viewed',
      'interview',
      'no_response',
      'offer',
      'done',
    ]);
    expect(COLUMNS.at(-1)!.statuses).toEqual(['accepted', 'declined', 'rejected']);
  });

  it('R406: every status has exactly one column', () => {
    for (const status of STATUSES) {
      expect(COLUMNS.filter((c) => c.statuses.includes(status))).toHaveLength(1);
    }
  });

  it('R406: groups the cards, the most recently moved first, empty columns kept', () => {
    const columns = groupByColumn([
      card('a', 'sent', '2026-11-01T00:00:00.000Z'),
      card('b', 'sent', '2026-11-20T00:00:00.000Z'),
      card('c', 'rejected'),
      card('d', 'accepted'),
    ]);
    expect(columns.get('sent')!.map((c) => c.id)).toEqual(['b', 'a']);
    expect(
      columns
        .get('done')!
        .map((c) => c.id)
        .sort(),
    ).toEqual(['c', 'd']);
    expect(columns.get('draft')).toEqual([]);
  });

  it('R406: how long a card has been in its status', () => {
    const now = new Date('2026-12-03T12:00:00.000Z');
    expect(sinceLabel('2026-12-03T08:00:00.000Z', now)).toBe("aujourd'hui");
    expect(sinceLabel('2026-12-02T08:00:00.000Z', now)).toBe('hier');
    expect(sinceLabel('2026-11-29T08:00:00.000Z', now)).toBe('4 j');
  });
});

describe('statuses', () => {
  it('R407: a French label for every status', () => {
    expect(STATUS_LABELS).toEqual({
      draft: 'brouillon',
      sent: 'envoyée',
      viewed: 'vue',
      interview: 'entretien',
      no_response: 'sans réponse',
      offer: 'offre',
      accepted: 'acceptée',
      declined: 'refusée par moi',
      rejected: 'refusée',
    });
  });

  it('R410 (R241): only the allowed moves are offered, none from a final status', () => {
    expect(nextStatuses('draft')).toEqual(['sent']);
    expect(nextStatuses('interview')).toEqual(['offer', 'rejected']);
    expect(nextStatuses('accepted')).toEqual([]);
  });
});
