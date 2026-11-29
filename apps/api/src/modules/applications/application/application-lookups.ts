import type { Application } from '../domain/application.js';
import {
  applicationNotFound,
  belongsToAnotherCompany,
  contactNotFound,
  offerNotFound,
} from '../domain/application.errors.js';
import type { ApplicationRepository } from './application.repository.js';
import type { ApplicationsDeps } from './applications.deps.js';

/** Same 404 for someone else's application as for a missing one (SPEC R201, R233). */
export async function findOwnApplication(
  applications: ApplicationRepository,
  userId: string,
  id: string,
): Promise<Application> {
  const application = await applications.findById(userId, id);
  if (!application) throw applicationNotFound(id);
  return application;
}

/**
 * SPEC R231: the offer and the contact must exist for this user (else 404 of
 * the object, R201), and belong to the company of the application (else 400
 * on the field). Asked through the ports (R202).
 */
export async function assertLinksMatch(
  { offers, contacts }: Pick<ApplicationsDeps, 'offers' | 'contacts'>,
  userId: string,
  companyId: string,
  links: { offerId?: string | null; contactId?: string | null },
): Promise<void> {
  if (links.offerId) {
    const offerCompany = await offers.companyOfOffer(userId, links.offerId);
    if (offerCompany === null) throw offerNotFound(links.offerId);
    if (offerCompany !== companyId) throw belongsToAnotherCompany('offerId');
  }
  if (links.contactId) {
    const contactCompany = await contacts.companyOfContact(userId, links.contactId);
    if (contactCompany === null) throw contactNotFound(links.contactId);
    if (contactCompany !== companyId) throw belongsToAnotherCompany('contactId');
  }
}
