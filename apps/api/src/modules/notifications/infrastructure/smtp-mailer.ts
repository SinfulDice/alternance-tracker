import nodemailer from 'nodemailer';
import type { Mailer } from '../application/mailer.js';

/**
 * Adapter of the Mailer port (SPEC R177): sends through an SMTP server.
 * In development, that is Mailpit (R178), which keeps every mail and shows
 * them on http://localhost:8025.
 *
 * `createTransport` does not connect yet: it connects at each `send`.
 */
export function createSmtpMailer(options: { host: string; port: number }): Mailer {
  const transport = nodemailer.createTransport({
    host: options.host,
    port: options.port,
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
