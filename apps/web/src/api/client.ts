/**
 * The one door to the API (SPEC R102 to R104). Every call of the console goes
 * through `client.call(...)`, which:
 * - sends the request to `/api/v1/...` (Vite's proxy forwards it to the API, R107);
 * - adds the access token to protected routes, and renews it once when it
 *   has expired (R104);
 * - returns the raw answer (status + JSON), so the page can show it as is (R102).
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
  /** Runs `listener` each time the console logs in or out. Returns the function that stops it. */
  onSessionChange: (listener: (isLoggedIn: boolean) => void) => () => void;
};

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

  return {
    call,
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
