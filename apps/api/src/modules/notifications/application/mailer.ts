/**
 * Port (SPEC R19, R186): "send this mail".
 * The real adapter speaks SMTP (`infrastructure/smtp-mailer.ts`); tests give
 * `buildApp` a fake one that keeps the mails in memory (SPEC R179).
 * The use cases only know this type, never nodemailer.
 */

/** One mail, in plain text (SPEC R174). */
export type Mail = { from: string; to: string; subject: string; text: string };

export type Mailer = { send: (mail: Mail) => Promise<void> };
