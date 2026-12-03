import { useEffect, useState } from 'react';
import { api, client } from './api/endpoints';
import type { Me } from './domain/session';
import { Home } from './screens/Home';
import { Login } from './screens/Login';

/**
 * The root: who is logged in? (SPEC R403, R405)
 * - `undefined`: we do not know yet (the refresh cookie is being tried);
 * - `null`: logged out → the login screen;
 * - a user → the kanban.
 */
export function App() {
  const [me, setMe] = useState<Me | null | undefined>(undefined);

  useEffect(() => {
    // R403: at page load, the refresh cookie (if any) gives a new access token.
    void (async () => {
      const restored = await client.restoreSession();
      if (restored.status !== 200) return setMe(null);
      setMe(await api.me().catch(() => null));
    })();
    // Logged out by the client (refresh refused, logout): back to the login screen.
    return client.onSessionChange((isLoggedIn) => {
      if (!isLoggedIn) setMe(null);
    });
  }, []);

  if (me === undefined) return <p className="visually-hidden">Chargement…</p>;
  if (me === null) return <Login onLoggedIn={setMe} />;
  return <Home me={me} onLogout={() => void api.logout()} />;
}
