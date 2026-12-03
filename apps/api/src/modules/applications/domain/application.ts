import { z } from 'zod';
import { invalidStatusTransition, nothingToUndo } from './application.errors.js';

/**
 * The Application entity and its state machine (SPEC R230-R247).
 *
 * The heart of the product: every rule about statuses lives HERE, in pure
 * functions, tested without a database (SPEC R180, R188). A use case only
 * loads, calls these functions, and saves what they return.
 */

// --- statuses and the state machine (SPEC R240, R241) ---

export const applicationStatusSchema = z.enum([
  'draft',
  'sent',
  'viewed',
  'interview',
  'offer',
  'accepted',
  'declined',
  'rejected',
  'no_response',
]);
export type ApplicationStatus = z.infer<typeof applicationStatusSchema>;

/**
 * SPEC R241: for each status, where it may go. Any move not in this table is
 * refused, including "to the same status". Final statuses go nowhere.
 * `satisfies Record<ApplicationStatus, ...>`: forgetting a status does not compile.
 */
export const TRANSITIONS = {
  draft: ['sent'],
  sent: ['viewed', 'interview', 'rejected', 'no_response'],
  viewed: ['interview', 'rejected', 'no_response'],
  interview: ['offer', 'rejected'],
  offer: ['accepted', 'declined'],
  no_response: ['interview', 'viewed', 'rejected'], // late answer (⚠ CHOIX of R241)
  accepted: [],
  declined: [],
  rejected: [],
} as const satisfies Record<ApplicationStatus, readonly ApplicationStatus[]>;

/** SPEC R240: nothing leaves these, except an undo (R246). */
export const FINAL_STATUSES: readonly ApplicationStatus[] = ['accepted', 'declined', 'rejected'];

/** Is `from → to` in the table of R241? */
export function canMove(from: ApplicationStatus, to: ApplicationStatus): boolean {
  return (TRANSITIONS[from] as readonly ApplicationStatus[]).includes(to);
}

// --- value objects (SPEC R231, R242) ---

export const applicationChannelSchema = z.enum([
  'email',
  'company_site',
  'job_board',
  'linkedin',
  'in_person',
  'other',
]);
export type ApplicationChannel = z.infer<typeof applicationChannelSchema>;

export const applicationNotesSchema = z
  .string()
  .trim()
  .min(1)
  .max(5000)
  .brand<'ApplicationNotes'>();
export type ApplicationNotes = z.infer<typeof applicationNotesSchema>;

/** The comment of a status change (SPEC R242). */
export const statusCommentSchema = z.string().trim().min(1).max(1000).brand<'StatusComment'>();
export type StatusComment = z.infer<typeof statusCommentSchema>;

/** Who made a change (SPEC R244). `automatic` comes later (R248, R249). */
export type StatusChangeSource = 'user' | 'automatic' | 'undo';

// --- the entities (SPEC R230, R244) ---

export type Application = Readonly<{
  id: string;
  userId: string;
  companyId: string;
  /** `null`: a spontaneous application (SPEC R230). */
  offerId: string | null;
  contactId: string | null;
  /** Only changed by `changeStatus` and `undoLastChange`, never by a PATCH (SPEC R233). */
  status: ApplicationStatus;
  /** The first move to `sent` (SPEC R243). */
  sentAt: Date | null;
  channel: ApplicationChannel | null;
  notes: ApplicationNotes | null;
  createdAt: Date;
  updatedAt: Date;
}>;

/** One line of the history (SPEC R244). `fromStatus` is `null` for the creation. */
export type StatusChange = Readonly<{
  id: string;
  userId: string;
  applicationId: string;
  fromStatus: ApplicationStatus | null;
  toStatus: ApplicationStatus;
  comment: StatusComment | null;
  source: StatusChangeSource;
  at: Date;
}>;

/** A new application and its first history line (`null → draft`). */
export type NewApplication = Readonly<{ application: Application; change: StatusChange }>;

/** A new state of the application, and the history line that explains it (it has a `fromStatus`). */
export type StatusMove = Readonly<{
  application: Application;
  change: StatusChange & { fromStatus: ApplicationStatus };
}>;

export type ApplicationFields = {
  companyId: string;
  offerId?: string | null;
  contactId?: string | null;
  channel?: ApplicationChannel | null;
  notes?: ApplicationNotes | null;
};

/** SPEC R233: the only fields a PATCH may change. */
export type ApplicationChanges = {
  channel?: ApplicationChannel | null;
  notes?: ApplicationNotes | null;
  contactId?: string | null;
};

/**
 * SPEC R231, R244: a new application is always `draft`, and its history
 * starts with the line `null → draft`.
 */
