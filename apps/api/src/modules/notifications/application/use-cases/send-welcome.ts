import type { AppEvents } from '../../../../shared/application/events.js';
import type { NotificationsDeps } from '../notifications.deps.js';

/** Use case (SPEC R174, R175): the welcome mail, after a sign-up. */
export function makeSendWelcome({ mailer, mailFrom }: NotificationsDeps) {
  return async function sendWelcome(user: AppEvents['user.registered']): Promise<void> {
    await mailer.send({
      from: mailFrom,
      to: user.email,
      subject: 'Bienvenue sur Alternance Tracker',
      text: [
        `Bonjour ${user.name},`,
        '',
        'Ton compte Alternance Tracker est créé.',
        'Tu peux maintenant suivre tes entreprises, tes offres et tes candidatures.',
        '',
        'Bonne recherche !',
      ].join('\n'),
    });
  };
}
