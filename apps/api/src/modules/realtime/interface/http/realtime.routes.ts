import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { currentActor } from '../../../../shared/interface/http/auth.js';
import { describeStream } from '../../../../shared/interface/http/openapi.js';
import type { WatchEvents } from '../../application/use-cases/watch-events.js';
import { SSE_PING, sseMessage } from './sse.js';

export type RealtimeRouteOptions = {
  /** SPEC R325: time between two heartbeats. 25 s by default; tests make it short. */
  pingIntervalMs: number;
};

/**
 * `GET /api/v1/events` (SPEC section 17): the live stream of the user.
 *
 * An ordinary route answers once and ends. This one "hijacks" the reply:
 * Fastify stops managing it, and we write on the raw Node response for as
 * long as the client stays (SPEC R320). This is exactly the course's slide:
 * the right headers, then `write` each message.
 *
 * Mounted in the protected block of `app.ts`: the access token is checked
 * before we get here (401 / 403 like every protected route).
 */
export function realtimeRoutes(watchEvents: WatchEvents, options: RealtimeRouteOptions) {
  return async function routes(app: FastifyInstance): Promise<void> {
    // Every open stream, so that they can all be closed when the API stops (SPEC R326).
    const openStreams = new Set<() => void>();
    app.addHook('preClose', async () => {
      for (const close of openStreams) close();
    });

    const doc = describeStream({
      tag: 'events',
      summary: 'Live stream of my events (Server-Sent Events)',
      description: 'Swagger UI cannot display a stream: use `curl -N` or the web console.',
      errors: [403],
    });
    app.get('/', doc, async (request: FastifyRequest, reply: FastifyReply) => {
      reply.hijack(); // from now on, we write the response ourselves
      const raw = reply.raw;
      raw.writeHead(200, {
        'x-request-id': request.id, // SPEC R28 (hijacked: Fastify no longer adds it)
        'content-type': 'text/event-stream',
        'cache-control': 'no-cache',
        connection: 'keep-alive',
      });
      raw.write(sseMessage('ready', {})); // SPEC R321: the client knows we are listening

      let stopWatching = () => {};
      const ping = setInterval(() => raw.write(SSE_PING), options.pingIntervalMs);

      // Stops everything once, whoever asks first: the client, a suspension, or the shutdown.
      let closed = false;
      const close = () => {
        if (closed) return;
        closed = true;
        clearInterval(ping);
        stopWatching(); // SPEC R326: no listener left on the bus
        openStreams.delete(close);
        raw.end();
      };
      openStreams.add(close);
      request.raw.on('close', close); // the browser tab was closed, or fetch aborted

      stopWatching = watchEvents(
        currentActor(request),
        { send: (live) => raw.write(sseMessage(live.event, live.data)), close },
        (error) => request.log.error({ err: error }, 'Live event failed'),
      );
    });
  };
}
