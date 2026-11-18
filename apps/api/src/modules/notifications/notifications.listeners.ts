import type { FastifyInstance } from 'fastify';
import { subscribe } from '../../shared/events/bus.js';
import type { EventName } from '../../shared/events/events.js';
import type { Mailer } from '../../shared/mail/mailer.js';
import * as notificationsService from './notifications.service.js';

/**
 * The entry point of the notifications module, like `*.routes.ts` for the
 * other modules: routes link a URL to a controller, listeners link an EVENT
 * to a service function. Called once, by `app.ts` (SPEC R173).
 */
export function registerNotifications(app: FastifyInstance, mailer: Mailer): void {
  // SPEC R172: a mail that fails is logged as an error, and that's all.
  const logFailure = (event: EventName) => (error: unknown) =>
    app.log.error({ err: error, event }, 'Notification mail failed');

  const unsubscribes = [
    subscribe(
      'user.registered',
      (user) => notificationsService.sendWelcome(mailer, user),
      logFailure('user.registered'),
    ),
    subscribe(
      'user.logged_in',
      (login) => notificationsService.sendLoginAlert(mailer, login),
      logFailure('user.logged_in'),
    ),
    subscribe(
      'user.updated',
      (user) => notificationsService.sendProfileUpdated(mailer, user),
      logFailure('user.updated'),
    ),
  ];

  // The bus lives as long as the process; an app that closes stops listening.
  app.addHook('onClose', async () => {
    for (const unsubscribe of unsubscribes) unsubscribe();
  });
}
