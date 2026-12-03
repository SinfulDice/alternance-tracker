import { useState, type FormEvent } from 'react';
import { api, ApiError } from '../api/endpoints';
import type { FrenchError } from '../api/errors';
import { Field, FormError } from '../ui/Field';
import { Panel } from '../ui/Panel';
import type { Data } from './Home';
import { go } from './useHash';

/**
 * SPEC R409: a short form. The company is picked from the list, or typed:
 * an unknown name creates the company first. The application starts as a draft.
 */
export function NewApplication({
  data,
  onClose,
  onCreated,
}: {
  data: Data;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [company, setCompany] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<FrenchError | null>(null);
  const [busy, setBusy] = useState(false);
  const companies = [...data.companies.values()];

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const name = company.trim();
      // Same rule as the API (R65): names are compared without case.
      const known = companies.find((c) => c.name.toLowerCase() === name.toLowerCase());
      const companyId = known?.id ?? (await api.createCompany(name)).id;
      const created = await api.createApplication(companyId, notes.trim() || null);
      onCreated();
      go(`/applications/${created.id}`);
    } catch (caught) {
      if (!(caught instanceof ApiError)) throw caught;
      setError(caught.french);
      setBusy(false);
    }
  }

  return (
    <Panel title="nouvelle candidature" onClose={onClose}>
      <form className="form" onSubmit={submit} noValidate>
        <Field
          label="Entreprise (choisie ou nouvelle)"
          error={error?.fields.name ?? error?.fields.companyId}
        >
          <input
            list="known-companies"
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            autoComplete="off"
          />
        </Field>
        <datalist id="known-companies">
          {companies.map((c) => (
            <option key={c.id} value={c.name} />
          ))}
        </datalist>
        <Field label="Notes (facultatif)" error={error?.fields.notes}>
          <textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        <FormError message={error?.message} />
        <button className="button primary" disabled={busy}>
          créer en brouillon
        </button>
      </form>
    </Panel>
  );
}
