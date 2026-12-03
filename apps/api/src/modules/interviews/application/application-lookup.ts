/**
 * Port (SPEC R202): what `interviews` needs to know about applications.
 * Declared HERE, in the module that needs it, and plugged by `app.ts` into the
 * `applications` module. So `interviews` never imports `applications` (R13).
 */
export type ApplicationLookup = {
  /** Does this user own this application? Someone else's answers `false` (R201). */
  applicationExists(userId: string, applicationId: string): Promise<boolean>;
};
