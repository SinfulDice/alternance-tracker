/**
 * The one door to the API (SPEC R403). The same client as the test console
 * (`apps/web/src/api/client.ts`, R102 to R104), copied so that both apps stay
 * independent. Every call goes through `client.call(...)`, which:
 * - sends the request to `/api/v1/...` (Vite's proxy forwards it to the API, R107);
 * - adds the access token to protected routes, and renews it once when it
 *   has expired (R104);
 * - returns the raw answer (status + JSON), the screens decide what to show (R404).
 */

export type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'DELETE';

/** One request and its raw answer, exactly what the page displays (R102). */
export type ApiCall = {
  method: HttpMethod;
  url: string;
  status: number;
  /** The JSON body, untouched: `{ data, meta }` or `{ code, message, fields?, details? }` (R102). */
  body: unknown;
};

export type ApiClient = {
  call: (method: HttpMethod, path: string, body?: unknown) => Promise<ApiCall>;
  /** R103: at page load, gets a new access token from the refresh cookie, if there is one. */
  restoreSession: () => Promise<ApiCall>;
  isLoggedIn: () => boolean;
  /**
   * R328: opens a live stream (`/events`) and calls `onMessage` for each
   * message, until `signal` is aborted or the server closes it. Resolves with
   * the refused answer if the stream could not be opened, `null` otherwise.
   */
  listen: (
    path: string,
    onMessage: (message: SseMessage) => void,
    signal: AbortSignal,
  ) => Promise<ApiCall | null>;
  /** Runs `listener` each time the user logs in or out. Returns the function that stops it. */
  onSessionChange: (listener: (isLoggedIn: boolean) => void) => () => void;
};

import { parseSse, type SseMessage } from './sse';

const BASE = '/api/v1';

/**
 * `fetchFn` is the browser's `fetch` by default; tests give a fake one.
 * Everything below lives inside this function (a "closure"): the token is a
 * local variable that only these functions can see.
 */
export function createApiClient(fetchFn: typeof fetch = fetch.bind(globalThis)): ApiClient {
  // R103: in memory only. Never localStorage: a malicious script injected in
  // the page could read it there. The refresh token is in an httpOnly cookie,
  // which JavaScript cannot read at all: the browser sends it by itself.
  let accessToken: string | null = null;
  const listeners = new Set<(isLoggedIn: boolean) => void>();

  function setAccessToken(token: string | null): void {
    const changed = (token === null) !== (accessToken === null);
    accessToken = token;
    if (changed) listeners.forEach((listener) => listener(token !== null));
  }

  /** One HTTP request, with no retry. */
  async function send(method: HttpMethod, path: string, body?: unknown): Promise<ApiCall> {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (accessToken && !isPublic(path)) headers.authorization = `Bearer ${accessToken}`;

    const url = `${BASE}${path}`;
    const response = await fetchFn(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const call: ApiCall = { method, url, status: response.status, body: await readJson(response) };
    rememberToken(path, call);
    return call;
  }

  /** Login, sign-up and refresh hand out a token; logout and a failed refresh take it away. */
  function rememberToken(path: string, call: ApiCall): void {
    if (['/auth/login', '/auth/register', '/auth/refresh'].includes(path) && isSuccess(call)) {
      const token = (call.body as { data?: { accessToken?: unknown } }).data?.accessToken;
      if (typeof token === 'string') setAccessToken(token);
    } else if (path === '/auth/logout' || (path === '/auth/refresh' && !isSuccess(call))) {
      setAccessToken(null);
    }
  }

  // R104: while a refresh is running, every caller waits for THE SAME one.
  // Two refreshes in parallel would both send the same cookie; the API rotates
  // it on the first one (R131), so the second would fail and log us out.
  let refreshing: Promise<ApiCall> | null = null;
  function refreshOnce(): Promise<ApiCall> {
    refreshing ??= send('POST', '/auth/refresh').finally(() => {
      refreshing = null;
    });
    return refreshing;
  }

  async function call(method: HttpMethod, path: string, body?: unknown): Promise<ApiCall> {
    const first = await send(method, path, body);
    if (isPublic(path) || errorCodeOf(first) !== 'INVALID_ACCESS_TOKEN') return first;

    // R104: the access token has expired (15 min). Renew it ONCE, then replay.
    const refreshed = await refreshOnce();
    if (!isSuccess(refreshed)) return first; // logged out by rememberToken; show the 401
    return send(method, path, body);
  }

  /** One attempt at opening a stream, with the token if there is one. */
  function openStream(path: string, signal: AbortSignal): Promise<Response> {
    const headers: Record<string, string> = {};
    if (accessToken) headers.authorization = `Bearer ${accessToken}`;
    return fetchFn(`${BASE}${path}`, { headers, signal });
  }

  async function listen(
    path: string,
    onMessage: (message: SseMessage) => void,
    signal: AbortSignal,
  ): Promise<ApiCall | null> {
    const url = `${BASE}${path}`;
    let response = await openStream(path, signal);
    if (response.status === 401) {
      const refused: ApiCall = { method: 'GET', url, status: 401, body: await readJson(response) };
      // R328 + R104: an expired access token is renewed once, then we try again.
      if (errorCodeOf(refused) !== 'INVALID_ACCESS_TOKEN') return refused;
      if (!isSuccess(await refreshOnce())) return refused;
      response = await openStream(path, signal);
    }
    if (!response.ok || !response.body) {
      return { method: 'GET', url, status: response.status, body: await readJson(response) };
    }

    // The body arrives in pieces (bytes): decode them to text, then cut the messages.
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const { messages, rest } = parseSse(buffer + decoder.decode(value, { stream: true }));
        buffer = rest;
        messages.forEach(onMessage);
      }
    } catch (error) {
      if (!signal.aborted) throw error; // leaving the page aborts the fetch: not an error
    }
    return null;
  }

  return {
    call,
    listen,
    restoreSession: refreshOnce,
    isLoggedIn: () => accessToken !== null,
    onSessionChange: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

// --- helpers ---

/** Routes that need no access token (SPEC R140). */
function isPublic(path: string): boolean {
  return path.startsWith('/auth/') || path === '/health';
}

function isSuccess(call: ApiCall): boolean {
  return call.status >= 200 && call.status < 300;
}

/** The `code` of an error body (SPEC R30), e.g. `INVALID_ACCESS_TOKEN`; undefined for a success. */
export function errorCodeOf(call: ApiCall): string | undefined {
  if (isSuccess(call)) return undefined;
  const code = (call.body as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : undefined;
}

/** The body as JSON, `null` when empty, or the raw text if it is not JSON (e.g. a proxy error page). */
async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (text === '') return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
