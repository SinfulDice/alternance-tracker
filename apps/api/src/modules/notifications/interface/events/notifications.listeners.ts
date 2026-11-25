import type { FastifyInstance } from 'fastify';
import type { EventName, EventSubscriber } from '../../../../shared/application/events.js';
import type { NotificationsUseCases } from '../../application/use-cases/notifications.use-cases.js';

/**
 * The entry point of the notifications module, like the routes of the other
 * modules: routes link a URL to a controller, listeners link an EVENT to a
 * use case (SPEC R186). Plugged in once, by `app.ts`, through
 * `notifications.module.ts` (SPEC R173).
 */
export function registerNotificationListeners(
  app: FastifyInstance,
  subscriber: EventSubscriber,
  useCases: NotificationsUseCases,
): void {
  // SPEC R172: a mail that fails is logged as an error, and that's all.
  const logFailure = (event: EventName) => (error: unknown) =>
    app.log.error({ err: error, event }, 'Notification mail failed');

  const unsubscribes = [
    subscriber.subscribe('user.registered', useCases.sendWelcome, logFailure('user.registered')),
    subscriber.subscribe('user.logged_in', useCases.sendLoginAlert, logFailure('user.logged_in')),
    subscriber.subscribe('user.updated', useCases.sendProfileUpdated, logFailure('user.updated')),
    subscriber.subscribe(
      'session.reuse_detected',
      useCases.sendReuseAlert,
      logFailure('session.reuse_detected'),
    ),
  ];

  // The bus lives as long as the process; an app that closes stops listening.
  app.addHook('onClose', async () => {
    for (const unsubscribe of unsubscribes) unsubscribe();
  });
}
