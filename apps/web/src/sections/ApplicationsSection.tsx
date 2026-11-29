import { type FormEvent, useState } from 'react';
import type { ApiCall } from '../api/client';
import { type ApplicationStatus, nextStatuses, STATUSES } from '../api/statuses';
import { bodyFrom, Choices, dataOf, ErrorLine, Field, fieldError, ok, type Run } from '../ui';
import { CompanyPicker, type CompanyName } from './CompanyPicker';
import type { Offer } from './OffersSection';

/** An application as the API returns it (SPEC R230). */
type Application = {
  id: string;
  companyId: string;
  offerId: string | null;
  contactId: string | null;
  status: ApplicationStatus;
  sentAt: string | null;
  channel: string | null;
  notes: string | null;
  updatedAt: string;
};
/** One line of the history (SPEC R244). */
type StatusChange = {
  id: string;
  fromStatus: ApplicationStatus | null;
  toStatus: ApplicationStatus;
  comment: string | null;
  source: 'user' | 'automatic' | 'undo';
  at: string;
};
type Meta = { page: number; limit: number; total: number };
type Named = { id: string; label: string };

const CHANNELS = ['email', 'company_site', 'job_board', 'linkedin', 'in_person', 'other'];
const FIELDS = ['companyId', 'offerId', 'contactId', 'channel', 'notes'] as const;

/** "29/11/2026 15:37" from an ISO instant, in the browser's time zone. */
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('fr-FR') : '');

/**
 * SPEC R105 (Candidatures): the list, creation, and for the selected
 * application: status change (only the moves of R241 are offered), undo,
 * history and deletion.
 */
