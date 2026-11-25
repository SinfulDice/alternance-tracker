import type { EventSubscriber } from '../../shared/application/events.js';
import { eventBus } from '../../shared/infrastructure/events/bus.js';
import { makeWatchEvents } from './application/use-cases/watch-events.js';
import { realtimeRoutes } from './interface/http/realtime.routes.js';

/** SPEC R325: one heartbeat every 25 seconds. */
const DEFAULT_PING_INTERVAL_MS = 25_000;

/**
 * Composition of the realtime module (SPEC R18, R327): the event bus goes to
 * the use case, the use case to the route. `app.ts` mounts the route under
 * `/api/v1/events`, in the protected block. No module imports this one: like
 * `notifications`, it only reacts to events (SPEC R13).
 */
export function realtimeModule(
  options: { subscriber?: EventSubscriber; pingIntervalMs?: number } = {},
) {
  const watchEvents = makeWatchEvents({ events: options.subscriber ?? eventBus });
  return {
    routes: realtimeRoutes(watchEvents, {
      pingIntervalMs: options.pingIntervalMs ?? DEFAULT_PING_INTERVAL_MS,
    }),
  };
}
