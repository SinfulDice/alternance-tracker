# Journal

## 2026-11-25

**Fait**

- Rôles et permissions par bits (section 16), puis catalogue aligné sur le PDF Permissions (`bigint`, noms `<DOMAINE>_<ACTION>`, `hasAnyPermission`). Branche `feat/roles`.
- Comparaison du code avec les 5 PDF du cours ; tous les écarts sont comblés sur `feat/course-pdfs` :
  - format du cours : `{ data, meta }` (`requestId`, `timestamp`), erreurs `{ code, message, fields?, details? }`, `fields` en codes, `{ deleted: true }`, en-tête `x-request-id` ;
  - familles de refresh tokens, détection du rejeu (401 `REFRESH_TOKEN_REUSED`, famille fermée, mail d'alerte) ;
  - événements `company.*` et `user.role_changed` ;
  - flux en direct SSE `GET /api/v1/events` (module `realtime`) et section « Événements en direct » dans la console (lue avec `fetch`).
- Docs : explications 4, 6, 7 mises à jour, nouveau document 10 (SSE), README des modules, `CLAUDE.md`.
- 256 tests verts (238 API + 18 console), lint et typecheck propres, vérifié avec `curl` (aussi à travers le proxy de Vite).

**Décisions**

- Rejeu : fermer seulement la famille du jeton rejoué. Deux refresh simultanés ferment aussi la famille (R137, strict).
- SSE : flux par utilisateur, protégé par Bearer ; la console utilise `fetch` car `EventSource` ne sait pas envoyer le jeton.
- R315 modifiée : un changement de rôle publie `user.role_changed` (pas de mail).
- `DomainError` garde un `kind` au lieu du `statusCode` du cours (domaine sans HTTP).
- Découpage noyau / contextes annulé (absent des PDF).

**Problèmes**

- Course entre deux refresh simultanés : le nouveau jeton du gagnant survivait → vérification `exists` après l'insertion.

## 2026-11-27

- (résumé depuis le hub) Migré vers ~/projects (nouveaux CLAUDE.md et STATE.md).
