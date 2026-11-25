import type { AppEvents } from '../../../../shared/application/events.js';
import type { NotificationsDeps } from '../notifications.deps.js';
import { formatParisDate } from '../paris-date.js';

/** Use case (SPEC R174): the "new login" alert, with the date in Paris time. */
export function makeSendLoginAlert({ mailer, mailFrom }: NotificationsDeps) {
  return async function sendLoginAlert(login: AppEvents['user.logged_in']): Promise<void> {
    await mailer.send({
      from: mailFrom,
      to: login.email,
      subject: 'Nouvelle connexion à ton compte',
      text: [
        `Bonjour ${login.name},`,
        '',
        `Quelqu'un s'est connecté à ton compte le ${formatParisDate(login.at)}.`,
        "C'était toi ? Tu n'as rien à faire.",
        "Si ce n'est pas toi, change ton mot de passe.",
      ].join('\n'),
    });
  };
}
