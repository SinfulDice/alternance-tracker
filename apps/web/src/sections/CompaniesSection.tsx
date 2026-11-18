import { type FormEvent, useState } from 'react';
import type { ApiCall } from '../api/client';
import { dataOf, ErrorLine, Field, fieldError, ok, type Run } from '../ui';

/** A company as the API returns it (SPEC R60). */
type Company = {
  id: string;
  name: string;
  sector: string | null;
  city: string | null;
  website: string | null;
  size: 'TPE' | 'PME' | 'ETI' | 'GE' | null;
  notes: string | null;
};
type Meta = { page: number; limit: number; total: number };

/** The editable fields (SPEC R61 to R65), in the order of the form. */
const FIELDS = ['name', 'sector', 'city', 'website', 'size', 'notes'] as const;

/**
 * SPEC R105: the paginated list (with its filters), creation, modification
 * and deletion. The table is updated from the API's answers, without
 * reloading the list: the last response shown stays the one of the action.
 */
export function CompaniesSection({ run }: { run: Run }) {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [listCall, setListCall] = useState<ApiCall | null>(null);
  const [editing, setEditing] = useState<Company | null>(null);

  async function list(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Only the filled filters go in the URL: `?page=1&city=Bordeaux`.
    const query = new URLSearchParams();
    for (const [key, value] of new FormData(event.currentTarget)) {
      if (typeof value === 'string' && value.trim() !== '') query.set(key, value.trim());
    }
    const search = query.toString();
    const call = await run('GET', `/companies${search ? `?${search}` : ''}`);
    setListCall(call);
    if (ok(call)) {
      setCompanies(dataOf<Company[]>(call));
      setMeta((call.body as { meta: Meta }).meta);
    }
  }

  async function remove(company: Company) {
    if (!window.confirm(`Supprimer « ${company.name} » ?`)) return;
    const call = await run('DELETE', `/companies/${company.id}`);
    if (ok(call)) {
      setCompanies((rows) => rows.filter((row) => row.id !== company.id));
      changeTotal(-1);
    }
  }

  function saved(company: Company, created: boolean) {
    setCompanies((rows) =>
      created ? [company, ...rows] : rows.map((row) => (row.id === company.id ? company : row)),
    );
    if (created) changeTotal(+1);
    setEditing(null);
  }

  /** Keeps "N au total" in line with the table after a creation or a deletion. */
  function changeTotal(delta: number) {
    setMeta((current) => current && { ...current, total: current.total + delta });
  }

  return (
    <section>
      <h2>Entreprises</h2>

      <form onSubmit={list}>
        <fieldset>
          <legend>Liste (GET /companies)</legend>
          <div className="row">
            <Field label="page" error={fieldError(listCall, 'page')}>
              <input name="page" inputMode="numeric" placeholder="1" />
            </Field>
            <Field label="limit" error={fieldError(listCall, 'limit')}>
              <input name="limit" inputMode="numeric" placeholder="20" />
            </Field>
            <Field label="city" error={fieldError(listCall, 'city')}>
              <input name="city" />
            </Field>
            <Field label="q (nom)" error={fieldError(listCall, 'q')}>
              <input name="q" />
            </Field>
          </div>
          <ErrorLine call={listCall} />
          <button type="submit">Charger la liste</button>
        </fieldset>
      </form>

      {meta && (
        <p>
          Page {meta.page}, {meta.limit} par page, {meta.total} au total.
        </p>
      )}
      {companies.length > 0 && (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Nom</th>
                <th>Ville</th>
                <th>Secteur</th>
                <th>Taille</th>
                <th>Site</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {companies.map((company) => (
                <tr key={company.id}>
                  <td>{company.name}</td>
                  <td>{company.city}</td>
                  <td>{company.sector}</td>
                  <td>{company.size}</td>
                  <td>{company.website}</td>
                  <td>
                    <button type="button" onClick={() => setEditing(company)}>
                      Modifier
                    </button>{' '}
                    <button type="button" onClick={() => void remove(company)}>
                      Supprimer
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* `key` gives a fresh form (empty, or filled with the company) each time the target changes. */}
      <CompanyForm
        key={editing?.id ?? 'new'}
        run={run}
        company={editing}
        onSaved={saved}
        onCancel={() => setEditing(null)}
      />
    </section>
  );
}

/** Creates a company, or modifies `company` when one is given. */
function CompanyForm({
  run,
  company,
  onSaved,
  onCancel,
}: {
  run: Run;
  company: Company | null;
  onSaved: (company: Company, created: boolean) => void;
  onCancel: () => void;
}) {
  const [call, setCall] = useState<ApiCall | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Kept now: React empties `event.currentTarget` once the event is over (after the `await`).
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const body: Record<string, string | null> = {};
    for (const field of FIELDS) {
      const value = String(form.get(field) ?? '').trim();
      // R105: an empty field is left out of a creation, and is `null` (= erase it) in a modification.
      if (value !== '') body[field] = value;
      else if (company) body[field] = null;
    }
    const result = company
      ? await run('PATCH', `/companies/${company.id}`, body)
      : await run('POST', '/companies', body);
    setCall(result);
    if (ok(result)) {
      if (!company) formElement.reset(); // ready for the next company
      onSaved(dataOf<Company>(result), !company);
    }
  }

  const initial = (field: (typeof FIELDS)[number]) => company?.[field] ?? '';

  return (
    <form onSubmit={submit}>
      <fieldset>
        <legend>
          {company
            ? `Modifier « ${company.name} » (PATCH /companies/:id)`
            : 'Nouvelle entreprise (POST /companies)'}
        </legend>
        <Field label="Nom" error={fieldError(call, 'name')}>
          <input name="name" defaultValue={initial('name')} />
        </Field>
        <div className="row">
          <Field label="Secteur" error={fieldError(call, 'sector')}>
            <input name="sector" defaultValue={initial('sector')} />
          </Field>
          <Field label="Ville" error={fieldError(call, 'city')}>
            <input name="city" defaultValue={initial('city')} />
          </Field>
          <Field label="Taille" error={fieldError(call, 'size')}>
            <select name="size" defaultValue={initial('size')}>
              <option value="">(aucune)</option>
              <option value="TPE">TPE</option>
              <option value="PME">PME</option>
              <option value="ETI">ETI</option>
              <option value="GE">GE</option>
            </select>
          </Field>
        </div>
        <Field label="Site web" error={fieldError(call, 'website')}>
          <input name="website" placeholder="https://…" defaultValue={initial('website')} />
        </Field>
        <Field label="Notes" error={fieldError(call, 'notes')}>
          <textarea name="notes" rows={3} defaultValue={initial('notes')} />
        </Field>
        <ErrorLine call={call} />
        <button type="submit">{company ? 'Enregistrer' : 'Créer'}</button>{' '}
        {company && (
          <button type="button" onClick={onCancel}>
            Annuler
          </button>
        )}
      </fieldset>
    </form>
  );
}
