# Suivi de candidatures d'alternance

Mémoire du projet. À lire en entier avant de toucher au code. À **mettre à jour** à la fin de chaque
session (surtout la section « État actuel »).

## Le produit

Une API (puis un front) pour suivre une recherche d'alternance de A à Z : entreprises ciblées, contacts,
offres, candidatures et leur statut, entretiens, relances, documents (CV, lettres) et statistiques.

Le projet a deux vies : d'abord un **projet de cours de backend** (B3), construit étape par étape au rythme
du prof, puis un **outil personnel** utilisé au quotidien. L'auteur apprend : il doit comprendre le code
et pouvoir le défendre à l'oral.

**Contraintes du cours** : Node.js imposé, architecture **orientée métier**, en **clean architecture**
(consigne du 2026-11-25 : niveau complet, entités riches, sur toute l'API, avec des fonctions). Rien d'autre.

## Comment travailler ici

1. **`SPEC.md` fait foi.** Chaque comportement est une règle numérotée (`R66`…). Ne jamais changer un
   comportement validé de sa propre initiative : proposer, attendre l'accord, puis modifier dans l'ordre
   `SPEC.md` → tests → code.
2. **Une règle = au moins un test**, dont le nom commence par le numéro de la règle (`it('R66: ...')`).
3. **Ne pas coder au-delà de l'étape du cours en cours.** Les évolutions prévues sont dans
   `docs/roadmap.md` ; l'architecture doit les permettre, pas les anticiper.
4. **Expliquer le code** après l'avoir écrit : rôle de chaque fichier et fonction, comment ça se relie,
   pourquoi ce choix. Simplement, avec les références `fichier:ligne`.
5. **Poser les questions avant** une nouvelle fonctionnalité ou un choix structurant.
6. Langue : **code, messages d'erreur de l'API et commits en anglais** ; **documentation en français** (R8).
7. Avant de rendre la main : `pnpm lint`, `pnpm test`, et tester les routes pour de vrai (`curl`).
8. **Garder `docs/explications/` à jour** (demandé par l'auteur le 2026-11-18) : un document `.md` par
   grosse partie de l'app (base, architecture, erreurs, tests, JWT…), en français simple, avec les
   références `fichier:ligne`. À chaque changement de code, mettre à jour les documents concernés (y compris
   les numéros de ligne cités) ; créer un nouveau document quand une nouvelle grosse partie apparaît (un
   module, le bus d'événements, les tâches planifiées…) et l'ajouter au sommaire `docs/explications/README.md`.

### Préférences de l'auteur

Ces règles viennent de ses consignes personnelles, qui ne sont **pas** chargées dans une session cloud :
elles sont recopiées ici pour qu'elles s'appliquent partout.

- Il apprend : expliquer **simplement**, avec de petits exemples, chaque nouvel outil, concept ou syntaxe
  la première fois qu'il apparaît. Vérifier qu'il a suivi, l'inviter à poser des questions, et proposer un
  court récapitulatif du code en fin de session.
- **Avis honnête** : quand il demande ce que tu penses de son travail, dire la vérité (ce qui est bien, ce
  qui ne va pas, comment l'améliorer), sans adoucir ni être blessant. Le prévenir s'il va faire une erreur,
  même sans qu'il le demande.
- **Demander avant les gros changements** (supprimer des fichiers, réorganiser) en expliquant le plan.
- Ne jamais lire ni afficher de fichier `.env` ou de secret.
- Ne pas changer de langage ou de framework sans lui demander.

## Stack

| Besoin       | Outil                              | Remarque                                                                              |
| ------------ | ---------------------------------- | ------------------------------------------------------------------------------------- |
| Monorepo     | pnpm workspaces                    | `apps/api`, `apps/web` (`packages/` si besoin)                                        |
| Runtime      | Node.js 24 (LTS)                   | Modules ES (`"type": "module"`)                                                       |
| Langage      | TypeScript 6, mode `strict`        | **Ne pas passer à TS 7** : typescript-eslint ne le supporte pas encore                |
| Serveur HTTP | Fastify 5                          | Logs avec pino (intégré)                                                              |
| Base         | PostgreSQL 17 (Docker)             |                                                                                       |
| ORM          | Prisma 7 + `@prisma/adapter-pg`    | Versions **fixées à 7.10.1** : le tag `latest` de `prisma` pointe sur une RC de la v8 |
| Validation   | Zod 4                              | Les types TS sont dérivés des schémas (`z.infer`)                                     |
| Tests        | Vitest + `app.inject()` de Fastify | Vraie base de test, pas de mocks                                                      |
| Qualité      | ESLint 10 + Prettier               | Une seule config à la racine                                                          |
| Front        | Vite + React 19 + TypeScript       | Squelette seulement                                                                   |

## Commandes

Tout se lance depuis la racine.

```bash
# Première installation
pnpm install                              # installe tout et génère le client Prisma
cp apps/api/.env.example apps/api/.env    # variables d'environnement
docker compose up -d                      # PostgreSQL (crée aussi la base de test) + Mailpit
pnpm db:migrate                           # applique les migrations
pnpm db:seed                              # demo@example.com / demo-password (lecture seule) + 8 entreprises fictives,
                                          # + un admin si ADMIN_EMAIL et ADMIN_PASSWORD sont dans apps/api/.env

# Au quotidien
pnpm dev            # API sur http://localhost:3000 (redémarre à chaque sauvegarde)
pnpm dev:web        # console de test de l'API sur http://localhost:5173 (lancer `pnpm dev` avant)
                    # mails envoyés par l'API (Mailpit) : http://localhost:8025
pnpm test           # tous les tests
pnpm lint           # ESLint + vérification du format Prettier
pnpm format         # reformate tout avec Prettier
pnpm typecheck      # vérifie les types sans compiler
pnpm build          # compile l'API dans apps/api/dist et le front dans apps/web/dist

# Ciblé
pnpm --filter api test:watch                       # tests relancés à chaque sauvegarde
pnpm --filter api exec vitest run -t "R66"         # seulement les tests d'une règle
pnpm --filter api exec prisma studio               # voir la base dans le navigateur
docker compose --profile api up -d                 # variante : l'API aussi dans Docker
```

Après une modification de `apps/api/prisma/schema.prisma` : `pnpm db:migrate` (crée la migration,
l'applique, régénère le client).

## Sessions cloud (claude.ai/code)

Le projet peut être ouvert dans une session Claude Code **dans le cloud** (navigateur, appli mobile,
`claude --cloud`). La machine cloud clone le dépôt GitHub : **pousser ses commits avant** de lancer une
session, sinon elle ne les voit pas.

Préparation automatique : `.claude/settings.json` (commité) déclare un hook `SessionStart` qui lance
`scripts/cloud/session-start.sh` à chaque démarrage de session. Ce script :

- ne fait **rien** sur une machine locale (il sort tout de suite si `CLAUDE_CODE_REMOTE` ne vaut pas `true`) ;
- installe Node.js 24 (l'image cloud n'a que Node 20 à 22) et pnpm à la version de `package.json` ;
- démarre le **PostgreSQL 16 préinstallé** dans l'image cloud (pas Docker : plus rapide), crée l'utilisateur
  `alternance` et les bases `alternance` et `alternance_test` ;
- copie `apps/api/.env.example` vers `apps/api/.env`, lance `pnpm install` (sauté si rien n'a changé),
  les migrations et le seed ;
- écrit son journal dans `/tmp/cloud-session-start.log` et affiche une seule ligne de résumé.

Si le résumé dit `Cloud setup FAILED`, lire le journal, corriger, puis relancer
`bash scripts/cloud/session-start.sh`. Le script peut être relancé sans risque.

Différence avec le local : PostgreSQL 16 dans le cloud, 17 en local (Docker). Sans effet pour l'instant.
Les skills Impeccable et Playwright CLI (`.claude/skills/`) ne sont pas dans git, donc **absents du cloud** :
faire le travail de design du front en local, ou les commiter le moment venu.

## Architecture

**Clean architecture** (SPEC section 3 et 14, explication : `docs/explications/02-clean-architecture.md`).
Le code est rangé **par contexte métier** (un dossier par module), et chaque module comme `shared/` a les
mêmes **4 couches**. Les imports vont toujours **vers le domaine** :

```
        interface/ (Fastify, écouteurs)      infrastructure/ (Prisma, argon2, SMTP…)
                         │                          │
                         └──────────┬───────────────┘
                                    ▼
             application/   ports (types), schémas d'entrée, use-cases/
                                    │
                                    ▼
             domain/        entités immuables, objets valeur (Zod brandés), erreurs métier
```

Une requête : `routes → controller → cas d'usage → port → adaptateur Prisma → PostgreSQL`, puis
`presenter → sendData`. Le cas d'usage ne connaît que le port (un type) ; c'est la composition
(`<module>.module.ts`, puis `app.ts`) qui lui donne le vrai adaptateur.

| Couche            | Contient                                                                    | Importe                       |
| ----------------- | --------------------------------------------------------------------------- | ----------------------------- |
| `domain/`         | entités `Readonly`, objets valeur, fonctions pures, `*.errors.ts`           | `domain/` (+ Zod)             |
| `application/`    | ports, `*.deps.ts`, `*.schemas.ts`, `use-cases/` (factories `makeX(deps)`)  | `domain/`, `application/`     |
| `infrastructure/` | adaptateurs (`prisma-*.repository.ts`, argon2, crypto, SMTP, bus, config)   | + Prisma, argon2, nodemailer… |
| `interface/`      | `http/` (routes, controller, presenter, hooks, response-schemas), `events/` | + Fastify                     |
| `*.module.ts`     | composition du module                                                       | tout son module, `shared/`    |

```
apps/api/
├── prisma/                    # schema.prisma, migrations/, seed.ts (passe par le domaine et les adaptateurs)
├── test/
│   ├── helpers.ts             # base de test, registerUser, recordingMailer
│   └── fakes/                 # faux ports en mémoire pour les tests unitaires (R188)
└── src/
    ├── modules/
    │   ├── health/            # ✅ GET /health (le plus petit exemple des couches)
    │   ├── companies/         # ✅ CRUD complet : le module de référence
    │   ├── identity/          # ✅ comptes, sessions, JWT (access + refresh), /me, rôles, /admin/users
    │   ├── notifications/     # ✅ mails en réaction aux événements (pas de route), port Mailer
    │   ├── realtime/          # ✅ GET /events : flux SSE des événements de l'utilisateur (pas de table)
    │   ├── offers/ applications/ interviews/ reminders/ documents/ insights/   # README seulement
    ├── shared/
    │   ├── domain/            # errors.ts : DomainError + kind (validation, unauthorized, forbidden, not_found,
    │   │                      #   conflict, unavailable) ; permissions.ts : catalogue unique (bigint), Actor, requirePermission
    │   ├── application/       # parseInput, pagination, ports Clock, IdGenerator, EventPublisher/Subscriber
    │   ├── infrastructure/    # config/env.ts, db/ (prisma, errors, like, toSkipTake), events/bus.ts, horloge, uuid
    │   └── interface/http/    # error-handler (kind → statut), responses (sendData/sendPage), auth (JWT, currentActor)
    ├── jobs/                  # tâches planifiées (vide)
    ├── generated/             # client Prisma généré (pas dans git)
    ├── app.ts                 # racine de composition : construit l'app, assemble les modules
    └── server.ts              # démarre le serveur
```

### Règles d'architecture (la plupart vérifiées par ESLint, `eslint.config.mjs`, testées dans `shared/lint-rules.test.ts`)

- **Règle des dépendances** (R12) : `domain` n'importe que `domain` ; `application` n'importe ni
  `infrastructure` ni `interface` ; `infrastructure` et `interface` ne s'importent pas. Seuls
  `*.module.ts`, `app.ts` et `server.ts` assemblent.
- **Outils** (R17) : Prisma, argon2, nodemailer, `node:events` et la config **seulement dans
  `infrastructure/`** (et dans la composition pour la config) ; Fastify et `@fastify/*` seulement dans
  `interface/`. Zod est permis dans `domain/`, `application/` et `interface/`.
- **Modules isolés** (R13) : un module n'importe **aucun fichier d'un autre module** ; `shared/` n'importe
  aucun module. Un besoin entre modules = un port dans le module qui en a besoin, branché dans `app.ts`.
- **Factories, pas de classes** (R18) : un cas d'usage est `makeX(deps)` qui renvoie la fonction. Les
  ports sont des **types** ; un adaptateur est vérifié avec `satisfies Port` (R19). Seules les erreurs
  sont des classes (pour `instanceof`).
- **Domaine riche** (R180-R184) : entités `Readonly`, une fonction du domaine renvoie une **nouvelle**
  entité. Les objets valeur sont des schémas Zod `.brand<'X'>()` réutilisés par les schémas d'entrée ;
  une chaîne brute ne compile pas à leur place. L'id et les dates viennent des ports `IdGenerator` et
  `Clock` (jamais `new Date()` ni `randomUUID()` dans le domaine ou un cas d'usage).
- **Le controller passe toujours par le presenter** (R16, R82) : jamais une entité envoyée telle quelle.
- **Un controller ne contient aucune règle métier ni validation** (R14). Un cas d'usage ne connaît ni
  `request` ni `reply`.
- **Les succès sont envoyés par les controllers** (R37) avec `sendData` / `sendPage` : `{ "data", "meta" }`
  (R36, format du cours), `meta` a toujours `requestId` et `timestamp` ; pas de statut dans le corps.
  Suppression → `{ deleted: true }` ; rien à renvoyer (logout) → `sendData(reply, null)` ; jamais 204 (R29).
- **Identifiant de requête** (R28) : `req_` + 8 hex (`genReqId`), dans `meta.requestId`, l'en-tête
  `x-request-id` (toutes les réponses) et les logs.
- **Une erreur vient toujours du domaine ou d'un cas d'usage** (R38) : seuls `domain/` et `application/`
  importent les classes de `shared/domain/errors.ts` ou les fabriques `*.errors.ts`. Une erreur porte un
  **`kind`**, jamais un statut HTTP ; `httpStatusOf` (`shared/interface/http/error-handler.ts`) le traduit.
  Un nouveau cas = une ligne dans R31 **et** le type union de la classe. Le handler ne crée lui-même que
  `ROUTE_NOT_FOUND`, `BAD_REQUEST`, `REQUEST_ERROR` et `INTERNAL_ERROR`.
- **Format d'erreur unique** : `{ "code", "message", "fields"?, "details"? }`, à plat (R30) ; `code` est le
  code stable (`COMPANY_NOT_FOUND`). `fields` = « champ → liste de codes » (`too_small`, `unknown_field`, R32).
  `details` = contexte sûr (R27) : `{ permission }` pour `PERMISSION_DENIED`, `{ name }` pour `COMPANY_NAME_TAKEN`.
- **Pas d'erreur de la base vers le client** (R39) : l'adaptateur Prisma attrape le doublon prévu (`P2002`,
  `isUniqueViolation`) et renvoie une valeur (`DUPLICATE_NAME`…) déclarée dans le port ; le cas d'usage
  lance l'erreur métier. Le reste devient un 500 sans détail.
- **Format de liste unique** : `?page=&limit=` → `{ "data": [...], "meta": { "requestId", "timestamp", "page",
"limit", "total" } }`. `paginated()` dans `shared/application/`, `toSkipTake()` dans `shared/infrastructure/db/`.
- **Toutes les routes sont sous `/api/v1`**.
- **Authentification** (R140) : dans `app.ts`, toute route du bloc `protectedApi` exige un access token
  (hook `identity.authenticate`, qui fait décider le cas d'usage `checkAccessToken`). Seuls `/health` et
  `/auth/*` sont publics.
- **Refresh tokens par familles** (R131-R138) : une famille = la chaîne des jetons d'une connexion. Le
  jeton utilisé est marqué `usedAt` (pas supprimé) ; s'il revient → 401 `REFRESH_TOKEN_REUSED`, toute la
  famille est supprimée, `session.reuse_detected` est publié (mail d'alerte). Logout = supprimer la famille.
- **Événements** (R170-R173) : un cas d'usage publie par `deps.events.publish(...)` **après** une action
  réussie, sans secret dans le payload. `notifications` réagit avec ses écouteurs
  (`interface/events/`), en arrière-plan. **Aucun module n'importe `notifications`** : seul `app.ts` le branche.
- **Flux en direct** (R320-R328, section 17) : module `realtime`, `GET /api/v1/events` en SSE (route
  `hijack`, `ready`, ping 25 s, nettoyage sur `close` et `preClose`). Le tri des événements est dans
  `application/live-events.ts` (il lit `AppEvents`, donc pas dans `domain/`). Aucun module ne l'importe.
- **Permissions par bits** (R300-R317, section 16, suit le support de cours) : `users.permissions` est un
  `BIGINT` (un `bigint` en TS, `7n`), un bit par droit. **Un seul catalogue** : `shared/domain/permissions.ts`,
  noms `<DOMAINE>_<ACTION>`, bit jamais renuméroté ni réutilisé ; une nouvelle permission = le bit libre
  suivant + une migration pour les rôles concernés ; les rôles sont des ensembles nommés (`identity/domain/role.ts`).
  `checkAccessToken` relit les permissions en base à chaque requête et range l'**acteur**
  `{ userId, permissions }` dans `request.actor`. Chaque cas d'usage protégé reçoit l'acteur en premier
  argument et commence par `requirePermission(actor, PERMISSIONS.X)` (403 `PERMISSION_DENIED`), **avant**
  `parseInput`. Aucune route publique ne donne de rôle ; le premier admin vient du seed.
- **Isolation** (R150-R153) : chaque table métier a un `userId`. Le controller lit `currentActor(request)`,
  le passe au cas d'usage, et **chaque requête de l'adaptateur filtre sur `userId`**. La donnée d'un autre
  utilisateur donne 404, jamais 403.
- **Validation** (R38) : le controller passe `request.params`, `request.query`, `request.body` **bruts** au
  cas d'usage, qui les reçoit en `unknown` et les vérifie en premier avec `parseInput(schema, data)`.

### Ajouter un module (recette)

1. Écrire les règles dans `SPEC.md` et les faire valider.
2. Ajouter le modèle dans `prisma/schema.prisma`, **avec `userId` et la relation vers `User`**, puis
   `pnpm db:migrate`.
3. Copier `src/modules/companies/` et renommer. Adapter **de l'intérieur vers l'extérieur** :
   1. `domain/` : entité `Readonly`, objets valeur brandés, fonctions pures (`createX`, `updateX`…),
      `x.errors.ts` (nouveaux `code` dans R31 **et** dans `shared/domain/errors.ts`) ;
   2. `application/` : le port `x.repository.ts`, `x.deps.ts`, `x.schemas.ts` (avec les objets valeur),
      un fichier par cas d'usage dans `use-cases/` (`makeX(deps)`, `parseInput` en premier) ;
   3. `infrastructure/prisma-x.repository.ts` (`satisfies` le port, filtre `userId` partout, `P2002` → valeur) ;
   4. `interface/http/` : response-schemas, presenter, controller (`makeXController(useCases)`), routes ;
   5. `x.module.ts` : la composition.
4. Dans `src/app.ts` : construire le module, puis `protectedApi.register(x.routes, { prefix: '/x' })`
   **dans le bloc protégé**. Besoin d'un autre module ? Un port dans le nouveau module, branché ici.
5. Ajouter la nouvelle table dans `resetDatabase()` (`test/helpers.ts`), avant `user` (clé étrangère).
6. Tests : un faux dépôt en mémoire dans `test/fakes/`, des tests unitaires du domaine et des cas d'usage
   (R188), et des tests d'intégration HTTP (un par règle, `registerUser(app)` pour un jeton, isolation entre
   deux utilisateurs). Puis le README du module, `docs/explications/` et ce fichier.

## Conventions de code

- Fichiers en `kebab-case`. Dans un module : `companies.module.ts`, `company.ts` (entité),
  `company.repository.ts` (port), `prisma-company.repository.ts` (adaptateur), `create-company.ts` (cas
  d'usage), `companies.controller.ts`…
- **Imports relatifs avec l'extension `.js`** même si le fichier est un `.ts` (obligatoire en modules ES
  avec Node) : `import { x } from './company.js'`.
- `import type { ... }` pour ce qui n'est qu'un type.
- **Factories** : `makeCreateCompany(deps)` renvoie `createCompany` ; `makeCompaniesUseCases(deps)` les
  regroupe ; le type se déduit avec `ReturnType<typeof makeX>`. Pas de classes (sauf erreurs), pas de
  conteneur d'injection. Une factory qui n'utilise qu'une partie des ports l'écrit `Pick<XDeps, 'a' | 'b'>`.
- Types d'entrée : `z.infer<typeof schema>`, jamais réécrits à la main. Lecture d'une ligne en base →
  entité : les textes reçoivent leur marque par `as` dans l'adaptateur (`toCompany`).
- Base : tables et colonnes en `snake_case` (`@map`), modèles et champs Prisma en `camelCase`.
- Commentaires : ils expliquent le **pourquoi** et citent la règle du SPEC quand il y en a une.
- Commits : en anglais, style `feat(api): ...`, `test: ...`, `docs: ...`, `chore: ...`, `refactor: ...`.

## Pièges connus

- **Recherche sans tenir compte de la casse** (`mode: 'insensitive'`) : Prisma envoie un `ILIKE`, où `%` et
  `_` sont des jokers. Toujours passer le texte de l'utilisateur par `escapeLike()` (`shared/infrastructure/db/like.ts`).
- **Nom d'entreprise unique par utilisateur** (R66, R153) : vérifié dans le cas d'usage, plus un index unique sur
  `(user_id, lower(name))` ajouté **à la main** dans la migration `identity` (Prisma ne sait pas le décrire).
  Ne pas le supprimer.
- **`JWT_SECRET`** est obligatoire (32 caractères min.) : sans lui, l'API, le seed et `prisma` refusent de
  démarrer. Les tests ont leur propre secret dans `vitest.config.ts`. Après un logout, l'access token reste
  valable jusqu'à son expiration (15 min) : c'est voulu (voir `docs/explications/06-authentification-jwt.md`).
- **`bigint`** (R303) : jamais mélangé avec `number` (`7n & 1` ne compile pas), et jamais dans du JSON
  (`JSON.stringify` refuse) : l'API n'envoie que des noms. En test, écrire `7n`, `31n`.
- **Compte démo en lecture seule** (R316) : la console web connectée en démo reçoit 403 sur toute écriture.
  Pour tester les écritures, utiliser l'admin du seed (`ADMIN_EMAIL` / `ADMIN_PASSWORD` dans `apps/api/.env`)
  ou un compte créé par `/auth/register` (rôle `user`). En test, `setPermissions(userId, n)` (`test/helpers.ts`)
  fabrique un admin : aucune route publique ne le permet.
- **Le flux SSE ne se teste pas avec `app.inject()`** (il attend une fin de réponse qui ne vient jamais) :
  `realtime.test.ts` lance l'app sur un vrai port (`app.listen({ port: 0 })`) et lit avec `fetch`.
  `buildApp({ livePingIntervalMs })` raccourcit le ping. Une route `hijack` n'a plus les en-têtes de Fastify :
  `x-request-id` y est remis à la main.
- **Rejeu strict** (R137) : deux refresh simultanés avec le même cookie (deux onglets qui se rechargent)
  ferment la famille → déconnexion. Voulu (cours). Ne pas « réparer » en tolérant un rejeu.
- **`DomainError` porte un `kind`, pas le `statusCode` du cours** : le domaine ne connaît pas HTTP (R38).
- **Mails** : en test, `buildApp()` sans option `mailer` n'envoie rien (`silentMailer`). Pour vérifier un
  mail, passer `recordingMailer()` (`test/helpers.ts`) et attendre avec `vi.waitFor` : le mail part
  **après** la réponse. Chaque `buildApp` s'abonne au bus (global au processus) : fermer l'app
  (`app.close()`) la désabonne.
- **Les routes protégées refusent avant de lire le corps** (hook `onRequest`) : un test de JSON mal formé
  ou de validation doit envoyer un jeton, ou viser une route publique.
- **Dates et id** : c'est le domaine qui les fixe (R183), l'adaptateur les envoie à Prisma. Les
  `@default(...)` / `@updatedAt` du schéma ne sont qu'un filet de sécurité ; Prisma garde bien la valeur
  donnée (test R183 dans `companies.test.ts`). Ne pas ajouter `new Date()` dans un cas d'usage : passer
  par `deps.clock.now()`.
- **ESLint lit la liste des modules dans le dossier `modules/`** (`readdirSync`) : un nouveau dossier est
  protégé tout de suite. La config est un `.mjs` : utiliser `import.meta.dirname`, pas `new URL` (non
  déclaré dans les globals de l'outil).
- **Prisma 7** : ne lit plus `.env` tout seul (voir `prisma.config.ts`), ne régénère plus le client après
  `migrate dev` (le script `db:migrate` le fait), et a besoin d'un adaptateur (`@prisma/adapter-pg`).
- **`prisma init`** crée des dossiers parasites (`.agents`, `.windsurf`, `skills-lock.json`…). Ne pas le relancer.
- **Tests** : ils tournent sur la base `alternance_test` (`TEST_DATABASE_URL`) et vident les tables entre
  chaque test. Les fichiers de test s'exécutent l'un après l'autre (une seule base).
- **pnpm** bloque les scripts d'installation par défaut : les paquets autorisés sont listés dans
  `pnpm-workspace.yaml` (`allowBuilds`). `argon2` y est, car il compile du code natif.
- Dans `.claude/`, seul `settings.json` est dans git (préparation des sessions cloud). `settings.local.json`,
  `skills/` et `agents/` restent sur la machine locale.

## État actuel (mis à jour le 2026-11-25, nuit)

**Fait**

- Fondations : monorepo, outillage, Docker Compose, config validée, erreurs, pagination, `GET /health`.
- Module `companies` : CRUD complet (liste paginée avec `?city=` et `?q=`, lecture, création,
  modification, suppression).
- Module `identity` (2026-11-18, étape du cours) : inscription, connexion, access token JWT de 15 min,
  refresh token de 7 jours en cookie httpOnly avec rotation, logout, `GET/PATCH /me`, argon2. Chaque
  entreprise appartient à un utilisateur, isolation stricte. Branche `feat/identity-jwt`.
- Format des réponses (2026-11-18, consigne du cours, SPEC section 5) : succès `{ code, data, meta? }`,
  erreurs avec des codes précis (format revu depuis, voir plus bas), validation dans les services,
  doublons simultanés traduits en 409 (R39), règles R37/R38 vérifiées par ESLint. Branche
  `feat/response-format`.
- Événements et mails (2026-11-18, consigne du cours, SPEC section 13) : bus `shared/events/` sur
  `EventEmitter`, module `notifications` (bienvenue, nouvelle connexion, profil modifié), nodemailer +
  Mailpit en dev. La réponse n'attend pas le mail ; un échec est seulement loggé. Branche
  `feat/events-mail`.
- **Clean architecture** (2026-11-25, consigne du cours, SPEC sections 3 et 14) : toute l'API passée en
  domain / application / infrastructure / interface + `*.module.ts`, entités riches et immuables, objets
  valeur brandés, ports `Clock` / `IdGenerator`, erreurs sans HTTP (`kind`), `health` devenu un module, le
  mailer rangé dans `notifications`. Règles R12, R13, R17 vérifiées par ESLint. **Aucun changement de
  comportement de l'API** (R189 : les tests HTTP passent sans modification, vérifié aussi avec `curl` et
  Mailpit). Branche `refactor/clean-architecture`.
- **Rôles et permissions par bits** (2026-11-25, SPEC section 16) : rôles `suspended`, `demo`, `user`,
  `admin` ; 403 `PERMISSION_DENIED` décidé dans les cas d'usage ; compte suspendu bloqué
  partout (403 `ACCOUNT_SUSPENDED`) ; `GET /admin/users` et `PATCH /admin/users/:id` ; le compte démo est
  en lecture seule. Explication : `docs/explications/09-roles-et-permissions.md`. Branche `feat/roles`.
- Permissions alignées sur le support de cours (2026-11-25) : un seul catalogue, noms par domaine
  (`COMPANY_READ`, `COMPANY_WRITE`, `PROFILE_WRITE`, `USER_READ`, `USER_MANAGE`), colonne `BIGINT` et
  `bigint` en TypeScript, `hasAnyPermission`. Un essai de découpage noyau / contextes a été annulé (revert).
- **Alignement sur les 5 PDF du cours** (2026-11-25, branche `feat/course-pdfs`, partie de `feat/roles`) :
  format `{ data, meta }` et erreurs `{ code, message, fields?, details? }` (SPEC section 5), identifiant de
  requête, familles de refresh tokens et détection du rejeu (R131-R138), événements `company.*` et
  `user.role_changed`, flux en direct SSE (module `realtime`, section 17) et sa section dans la console.
  Explications : documents 4, 6, 7 et 10. **Règles nouvelles à faire relire** (marquées dans le SPEC).
- 256 tests, tous verts (238 API + 18 console web). `pnpm lint` et
  `pnpm typecheck` propres.
- Seed : compte `demo@example.com` / `demo-password`, propriétaire de 8 entreprises fictives.
- `apps/web` (2026-11-18, SPEC section 10) : **console de test de l'API**, pas le vrai front. Une page sans
  design (styles du navigateur) : santé, compte, entreprises, lien Mailpit, dernière réponse brute.
  Access token en mémoire seulement, refresh automatique (un seul à la fois). Passe par le proxy de Vite
  (pas de CORS). Branche `feat/web-console`.
- Docs : `SPEC.md`, `docs/domain.md`, `docs/roadmap.md`, un README par module, et `docs/explications/`
  (un document par grosse partie de l'app, pour comprendre le code).
- Sessions cloud préparées automatiquement (`scripts/cloud/session-start.sh`), **vérifié dans une vraie
  session cloud** le 2026-11-16 : hook de démarrage OK, `pnpm lint` propre, 51 tests verts,
  `GET /api/v1/health` et `GET /api/v1/companies` répondent 200.

**Pas fait (volontairement)** : tout le reste. Pas d'autres entités, pas de vrai front (la console web
n'est qu'un outil de test). Côté auth : pas de
changement d'email ou de mot de passe, pas de limite de tentatives de connexion (`SPEC.md`, section 12).

**Prochaine étape probable** : faire valider la section 15 du SPEC (cœur métier, branche
`feat/core-domain`, à rebaser sur `feat/roles` : ses modules utiliseront `requirePermission`), puis la coder.
Avant cela : le CRUD d'un deuxième module (`offers`) en suivant la recette ci-dessus,
puis le lien entre une offre et son entreprise. Suivre l'ordre du cours.

**Décisions en attente** (détail dans `SPEC.md`, section 12) : sort d'une entreprise supprimée qui a des
candidatures ; les évolutions de l'auth listées en section 12 ; le portage du module `offers` de la branche
`claude/vigilant-hypatia-g3t4j8` (écrit avant l'auth, à adapter).

## Règles front

(Elles valent pour le **vrai** front. La console de test actuelle, SPEC section 10, n'a volontairement
aucun design : ne pas lui en ajouter un, le remplacer le moment venu.)

Je veux éviter le design « générique fait par une IA ».

- Sans référence visuelle, ne jamais inventer le design. Je fournirai des captures
  ou des exemples (sources : jiro.build, navbar.gallery, footer.design, cta.gallery,
  styles.refero.design qui fournit des fichiers DESIGN.md). Ces références sont prioritaires
  sur tout choix par défaut.
- Interdits par défaut : dégradés violets, cartes arrondies partout, Inter comme police
  par défaut, ombres douces génériques, emojis en guise d'icônes, mises en page « hero +
  3 cartes ».
- Méthode obligatoire :
  1. Définir une direction visuelle (style, palette, typographie, espacements) à partir
     de mes références, avec le skill UI UX Pro Max, et la consigner dans
     `apps/web/DESIGN.md` → me la faire valider AVANT de coder.
  2. Construire les composants en respectant strictement DESIGN.md (tokens CSS / thème
     centralisé, pas de valeurs en dur).
  3. Vérifier avec Playwright CLI (captures desktop + mobile, clics sur tous les éléments
     interactifs, recherche de bugs), corriger avec le skill Impeccable, puis refaire des
     captures.
- Superpowers (idée → plan → tests → code) uniquement pour les grosses fonctionnalités.
