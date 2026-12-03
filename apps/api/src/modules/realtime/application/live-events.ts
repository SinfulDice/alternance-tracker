import type { AppEvents, EventName } from '../../../shared/application/events.js';

/**
 * Which internal events reach the browser, and with what (SPEC R322).
 *
 * A pure translation: it receives one event of the bus and returns the message
 * for the live stream, or `null` when the event is not for the stream. It
 * lives in `application/` (not `domain/`) because it reads the event catalogue,
 * which is an application type (SPEC R327).
 *
 * The `data` is chosen field by field, never the whole payload: a payload may
 * grow one day (an email, a date...) without leaking into the stream (R171).
 */

/** One message of the live stream: who it is for, its name, and what the client receives. */
export type LiveEvent = Readonly<{ userId: string; event: EventName; data: object }>;

type Translations = { [Name in EventName]?: (payload: AppEvents[Name]) => object };

const TRANSLATIONS: Translations = {
  'company.created': ({ companyId, name }) => ({ companyId, name }),
  'company.updated': ({ companyId, name }) => ({ companyId, name }),
  'company.deleted': ({ companyId, name }) => ({ companyId, name }),
  'user.updated': ({ name }) => ({ name }),
  'user.role_changed': ({ role }) => ({ role }),
  'session.reuse_detected': ({ at }) => ({ at: at.toISOString() }),
  // SPEC R298: everything but the userId, the date as ISO text.
  'application.status_changed': ({ applicationId, companyId, from, to, source, at }) => ({
    applicationId,
    companyId,
    from,
    to,
    source,
    at: at.toISOString(),
  }),
  'interview.scheduled': ({ interviewId, applicationId, scheduledAt }) => ({
    interviewId,
    applicationId,
    scheduledAt: scheduledAt.toISOString(),
  }),
};

/** The names of the events forwarded to the stream, in the order of the table. */
export const LIVE_EVENT_NAMES = Object.keys(TRANSLATIONS) as EventName[];

/** SPEC R322: the message for the stream, or `null` if this event is not forwarded. */
export function toLiveEvent<Name extends EventName>(
  name: Name,
  payload: AppEvents[Name],
): LiveEvent | null {
  const translate = TRANSLATIONS[name] as ((payload: AppEvents[Name]) => object) | undefined;
  if (!translate) return null;
  return { userId: payload.userId, event: name, data: translate(payload) };
}

/** SPEC R324: after this message, the stream must close (the account was suspended). */
export function closesStream(live: LiveEvent): boolean {
  return live.event === 'user.role_changed' && (live.data as { role: string }).role === 'suspended';
}
