/**
 * The internal events (SPEC R170, R171): the catalogue, and the two ports a
 * module uses to announce or to react.
 *
 * The catalogue gives, for each event name, the shape of what it carries (its
 * "payload"). The ports read it, so publishing an unknown event, or an event
 * with a missing field, does not compile. To add an event: one line here, then
 * `events.publish(...)` in the use case where it happens.
 *
 * A payload never carries a password, a password hash or a token (R171).
 */
export type AppEvents = {
  /** A new account was created (SPEC R120). */
  'user.registered': { userId: string; email: string; name: string };
  /** Someone logged in with the right password (SPEC R123). `at`: when. */
  'user.logged_in': { userId: string; email: string; name: string; at: Date };
  /** PATCH /me succeeded (SPEC R143). `name` is the new name. */
  'user.updated': { userId: string; email: string; name: string };
  /** An already used refresh token came back: its family was closed (SPEC R136). */
  'session.reuse_detected': { userId: string; email: string; name: string; at: Date };
  /** An admin gave a role to an account (SPEC R312). `userId`: the account changed. */
  'user.role_changed': { userId: string; role: string };
  /** A company was created (SPEC R70). */
  'company.created': { userId: string; companyId: string; name: string };
  /** A company was updated (SPEC R73). `name`: after the update. */
  'company.updated': { userId: string; companyId: string; name: string };
  /** A company was deleted (SPEC R76). */
  'company.deleted': { userId: string; companyId: string; name: string };
  /**
   * The status of an application changed (SPEC R247, R295): by the user, by
   * an undo, or automatically (R248, R249). Not published for the creation.
   */
  'application.status_changed': {
    userId: string;
    applicationId: string;
    companyId: string;
    from: string;
    to: string;
    source: 'user' | 'automatic' | 'undo';
    at: Date;
  };
  /** An interview was added to an application (SPEC R252, R295). `applications` reacts (R248). */
  'interview.scheduled': {
    userId: string;
    interviewId: string;
    applicationId: string;
    scheduledAt: Date;
  };
};

export type EventName = keyof AppEvents;

/**
 * Port: "announce that this happened". A use case receives it (SPEC R18) and
 * calls it once its action has fully succeeded. It does not wait for anyone (R172).
 */
export type EventPublisher = {
  publish<Name extends EventName>(name: Name, payload: AppEvents[Name]): void;
};

/**
 * Port: "run this each time that happens". `onError` receives what a handler
 * throws (R172). Returns the function that stops listening.
 */
export type EventSubscriber = {
  subscribe<Name extends EventName>(
    name: Name,
    handler: (payload: AppEvents[Name]) => void | Promise<void>,
    onError: (error: unknown) => void,
  ): () => void;
};
