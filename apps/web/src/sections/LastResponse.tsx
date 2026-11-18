import type { ApiCall } from '../api/client';

/** SPEC R102: the raw answer of the last call, exactly as the API sent it. */
export function LastResponse({ call }: { call: ApiCall | null }) {
  return (
    <section className="last-response" aria-live="polite">
      <h2>Dernière réponse</h2>
      {call ? (
        <>
          <p>
            <code>
              {call.method} {call.url}
            </code>{' '}
            → <strong>{call.status}</strong>
          </p>
          <pre>{JSON.stringify(call.body, null, 2)}</pre>
        </>
      ) : (
        <p>Aucun appel pour l'instant.</p>
      )}
    </section>
  );
}
