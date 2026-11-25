import type { Mailer } from './mailer.js';

/** What the notifications use cases need (SPEC R18, R186). */
export type NotificationsDeps = {
  mailer: Mailer;
  /** `MAIL_FROM` (SPEC R177), read from the config by the module. */
  mailFrom: string;
};
