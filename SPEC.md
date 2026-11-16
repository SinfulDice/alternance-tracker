# SPEC — Suivi de candidatures d'alternance

Statut : **validé le 2026-11-16** (toute modification passe par ce fichier, puis les tests, puis le code).

Ce fichier liste tout ce qui a été décidé, sous forme de règles numérotées.
Chaque règle marquée `[test]` a au moins un test automatique dont le nom cite son numéro (ex. `R23`).
Les règles marquées `[lint]` sont vérifiées par ESLint, celles marquées `[manuel]` sont vérifiées à la main avant de livrer.

Les points marqués **⚠ CHOIX** sont des décisions que ton brief ne tranchait pas : c'est surtout eux qu'il faut relire.

---

## 1. Périmètre

**v1 (cette session)** : fondations du monorepo, socle partagé, module `companies` en CRUD complet,
dossiers + README des autres modules, docs du domaine, seed, squelette web.

**Plus tard (pas codé maintenant)** : auth et multi-utilisateurs, contacts, offres, candidatures + machine à états

- historique, entretiens, relances planifiées, documents, stats, import via extension Chrome + Ollama,
  récap Discord/email, export .ics, front React (kanban, page « Aujourd'hui »), PWA.

## 2. Stack et outillage

- **R1** `[manuel]` Monorepo pnpm workspaces : `apps/api`, `apps/web` (`packages/` seulement si un besoin apparaît).
- **R2** `[manuel]` API : Node.js LTS, TypeScript en mode `strict`, Fastify. (Contrainte du cours : Node.js + architecture n-tiers orientée métier.)
- **R3** `[manuel]` Base : PostgreSQL, accès via Prisma, migrations versionnées dans le repo.
- **R4** `[manuel]` Validation avec Zod ; les types TypeScript des entrées/sorties sont dérivés des schémas Zod (jamais écrits deux fois).
- **R5** `[manuel]` Scripts à la racine : `dev`, `build`, `test`, `lint`, `db:migrate`, `db:seed`.
- **R6** `[manuel]` `docker compose up -d` démarre PostgreSQL (port 5432) ; l'API peut aussi tourner en mode dev dans Compose.
- **R7** `[manuel]` Les tests utilisent une base séparée (`alternance_test`) : lancer les tests n'efface jamais les données de dev.
- **R8** `[manuel]` **⚠ CHOIX** Langue : code, noms de fichiers, messages d'erreur de l'API et commits en anglais ; documentation (`docs/`, README, CLAUDE.md, SPEC.md) en français.

## 3. Architecture

- **R10** `[manuel]` Le code de l'API est rangé par contexte métier dans `src/modules/<module>/` (identity, companies, offers, applications, interviews, reminders, documents, insights), plus `src/shared/` (http, db, events, config) et `src/jobs/`.
- **R11** `[manuel]` Chaque module est découpé en couches : `routes` → `controller` → `service` → `repository`, plus `schemas` et `test`.
- **R12** `[lint]` Seul un fichier `*.repository.ts` a le droit d'importer le client Prisma. Exceptions : `shared/db/`, `server.ts` (fermeture propre), les tests et le seed.
- **R13** `[lint]` Un module n'importe jamais le repository d'un autre module (il passe par son service).
- **R14** `[manuel]` Un controller ne contient aucune règle métier : il lit la requête, appelle le service, renvoie la réponse.
- **R16** `[manuel]` Chaque module a un **presenter** (`*.presenter.ts`) qui transforme les données renvoyées par le service en réponse HTTP. C'est le controller qui l'appelle ; le service ne connaît pas le format des réponses. _(Ajoutée le 2026-11-16.)_
- **R15** `[test]` Toutes les routes sont sous le préfixe `/api/v1`.

## 4. Configuration

- **R20** `[test]` Les variables d'environnement sont validées au démarrage avec Zod. S'il en manque une ou qu'une valeur est invalide, l'API refuse de démarrer et le message nomme la variable en cause.
- **R21** `[manuel]` Un fichier `.env.example` liste toutes les variables ; `.env` n'est jamais commité.

## 5. Erreurs

- **R30** `[test]` Toute erreur renvoyée par l'API a la forme `{ "error": { "code", "message", "details"? } }`.
- **R31** `[test]` Correspondance des erreurs métier :

  | Classe             | HTTP | `code`             |
  | ------------------ | ---- | ------------------ |
  | `ValidationError`  | 400  | `VALIDATION_ERROR` |
  | `NotFoundError`    | 404  | `NOT_FOUND`        |
  | `ConflictError`    | 409  | `CONFLICT`         |
  | toute autre erreur | 500  | `INTERNAL_ERROR`   |

- **R32** `[test]` Pour une erreur de validation, `details` liste chaque champ en cause : `[{ "path": "name", "message": "..." }]`.
- **R33** `[test]` Une erreur 500 ne montre jamais le détail technique au client (pas de stack, pas de message SQL) ; le détail est seulement dans les logs.
- **R34** `[test]` Une route inconnue renvoie 404 avec le même format (`code: NOT_FOUND`).
- **R35** `[test]` Une erreur levée par Fastify avant notre code (JSON mal formé, corps trop gros…) garde son statut 4xx et utilise le même format : `VALIDATION_ERROR` pour un 400, `REQUEST_ERROR` pour les autres 4xx. _(Ajoutée pendant le développement, le 2026-11-16.)_

## 6. Pagination

- **R40** `[test]` Les listes acceptent `?page=&limit=` et renvoient `{ "data": [...], "meta": { "page", "limit", "total" } }`.
- **R41** `[test]` **⚠ CHOIX** Valeurs par défaut : `page=1`, `limit=20`. Maximum : `limit=100`.
- **R42** `[test]` **⚠ CHOIX** `page` ou `limit` invalide (0, négatif, pas un entier, `limit` > 100) → 400 `VALIDATION_ERROR` (on ne corrige pas en silence).
- **R43** `[test]` Demander une page après la dernière renvoie 200 avec `data: []` et le vrai `total`.

## 7. Santé

- **R50** `[test]` `GET /api/v1/health` renvoie 200 `{ "status": "ok", "db": "up" }` quand la base répond.
- **R51** `[test]` Si la base ne répond pas : 503 avec le format d'erreur standard (`code: SERVICE_UNAVAILABLE`).
- **R52** `[manuel]` Les requêtes sont loggées avec pino (le logger intégré à Fastify).

## 8. Module `companies` (module de référence)

### Données

- **R60** `[test]` Une entreprise a : `id` (uuid généré par le serveur), `name`, `sector`, `city`, `website`, `size`, `notes`, `createdAt`, `updatedAt`.
- **R61** `[test]` `name` est obligatoire : 1 à 200 caractères après suppression des espaces au début et à la fin.
- **R62** `[test]` `sector`, `city`, `website`, `size`, `notes` sont facultatifs ; absents, ils valent `null` dans la réponse.
- **R63** `[test]` `website`, s'il est fourni, doit être une URL en `http://` ou `https://`.
- **R64** `[test]` **⚠ CHOIX** `size` vaut `TPE` (moins de 10 salariés), `PME` (10–249), `ETI` (250–4999) ou `GE` (5000 et plus). Toute autre valeur → 400.
- **R65** `[test]` Longueurs maximales : `sector` 100, `city` 100, `website` 500, `notes` 5000.
- **R66** `[test]` **⚠ CHOIX** Deux entreprises ne peuvent pas avoir le même nom, sans tenir compte des majuscules (`Acme` = `acme`) → 409 `CONFLICT`. Vaut à la création et à la modification.
- **R67** `[test]` Un champ inconnu dans le corps de la requête → 400 (pas ignoré en silence). `id`, `createdAt`, `updatedAt` ne peuvent pas être envoyés par le client.

### Routes (toutes sous `/api/v1`)

- **R70** `[test]` `POST /companies` crée l'entreprise et renvoie 201 avec l'entreprise complète.
- **R71** `[test]` `GET /companies/:id` renvoie 200 avec l'entreprise, ou 404 si elle n'existe pas.
- **R72** `[test]` Un `:id` qui n'est pas un uuid → 400 `VALIDATION_ERROR` (sur toutes les routes avec `:id`).
- **R73** `[test]` `PATCH /companies/:id` modifie seulement les champs envoyés et renvoie 200 avec l'entreprise à jour ; `updatedAt` change. 404 si elle n'existe pas.
- **R74** `[test]` `PATCH` avec un corps vide (`{}`) → 400.
- **R75** `[test]` `PATCH` peut remettre un champ facultatif à vide en envoyant `null`.
- **R76** `[test]` **⚠ CHOIX** `DELETE /companies/:id` supprime définitivement et renvoie 204 sans corps ; 404 si elle n'existe pas. (Quand les candidatures existeront, il faudra décider quoi faire d'une entreprise qui en a : à trancher à ce moment-là.)
- **R77** `[test]` `GET /companies` renvoie la liste paginée (R40–R43).
- **R78** `[test]` **⚠ CHOIX** La liste est triée par `name` de A à Z (puis par `id` pour un ordre stable).
- **R79** `[test]` `?city=` filtre sur la ville exacte, sans tenir compte des majuscules (`bordeaux` trouve `Bordeaux`).
- **R80** `[test]` `?q=` cherche un morceau de texte dans le nom, sans tenir compte des majuscules. Les caractères `%` et `_` sont cherchés tels quels (pas de joker SQL) ; même chose pour `?city=` et pour l'unicité du nom (R66).
- **R81** `[test]` `city` et `q` se combinent (les deux conditions doivent être vraies) et `meta.total` compte les résultats filtrés.

