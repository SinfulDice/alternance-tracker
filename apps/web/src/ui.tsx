import type { ReactNode } from 'react';
import { type ApiCall, errorCodeOf, type HttpMethod } from './api/client';

/** What every section receives: sends a request, shows its answer, and returns it. */
export type Run = (method: HttpMethod, path: string, body?: unknown) => Promise<ApiCall>;

/**
 * The codes of `fields[name]` in an error body (SPEC R32, R106), e.g.
 * "too_small", or several joined by commas. Shown as they are: the console
 * does not translate them (the real front will).
 */
export function fieldError(call: ApiCall | null, name: string): string | undefined {
  const fields = (call?.body as { fields?: Record<string, string[]> } | null)?.fields;
  return fields?.[name]?.join(', ');
}

/** A labelled input, with the API's message for this field under it (R106). */
export function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <label>
      {label}
      {children}
      {error && <small role="alert">{error}</small>}
    </label>
  );
}

/** "COMPANY_NAME_TAKEN : A company named … already exists", next to the form (R106). */
export function ErrorLine({ call }: { call: ApiCall | null }) {
  if (!call) return null;
  const code = errorCodeOf(call);
  if (!code) return null;
  const message = (call.body as { message?: string }).message;
  return (
    <p role="alert">
      <strong>{code}</strong> : {message}
    </p>
  );
}

/** True when the call succeeded (2xx). */
export function ok(call: ApiCall): boolean {
  return call.status >= 200 && call.status < 300;
}

/** The `data` of a success body `{ data, meta }` (SPEC R36). */
export function dataOf<T>(call: ApiCall): T {
  return (call.body as { data: T }).data;
}

/**
 * A JSON body from a form (R105): an empty field is left out of a creation,
 * and is `null` (= erase it) in a modification (`forUpdate`).
 */
export function bodyFrom(
  form: FormData,
  fields: readonly string[],
  forUpdate = false,
): Record<string, string | null> {
  const body: Record<string, string | null> = {};
  for (const field of fields) {
    const value = String(form.get(field) ?? '').trim();
    if (value !== '') body[field] = value;
    else if (forUpdate) body[field] = null;
  }
  return body;
}

/** A `<select>` of the values of a closed list, with "(aucun)" first. */
export function Choices({
  name,
  values,
  defaultValue = '',
  empty = '(aucun)',
}: {
  name: string;
  values: readonly string[];
  defaultValue?: string;
  empty?: string;
}) {
  return (
    <select name={name} defaultValue={defaultValue}>
      <option value="">{empty}</option>
      {values.map((value) => (
        <option key={value} value={value}>
          {value}
        </option>
      ))}
    </select>
  );
}
