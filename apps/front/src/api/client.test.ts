import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApiClient } from './client';

/**
 * Tests of the API client of the front (SPEC R403 = the console's R102 to R104), without a browser nor a real
 * API: the client receives a FAKE `fetch`, which answers like the API would
 * and records every request it got.
 */

type Recorded = { method: string; url: string; headers: Record<string, string>; body?: unknown };
type Answer = { status: number; body?: unknown };
type Route = (request: Recorded) => Answer;

/** A fake fetch: `routes` maps "METHOD /url" to an answer (or a function giving one). */
function fakeFetch(routes: Record<string, Answer | Route | Answer[]>) {
  const requests: Recorded[] = [];
  // Same parameters as the real `fetch`, so the client accepts it.
  const fetch = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = String(input);
    const request: Recorded = {
      method: init.method ?? 'GET',
      url,
      headers: (init.headers ?? {}) as Record<string, string>,
      body: init.body === undefined ? undefined : JSON.parse(String(init.body)),
    };
    requests.push(request);
    const route = routes[`${request.method} ${url}`];
    if (!route) throw new Error(`fakeFetch: no route for ${request.method} ${url}`);
    // An array gives one answer per call, in order.
    const answer = Array.isArray(route)
      ? (route.shift() ?? { status: 500 })
      : typeof route === 'function'
        ? route(request)
        : route;
    // `Response` is the browser's response object; Node has it too.
    return new Response(answer.body === undefined ? null : JSON.stringify(answer.body), {
      status: answer.status,
    });
  });
  return { fetch, requests };
}

const LOGIN = 'POST /api/v1/auth/login';
const REFRESH = 'POST /api/v1/auth/refresh';
const ME = 'GET /api/v1/me';
const loggedIn = (accessToken: string): Answer => ({
  status: 200,
  body: { data: { user: { id: 'u1', name: 'Ana' }, accessToken } },
});
const refreshed = (accessToken: string): Answer => ({
  status: 200,
  body: { data: { accessToken } },
});
const expired: Answer = {
  status: 401,
  body: { code: 'INVALID_ACCESS_TOKEN', message: 'expired' },
};
const meOk: Answer = { status: 200, body: { data: { id: 'u1', name: 'Ana' } } };

afterEach(() => vi.unstubAllGlobals());

