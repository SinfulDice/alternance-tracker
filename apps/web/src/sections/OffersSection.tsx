import { type FormEvent, useState } from 'react';
import type { ApiCall } from '../api/client';
import { bodyFrom, Choices, dataOf, ErrorLine, Field, fieldError, ok, type Run } from '../ui';
import { CompanyPicker, type CompanyName } from './CompanyPicker';

/** An offer as the API returns it (SPEC R220). */
export type Offer = {
  id: string;
  companyId: string;
  title: string;
  url: string | null;
  location: string | null;
  contractType: string;
  remote: string | null;
  source: string | null;
  publishedAt: string | null;
  description: string | null;
  closed: boolean;
};
type Meta = { page: number; limit: number; total: number };

// The closed lists of R221 (same values as the API).
const CONTRACT_TYPES = ['apprenticeship', 'professionalization', 'internship', 'other'];
const REMOTE_MODES = ['on_site', 'hybrid', 'remote'];
const SOURCES = ['welcome_to_the_jungle', 'indeed', 'linkedin', 'company_site', 'school', 'other'];
const FIELDS = [
  'companyId',
  'title',
  'contractType',
  'url',
  'location',
  'remote',
  'source',
  'publishedAt',
  'description',
] as const;

/**
 * SPEC R105 (Offres): the paginated list with its filters, creation,
 * "close / reopen" (PATCH closed) and deletion.
 */
export function OffersSection({ run }: { run: Run }) {
  const [offers, setOffers] = useState<Offer[]>([]);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [listCall, setListCall] = useState<ApiCall | null>(null);
  const [rowCall, setRowCall] = useState<ApiCall | null>(null);
  const [createCall, setCreateCall] = useState<ApiCall | null>(null);

  function rememberNames(companies: CompanyName[]) {
    setNames(Object.fromEntries(companies.map((company) => [company.id, company.name])));
  }

  async function list(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = new URLSearchParams();
    for (const [key, value] of new FormData(event.currentTarget)) {
      if (typeof value === 'string' && value.trim() !== '') query.set(key, value.trim());
    }
    const search = query.toString();
    const call = await run('GET', `/offers${search ? `?${search}` : ''}`);
    setListCall(call);
    if (ok(call)) {
      setOffers(dataOf<Offer[]>(call));
      setMeta((call.body as { meta: Meta }).meta);
    }
  }

  function replace(offer: Offer) {
    setOffers((rows) => rows.map((row) => (row.id === offer.id ? offer : row)));
  }

  async function toggleClosed(offer: Offer) {
    const call = await run('PATCH', `/offers/${offer.id}`, { closed: !offer.closed });
    setRowCall(call);
    if (ok(call)) replace(dataOf<Offer>(call));
  }

  async function remove(offer: Offer) {
    if (!window.confirm(`Supprimer « ${offer.title} » ?`)) return;
    const call = await run('DELETE', `/offers/${offer.id}`);
    setRowCall(call); // 409 OFFER_IN_USE if an application targets it
    if (ok(call)) {
      setOffers((rows) => rows.filter((row) => row.id !== offer.id));
      setMeta((current) => current && { ...current, total: current.total - 1 });
    }
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const call = await run('POST', '/offers', bodyFrom(new FormData(formElement), FIELDS));
    setCreateCall(call);
    if (ok(call)) {
      formElement.reset();
      setOffers((rows) => [dataOf<Offer>(call), ...rows]);
      setMeta((current) => current && { ...current, total: current.total + 1 });
    }
  }

  return (
    <section>
      <h2>Offres</h2>

      <form onSubmit={list}>
        <fieldset>
          <legend>Liste (GET /offers)</legend>
          <div className="row">
            <Field label="page" error={fieldError(listCall, 'page')}>
              <input name="page" inputMode="numeric" placeholder="1" />
            </Field>
            <Field label="limit" error={fieldError(listCall, 'limit')}>
              <input name="limit" inputMode="numeric" placeholder="20" />
            </Field>
            <Field label="q (titre)" error={fieldError(listCall, 'q')}>
              <input name="q" />
            </Field>
            <Field label="closed" error={fieldError(listCall, 'closed')}>
              <Choices name="closed" values={['false', 'true']} empty="(toutes)" />
            </Field>
          </div>
          <Field label="Entreprise" error={fieldError(listCall, 'companyId')}>
            <CompanyPicker run={run} empty="(toutes)" onLoaded={rememberNames} />
          </Field>
          <ErrorLine call={listCall} />
          <button type="submit">Charger la liste</button>
        </fieldset>
      </form>

      {meta && (
        <p>
          Page {meta.page}, {meta.limit} par page, {meta.total} au total.
        </p>
      )}
      <ErrorLine call={rowCall} />
      {offers.length > 0 && (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Titre</th>
                <th>Entreprise</th>
                <th>Contrat</th>
                <th>Télétravail</th>
                <th>Publiée le</th>
                <th>Close</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {offers.map((offer) => (
                <tr key={offer.id}>
                  <td>{offer.url ? <a href={offer.url}>{offer.title}</a> : offer.title}</td>
                  <td>{names[offer.companyId] ?? offer.companyId.slice(0, 8)}</td>
                  <td>{offer.contractType}</td>
                  <td>{offer.remote}</td>
                  <td>{offer.publishedAt}</td>
                  <td>{offer.closed ? 'oui' : 'non'}</td>
                  <td>
                    <button type="button" onClick={() => void toggleClosed(offer)}>
                      {offer.closed ? 'Rouvrir' : 'Clôturer'}
                    </button>{' '}
                    <button type="button" onClick={() => void remove(offer)}>
                      Supprimer
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <form onSubmit={create}>
        <fieldset>
          <legend>Nouvelle offre (POST /offers)</legend>
          <Field label="Entreprise" error={fieldError(createCall, 'companyId')}>
            <CompanyPicker run={run} onLoaded={rememberNames} />
          </Field>
          <div className="row">
            <Field label="Titre" error={fieldError(createCall, 'title')}>
              <input name="title" />
            </Field>
            <Field label="Contrat" error={fieldError(createCall, 'contractType')}>
              <Choices name="contractType" values={CONTRACT_TYPES} defaultValue="apprenticeship" />
            </Field>
          </div>
          <div className="row">
            <Field label="Lieu" error={fieldError(createCall, 'location')}>
              <input name="location" />
            </Field>
            <Field label="Télétravail" error={fieldError(createCall, 'remote')}>
              <Choices name="remote" values={REMOTE_MODES} />
            </Field>
            <Field label="Source" error={fieldError(createCall, 'source')}>
              <Choices name="source" values={SOURCES} />
            </Field>
            <Field label="Publiée le" error={fieldError(createCall, 'publishedAt')}>
              <input name="publishedAt" type="date" />
            </Field>
          </div>
          <Field label="URL de l'annonce" error={fieldError(createCall, 'url')}>
            <input name="url" placeholder="https://…" />
          </Field>
          <Field label="Description" error={fieldError(createCall, 'description')}>
            <textarea name="description" rows={3} />
          </Field>
          <ErrorLine call={createCall} />
          <button type="submit">Créer</button>
        </fieldset>
      </form>
    </section>
  );
}
