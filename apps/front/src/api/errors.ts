import type { ApiCall } from './client';

/**
 * API errors in French (SPEC R404). The API sends stable codes in English
 * (`{ code, message, fields? }`, R30, R32): the front translates them here,
 * in one place, so every screen says the same thing.
 */

const MESSAGES: Record<string, string> = {
  INVALID_CREDENTIALS: 'E-mail ou mot de passe incorrect.',
  EMAIL_ALREADY_USED: 'Un compte existe déjà avec cet e-mail.',
  ACCOUNT_SUSPENDED: 'Ce compte est suspendu.',
  PERMISSION_DENIED: 'Ce compte ne peut pas faire cette action (lecture seule).',
  INVALID_ACCESS_TOKEN: 'Session expirée : reconnecte-toi.',
  INVALID_REFRESH_TOKEN: 'Session expirée : reconnecte-toi.',
  REFRESH_TOKEN_REUSED: 'Session fermée par sécurité : reconnecte-toi.',
  COMPANY_NAME_TAKEN: 'Une entreprise porte déjà ce nom.',
  OFFER_ALREADY_APPLIED: 'Tu as déjà candidaté à cette offre.',
  INVALID_STATUS_TRANSITION: 'Ce changement de statut n’est pas permis.',
  NOTHING_TO_UNDO: 'Rien à annuler.',
  APPLICATION_NOT_FOUND: 'Cette candidature n’existe plus.',
  INTERVIEW_NOT_FOUND: 'Cet entretien n’existe plus.',
  COMPANY_NOT_FOUND: 'Cette entreprise n’existe plus.',
  VALIDATION_ERROR: 'Certains champs sont à corriger.',
  DATABASE_UNAVAILABLE: 'Le serveur est indisponible, réessaie dans un instant.',
};

const FIELD_MESSAGES: Record<string, string> = {
  too_small: 'Trop court.',
  too_big: 'Trop long.',
  invalid_format: 'Format invalide.',
  invalid_type: 'Valeur manquante ou invalide.',
  invalid_value: 'Valeur non permise.',
  unknown_field: 'Champ inconnu.',
};

export type FrenchError = { message: string; fields: Record<string, string> };

/** The message of a failed call, and one message per field in error. */
export function toFrench(call: ApiCall): FrenchError {
  const body = (call.body ?? {}) as { code?: unknown; fields?: Record<string, string[]> };
  const code = typeof body.code === 'string' ? body.code : undefined;
  const message =
    (code && MESSAGES[code]) ??
    (code ? `Erreur inattendue (${code}).` : `Erreur inattendue (HTTP ${call.status}).`);

  const fields: Record<string, string> = {};
  for (const [name, codes] of Object.entries(body.fields ?? {})) {
    const first = codes[0];
    if (first) fields[name] = FIELD_MESSAGES[first] ?? 'Valeur invalide.';
  }
  return { message, fields };
}
