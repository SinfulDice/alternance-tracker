import { describe, expect, it } from 'vitest';
import {
  applicationStatusSchema,
  canMove,
  changeStatus,
  changeToUndo,
  createApplication,
  FINAL_STATUSES,
  undoLastChange,
  type Application,
  type ApplicationStatus,
  type StatusMove,
} from './application.js';

/** Unit tests of the state machine (SPEC R240-R246, R180): pure functions, no database. */

const T0 = new Date('2026-11-29T10:00:00.000Z');
const at = (minutes: number) => new Date(T0.getTime() + minutes * 60_000);
let nextId = 0;
const id = () => `change-${++nextId}`;

function fresh() {
  return createApplication({
    id: 'app-1',
    changeId: id(),
    userId: 'user-1',
    fields: { companyId: 'company-1' },
    now: T0,
  });
}

/** Plays a series of moves from a fresh draft, keeping the whole history. */
function play(steps: Array<ApplicationStatus | 'undo'>) {
  const created = fresh();
  let application: Application = created.application;
  const history = [created.change];
  steps.forEach((step, index) => {
    const now = at(index + 1);
    const result: StatusMove =
      step === 'undo'
        ? undoLastChange(application, history, { changeId: id(), now })
        : changeStatus(application, step, { changeId: id(), comment: null, source: 'user', now });
    application = result.application;
    history.push(result.change);
  });
  return { application, history };
}

const ALLOWED: Record<ApplicationStatus, ApplicationStatus[]> = {
  draft: ['sent'],
  sent: ['viewed', 'interview', 'rejected', 'no_response'],
  viewed: ['interview', 'rejected', 'no_response'],
  interview: ['offer', 'rejected'],
  offer: ['accepted', 'declined'],
  no_response: ['interview', 'viewed', 'rejected'],
  accepted: [],
  declined: [],
  rejected: [],
};

describe('application state machine', () => {
  it('R240: nine statuses, three of them final', () => {
    expect(applicationStatusSchema.options).toHaveLength(9);
    expect(FINAL_STATUSES).toEqual(['accepted', 'declined', 'rejected']);
  });

  it('R241: exactly the moves of the table are allowed (81 pairs checked), never to the same status', () => {
    for (const from of applicationStatusSchema.options) {
      for (const to of applicationStatusSchema.options) {
        expect(canMove(from, to), `${from} → ${to}`).toBe(ALLOWED[from].includes(to));
      }
    }
  });

  it('R231 R244: a new application is a draft, its history starts with null → draft', () => {
    const { application, change } = fresh();
    expect(application).toMatchObject({ status: 'draft', sentAt: null, offerId: null });
    expect(change).toMatchObject({ fromStatus: null, toStatus: 'draft', source: 'user', at: T0 });
  });

  it('R242: a move not in the table throws INVALID_STATUS_TRANSITION naming both statuses', () => {
    const { application } = fresh();
    expect(() =>
      changeStatus(application, 'offer', {
        changeId: id(),
        comment: null,
        source: 'user',
        now: T0,
      }),
    ).toThrow(
      expect.objectContaining({
        kind: 'conflict',
        code: 'INVALID_STATUS_TRANSITION',
        message: expect.stringMatching(/draft.*offer/),
      }),
    );
  });

  it('R243 R180: the first move to sent sets sentAt; later moves keep it; the old entity is unchanged', () => {
    const { application, history } = play(['sent', 'viewed', 'interview']);
    expect(application.sentAt).toEqual(at(1));
    expect(application.status).toBe('interview');
    expect(history.map((c) => `${c.fromStatus}→${c.toStatus}`)).toEqual([
      'null→draft',
      'draft→sent',
      'sent→viewed',
      'viewed→interview',
    ]);
    expect(fresh().application.status).toBe('draft');
  });

  it('R246: undo goes back one step each time, with a line source "undo"', () => {
    const one = play(['sent', 'viewed', 'undo']);
    expect(one.application.status).toBe('sent');
    expect(one.history.at(-1)).toMatchObject({
      fromStatus: 'viewed',
      toStatus: 'sent',
      source: 'undo',
    });

    const two = play(['sent', 'viewed', 'undo', 'undo']);
    expect(two.application.status).toBe('draft');
  });

  it('R243 R246: undoing back to draft clears sentAt; sending again sets a new one', () => {
    const back = play(['sent', 'undo']);
    expect(back.application).toMatchObject({ status: 'draft', sentAt: null });
    const again = play(['sent', 'undo', 'sent']);
    expect(again.application.sentAt).toEqual(at(3));
  });

  it('R246: undo can leave a final status (it does not use the table)', () => {
    const { application } = play(['sent', 'rejected', 'undo']);
    expect(application.status).toBe('sent');
  });

  it('R246: neither the creation nor an undo is undone → NOTHING_TO_UNDO', () => {
    expect(() => play(['undo'])).toThrow(expect.objectContaining({ code: 'NOTHING_TO_UNDO' }));
    expect(() => play(['sent', 'undo', 'undo'])).toThrow(
      expect.objectContaining({ code: 'NOTHING_TO_UNDO' }),
    );
  });

  it('R246: after an undo, a new change is the next one undone', () => {
    // draft → sent → viewed, undo (→ sent), sent → interview
    const { history } = play(['sent', 'viewed', 'undo', 'interview']);
    expect(changeToUndo(history)).toMatchObject({ fromStatus: 'sent', toStatus: 'interview' });
    // then: undo (→ sent); the next one skips the cancelled pair and finds draft → sent
    const deeper = play(['sent', 'viewed', 'undo', 'interview', 'undo']);
    expect(changeToUndo(deeper.history)).toMatchObject({ fromStatus: 'draft', toStatus: 'sent' });
  });
});
