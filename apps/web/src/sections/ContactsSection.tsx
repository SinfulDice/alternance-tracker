import { type FormEvent, useState } from 'react';
import type { ApiCall } from '../api/client';
import { bodyFrom, dataOf, ErrorLine, Field, fieldError, ok, type Run } from '../ui';
import { CompanyPicker } from './CompanyPicker';

/** A contact as the API returns it (SPEC R210). */
type Contact = {
  id: string;
  companyId: string;
  firstName: string;
  lastName: string | null;
  role: string | null;
  email: string | null;
  phone: string | null;
  linkedinUrl: string | null;
  notes: string | null;
};

const FIELDS = ['firstName', 'lastName', 'role', 'email', 'phone', 'linkedinUrl', 'notes'] as const;

/**
 * SPEC R105 (Contacts): for one company, its contacts, creation and deletion.
 * The company is chosen in the list; every call uses it.
 */
export function ContactsSection({ run }: { run: Run }) {
  const [companyId, setCompanyId] = useState('');
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [call, setCall] = useState<ApiCall | null>(null);

  async function list(id = companyId) {
    if (!id) return;
    const result = await run('GET', `/companies/${id}/contacts?limit=100`);
    if (ok(result)) setContacts(dataOf<Contact[]>(result));
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget; // React empties it after the `await`
    const result = await run(
      'POST',
      `/companies/${companyId}/contacts`,
      bodyFrom(new FormData(formElement), FIELDS),
    );
    setCall(result);
    if (ok(result)) {
      formElement.reset();
      setContacts((rows) => [...rows, dataOf<Contact>(result)]);
    }
  }

  async function remove(contact: Contact) {
    if (!window.confirm(`Supprimer « ${contact.firstName} » ?`)) return;
    const result = await run('DELETE', `/contacts/${contact.id}`);
    setCall(result); // 409 CONTACT_IN_USE shows under the form
    if (ok(result)) setContacts((rows) => rows.filter((row) => row.id !== contact.id));
  }

  return (
    <section>
      <h2>Contacts</h2>
      <p>
        Entreprise :{' '}
        <CompanyPicker
          run={run}
          onChange={(id) => {
            setCompanyId(id);
            setContacts([]);
            void list(id);
          }}
        />
      </p>

      {contacts.length > 0 && (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Prénom</th>
                <th>Nom</th>
                <th>Rôle</th>
                <th>Email</th>
                <th>Téléphone</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {contacts.map((contact) => (
                <tr key={contact.id}>
                  <td>{contact.firstName}</td>
                  <td>{contact.lastName}</td>
                  <td>{contact.role}</td>
                  <td>{contact.email}</td>
                  <td>{contact.phone}</td>
                  <td>
                    <button type="button" onClick={() => void remove(contact)}>
                      Supprimer
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {companyId && contacts.length === 0 && <p>Aucun contact pour cette entreprise.</p>}

      <form onSubmit={create}>
        <fieldset disabled={!companyId}>
          <legend>Nouveau contact (POST /companies/:id/contacts)</legend>
          <div className="row">
            <Field label="Prénom" error={fieldError(call, 'firstName')}>
              <input name="firstName" />
            </Field>
            <Field label="Nom" error={fieldError(call, 'lastName')}>
              <input name="lastName" />
            </Field>
            <Field label="Rôle" error={fieldError(call, 'role')}>
              <input name="role" placeholder="RH, tuteur…" />
            </Field>
          </div>
          <div className="row">
            <Field label="Email" error={fieldError(call, 'email')}>
              <input name="email" />
            </Field>
            <Field label="Téléphone" error={fieldError(call, 'phone')}>
              <input name="phone" />
            </Field>
            <Field label="LinkedIn" error={fieldError(call, 'linkedinUrl')}>
              <input name="linkedinUrl" placeholder="https://…" />
            </Field>
          </div>
          <Field label="Notes" error={fieldError(call, 'notes')}>
            <textarea name="notes" rows={2} />
          </Field>
          <ErrorLine call={call} />
          <button type="submit">Créer</button>
        </fieldset>
      </form>
    </section>
  );
}
