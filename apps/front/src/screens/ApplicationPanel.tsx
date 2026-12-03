import { useEffect, useState, type FormEvent } from 'react';
import {
  api,
  ApiError,
  type Application,
  type Interview,
  type InterviewType,
  type StatusChange,
} from '../api/endpoints';
import type { FrenchError } from '../api/errors';
import { INTERVIEW_TYPES, longDateTime, shortDateTime, toInstant } from '../domain/dates';
import { STATUS_LABELS, nextStatuses, type ApplicationStatus } from '../domain/statuses';
import { Field, FormError } from '../ui/Field';
import { UndoIcon } from '../ui/icons';
import { Panel } from '../ui/Panel';
import { StatusPill } from '../ui/StatusPill';
import type { Data } from './Home';

type Detail = { application: Application; history: StatusChange[]; interviews: Interview[] };

/**
 * SPEC R410: one application. Its status and the allowed moves, undo, the
 * interviews and a form to add one, the history, the notes. Reloaded when
 * `version` changes (our own changes and live events, R411).
 */
export function ApplicationPanel({
  id,
  data,
  version,
  writable,
  onChanged,
  onClose,
}: {
  id: string;
  data: Data;
  version: number;
  writable: boolean;
  onChanged: () => void;
  onClose: () => void;
}) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [loadError, setLoadError] = useState<string>();

  useEffect(() => {
    let current = true;
    Promise.all([api.application(id), api.history(id), api.interviews(id)])
      .then(([application, history, interviews]) => {
        if (current) setDetail({ application, history, interviews });
      })
      .catch((caught: unknown) => {
        if (current)
          setLoadError(caught instanceof ApiError ? caught.message : 'Réseau injoignable.');
      });
    return () => {
      current = false;
    };
  }, [id, version]);

  const application = detail?.application;
  const company = application && data.companies.get(application.companyId)?.name;
  const offer = application?.offerId ? data.offers.get(application.offerId)?.title : undefined;

  return (
    <Panel
      title={company ?? 'candidature'}
      aside={application && <StatusPill status={application.status} />}
      onClose={onClose}
    >
      <FormError message={loadError} />
      {detail && application && (
        <>
          <p className="muted">{offer ?? 'candidature spontanée'}</p>
          {writable && (
            <StatusMoves application={application} history={detail.history} onChanged={onChanged} />
          )}
          <Interviews
            application={application}
            interviews={detail.interviews}
            writable={writable}
            onChanged={onChanged}
          />
          <History history={detail.history} />
          <Notes application={application} writable={writable} onChanged={onChanged} />
        </>
      )}
    </Panel>
  );
}

/** R410 (R241, R246): the allowed moves, an optional comment, and undo. */
function StatusMoves({
  application,
  history,
  onChanged,
}: {
  application: Application;
  history: StatusChange[];
  onChanged: () => void;
}) {
  const [comment, setComment] = useState('');
  const [error, setError] = useState<FrenchError | null>(null);
  const [busy, setBusy] = useState(false);
  const moves = nextStatuses(application.status);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      setComment('');
      onChanged();
    } catch (caught) {
      if (!(caught instanceof ApiError)) throw caught;
      setError(caught.french);
    } finally {
      setBusy(false);
    }
  }

  const move = (status: ApplicationStatus) =>
    run(() => api.changeStatus(application.id, status, comment.trim() || null));

  return (
    <section aria-labelledby="moves-title">
      <h3 id="moves-title">statut</h3>
      {moves.length > 0 ? (
        <>
          <div className="moves">
            {moves.map((status) => (
              <button
                key={status}
                className="button"
                disabled={busy}
                onClick={() => void move(status)}
              >
                → {STATUS_LABELS[status]}
              </button>
            ))}
          </div>
          <Field label="Commentaire (facultatif)" error={error?.fields.comment}>
            <input value={comment} onChange={(e) => setComment(e.target.value)} />
          </Field>
        </>
      ) : (
        <p className="muted">Statut final : plus de changement possible.</p>
      )}
      {history.length > 1 && (
        <div>
          <button
            className="button quiet"
            disabled={busy}
            onClick={() => void run(() => api.undo(application.id))}
          >
            <UndoIcon size={18} />
            annuler le dernier changement
          </button>
        </div>
      )}
      <FormError message={error?.message} />
    </section>
  );
}

