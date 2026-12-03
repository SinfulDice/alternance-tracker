import type { ApplicationStatus } from '../domain/statuses';
import type { Me } from '../domain/session';
import { createApiClient, type ApiCall, type HttpMethod } from './client';
import { toFrench, type FrenchError } from './errors';

/**
 * Typed calls to the API, built on the one client (SPEC R403). Each function
 * returns the `data` of a success, or throws an `ApiError` that the screens
 * show in French (R404).
 */

export const client = createApiClient();

export class ApiError extends Error {
  readonly french: FrenchError;
  constructor(readonly call: ApiCall) {
    const french = toFrench(call);
    super(french.message);
    this.french = french;
  }
}

async function request<T>(method: HttpMethod, path: string, body?: unknown): Promise<T> {
  const call = await client.call(method, path, body);
  if (call.status < 200 || call.status >= 300) throw new ApiError(call);
  return (call.body as { data: T } | null)?.data as T;
}

// --- shapes of the API's answers (only the fields the front uses) ---

export type Application = {
  id: string;
  companyId: string;
  offerId: string | null;
  status: ApplicationStatus;
  notes: string | null;
  updatedAt: string;
};
export type Company = { id: string; name: string };
export type Offer = { id: string; companyId: string; title: string };
export type StatusChange = {
  id: string;
  fromStatus: ApplicationStatus | null;
  toStatus: ApplicationStatus;
  comment: string | null;
  source: 'manual' | 'automatic';
  at: string;
};
export type InterviewType = 'phone' | 'video' | 'on_site';
export type Interview = {
  id: string;
  applicationId: string;
  scheduledAt: string;
  type: InterviewType;
  interviewer: string | null;
  location: string | null;
  preparation: string | null;
  report: string | null;
};

const ALL = 'limit=100'; // the most the API gives in one page (R40): enough for v1 (R406)

export const api = {
  login: (email: string, password: string) =>
    request<{ user: Me }>('POST', '/auth/login', { email, password }),
  register: (name: string, email: string, password: string) =>
    request<{ user: Me }>('POST', '/auth/register', { name, email, password }),
  logout: () => client.call('POST', '/auth/logout'),
  me: () => request<Me>('GET', '/me'),

  applications: () => request<Application[]>('GET', `/applications?${ALL}`),
  companies: () => request<Company[]>('GET', `/companies?${ALL}`),
  offers: () => request<Offer[]>('GET', `/offers?${ALL}`),
  upcoming: () => request<Interview[]>('GET', '/interviews?upcoming=true&limit=3'),

  application: (id: string) => request<Application>('GET', `/applications/${id}`),
  history: (id: string) => request<StatusChange[]>('GET', `/applications/${id}/history`),
  interviews: (id: string) => request<Interview[]>('GET', `/applications/${id}/interviews`),

  createCompany: (name: string) => request<Company>('POST', '/companies', { name }),
  createApplication: (companyId: string, notes: string | null) =>
    request<Application>('POST', '/applications', { companyId, ...(notes ? { notes } : {}) }),
  changeStatus: (id: string, status: ApplicationStatus, comment: string | null) =>
    request<Application>('POST', `/applications/${id}/status`, {
      status,
      ...(comment ? { comment } : {}),
    }),
  undo: (id: string) => request<Application>('POST', `/applications/${id}/status/undo`),
  updateNotes: (id: string, notes: string | null) =>
    request<Application>('PATCH', `/applications/${id}`, { notes }),
  createInterview: (
    id: string,
    fields: {
      scheduledAt: string;
      type: InterviewType;
      interviewer?: string;
      location?: string;
    },
  ) => request<Interview>('POST', `/applications/${id}/interviews`, fields),
};
