import nodemailer from 'nodemailer';
import { config } from '../config/env.js';

/** One mail, in plain text (SPEC R174). */
export type Mail = { from: string; to: string; subject: string; text: string };

/**
 * Anything able to send a mail. The real one speaks SMTP; tests give
 * `buildApp` a fake one that keeps the mails in memory (SPEC R179).
 * The rest of the code only knows this type, never nodemailer.
 */
export type Mailer = { send: (mail: Mail) => Promise<void> };

/**
 * The real mailer (SPEC R177): sends through the SMTP server of the config.
 * In development, that is Mailpit (R178), which keeps every mail and shows
 * them on http://localhost:8025.
 *
 * `createTransport` does not connect yet: it connects at each `send`.
 */
export function createSmtpMailer(): Mailer {
  const transport = nodemailer.createTransport({
    host: config.SMTP_HOST,
    port: config.SMTP_PORT,
    secure: false, // Mailpit speaks plain SMTP; a real provider will need TLS (later)
  });
  return {
    send: async (mail) => {
      await transport.sendMail(mail);
    },
  };
}

/** A mailer that sends nothing: the default while testing, so tests never send real mails. */
export const silentMailer: Mailer = { send: async () => {} };
