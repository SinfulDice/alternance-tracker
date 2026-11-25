import type { AppEvents } from '../../../../shared/application/events.js';
import type { NotificationsDeps } from '../notifications.deps.js';
import { formatParisDate } from '../paris-date.js';

/**
 * Use case (SPEC R136, R174): warns the user that an old refresh token was
 * replayed and that the session of that device was closed. It may be a theft:
 * the advice is the same as for an unknown login.
 */
export function makeSendReuseAlert({ mailer, mailFrom }: NotificationsDeps) {
  return async function sendReuseAlert(reuse: AppEvents['session.reuse_detected']): Promise<void> {
    await mailer.send({
      from: mailFrom,
      to: reuse.email,
      subject: 'Alerte : une session a été fermée',
      text: [
        `Bonjour ${reuse.name},`,
        '',
        `Le ${formatParisDate(reuse.at)}, un ancien jeton de connexion a été réutilisé.`,
        "Par sécurité, la session de cet appareil a été fermée : il faudra t'y reconnecter.",
        "Si ce n'est pas toi, change ton mot de passe.",
      ].join('\n'),
    });
  };
}
