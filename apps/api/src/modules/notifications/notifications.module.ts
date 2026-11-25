import type { FastifyInstance } from 'fastify';
import type { EventSubscriber } from '../../shared/application/events.js';
import { config } from '../../shared/infrastructure/config/env.js';
import { eventBus } from '../../shared/infrastructure/events/bus.js';
import type { Mailer } from './application/mailer.js';
import { makeNotificationsUseCases } from './application/use-cases/notifications.use-cases.js';
import { createSmtpMailer, silentMailer } from './infrastructure/smtp-mailer.js';
import { registerNotificationListeners } from './interface/events/notifications.listeners.js';

export type { Mail, Mailer } from './application/mailer.js';

/**
 * Composition of the notifications module (SPEC R18, R173): the real mailer
 * (or the silent one while testing), `MAIL_FROM` and the event bus are given
 * to the use cases, and the use cases to the listeners.
 * Called once, by `app.ts`. `mailer` replaces the real one (tests, SPEC R179).
 */
export function registerNotifications(
  app: FastifyInstance,
  options: { mailer?: Mailer; subscriber?: EventSubscriber } = {},
): void {
  const useCases = makeNotificationsUseCases({
    mailer: options.mailer ?? defaultMailer(),
    mailFrom: config.MAIL_FROM,
  });
  registerNotificationListeners(app, options.subscriber ?? eventBus, useCases);
}

/** While testing, nothing is sent unless a test gives its own mailer. */
function defaultMailer(): Mailer {
  return config.NODE_ENV === 'test'
    ? silentMailer
    : createSmtpMailer({ host: config.SMTP_HOST, port: config.SMTP_PORT });
}
