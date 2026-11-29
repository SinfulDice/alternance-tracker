import { z } from 'zod';

/**
 * The Offer entity: a job offer spotted by the user (SPEC R220-R225).
 * Same recipe as `companies/domain/company.ts` (SPEC R180-R183, R200).
 */

// --- value objects (SPEC R181, R221) ---

export const offerTitleSchema = z.string().trim().min(1).max(200).brand<'OfferTitle'>();
export type OfferTitle = z.infer<typeof offerTitleSchema>;

export const offerUrlSchema = z
  .url({ protocol: /^https?$/ })
  .max(500)
  .brand<'OfferUrl'>();
export type OfferUrl = z.infer<typeof offerUrlSchema>;

export const offerLocationSchema = z.string().trim().min(1).max(200).brand<'OfferLocation'>();
export type OfferLocation = z.infer<typeof offerLocationSchema>;

export const offerDescriptionSchema = z
  .string()
  .trim()
  .min(1)
  .max(10_000)
  .brand<'OfferDescription'>();
export type OfferDescription = z.infer<typeof offerDescriptionSchema>;

/** Closed lists: no brand needed, any other word does not compile. */
export const contractTypeSchema = z.enum([
  'apprenticeship', // apprentissage
  'professionalization', // professionnalisation
  'internship', // stage
  'other',
]);
export type ContractType = z.infer<typeof contractTypeSchema>;

export const remoteModeSchema = z.enum(['on_site', 'hybrid', 'remote']);
export type RemoteMode = z.infer<typeof remoteModeSchema>;

export const offerSourceSchema = z.enum([
  'welcome_to_the_jungle',
  'indeed',
  'linkedin',
  'company_site',
  'school',
  'other',
]);
export type OfferSource = z.infer<typeof offerSourceSchema>;

/**
 * SPEC R204: a DAY, not an instant: `YYYY-MM-DD`, no time, no time zone.
 * Kept as text in the entity, so no time zone can shift it by one day.
 * `z.iso.date()` also refuses impossible days such as `2026-02-30`.
 */
export const calendarDaySchema = z.iso.date().brand<'CalendarDay'>();
export type CalendarDay = z.infer<typeof calendarDaySchema>;

// --- the entity (SPEC R220) ---

export type Offer = Readonly<{
  id: string;
  userId: string;
  /** Never changes after creation (SPEC R223). */
  companyId: string;
  title: OfferTitle;
  url: OfferUrl | null;
  location: OfferLocation | null;
  contractType: ContractType;
  remote: RemoteMode | null;
  source: OfferSource | null;
  publishedAt: CalendarDay | null;
  description: OfferDescription | null;
  /** The ad is no longer online (SPEC R221). */
  closed: boolean;
  createdAt: Date;
  updatedAt: Date;
}>;

export type OfferFields = {
  title: OfferTitle;
  contractType: ContractType;
  url?: OfferUrl | null;
  location?: OfferLocation | null;
  remote?: RemoteMode | null;
  source?: OfferSource | null;
  publishedAt?: CalendarDay | null;
  description?: OfferDescription | null;
  closed?: boolean;
};

export type OfferChanges = Partial<OfferFields>;

export function createOffer(input: {
  id: string;
  userId: string;
  companyId: string;
  fields: OfferFields;
  now: Date;
}): Offer {
  const { fields } = input;
  return {
    id: input.id,
    userId: input.userId,
    companyId: input.companyId,
    title: fields.title,
    url: fields.url ?? null,
    location: fields.location ?? null,
    contractType: fields.contractType,
    remote: fields.remote ?? null,
    source: fields.source ?? null,
    publishedAt: fields.publishedAt ?? null,
    description: fields.description ?? null,
    closed: fields.closed ?? false, // SPEC R221: open by default
    createdAt: input.now,
    updatedAt: input.now,
  };
}

/** The fields that may be emptied with `null` (SPEC R203, R75). */
const NULLABLE_FIELDS = [
  'url',
  'location',
  'remote',
  'source',
  'publishedAt',
  'description',
] as const;

/** A NEW offer with the changes: `undefined` keeps, `null` empties (SPEC R203). */
export function updateOffer(offer: Offer, changes: OfferChanges, now: Date): Offer {
  const updated = {
    ...offer,
    title: changes.title ?? offer.title,
    contractType: changes.contractType ?? offer.contractType,
    closed: changes.closed ?? offer.closed,
    updatedAt: now,
  };
  for (const field of NULLABLE_FIELDS) {
    if (changes[field] !== undefined) Object.assign(updated, { [field]: changes[field] });
  }
  return updated;
}
