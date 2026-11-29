import { describe, expect, it } from 'vitest';
import { nextStatuses, STATUSES } from './statuses';

describe('nextStatuses (SPEC R105, R241)', () => {
  it('R105 R241: offers only the moves of the table', () => {
    expect(nextStatuses('draft')).toEqual(['sent']);
    expect(nextStatuses('interview')).toEqual(['offer', 'rejected']);
    expect(nextStatuses('no_response')).toContain('viewed');
  });

  it('R240: a final status offers nothing; no status offers itself', () => {
    for (const status of ['accepted', 'declined', 'rejected'] as const) {
      expect(nextStatuses(status)).toEqual([]);
    }
    for (const status of STATUSES) expect(nextStatuses(status)).not.toContain(status);
  });
});
