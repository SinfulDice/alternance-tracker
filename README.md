# Suivi de candidatures d'alternance

Une API et son front pour suivre une recherche d'alternance : entreprises, offres, candidatures,
entretiens, relances, documents et statistiques.

Projet de cours de backend (B3), destiné à devenir un outil personnel.
**État** : authentification (JWT), rôles et permissions, entreprises et contacts, offres, candidatures
avec machine à états, historique et annulation, entretiens, changements de statut automatiques (par
événement et par tâche planifiée), mails (Mailpit), flux en direct (SSE), documentation Swagger, front (kanban des candidatures).
Pas encore : relances, documents, statistiques (`docs/roadmap.md`).

## Démarrer

Il faut Node.js 24, pnpm et Docker.

```bash
pnpm install
cp apps/api/.env.example apps/api/.env
docker compose up -d
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Puis :

```bash
curl http://localhost:3000/api/v1/health
# compte de démonstration (lecture seule) créé par le seed
TOKEN=$(curl -s -X POST http://localhost:3000/api/v1/auth/login -H 'content-type: application/json' \
  -d '{"email":"demo@example.com","password":"demo-password"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).data.accessToken')
curl -H "authorization: Bearer $TOKEN" http://localhost:3000/api/v1/applications
```

Le compte de démonstration est en **lecture seule**. Pour écrire : créer un compte avec
`POST /api/v1/auth/register` (rôle `user`), ou renseigner `ADMIN_EMAIL` et `ADMIN_PASSWORD` dans
`apps/api/.env` avant `pnpm db:seed` pour obtenir un administrateur.

Front : `pnpm dev:front`, puis http://localhost:5174 (compte de démo en un clic).
Documentation des routes (Swagger) : http://localhost:3000/api/v1/docs.
Console de test de l'API : `pnpm dev:web`, puis http://localhost:5173. Mails : http://localhost:8025.

## Vérifier

```bash
pnpm test       # tests de l'API (vraie base de test), du front et de la console
pnpm lint
pnpm typecheck
```

## Points techniques

Chemins relatifs à `apps/api/src/`.

- **Clean architecture, core et contextes.** Un dossier par contexte métier (`modules/identity`,
  `companies`, `offers`, `applications`, `interviews`, `notifications`, `realtime`), chacun en 4 couches :
  `domain/` ← `application/` ← `infrastructure/`, `interface/`. Le **core** est `shared/` (erreurs
  métier, permissions, catalogue des événements, ports `Clock` / `IdGenerator`). Les cas d'usage ne
  dépendent que de **ports** (interfaces), implémentés par des **adaptateurs** (Prisma, argon2,
  nodemailer). Un contexte n'importe jamais un autre contexte : il passe par un événement ou un port
  branché dans `app.ts`. Ces règles sont vérifiées par ESLint. Détails : `docs/architecture.md`.
- **Authentification.** Mots de passe hachés en argon2id, access token JWT court, refresh token dans
  un cookie `httpOnly` avec **rotation** et **détection de rejeu** (un refresh réutilisé ferme toute
  la session et envoie un mail d'alerte). Routes `/auth/register`, `/auth/login`, `/auth/refresh`,
  `/auth/logout`, `/me`. Code : `modules/identity/`.
- **Rôles en bitmask.** Chaque permission est un bit (`1n << n`) dans `shared/domain/permissions.ts`.
  Opérateurs : `&` pour tester, `|` pour accorder, `& ~` pour retirer. Les rôles sont des
  combinaisons (`modules/identity/domain/role.ts` : `suspended` 0, `demo` lecture seule, `user`,
  `admin` tout). Une seule vérification, `requirePermission()`, appelée dans les cas d'usage.
- **Erreurs.** Format unique `{ code, message, fields?, details? }` (le statut HTTP est dans la
  réponse, pas dans le corps), réponses réussies `{ data, meta }`. Validation par Zod, avec les champs en erreur dans `fields`. Les erreurs métier
  portent un `kind` (pas de code HTTP dans le domaine), traduit en statut HTTP par
  `shared/interface/http/error-handler.ts`.
- **Événements.** Les cas d'usage publient des événements sur un bus défini dans le core (catalogue
  typé : `shared/application/events.ts`). L'émetteur ne sait pas qui écoute :
  - `interviews` publie `interview.scheduled` → `applications` passe la candidature à `interview`
    (`modules/applications/interface/events/`) ;
  - `identity` publie `user.registered`, `user.logged_in`… → `notifications` envoie un mail ;
  - presque tout est aussi transmis au navigateur en direct par `realtime` (SSE).
- **Tâches planifiées.** Un petit planificateur (`shared/infrastructure/scheduler/`) lance au démarrage
  puis toutes les heures les tâches déclarées par les modules : une candidature sans nouvelles depuis
  21 jours passe à « sans réponse ». Réglages : `JOBS_ENABLED`, `JOBS_INTERVAL_MINUTES`.
- **Produit.** Machine à états des candidatures avec historique et annulation, entretiens
  (préparation, compte rendu, à venir), statuts mis à jour automatiquement, seed de démonstration,
  mails (Mailpit en local), flux en direct, documentation Swagger générée depuis les schémas Zod,
  front en React (kanban, fiche, mises à jour en direct), console web pour essayer l'API. 409 tests
  (361 sur une vraie base PostgreSQL).

## Se repérer

| Fichier                 | Contenu                                                   |
| ----------------------- | --------------------------------------------------------- |
| `SPEC.md`               | Les règles du produit, numérotées, chacune avec ses tests |
| `docs/architecture.md`  | Architecture, règles de couches, conventions              |
| `docs/domain.md`        | Entités, relations, machine à états des candidatures      |
| `docs/roadmap.md`       | Ce qui est fait et ce qui vient                           |
| `docs/explications/`    | Le code expliqué partie par partie                        |
| `apps/api/src/modules/` | Un dossier par module métier (README dans chacun)         |

## Stack

Node.js, TypeScript, Fastify, PostgreSQL, Prisma, Zod, Vitest, pnpm workspaces. Front : Vite + React (`apps/front`), console de test (`apps/web`).
