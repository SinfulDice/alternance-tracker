import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  api,
  ApiError,
  type Application,
  type Company,
  type Interview,
  type Offer,
} from '../api/endpoints';
import { COLUMNS, groupByColumn, sinceLabel, type Card, type ColumnId } from '../domain/board';
import { INTERVIEW_TYPES, shortDateTime } from '../domain/dates';
import { canWrite, type Me } from '../domain/session';
import { FormError } from '../ui/Field';
import { LogoutIcon, Logo, PlusIcon } from '../ui/icons';
import { statusStyle } from '../ui/StatusPill';
import { ApplicationPanel } from './ApplicationPanel';
import { NewApplication } from './NewApplication';
import { go, useHash } from './useHash';
import { useLive } from './useLive';

export type Data = {
  applications: Application[];
  companies: Map<string, Company>;
  offers: Map<string, Offer>;
  upcoming: Interview[];
};

const byId = <T extends { id: string }>(list: T[]) => new Map(list.map((item) => [item.id, item]));

/** The main screen: upcoming interviews, the kanban, and the card or form on top (SPEC R406-R412). */
export function Home({ me, onLogout }: { me: Me; onLogout: () => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string>();
  // Bumped after every change (ours or a live event): the panel reloads too.
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const writable = canWrite(me);
  const hash = useHash();

  useEffect(() => {
    let current = true;
    Promise.all([api.applications(), api.companies(), api.offers(), api.upcoming()])
      .then(([applications, companies, offers, upcoming]) => {
        if (!current) return;
        setData({ applications, companies: byId(companies), offers: byId(offers), upcoming });
        setError(undefined);
      })
      .catch((caught: unknown) => {
        if (current) setError(caught instanceof ApiError ? caught.message : 'Réseau injoignable.');
      });
    return () => {
      current = false;
    };
  }, [version]);

  useLive(reload); // R411

  const openId = hash.match(/^#\/applications\/([\w-]+)$/)?.[1];
  const close = () => go('/');

  return (
    <>
      <header className="topbar">
        <span className="brand">
          <Logo />
          candidatures
        </span>
        {!writable && <span className="pill">lecture seule</span>}
        <span className="who">{me.name}</span>
        {writable && (
          <a className="button primary" href="#/new">
            <PlusIcon size={18} />
            nouvelle
          </a>
        )}
        <button className="button icon quiet" onClick={onLogout} aria-label="Se déconnecter">
          <LogoutIcon />
        </button>
      </header>

      <main>
        <FormError message={error} />
        {data && (
          <>
            <h1 className="page-title">
              candidatures <span className="mono muted">{data.applications.length}</span>
            </h1>
            <Upcoming data={data} />
            <Board data={data} openId={openId} />
          </>
        )}
      </main>

      {data && openId && (
        <ApplicationPanel
          key={openId}
          id={openId}
          data={data}
          version={version}
          writable={writable}
          onChanged={reload}
          onClose={close}
        />
      )}
      {data && hash === '#/new' && writable && (
        <NewApplication data={data} onClose={close} onCreated={reload} />
      )}
    </>
  );
}

/** SPEC R408: the next 3 interviews; nothing when there is none. */
function Upcoming({ data }: { data: Data }) {
  if (data.upcoming.length === 0) return null;
  const companyOf = (applicationId: string) => {
    const application = data.applications.find((a) => a.id === applicationId);
    return application ? data.companies.get(application.companyId)?.name : undefined;
  };
  return (
    <section className="upcoming" aria-label="Entretiens à venir">
      <span className="caps">à venir</span>
      {data.upcoming.map((interview) => (
        <a key={interview.id} href={`#/applications/${interview.applicationId}`}>
          <span className="mono">{shortDateTime(interview.scheduledAt)}</span>
          <span className="company">{companyOf(interview.applicationId) ?? 'entreprise'}</span>
          <span className="muted">{INTERVIEW_TYPES[interview.type]}</span>
        </a>
      ))}
    </section>
  );
}

/** SPEC R406, R414: the columns; on a phone, one at a time. */
function Board({ data, openId }: { data: Data; openId?: string }) {
  const [shown, setShown] = useState<ColumnId>('sent');
  const now = new Date();
  const columns = useMemo(
    () =>
      groupByColumn(
        data.applications.map((a): Card => ({
          id: a.id,
          status: a.status,
          company: data.companies.get(a.companyId)?.name ?? 'entreprise supprimée',
          title: (a.offerId && data.offers.get(a.offerId)?.title) || 'candidature spontanée',
          updatedAt: a.updatedAt,
        })),
      ),
    [data],
  );

  return (
    <>
      <div className="field column-picker">
        <label htmlFor="column-picker">Colonne affichée</label>
        <select
          id="column-picker"
          value={shown}
          onChange={(e) => setShown(e.target.value as ColumnId)}
        >
          {COLUMNS.map((column) => (
            <option key={column.id} value={column.id}>
              {column.label} ({columns.get(column.id)!.length})
            </option>
          ))}
        </select>
      </div>
      <div className="board">
        {COLUMNS.map((column) => {
          const cards = columns.get(column.id)!;
          const headingId = `column-${column.id}`;
          return (
            <section
              key={column.id}
              className={`column${column.id === shown ? ' is-shown' : ''}`}
              aria-labelledby={headingId}
            >
              <h2 className="column-head caps" id={headingId}>
                <span>{column.label}</span>
                <span className="mono">{String(cards.length).padStart(2, '0')}</span>
              </h2>
              {cards.length === 0 ? (
                <p className="column-empty">—</p>
              ) : (
                <ol>
                  {cards.map((card) => (
                    <li key={card.id}>
                      <a
                        className="card"
                        href={`#/applications/${card.id}`}
                        style={statusStyle(card.status)}
                        aria-current={card.id === openId ? 'true' : undefined}
                      >
                        <span className="company">{card.company}</span>
                        <span className="meta">
                          <span>{card.title}</span>
                          <span className="mono">{sinceLabel(card.updatedAt, now)}</span>
                        </span>
                      </a>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}
