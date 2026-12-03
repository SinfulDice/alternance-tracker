import { describe, expect, it } from 'vitest';
import type { ApiCall } from './client';
import { toFrench } from './errors';

const failed = (status: number, body: unknown): ApiCall => ({
  method: 'POST',
  url: '/api/v1/x',
  status,
  body,
});

describe('errors in French', () => {
  it('R404: a known code becomes a French sentence', () => {
    const error = toFrench(failed(401, { code: 'INVALID_CREDENTIALS', message: 'Invalid' }));
    expect(error).toEqual({ message: 'E-mail ou mot de passe incorrect.', fields: {} });
  });

  it('R404: each field code becomes a message under its field', () => {
    const error = toFrench(
      failed(400, {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request data',
        fields: { password: ['too_small'], email: ['invalid_format'] },
      }),
    );
    expect(error.message).toBe('Certains champs sont à corriger.');
    expect(error.fields).toEqual({ password: 'Trop court.', email: 'Format invalide.' });
  });

  it('R404: an unknown code still says which one; no body gives the HTTP status', () => {
    expect(toFrench(failed(418, { code: 'TEAPOT', message: '' })).message).toBe(
      'Erreur inattendue (TEAPOT).',
    );
    expect(toFrench(failed(502, null)).message).toBe('Erreur inattendue (HTTP 502).');
  });
});
