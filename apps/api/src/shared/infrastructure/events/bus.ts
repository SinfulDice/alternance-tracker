import { EventEmitter } from 'node:events';
import type {
  AppEvents,
  EventName,
  EventPublisher,
  EventSubscriber,
} from '../../application/events.js';

/**
 * The internal event bus (SPEC R170, R172): the adapter of the two event
 * ports, `EventPublisher` and `EventSubscriber`.
 *
 * A module ANNOUNCES what just happened with `publish`, without knowing who
 * listens. Another module REACTS with `subscribe`. So `identity` can announce
 * "a user signed up" without knowing that mails exist (R173).
 *
 * Built on EventEmitter, the event tool included in Node: there is one bus
 * for the whole process, created when this file is first imported.
 */
const emitter = new EventEmitter();

// Every app built by `buildApp` subscribes its listeners (4 per app today, plus one per open live stream),
// and tests build many apps: the default warning at 10 listeners would be noise.
emitter.setMaxListeners(100);

/** Announces an event. Returns at once: it does not wait for the handlers (R172). */
function publish<Name extends EventName>(name: Name, payload: AppEvents[Name]): void {
  emitter.emit(name, payload);
}

/**
 * Runs `handler` each time the event is published.
 *
 * The handler runs in the background, after `publish` has returned (R172):
 * the HTTP response never waits for a mail. If it fails, the error goes to
 * `onError` (which logs it) and never to the module that published: a broken
 * mail server must not break a sign-up.
 *
 * Returns the function that stops listening (used when the app closes).
 */
function subscribe<Name extends EventName>(
  name: Name,
  handler: (payload: AppEvents[Name]) => void | Promise<void>,
  onError: (error: unknown) => void,
): () => void {
  const listener = (payload: AppEvents[Name]) => {
    // `Promise.resolve().then(...)` starts the handler a moment later, and
    // `.catch` collects its error whether it throws at once or rejects later.
    Promise.resolve()
      .then(() => handler(payload))
      .catch(onError);
  };
  emitter.on(name, listener);
  return () => {
    emitter.off(name, listener);
  };
}

/**
 * The one bus of the process. `satisfies` asks TypeScript to check that it
 * really implements both ports (SPEC R19), without changing its type.
 */
export const eventBus = { publish, subscribe } satisfies EventPublisher & EventSubscriber;
