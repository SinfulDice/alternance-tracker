import { config } from '../../shared/config/env.js';
import type { AppEvents } from '../../shared/events/events.js';
import type { Mailer } from '../../shared/mail/mailer.js';

/**
 * Service: writes the mails sent to the user (SPEC R174), in French and in
 * plain text. It is called by the listeners (notifications.listeners.ts), one
 * function per event, exactly like a controller calls a service.
 *
 * It receives the mailer as a parameter (like `checkHealth` receives the
 * database check), so a test can give it a fake one.
 */

export async function sendWelcome(
  mailer: Mailer,
  user: AppEvents['user.registered'],
): Promise<void> {
  await mailer.send({
    from: config.MAIL_FROM,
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
}

export async function sendLoginAlert(
  mailer: Mailer,
  login: AppEvents['user.logged_in'],
): Promise<void> {
  await mailer.send({
    from: config.MAIL_FROM,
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
}

export async function sendProfileUpdated(
  mailer: Mailer,
  user: AppEvents['user.updated'],
): Promise<void> {
  await mailer.send({
    from: config.MAIL_FROM,
    to: user.email,
    subject: 'Ton profil a été modifié',
    text: [
      `Bonjour ${user.name},`,
      '',
      `Ton profil a été modifié. Ton nom est maintenant : ${user.name}.`,
    ].join('\n'),
  });
}

// --- helpers ---

/**
 * "mercredi 18 novembre 2026 à 14:05" (SPEC R174). `Intl.DateTimeFormat` is
 * built into JavaScript: it knows French month names and the Paris time zone,
 * summer time included, whatever the time zone of the server.
 */
const parisDateFormat = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris',
  dateStyle: 'full',
  timeStyle: 'short',
});

function formatParisDate(date: Date): string {
  return parisDateFormat.format(date);
}
