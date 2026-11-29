import { useCallback, useEffect, useRef, useState } from 'react';
import { type ApiCall, createApiClient } from './api/client';
import { AccountSection } from './sections/AccountSection';
import { ApplicationsSection } from './sections/ApplicationsSection';
import { CompaniesSection } from './sections/CompaniesSection';
import { ContactsSection } from './sections/ContactsSection';
import { HealthSection } from './sections/HealthSection';
import { LastResponse } from './sections/LastResponse';
import { LiveEventsSection } from './sections/LiveEventsSection';
import { OffersSection } from './sections/OffersSection';
import { dataOf, ok, type Run } from './ui';

/**
 * The API console (SPEC section 10): a tool to call the API from the browser,
 * NOT the real front. No design on purpose (R100): browser defaults, and
 * layout.css only places things on the page.
 */

type User = { id: string; email: string; name: string };

// One client for the whole page: it holds the access token (in memory, R103).
const client = createApiClient();

/** The user found in an answer, if the call returns one. */
function userIn(path: string, call: ApiCall): User | undefined {
  if (!ok(call)) return undefined;
  if (path === '/auth/login' || path === '/auth/register') return dataOf<{ user: User }>(call).user;
  if (path === '/me') return dataOf<User>(call);
  return undefined;
}

export function App() {
  const [lastCall, setLastCall] = useState<ApiCall | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [loggedIn, setLoggedIn] = useState(client.isLoggedIn());

  // Every section calls the API through `run`: the answer becomes the "last
  // response" (R102), and the header learns who is logged in.
  // `useCallback` keeps the same function between renders.
  const run: Run = useCallback(async (method, path, body) => {
    const call = await client.call(method, path, body);
    setLastCall(call);
    const found = userIn(path, call);
    if (found) setUser(found);
    return call;
  }, []);

  // Follow the client's logins and logouts (including a failed refresh, R104).
  useEffect(
    () =>
      client.onSessionChange((isLoggedIn) => {
        setLoggedIn(isLoggedIn);
        if (!isLoggedIn) setUser(null);
      }),
    [],
  );

  // R103: at page load, try to get the session back from the refresh cookie.
  // In development React runs effects twice (StrictMode): the ref makes sure
  // it happens once.
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    void (async () => {
      const call = await client.restoreSession();
      setLastCall(call);
      if (ok(call)) await run('GET', '/me');
    })();
  }, [run]);

  return (
    <>
      <header>
        <h1>Console de l'API</h1>
        <p>
          Outil de test (pas le vrai front).{' '}
          {loggedIn ? (
            <strong>Connecté{user ? ` en tant que ${user.name} (${user.email})` : ''}.</strong>
          ) : (
            <strong>Déconnecté.</strong>
          )}
        </p>
      </header>
      <div className="layout">
        <main>
          <HealthSection run={run} />
          <AccountSection run={run} />
          {/* A new `key` per user rebuilds the section empty: after a logout, or when
              someone else logs in, the previous account's companies are not shown. */}
          <CompaniesSection key={user?.id ?? 'logged-out'} run={run} />
          <ContactsSection key={`contacts-${user?.id ?? 'logged-out'}`} run={run} />
          <OffersSection key={`offers-${user?.id ?? 'logged-out'}`} run={run} />
          <ApplicationsSection key={`applications-${user?.id ?? 'logged-out'}`} run={run} />
          <LiveEventsSection key={`live-${user?.id ?? 'logged-out'}`} listen={client.listen} />
          <section>
            <h2>Documentation</h2>
            <p>
              Toutes les routes, leurs champs et leurs réponses (Swagger, SPEC R331) :{' '}
              <a href="/api/v1/docs" target="_blank" rel="noreferrer">
                /api/v1/docs
              </a>
            </p>
          </section>
          <section>
            <h2>Mails</h2>
            <p>
              Les mails envoyés par l'API (inscription, connexion, profil) arrivent dans Mailpit :{' '}
              <a href="http://localhost:8025" target="_blank" rel="noreferrer">
                http://localhost:8025
              </a>
            </p>
          </section>
        </main>
        <aside>
          <LastResponse call={lastCall} />
        </aside>
      </div>
    </>
  );
}