### Réponses

- **R82** `[test]` Une entreprise renvoyée par l'API (seule ou dans une liste) contient **exactement** les champs de R60, choisis un par un par le presenter : une colonne ajoutée plus tard en base (ex. `userId`) n'apparaît jamais dans l'API sans décision. Les dates sont du texte ISO 8601 en UTC (`2026-11-16T14:26:46.644Z`). _(Ajoutée le 2026-11-16.)_

## 9. Autres modules, docs, seed

- **R90** `[manuel]` Les modules `identity`, `offers`, `applications`, `interviews`, `reminders`, `documents`, `insights` contiennent seulement un `README.md` (responsabilité, entités, futures routes). Aucun code.
- **R91** `[manuel]` `docs/domain.md` décrit les entités, leurs relations et la future machine à états des candidatures ; `docs/roadmap.md` liste les étapes futures.
- **R92** `[manuel]` `pnpm db:seed` insère quelques entreprises bordelaises fictives ; le relancer ne crée pas de doublons.
- **R93** `[manuel]` `CLAUDE.md` à la racine suffit pour reprendre le projet sans cette conversation, et contient la section « Règles front » recopiée telle quelle.

## 10. Web (squelette)

- **R100** `[manuel]` `apps/web` est un squelette Vite + React + TypeScript qui démarre et se compile. Aucun design, aucun composant stylé.
- **R101** `[manuel]` Favicon propre au projet (jamais le logo Vite) : un SVG représentant des colonnes de kanban (trois barres verticales de hauteurs différentes), avec `<link rel="icon" type="image/svg+xml" href="/favicon.svg">`.

## 11. Décisions reportées (à trancher plus tard, notées ici pour ne pas les oublier)

- Multi-utilisateurs : en v1, les entreprises n'ont pas de propriétaire. Quand `identity` arrivera, chaque donnée portera un `userId` et l'unicité du nom (R66) deviendra « par utilisateur ».
- Suppression d'une entreprise liée à des candidatures (voir R76).
