import type { FastifyInstance } from 'fastify';
import type { EventSubscriber } from '../../../../shared/application/events.js';
import type { ApplicationsUseCases } from '../../application/use-cases/applications.use-cases.js';

/**
 * What `applications` does when something happens in another context (SPEC
 * R248): the listeners link an EVENT to a use case, as routes link a URL to a
 * controller. `interviews` announces `interview.scheduled` without knowing who
 * listens; `applications` moves the application. Neither imports the other (R13).
 */
export function registerApplicationListeners(
  app: FastifyInstance,
  subscriber: EventSubscriber,
  useCases: ApplicationsUseCases,
): void {
  const unsubscribe = subscriber.subscribe(
    'interview.scheduled',
    useCases.moveToInterview,
    // SPEC R172: a failure is logged; the interview itself is already saved.
    (error) =>
      app.log.error({ err: error, event: 'interview.scheduled' }, 'Automatic status move failed'),
  );
  // The bus lives as long as the process; an app that closes stops listening.
  app.addHook('onClose', async () => {
    unsubscribe();
  });
}
