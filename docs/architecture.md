# Architecture et conventions

(Déplacé depuis CLAUDE.md lors de la migration ; à lire avant de toucher au code.)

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
    │   ├── offers/            # ✅ offres d'alternance, liées à une entreprise par un port
    │   ├── applications/      # ✅ candidatures, machine à états, historique, annulation
    │   ├── interviews/ reminders/ documents/ insights/   # README seulement (plus tard)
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

### Core et contextes

Le vocabulaire du cours, appliqué au projet :

| Notion du cours                  | Dans le code                       | Contenu                                                                                                                                                                                                                                                                                                                                                                          |
| -------------------------------- | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Core** (noyau partagé)         | `apps/api/src/shared/`             | ce que tous les contextes partagent et qui ne dépend d'aucun : erreurs métier (`domain/errors.ts`), catalogue des permissions (`domain/permissions.ts`), **catalogue des événements** et ports `EventPublisher` / `EventSubscriber` (`application/events.ts`), ports `Clock` / `IdGenerator`, bus d'événements, Prisma, plomberie HTTP (erreurs, `{ data, meta }`, JWT, OpenAPI) |
| **Contextes** (bounded contexts) | `apps/api/src/modules/<contexte>/` | un sous-domaine métier chacun, avec ses 4 couches : `identity`, `companies` (+ contacts), `offers`, `applications`, `interviews`, `notifications`, `realtime`, `health`                                                                                                                                                                                                          |
| Assemblage                       | `apps/api/src/app.ts`              | le seul endroit qui connaît tous les contextes                                                                                                                                                                                                                                                                                                                                   |

Trois règles, vérifiées par ESLint (`shared/lint-rules.test.ts`) :

1. **Le core ne connaît aucun contexte** : `shared/` n'importe jamais `modules/`.
2. **Un contexte n'importe jamais un autre contexte** (R13).
3. Deux contextes ne se parlent que de deux façons, toutes deux **définies dans le core** ou **branchées
   par `app.ts`** :
   - **événements** : un contexte publie, d'autres écoutent. `interviews` → `interview.scheduled` →
     `applications` passe la candidature à `interview` (R248) ; `applications` →
     `application.status_changed` → `realtime` pousse au navigateur ; `identity` → `user.registered` →
     `notifications` envoie un mail. Le catalogue et le bus sont dans le core : l'émetteur ne sait pas
     qui écoute ;
   - **ports** (R202) : un contexte déclare ce dont il a besoin (`CompanyLookup` dans `offers`), un autre
     le fournit (`companies.lookups`), `app.ts` branche.

Le dossier s'appelle `shared/` et non `core/` pour une raison d'historique : le rôle est le même.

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
- **Ports entre modules** (R202) : un module qui a besoin d'un autre déclare un port dans son
  `application/` (`CompanyLookup` dans `offers` ; `CompanyLookup`, `OfferLookup`, `ContactLookup` dans
  `applications`). Le module fournisseur expose des `lookups` dans son `*.module.ts`, et `app.ts` les branche.
- **Suppression refusée** (R212, R213, R223) : la clé étrangère est `onDelete: NoAction` ; l'adaptateur
  reconnaît `P2003` (`isForeignKeyViolation`) et renvoie une valeur (`COMPANY_IN_USE`…), le cas d'usage
  lance le 409. `Cascade` pour ce qui disparaît avec son parent (contacts, historique).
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
