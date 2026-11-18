import { afterAll, describe, expect, it } from 'vitest';
import { closeDatabase } from '../../../test/helpers.js';
import { buildApp } from '../../app.js';

afterAll(closeDatabase);

describe('health', () => {
  it('R50 R15: GET /api/v1/health answers 200 when the database responds', async () => {
    const app = buildApp();
    const response = await app.inject({ method: 'GET', url: '/api/v1/health' });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ok', db: 'up' });
  });

  it('R51: answers 503 in the standard error format when the database is down', async () => {
    const app = buildApp({
      pingDatabase: async () => {
        throw new Error('connection refused');
      },
    });
    const response = await app.inject({ method: 'GET', url: '/api/v1/health' });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({
      error: { code: 'SERVICE_UNAVAILABLE', message: 'Database is unreachable' },
    });
  });

  it('R15: routes do not exist outside the /api/v1 prefix', async () => {
    const app = buildApp();
    const response = await app.inject({ method: 'GET', url: '/health' });

    expect(response.statusCode).toBe(404);
  });
});

describe('error handling', () => {
  it('R34 R30: an unknown route answers 404 in the standard error format', async () => {
    const app = buildApp();
    const response = await app.inject({ method: 'GET', url: '/api/v1/nope' });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({
      error: { code: 'NOT_FOUND', message: 'Route GET /api/v1/nope not found' },
    });
  });

  it('R33 R31: an unexpected error answers 500 without leaking technical details', async () => {
    const app = buildApp();
    app.get('/boom', async () => {
      throw new Error('secret: relation "companies" does not exist');
    });
    const response = await app.inject({ method: 'GET', url: '/boom' });

    expect(response.statusCode).toBe(500);
    expect(response.json()).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'Internal server error' },
    });
    expect(response.body).not.toContain('secret');
  });

  it('R35: malformed JSON answers 400 VALIDATION_ERROR in the standard format', async () => {
    const app = buildApp();
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login', // a public route: a protected one would answer 401 first
      headers: { 'content-type': 'application/json' },
      payload: '{ "name": ',
    });

    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('VALIDATION_ERROR');
  });
});
