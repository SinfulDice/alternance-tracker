import { useEffect, useRef, useState } from 'react';
import type { ApiCall, ApiClient } from '../api/client';
import { ErrorLine } from '../ui';

type Received = { time: string; event: string; data: string };

/**
 * SPEC R328: the live stream of the logged-in user (`GET /events`, SPEC
 * section 17). "Écouter" opens it, "Arrêter" closes it, and each message is
 * listed as it arrives: create a company in another tab to see it.
 */
export function LiveEventsSection({ listen }: { listen: ApiClient['listen'] }) {
  const [listening, setListening] = useState(false);
  const [received, setReceived] = useState<Received[]>([]);
  const [refused, setRefused] = useState<ApiCall | null>(null);
  // The handle that stops the fetch. A ref, not a state: changing it must not redraw the page.
  const stopper = useRef<AbortController | null>(null);

  async function start() {
    const controller = new AbortController();
    stopper.current = controller;
    setListening(true);
    setRefused(null);
    const result = await listen(
      '/events',
      (message) => {
        const time = new Date().toLocaleTimeString('fr-FR');
        setReceived((list) => [{ time, ...message }, ...list]); // newest first
      },
      controller.signal,
    );
    setRefused(result); // null: closed normally (or by the server, R324)
    setListening(false);
  }

  function stop() {
    stopper.current?.abort();
  }

  // Leaving the page (or logging out, which rebuilds the section) closes the stream.
  useEffect(() => () => stopper.current?.abort(), []);

  return (
    <section>
      <h2>Événements en direct</h2>
      <p>
        <code>GET /events</code>, lu avec <code>fetch</code> (pas <code>EventSource</code>, qui ne
        sait pas envoyer le jeton).
      </p>
      {listening ? (
        <button type="button" onClick={stop}>
          Arrêter
        </button>
      ) : (
        <button type="button" onClick={() => void start()}>
          Écouter
        </button>
      )}
      <ErrorLine call={refused} />
      <ul>
        {received.map((message, index) => (
          <li key={received.length - index}>
            {message.time} <strong>{message.event}</strong> <code>{message.data}</code>
          </li>
        ))}
      </ul>
    </section>
  );
}
