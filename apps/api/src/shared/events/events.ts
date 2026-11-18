/**
 * The catalogue of the internal events (SPEC R170, R171): for each event name,
 * the shape of what it carries (its "payload").
 *
 * The bus (bus.ts) reads this type, so publishing an unknown event, or an
 * event with a missing field, does not compile. To add an event: one line here,
 * then `publish(...)` in the service where it happens.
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
};

export type EventName = keyof AppEvents;