/** R410: the interviews of the application, the next one in amber, and a form to add one. */
function Interviews({
  application,
  interviews,
  writable,
  onChanged,
}: {
  application: Application;
  interviews: Interview[];
  writable: boolean;
  onChanged: () => void;
}) {
  const now = Date.now();
  return (
    <section aria-labelledby="interviews-title">
      <h3 id="interviews-title">entretiens</h3>
      {interviews.length === 0 && <p className="muted">Aucun entretien.</p>}
      {interviews.map((interview) => {
        const past = new Date(interview.scheduledAt).getTime() < now;
        return (
          <div key={interview.id} className={`interview${past ? ' past' : ''}`}>
            <span className="mono">{shortDateTime(interview.scheduledAt)}</span>{' '}
            {INTERVIEW_TYPES[interview.type]}
            {interview.interviewer && <> · {interview.interviewer}</>}
            {interview.location && <p>{interview.location}</p>}
            {interview.preparation && <p>Préparation : {interview.preparation}</p>}
            {interview.report && <p>Compte rendu : {interview.report}</p>}
          </div>
        );
      })}
      {writable && <AddInterview applicationId={application.id} onChanged={onChanged} />}
    </section>
  );
}

function AddInterview({
  applicationId,
  onChanged,
}: {
  applicationId: string;
  onChanged: () => void;
}) {
  const [date, setDate] = useState('');
  const [time, setTime] = useState('14:00');
  const [type, setType] = useState<InterviewType>('video');
  const [interviewer, setInterviewer] = useState('');
  const [location, setLocation] = useState('');
  const [error, setError] = useState<FrenchError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!date)
      return setError({ message: 'Choisis une date.', fields: { scheduledAt: 'Requis.' } });
    setBusy(true);
    setError(null);
    try {
      await api.createInterview(applicationId, {
        scheduledAt: toInstant(date, time),
        type,
        ...(interviewer.trim() ? { interviewer: interviewer.trim() } : {}),
        ...(location.trim() ? { location: location.trim() } : {}),
      });
      setDate('');
      setInterviewer('');
      setLocation('');
      onChanged(); // the API may also have moved the application to "entretien" (R248)
    } catch (caught) {
      if (!(caught instanceof ApiError)) throw caught;
      setError(caught.french);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="form" onSubmit={submit} noValidate aria-label="Ajouter un entretien">
      <div className="row">
        <Field label="Date" error={error?.fields.scheduledAt}>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Heure">
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </Field>
        <Field label="Type">
          <select value={type} onChange={(e) => setType(e.target.value as InterviewType)}>
            {Object.entries(INTERVIEW_TYPES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="row">
        <Field label="Interlocuteur" error={error?.fields.interviewer}>
          <input value={interviewer} onChange={(e) => setInterviewer(e.target.value)} />
        </Field>
        <Field label="Lieu ou lien" error={error?.fields.location}>
          <input value={location} onChange={(e) => setLocation(e.target.value)} />
        </Field>
      </div>
      <FormError message={error?.message} />
      <div>
        <button className="button" disabled={busy}>
          ajouter l’entretien
        </button>
      </div>
    </form>
  );
}

/** R410: the history, the most recent first; "auto" for the moves made by the API (R248, R249). */
function History({ history }: { history: StatusChange[] }) {
  return (
    <section aria-labelledby="history-title">
      <h3 id="history-title">historique</h3>
      <ol className="timeline">
        {[...history].reverse().map((change) => (
          <li key={change.id}>
            <span className="mono muted">{longDateTime(change.at)}</span>
            <span>
              {change.fromStatus ? `${STATUS_LABELS[change.fromStatus]} → ` : ''}
              {STATUS_LABELS[change.toStatus]}
              {change.source === 'automatic' && <span className="muted"> · auto</span>}
            </span>
            {change.comment && <span className="note">{change.comment}</span>}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** R410: the notes, editable for a user who can write. */
function Notes({
  application,
  writable,
  onChanged,
}: {
  application: Application;
  writable: boolean;
  onChanged: () => void;
}) {
  const [text, setText] = useState(application.notes ?? '');
  const [error, setError] = useState<FrenchError | null>(null);
  const [saved, setSaved] = useState(false);
  const changed = text.trim() !== (application.notes ?? '');

  async function save(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await api.updateNotes(application.id, text.trim() || null);
      setSaved(true);
      onChanged();
    } catch (caught) {
      if (!(caught instanceof ApiError)) throw caught;
      setError(caught.french);
    }
  }

  if (!writable) {
    return (
      <section aria-labelledby="notes-title">
        <h3 id="notes-title">notes</h3>
        <p className="notes">{application.notes ?? <span className="muted">Aucune note.</span>}</p>
      </section>
    );
  }
  return (
    <section aria-labelledby="notes-title">
      <h3 id="notes-title">notes</h3>
      <form className="form" onSubmit={save} noValidate>
        <Field label="Notes" error={error?.fields.notes}>
          <textarea
            rows={4}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setSaved(false);
            }}
          />
        </Field>
        <FormError message={error?.message} />
        <div>
          <button className="button" disabled={!changed}>
            {saved && !changed ? 'enregistré' : 'enregistrer les notes'}
          </button>
        </div>
      </form>
    </section>
  );
}
