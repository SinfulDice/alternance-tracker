/**
 * Port (SPEC R202): what `offers` needs to know about companies. Declared
 * HERE, in the module that needs it, and plugged by `app.ts` into the
 * `companies` module. So `offers` never imports `companies` (R13).
 */
export type CompanyLookup = {
  /** Does this user own this company? Someone else's company answers `false` (R201). */
  companyExists(userId: string, companyId: string): Promise<boolean>;
};
