import type { FastifyReply, FastifyRequest } from 'fastify';
import { sendData } from '../../../../shared/interface/http/responses.js';
import type { CheckHealth } from '../../application/use-cases/check-health.js';

/**
 * HTTP only: asks the use case, sends its report as a success (SPEC R36, R50).
 * The controller receives its use case from the outside (SPEC R18).
 */
export function makeHealthController(checkHealth: CheckHealth) {
  return {
    async health(_request: FastifyRequest, reply: FastifyReply) {
      return sendData(reply, await checkHealth());
    },
  };
}
