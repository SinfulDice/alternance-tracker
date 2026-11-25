import type { NotificationsDeps } from '../notifications.deps.js';
import { makeSendLoginAlert } from './send-login-alert.js';
import { makeSendProfileUpdated } from './send-profile-updated.js';
import { makeSendReuseAlert } from './send-reuse-alert.js';
import { makeSendWelcome } from './send-welcome.js';

/** Builds the mail use cases from the same ports (SPEC R18, R186). */
export function makeNotificationsUseCases(deps: NotificationsDeps) {
  return {
    sendWelcome: makeSendWelcome(deps),
    sendLoginAlert: makeSendLoginAlert(deps),
    sendProfileUpdated: makeSendProfileUpdated(deps),
    sendReuseAlert: makeSendReuseAlert(deps),
  };
}

export type NotificationsUseCases = ReturnType<typeof makeNotificationsUseCases>;
