import { useEffect, useRef } from 'react';
import { client } from '../api/endpoints';

/** Events that change what the kanban or the open card shows (SPEC R411). */
const RELOADING = /^(application|interview)\./;
const RETRY_MS = 5000;

/**
 * SPEC R411: listens to the live stream (`GET /events`, section 17) and calls
 * `onChange` for each event about an application or an interview. If the
 * server closes the stream, it opens it again a few seconds later.
 */
export function useLive(onChange: () => void): void {
  // A ref, so a new `onChange` at each render does not reopen the stream.
  const latest = useRef(onChange);
  latest.current = onChange;

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      while (!controller.signal.aborted) {
        const refused = await client
          .listen(
            '/events',
            (message) => {
              if (RELOADING.test(message.event)) latest.current();
            },
            controller.signal,
          )
          .catch(() => null);
        if (refused) return; // 401/403: no live updates, the page still works
        await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
      }
    })();
    return () => controller.abort();
  }, []);
}
