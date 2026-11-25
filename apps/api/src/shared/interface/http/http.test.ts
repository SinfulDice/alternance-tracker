import { afterAll, describe, expect, it } from 'vitest';
import { closeDatabase } from '../../../../test/helpers.js';
import { buildApp } from '../../../app.js';
import {
  ConflictError,
  NotFoundError,
  UnauthorizedError,
  UnavailableError,
  ValidationError,
} from '../../domain/errors.js';
import { httpStatusOf } from './error-handler.js';

afterAll(closeDatabase);

describe('health', () => {
  it('R50 R36 R15: GET /api/v1/health answers 200 { data, meta } when the database responds', async () => {
    const app = buildApp();
    const response = await app.inject({ method: 'GET', url: '/api/v1/health' });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      data: { status: 'ok', db: 'up' },
      meta: {
        requestId: expect.stringMatching(/^req_[0-9a-f]{8}$/),
        timestamp: expect.any(String),
      },
    });
  });

  it('R36: meta.timestamp is the ISO date of the answer, and no HTTP status is in the body', async () => {
    const app = buildApp();
    const before = Date.now();
    const body = (await app.inject({ method: 'GET', url: '/api/v1/health' })).json();

    expect(body).not.toHaveProperty('code');
    expect(new Date(body.meta.timestamp).toISOString()).toBe(body.meta.timestamp);
    expect(Date.parse(body.meta.timestamp)).toBeGreaterThanOrEqual(before - 1);
  });

  it('R28: each request has its own req_ id, in meta, in the x-request-id header and in the logs', async () => {
    const lines: string[] = [];
    const app = buildApp({ logStream: { write: (line) => lines.push(line) } });
    const first = await app.inject({ method: 'GET', url: '/api/v1/health' });
    const second = await app.inject({ method: 'GET', url: '/api/v1/health' });

    const id = first.json().meta.requestId;
    expect(first.headers['x-request-id']).toBe(id);
    expect(second.json().meta.requestId).not.toBe(id);
    expect(lines.some((line) => JSON.parse(line).reqId === id)).toBe(true);

    // Errors carry it too, in the header (their body follows R30).
    const missing = await app.inject({ method: 'GET', url: '/api/v1/nope' });
    const protectedRoute = await app.inject({ method: 'GET', url: '/api/v1/me' });
    expect(missing.headers['x-request-id']).toMatch(/^req_[0-9a-f]{8}$/);
    expect(protectedRoute.headers['x-request-id']).toMatch(/^req_[0-9a-f]{8}$/);
  });

  it('R51 R30 R33: answers 503 DATABASE_UNAVAILABLE without the cause when the database is down', async () => {
    const lines: string[] = [];
    const app = buildApp({
      pingDatabase: async () => {
        throw new Error('connection refused on 10.0.0.5');
      },
      logStream: { write: (line) => lines.push(line) },
    });
    const response = await app.inject({ method: 'GET', url: '/api/v1/health' });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({
      code: 'DATABASE_UNAVAILABLE',
      message: 'Database is unreachable',
    });
    expect(response.body).not.toContain('10.0.0.5');
    expect(lines.join('\n')).toContain('10.0.0.5'); // the cause is in the logs only
  });

  it('R15: routes do not exist outside the /api/v1 prefix', async () => {
    const app = buildApp();
    const response = await app.inject({ method: 'GET', url: '/health' });

    expect(response.statusCode).toBe(404);
  });
});

describe('error handling', () => {
  it('R34 R30: an unknown route answers 404 ROUTE_NOT_FOUND in the flat error format', async () => {
    const app = buildApp();
    const response = await app.inject({ method: 'GET', url: '/api/v1/nope' });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      code: 'ROUTE_NOT_FOUND',
      message: 'Route GET /api/v1/nope not found',
    });
  });

  it('R33 R39: an unexpected error (e.g. from the database) answers 500 without leaking details', async () => {
    const app = buildApp();
    app.get('/boom', async () => {
      throw new Error('secret: relation "companies" does not exist');
    });
    const response = await app.inject({ method: 'GET', url: '/boom' });

    expect(response.statusCode).toBe(500);
    expect(response.json()).toEqual({
      code: 'INTERNAL_ERROR',
      message: 'Internal server error',
    });
    expect(response.body).not.toContain('secret');
  });

  it('R35: malformed JSON answers 400 BAD_REQUEST in the standard format', async () => {
    const app = buildApp();
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login', // a public route: a protected one would answer 401 first
      headers: { 'content-type': 'application/json' },
      payload: '{ "name": ',
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ code: 'BAD_REQUEST' });
    expect(response.json()).not.toHaveProperty('fields');
  });

  it('R35: another refusal by Fastify (body too large) keeps its 4xx as REQUEST_ERROR', async () => {
    const app = buildApp();
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ email: 'x'.repeat(2 * 1024 * 1024) }), // Fastify's limit is 1 MiB
    });

    expect(response.statusCode).toBe(413);
    expect(response.json()).toMatchObject({ code: 'REQUEST_ERROR' });
  });
});

describe('error classes', () => {
  it('R31 R38: each error kind is translated into the HTTP status of its code', () => {
    const cases = [
      [new ValidationError('x'), 400, 'VALIDATION_ERROR'],
      [new UnauthorizedError('INVALID_CREDENTIALS', 'x'), 401, 'INVALID_CREDENTIALS'],
      [new UnauthorizedError('INVALID_ACCESS_TOKEN', 'x'), 401, 'INVALID_ACCESS_TOKEN'],
      [new UnauthorizedError('INVALID_REFRESH_TOKEN', 'x'), 401, 'INVALID_REFRESH_TOKEN'],
      [new UnauthorizedError('REFRESH_TOKEN_REUSED', 'x'), 401, 'REFRESH_TOKEN_REUSED'],
      [new UnauthorizedError('ACCOUNT_NOT_FOUND', 'x'), 401, 'ACCOUNT_NOT_FOUND'],
      [new NotFoundError('COMPANY_NOT_FOUND', 'x'), 404, 'COMPANY_NOT_FOUND'],
      [new ConflictError('EMAIL_ALREADY_USED', 'x'), 409, 'EMAIL_ALREADY_USED'],
      [new ConflictError('COMPANY_NAME_TAKEN', 'x'), 409, 'COMPANY_NAME_TAKEN'],
      [new UnavailableError('DATABASE_UNAVAILABLE', 'x'), 503, 'DATABASE_UNAVAILABLE'],
    ] as const;
    for (const [error, statusCode, code] of cases) {
      expect(httpStatusOf(error), code).toBe(statusCode);
      expect(error.code).toBe(code);
    }
  });
});
