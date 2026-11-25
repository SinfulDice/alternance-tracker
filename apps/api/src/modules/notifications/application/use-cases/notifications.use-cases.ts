import type { NotificationsDeps } from '../notifications.deps.js';
import { makeSendLoginAlert } from './send-login-alert.js';
import { makeSendProfileUpdated } from './send-profile-updated.js';
import { makeSendWelcome } from './send-welcome.js';

/** Builds the mail use cases from the same ports (SPEC R18, R186). */
export function makeNotificationsUseCases(deps: NotificationsDeps) {
  return {
    sendWelcome: makeSendWelcome(deps),
    sendLoginAlert: makeSendLoginAlert(deps),
    sendProfileUpdated: makeSendProfileUpdated(deps),
  };
}

export type NotificationsUseCases = ReturnType<typeof makeNotificationsUseCases>;