describe('API client', () => {
  it('R403 (R102): returns the method, URL, status and JSON body exactly as the API sent them', async () => {
    const error = {
      code: 'VALIDATION_ERROR',
      message: 'Invalid request data',
      fields: { name: ['too_small'] },
    };
    const { fetch } = fakeFetch({ 'POST /api/v1/companies': { status: 400, body: error } });
    const client = createApiClient(fetch);

    const call = await client.call('POST', '/companies', { name: '' });

    expect(call).toEqual({ method: 'POST', url: '/api/v1/companies', status: 400, body: error });
  });

  it('R403 (R102): sends a body as JSON, and no content-type without a body', async () => {
    const { fetch, requests } = fakeFetch({
      'POST /api/v1/companies': { status: 201, body: { data: {} } },
      'GET /api/v1/health': { status: 200, body: { data: {} } },
    });
    const client = createApiClient(fetch);

    await client.call('POST', '/companies', { name: 'Acme' });
    await client.call('GET', '/health');

    expect(requests[0]!.body).toEqual({ name: 'Acme' });
    expect(requests[0]!.headers['content-type']).toBe('application/json');
    expect(requests[1]!.headers['content-type']).toBeUndefined();
  });

  it('R403 (R102): a response without a body gives `null`', async () => {
    const { fetch } = fakeFetch({ 'GET /api/v1/health': { status: 502 } });
    const call = await createApiClient(fetch).call('GET', '/health');
    expect(call).toMatchObject({ status: 502, body: null });
  });

  it('R403 (R103): the access token from login is sent as Bearer to protected routes, not to /auth', async () => {
    const { fetch, requests } = fakeFetch({ [LOGIN]: loggedIn('token-1'), [ME]: meOk });
    const client = createApiClient(fetch);

    await client.call('POST', '/auth/login', { email: 'a@example.com', password: 'x' });
    await client.call('GET', '/me');

    expect(requests[0]!.headers.authorization).toBeUndefined();
    expect(requests[1]!.headers.authorization).toBe('Bearer token-1');
    expect(client.isLoggedIn()).toBe(true);
  });

  it('R403 (R103): the token stays in memory: nothing is written to localStorage', async () => {
    const storage = { setItem: vi.fn(), getItem: vi.fn(), removeItem: vi.fn() };
    vi.stubGlobal('localStorage', storage);
    vi.stubGlobal('sessionStorage', storage);
    const { fetch } = fakeFetch({ [LOGIN]: loggedIn('token-1') });

    await createApiClient(fetch).call('POST', '/auth/login', {});

    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it('R403 (R103): restoreSession asks /auth/refresh (the cookie does the rest) and keeps the new token', async () => {
    const { fetch, requests } = fakeFetch({ [REFRESH]: refreshed('token-2'), [ME]: meOk });
    const client = createApiClient(fetch);

    const call = await client.restoreSession();
    await client.call('GET', '/me');

    expect(call).toMatchObject({ method: 'POST', url: '/api/v1/auth/refresh', status: 200 });
    expect(requests[1]!.headers.authorization).toBe('Bearer token-2');
  });

  it('R403 (R103): logout forgets the token, and listeners hear every change of state', async () => {
    const { fetch } = fakeFetch({
      [LOGIN]: loggedIn('token-1'),
      'POST /api/v1/auth/logout': { status: 200, body: { data: null } },
    });
    const client = createApiClient(fetch);
    const states: boolean[] = [];
    client.onSessionChange((isLoggedIn) => states.push(isLoggedIn));

    await client.call('POST', '/auth/login', {});
    await client.call('POST', '/auth/logout');

    expect(client.isLoggedIn()).toBe(false);
    expect(states).toEqual([true, false]);
  });

  it('R403 (R104): an expired token is refreshed once, then the request is replayed with the new one', async () => {
    const { fetch, requests } = fakeFetch({
      [LOGIN]: loggedIn('old'),
      [REFRESH]: refreshed('new'),
      [ME]: (request) => (request.headers.authorization === 'Bearer new' ? meOk : expired),
    });
    const client = createApiClient(fetch);
    await client.call('POST', '/auth/login', {});

    const call = await client.call('GET', '/me');

    expect(requests.map((r) => `${r.method} ${r.url}`)).toEqual([LOGIN, ME, REFRESH, ME]);
    expect(call).toMatchObject({ status: 200, body: meOk.body }); // the replayed request
    expect(client.isLoggedIn()).toBe(true);
  });

  it('R403 (R104): if the refresh fails, the console is logged out and shows the original 401', async () => {
    const { fetch, requests } = fakeFetch({
      [LOGIN]: loggedIn('old'),
      [REFRESH]: { status: 401, body: { code: 'INVALID_REFRESH_TOKEN', message: 'x' } },
      [ME]: expired,
    });
    const client = createApiClient(fetch);
    await client.call('POST', '/auth/login', {});

    const call = await client.call('GET', '/me');

    expect(call).toMatchObject({ url: '/api/v1/me', status: 401, body: expired.body });
    expect(client.isLoggedIn()).toBe(false);
    expect(requests.filter((r) => `${r.method} ${r.url}` === ME)).toHaveLength(1); // no replay
  });

  it('R403 (R104): only ONE retry: a replayed request that still gets 401 is returned as is', async () => {
    const { fetch, requests } = fakeFetch({
      [LOGIN]: loggedIn('old'),
      [REFRESH]: refreshed('new'),
      [ME]: expired, // always
    });
    const client = createApiClient(fetch);
    await client.call('POST', '/auth/login', {});

    const call = await client.call('GET', '/me');

    expect(call.status).toBe(401);
    expect(requests.filter((r) => `${r.method} ${r.url}` === REFRESH)).toHaveLength(1);
  });

  it('R403 (R104): another 401 (account deleted) does not trigger a refresh', async () => {
    const { fetch, requests } = fakeFetch({
      [LOGIN]: loggedIn('old'),
      [ME]: { status: 401, body: { code: 'ACCOUNT_NOT_FOUND', message: 'x' } },
    });
    const client = createApiClient(fetch);
    await client.call('POST', '/auth/login', {});

    await client.call('GET', '/me');

    expect(requests.map((r) => `${r.method} ${r.url}`)).toEqual([LOGIN, ME]);
  });

  it('R403 (R104): two requests expiring together share ONE refresh (a second one would reuse a rotated cookie)', async () => {
    const { fetch, requests } = fakeFetch({
      [LOGIN]: loggedIn('old'),
      [REFRESH]: [refreshed('new'), { status: 401, body: { code: 'INVALID_REFRESH_TOKEN' } }],
      [ME]: (request) => (request.headers.authorization === 'Bearer new' ? meOk : expired),
    });
    const client = createApiClient(fetch);
    await client.call('POST', '/auth/login', {});

    const [first, second] = await Promise.all([
      client.call('GET', '/me'),
      client.call('GET', '/me'),
    ]);

    expect([first.status, second.status]).toEqual([200, 200]);
    expect(requests.filter((r) => `${r.method} ${r.url}` === REFRESH)).toHaveLength(1);
  });
});

describe('live stream (SPEC R328)', () => {
  /** A fetch whose answers are given in order; a string answer becomes a stream body. */
  function streamFetch(answers: Array<{ status: number; body: string }>) {
    const requests: Array<{ url: string; headers: Record<string, string> }> = [];
    const fetch = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      requests.push({
        url: String(input),
        headers: (init.headers ?? {}) as Record<string, string>,
      });
      const answer = answers.shift()!;
      return new Response(answer.body, { status: answer.status });
    });
    return { fetch, requests };
  }
  const json = (body: object) => JSON.stringify(body);

  it('R411 (R328): sends the token with fetch and hands over each message', async () => {
    const { fetch, requests } = streamFetch([
      { status: 200, body: json({ data: { user: {}, accessToken: 'tok' } }) },
      {
        status: 200,
        body: 'event: ready\ndata: {}\n\n: ping\n\nevent: user.updated\ndata: {"name":"A"}\n\n',
      },
    ]);
    const client = createApiClient(fetch);
    await client.call('POST', '/auth/login', {});

    const messages: unknown[] = [];
    const result = await client.listen(
      '/events',
      (m) => messages.push(m),
      new AbortController().signal,
    );

    expect(result).toBeNull();
    expect(requests[1]).toEqual({
      url: '/api/v1/events',
      headers: { authorization: 'Bearer tok' },
    });
    expect(messages).toEqual([
      { event: 'ready', data: '{}' },
      { event: 'user.updated', data: '{"name":"A"}' },
    ]);
  });

  it('R411 (R328): an expired access token is refreshed once, then the stream is opened again', async () => {
    const { fetch, requests } = streamFetch([
      { status: 401, body: json({ code: 'INVALID_ACCESS_TOKEN', message: 'expired' }) },
      { status: 200, body: json({ data: { accessToken: 'new' } }) },
      { status: 200, body: 'event: ready\ndata: {}\n\n' },
    ]);
    const client = createApiClient(fetch);

    const messages: unknown[] = [];
    await client.listen('/events', (m) => messages.push(m), new AbortController().signal);

    expect(requests.map((r) => r.url)).toEqual([
      '/api/v1/events',
      '/api/v1/auth/refresh',
      '/api/v1/events',
    ]);
    expect(requests[2]!.headers.authorization).toBe('Bearer new');
    expect(messages).toHaveLength(1);
  });

  it('R411 (R328): a refused opening (403) is returned, to be shown', async () => {
    const { fetch } = streamFetch([
      { status: 403, body: json({ code: 'ACCOUNT_SUSPENDED', message: 'suspended' }) },
    ]);
    const result = await createApiClient(fetch).listen(
      '/events',
      () => {},
      new AbortController().signal,
    );
    expect(result).toMatchObject({ status: 403, body: { code: 'ACCOUNT_SUSPENDED' } });
  });
});