export function createApplication(input: {
  id: string;
  changeId: string;
  userId: string;
  fields: ApplicationFields;
  now: Date;
}): NewApplication {
  const { fields, now } = input;
  const application: Application = {
    id: input.id,
    userId: input.userId,
    companyId: fields.companyId,
    offerId: fields.offerId ?? null,
    contactId: fields.contactId ?? null,
    status: 'draft',
    sentAt: null,
    channel: fields.channel ?? null,
    notes: fields.notes ?? null,
    createdAt: now,
    updatedAt: now,
  };
  return {
    application,
    change: {
      id: input.changeId,
      userId: input.userId,
      applicationId: input.id,
      fromStatus: null,
      toStatus: 'draft',
      comment: null,
      source: 'user',
      at: now,
    },
  };
}

/** SPEC R233, R180: a NEW application; `undefined` keeps, `null` empties. */
export function updateApplication(
  application: Application,
  changes: ApplicationChanges,
  now: Date,
): Application {
  return {
    ...application,
    channel: changes.channel !== undefined ? changes.channel : application.channel,
    notes: changes.notes !== undefined ? changes.notes : application.notes,
    contactId: changes.contactId !== undefined ? changes.contactId : application.contactId,
    updatedAt: now,
  };
}

/**
 * SPEC R241-R244: moves the application to `to`, following the table.
 * Throws INVALID_STATUS_TRANSITION (409) for a move not in the table.
 * The first move to `sent` sets `sentAt`; later moves never change it (R243).
 */
export function changeStatus(
  application: Application,
  to: ApplicationStatus,
  move: { changeId: string; comment: StatusComment | null; source: StatusChangeSource; now: Date },
): StatusMove {
  if (!canMove(application.status, to)) throw invalidStatusTransition(application.status, to);
  return applyMove(application, to, move);
}

/**
 * SPEC R246: which history line the next undo cancels, or `null` if there is
 * nothing left to undo.
 *
 * Read the history from the newest line back: each `undo` line cancels one
 * earlier change, so we count them (`pending`) and skip that many changes.
 * The first change not cancelled is the answer. The creation line
 * (`fromStatus: null`) is never undone, so the walk stops there.
 *
 *   draft → sent → viewed, undo        → the next undo cancels `draft → sent`
 *   draft → sent → viewed, undo, undo  → nothing left (only the creation)
 */
export function changeToUndo(history: readonly StatusChange[]): StatusChange | null {
  let pending = 0;
  for (const change of [...history].reverse()) {
    if (change.fromStatus === null) return null; // the creation
    if (change.source === 'undo') pending += 1;
    else if (pending > 0) pending -= 1;
    else return change;
  }
  return null;
}

/**
 * SPEC R246: cancels the last change not yet cancelled. The status goes back
 * to its `fromStatus`, without the table of R241 (it may leave a final
 * status). Going back to `draft` clears `sentAt` (R243).
 * Throws NOTHING_TO_UNDO (409) when only the creation is left.
 */
export function undoLastChange(
  application: Application,
  history: readonly StatusChange[],
  move: { changeId: string; now: Date },
): StatusMove {
  const target = changeToUndo(history);
  if (target === null || target.fromStatus === null) throw nothingToUndo(application.id);
  return applyMove(application, target.fromStatus, { ...move, comment: null, source: 'undo' });
}

/** Builds the new application and its history line. No check: the callers did them. */
function applyMove(
  application: Application,
  to: ApplicationStatus,
  move: { changeId: string; comment: StatusComment | null; source: StatusChangeSource; now: Date },
): StatusMove {
  let sentAt = application.sentAt;
  if (to === 'sent' && sentAt === null) sentAt = move.now; // R243: the first send
  if (to === 'draft') sentAt = null; // R243: back to draft by an undo

  return {
    application: { ...application, status: to, sentAt, updatedAt: move.now },
    change: {
      id: move.changeId,
      userId: application.userId,
      applicationId: application.id,
      fromStatus: application.status,
      toStatus: to,
      comment: move.comment,
      source: move.source,
      at: move.now,
    },
  };
}

// --- automatic moves (SPEC R248, R249) ---

/** SPEC R248: an interview moves these statuses to `interview`; the others stay. */
export const MOVED_BY_AN_INTERVIEW: readonly ApplicationStatus[] = [
  'sent',
  'viewed',
  'no_response',
];

/** SPEC R249: after this many days without any status change, `sent` or `viewed` → `no_response`. */
export const STALE_AFTER_DAYS = 21;
export const STALE_STATUSES: readonly ApplicationStatus[] = ['sent', 'viewed'];

/** SPEC R249: an application whose last change is at or before this instant is stale. */
export function staleCutoff(now: Date): Date {
  return new Date(now.getTime() - STALE_AFTER_DAYS * 24 * 60 * 60 * 1000);
}

/** The comments of the automatic moves (SPEC R248, R249), in French like the product. */
export const AUTOMATIC_COMMENTS = {
  interview: 'Entretien ajouté' as StatusComment,
  stale: `Pas de réponse depuis ${STALE_AFTER_DAYS} jours` as StatusComment,
};
