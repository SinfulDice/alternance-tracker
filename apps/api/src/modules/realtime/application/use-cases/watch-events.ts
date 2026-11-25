import type { EventSubscriber } from '../../../../shared/application/events.js';
import type { Actor } from '../../../../shared/domain/permissions.js';
import { closesStream, LIVE_EVENT_NAMES, toLiveEvent, type LiveEvent } from '../live-events.js';

/** What the live stream needs: only the subscriber side of the event bus (SPEC R18). */
export type RealtimeDeps = { events: EventSubscriber };

/** The two things the use case may do to the open stream; the HTTP side decides how. */
export type LiveStream = {
  send: (live: LiveEvent) => void;
  close: () => void;
};

/**
 * Use case (SPEC R322-R324, R326): the actor listens to THEIR events.
 *
 * It subscribes to each forwarded event, keeps only those whose `userId` is
 * the actor's (isolation, SPEC R150) and hands them to `stream.send`. It knows
 * nothing about HTTP or the SSE text format: that is the route's job.
 *
 * No `requirePermission` on purpose (SPEC R323): any active account may hear
 * about its own data; a suspended one was already refused by the auth hook.
 *
 * Returns the function that stops listening (SPEC R326): the route calls it
 * when the client goes away.
 */
export function makeWatchEvents({ events }: RealtimeDeps) {
  return function watchEvents(
    actor: Actor,
    stream: LiveStream,
    onError: (error: unknown) => void,
  ): () => void {
    const unsubscribes = LIVE_EVENT_NAMES.map((name) =>
      events.subscribe(
        name,
        (payload) => {
          const live = toLiveEvent(name, payload);
          if (!live || live.userId !== actor.userId) return;
          stream.send(live);
          if (closesStream(live)) stream.close(); // SPEC R324
        },
        onError,
      ),
    );
    return () => {
      for (const unsubscribe of unsubscribes) unsubscribe();
    };
  };
}

export type WatchEvents = ReturnType<typeof makeWatchEvents>;
