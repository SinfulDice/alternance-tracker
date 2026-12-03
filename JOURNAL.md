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

## 2026-11-29

- Vérification complète (lint, typecheck, tests, `curl`), puis fusion de `feat/roles` et `feat/course-pdfs` dans `main` (local).
- SPEC section 15 validée en lot v1 réduit : contacts, offres, candidatures. Plus tard : entretiens, relances, documents, statistiques, passages automatiques.
- Branche `feat/core-domain` :
  - permissions par module (R205) : 4 nouveaux bits, rôles 161 / 487 / 511, migration qui convertit les comptes existants ;
  - contacts dans `companies` ; modules `offers` et `applications` (machine à états, historique, annulation) ;
  - ports entre modules branchés dans `app.ts` ; suppressions « en cours d'usage » refusées par les clés étrangères (409 `*_IN_USE`) ;
  - événement `application.status_changed` transmis au flux en direct (R298) ;
  - seed : 3 contacts, 4 offres, 5 candidatures avec historique pour le compte démo (R296).
- Docs : explication 11 (cœur métier), README des modules et README racine, `domain.md`, `architecture.md`, `roadmap.md`.
- 331 tests verts (313 API + 18 console), lint et typecheck propres, routes vérifiées avec `curl`.
- Lu la grille de notation (`~/Downloads/Feuille_de_notation.png`), puis comblé les manques :
  - Swagger / OpenAPI généré depuis les schémas Zod (`/api/v1/docs`, SPEC section 18) ;
  - « core / contextes » nommés dans `architecture.md` et les explications 02 et 07 (sans renommer `shared/`) ;
  - console : sections Contacts, Offres, Candidatures (statut, annulation, historique), lien Swagger (R105, R297 modifiées).
- 340 tests verts (320 API + 20 console), parcours de la console testé avec Playwright.

**Décisions**

- `NoAction` plutôt que `Restrict` sur les clés étrangères « en cours d'usage » : la suppression d'un utilisateur cascade encore.
- Historique trié par une colonne `seq` auto-incrémentée, pas par date.
- `publishedAt` stocké en `date`, renvoyé comme texte `YYYY-MM-DD` (pas de décalage de fuseau).
- Les trailers `Co-Authored-By` déjà présents dans `main` sont laissés (pas de réécriture d'historique).
- Swagger : les schémas des routes documentent seulement (validateur et sérialiseur de Fastify neutralisés), la validation reste dans les cas d'usage (R333).
- Core / contextes : version légère (documentation), pas de renommage de dossiers à 5 jours du rendu.

## 2026-12-03

**Fait**

- Grille de notation retranscrite (`consignes/notation.md`) ; pas d'oral : mentions retirées, README « Points techniques » qui montre chaque critère.
- Lot v2 (`feat/core-domain`) : module `interviews` (bits 9 et 10, rôles 673 / 2023 / 2047), R248 (un entretien passe la candidature à « entretien » par événement), planificateur + R249 (« sans réponse » après 21 jours). Explication 13.
- Front `apps/front` (branche `feat/front`) : direction « Nuit » choisie parmi 3, `DESIGN.md`, SPEC section 19 (R400–R415) ; connexion, kanban, « à venir », fiche (statuts, annulation, historique, entretiens, notes), direct par SSE, lecture seule pour la démo. Vérifié avec Playwright (ordinateur, mobile, direct). Explication 14.
- 409 tests verts (361 API + 28 front + 20 console), lint, typecheck, build.

**Décisions**

- Front dans une nouvelle app ; la console reste intacte. Client d'API copié, pas partagé.
- Thème sombre seul, kanban limité à 100 candidatures, entreprise créée à la volée.
- Rafraîchissement sur tout événement `application.*` / `interview.*`.

**Problèmes**

- Le planificateur ne lançait rien (`onDone?.(…, await job.run())` n'évalue pas ses arguments) : corrigé.

**Fait (suite : test dans Chrome)**

- Front testé à la main dans Chrome : erreurs de connexion et d'inscription en français, création, changement de statut avec commentaire, entretien → passage auto en « entretien », annulation, refus vu en direct dans un 2ᵉ onglet, compte démo en lecture seule. Aucune erreur console.

**Problèmes**

- « à venir » montre aussi les entretiens d'une candidature refusée (conforme à R408, mais peut surprendre un correcteur).
- Compte de test `chrome-test-1203@example.com` + candidature « Acme Robotics » restés dans la base de dev.