export function ApplicationsSection({ run }: { run: Run }) {
  const [applications, setApplications] = useState<Application[]>([]);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [listCall, setListCall] = useState<ApiCall | null>(null);
  const [selected, setSelected] = useState<Application | null>(null);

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
    const call = await run('GET', `/applications${search ? `?${search}` : ''}`);
    setListCall(call);
    if (ok(call)) {
      setApplications(dataOf<Application[]>(call));
      setMeta((call.body as { meta: Meta }).meta);
    }
  }

  /** After a change: the row and the selected application show the new state. */
  function changed(application: Application) {
    setApplications((rows) => {
      const others = rows.filter((row) => row.id !== application.id);
      return [application, ...others]; // the list is sorted by last update (R234)
    });
    setSelected(application);
  }

  function removed(id: string) {
    setApplications((rows) => rows.filter((row) => row.id !== id));
    setMeta((current) => current && { ...current, total: current.total - 1 });
    setSelected(null);
  }

  return (
    <section>
      <h2>Candidatures</h2>

      <form onSubmit={list}>
        <fieldset>
          <legend>Liste (GET /applications)</legend>
          <div className="row">
            <Field label="page" error={fieldError(listCall, 'page')}>
              <input name="page" inputMode="numeric" placeholder="1" />
            </Field>
            <Field label="limit" error={fieldError(listCall, 'limit')}>
              <input name="limit" inputMode="numeric" placeholder="20" />
            </Field>
            <Field label="status" error={fieldError(listCall, 'status')}>
              <Choices name="status" values={STATUSES} empty="(tous)" />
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
      {applications.length > 0 && (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Entreprise</th>
                <th>Statut</th>
                <th>Offre</th>
                <th>Canal</th>
                <th>Envoyée le</th>
                <th>Modifiée le</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {applications.map((application) => (
                <tr key={application.id}>
                  <td>{names[application.companyId] ?? application.companyId.slice(0, 8)}</td>
                  <td>{application.status}</td>
                  <td>{application.offerId ? 'oui' : 'spontanée'}</td>
                  <td>{application.channel}</td>
                  <td>{when(application.sentAt)}</td>
                  <td>{when(application.updatedAt)}</td>
                  <td>
                    <button type="button" onClick={() => setSelected(application)}>
                      Ouvrir
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <SelectedApplication
          key={selected.id}
          run={run}
          application={selected}
          companyName={names[selected.companyId]}
          onChanged={changed}
          onRemoved={removed}
          onClose={() => setSelected(null)}
        />
      )}

      <ApplicationForm run={run} onLoaded={rememberNames} onCreated={changed} />
    </section>
  );
}

/** Status change, undo, history and deletion of one application (R242-R246). */
function SelectedApplication({
  run,
  application,
  companyName,
  onChanged,
  onRemoved,
  onClose,
}: {
  run: Run;
  application: Application;
  companyName: string | undefined;
  onChanged: (application: Application) => void;
  onRemoved: (id: string) => void;
  onClose: () => void;
}) {
  const [call, setCall] = useState<ApiCall | null>(null);
  const [history, setHistory] = useState<StatusChange[] | null>(null);
  const url = `/applications/${application.id}`;
  const moves = nextStatuses(application.status);

  async function loadHistory() {
    const result = await run('GET', `${url}/history`);
    if (ok(result)) setHistory(dataOf<StatusChange[]>(result));
  }

  /** A status change or an undo: same answer, the application in its new state. */
  async function afterMove(result: ApiCall) {
    setCall(result);
    if (!ok(result)) return;
    onChanged(dataOf<Application>(result));
    if (history) await loadHistory(); // keep the open history up to date
  }

  async function move(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = bodyFrom(new FormData(event.currentTarget), ['status', 'comment']);
    await afterMove(await run('POST', `${url}/status`, body));
  }

  async function remove() {
    if (!window.confirm('Supprimer cette candidature et son historique ?')) return;
    const result = await run('DELETE', url);
    setCall(result);
    if (ok(result)) onRemoved(application.id);
  }

  return (
    <fieldset>
      <legend>
        Candidature chez {companyName ?? application.companyId.slice(0, 8)} :{' '}
        <strong>{application.status}</strong>
      </legend>
      <p>
        Envoyée le : {when(application.sentAt) || '(pas encore)'}. Canal :{' '}
        {application.channel ?? '—'}.{application.notes && <> Notes : {application.notes}</>}
      </p>

      {/* `key`: a new form after each move, so the menu offers the new statuses. */}
      <form key={application.status} onSubmit={move}>
        {moves.length > 0 ? (
          <div className="row">
            <Field label="Nouveau statut (R241)" error={fieldError(call, 'status')}>
              <Choices name="status" values={moves} empty="(choisir)" />
            </Field>
            <Field label="Commentaire" error={fieldError(call, 'comment')}>
              <input name="comment" />
            </Field>
            <button type="submit">Changer (POST /status)</button>
          </div>
        ) : (
          <p>Statut final : plus aucun passage possible, sauf l'annulation.</p>
        )}
      </form>
      <ErrorLine call={call} />
      <p>
        <button
          type="button"
          onClick={() => void run('POST', `${url}/status/undo`).then(afterMove)}
        >
          Annuler le dernier changement
        </button>{' '}
        <button type="button" onClick={() => void loadHistory()}>
          Historique
        </button>{' '}
        <button type="button" onClick={() => void remove()}>
          Supprimer
        </button>{' '}
        <button type="button" onClick={onClose}>
          Fermer
        </button>
      </p>

      {history && (
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>De</th>
              <th>Vers</th>
              <th>Source</th>
              <th>Commentaire</th>
            </tr>
          </thead>
          <tbody>
            {history.map((line) => (
              <tr key={line.id}>
                <td>{when(line.at)}</td>
                <td>{line.fromStatus ?? '(création)'}</td>
                <td>{line.toStatus}</td>
                <td>{line.source}</td>
                <td>{line.comment}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </fieldset>
  );
}

/**
 * Creates an application (R231). Choosing the company loads its open offers
 * and its contacts, so the two menus only offer what belongs to it.
 */
function ApplicationForm({
  run,
  onLoaded,
  onCreated,
}: {
  run: Run;
  onLoaded: (companies: CompanyName[]) => void;
  onCreated: (application: Application) => void;
}) {
  const [call, setCall] = useState<ApiCall | null>(null);
  const [offers, setOffers] = useState<Named[]>([]);
  const [contacts, setContacts] = useState<Named[]>([]);

  async function companyChosen(companyId: string) {
    setOffers([]);
    setContacts([]);
    if (!companyId) return;
    const offersCall = await run('GET', `/offers?companyId=${companyId}&closed=false&limit=100`);
    if (ok(offersCall)) {
      setOffers(dataOf<Offer[]>(offersCall).map((offer) => ({ id: offer.id, label: offer.title })));
    }
    const contactsCall = await run('GET', `/companies/${companyId}/contacts?limit=100`);
    if (ok(contactsCall)) {
      type Contact = { id: string; firstName: string; lastName: string | null };
      setContacts(
        dataOf<Contact[]>(contactsCall).map((contact) => ({
          id: contact.id,
          label: [contact.firstName, contact.lastName].filter(Boolean).join(' '),
        })),
      );
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const result = await run('POST', '/applications', bodyFrom(new FormData(formElement), FIELDS));
    setCall(result);
    if (ok(result)) {
      formElement.reset();
      setOffers([]);
      setContacts([]);
      onCreated(dataOf<Application>(result));
    }
  }

  return (
    <form onSubmit={submit}>
      <fieldset>
        <legend>Nouvelle candidature (POST /applications), toujours en draft</legend>
        <Field label="Entreprise" error={fieldError(call, 'companyId')}>
          <CompanyPicker run={run} onLoaded={onLoaded} onChange={(id) => void companyChosen(id)} />
        </Field>
        <div className="row">
          <Field label="Offre" error={fieldError(call, 'offerId')}>
            <select name="offerId" defaultValue="">
              <option value="">(spontanée)</option>
              {offers.map((offer) => (
                <option key={offer.id} value={offer.id}>
                  {offer.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Contact" error={fieldError(call, 'contactId')}>
            <select name="contactId" defaultValue="">
              <option value="">(aucun)</option>
              {contacts.map((contact) => (
                <option key={contact.id} value={contact.id}>
                  {contact.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Canal" error={fieldError(call, 'channel')}>
            <Choices name="channel" values={CHANNELS} />
          </Field>
        </div>
        <Field label="Notes" error={fieldError(call, 'notes')}>
          <textarea name="notes" rows={2} />
        </Field>
        <ErrorLine call={call} />
        <button type="submit">Créer</button>
      </fieldset>
    </form>
  );
}
