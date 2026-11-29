/**
 * Ports (SPEC R202): what `applications` needs to know about the other
 * modules. Declared HERE; `app.ts` plugs them into `companies` and `offers`.
 * Each one filters on the owner: someone else's object looks missing (R201).
 */
export type CompanyLookup = {
  companyExists(userId: string, companyId: string): Promise<boolean>;
};

export type OfferLookup = {
  /** The company of this offer, or `null` if this user has no such offer. */
  companyOfOffer(userId: string, offerId: string): Promise<string | null>;
};

export type ContactLookup = {
  /** The company of this contact, or `null` if this user has no such contact. */
  companyOfContact(userId: string, contactId: string): Promise<string | null>;
};
