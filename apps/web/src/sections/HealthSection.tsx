import type { Run } from '../ui';

/** SPEC R105: GET /health (SPEC R50, R51). */
export function HealthSection({ run }: { run: Run }) {
  return (
    <section>
      <h2>Santé</h2>
      <button type="button" onClick={() => void run('GET', '/health')}>
        GET /health
      </button>
    </section>
  );
}
