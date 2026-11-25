import type { AppEvents } from '../../../../shared/application/events.js';
import type { NotificationsDeps } from '../notifications.deps.js';

/** Use case (SPEC R174, R175): sent after each successful PATCH /me. */
export function makeSendProfileUpdated({ mailer, mailFrom }: NotificationsDeps) {
  return async function sendProfileUpdated(user: AppEvents['user.updated']): Promise<void> {
    await mailer.send({
      from: mailFrom,
      to: user.email,
      subject: 'Ton profil a été modifié',
      text: [
        `Bonjour ${user.name},`,
        '',
        `Ton profil a été modifié. Ton nom est maintenant : ${user.name}.`,
      ].join('\n'),
    });
  };
}
