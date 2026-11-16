import { ConflictError, NotFoundError, ValidationError } from '../../shared/http/errors.js';
import { paginated, toSkipTake, type Paginated } from '../../shared/http/pagination.js';
// Another module: we use its service, never its repository (SPEC R13).
import * as companiesService from '../companies/companies.service.js';
import * as offersRepository from './offers.repository.js';
import type { JobOffer } from './offers.repository.js';
import type { CreateOfferInput, ListOffersQuery, UpdateOfferInput } from './offers.schemas.js';

/**
 * Service: the business rules of the offers module.
 * It knows nothing about HTTP: plain data in, business errors or plain data out.
 */

export async function listOffers(query: ListOffersQuery): Promise<Paginated<JobOffer>> {
  const { items, total } = await offersRepository.findMany(
    { companyId: query.companyId, q: query.q },
    toSkipTake(query),
  );
  return paginated(items, total, query);
}

export async function getOffer(id: string): Promise<JobOffer> {
  const offer = await offersRepository.findById(id);
  if (!offer) {
    throw new NotFoundError(`Offer ${id} not found`);
  }
  return offer;
}

export async function createOffer(input: CreateOfferInput): Promise<JobOffer> {
  await assertCompanyExists(input.companyId);
  if (input.url) {
    await assertUrlIsFree(input.url);
  }
  return offersRepository.create(input);
}

export async function updateOffer(id: string, input: UpdateOfferInput): Promise<JobOffer> {
  await getOffer(id); // throws NotFoundError if it does not exist
  if (input.companyId !== undefined) {
    await assertCompanyExists(input.companyId);
  }
  if (input.url) {
    await assertUrlIsFree(input.url, id);
  }
  return offersRepository.update(id, input);
}

export async function deleteOffer(id: string): Promise<void> {
  await getOffer(id);
  await offersRepository.remove(id);
}

/**
 * SPEC R112: an offer must point to a real company. It is a 400, not a 404:
 * the URL asked for is fine, it is a value in the body that is wrong.
 */
async function assertCompanyExists(companyId: string): Promise<void> {
  if (!(await companiesService.companyExists(companyId))) {
    throw new ValidationError('Invalid request data', [
      { path: 'companyId', message: `Company ${companyId} not found` },
    ]);
  }
}

/**
 * SPEC R118: two offers cannot share a URL. `exceptId` lets an offer keep its
 * own URL when it is updated. The unique index on `url` is the safety net if
 * two requests pass this check at the same instant.
 */
async function assertUrlIsFree(url: string, exceptId?: string): Promise<void> {
  const existing = await offersRepository.findByUrl(url);
  if (existing && existing.id !== exceptId) {
    throw new ConflictError(`An offer with the URL ${url} already exists`);
  }
}
