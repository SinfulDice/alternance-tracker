import type { FastifyReply } from 'fastify';
import { sendData } from '../http/responses.js';
import * as healthService from './health.service.js';

/** HTTP only: asks the service, sends its report as a success (SPEC R36, R50). */
export async function health(reply: FastifyReply, pingDatabase: () => Promise<void>) {
  const report = await healthService.checkHealth(pingDatabase);
  return sendData(reply, report);
}
