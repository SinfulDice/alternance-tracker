# Suivi de candidatures d'alternance

Mémoire du projet. À lire en entier avant de toucher au code. À **mettre à jour** à la fin de chaque
session (surtout la section « État actuel »).

## Le produit

Une API (puis un front) pour suivre une recherche d'alternance de A à Z : entreprises ciblées, contacts,
offres, candidatures et leur statut, entretiens, relances, documents (CV, lettres) et statistiques.

Le projet a deux vies : d'abord un **projet de cours de backend** (B3), construit étape par étape au rythme
du prof, puis un **outil personnel** utilisé au quotidien. L'auteur apprend : il doit comprendre le code
et pouvoir le défendre à l'oral.

**Contraintes du cours** : Node.js imposé, architecture **n-tiers orientée métier**. Rien d'autre.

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
pnpm db:seed                              # compte demo@example.com / demo-password + 8 entreprises fictives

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

Le code est rangé **par contexte métier** (un dossier par sujet), et chaque module est découpé **en
couches** (n-tiers). Une requête descend toujours dans le même sens :

```
requête HTTP
   │
   ▼
routes       quelle URL, quelle fonction du controller
   │
   ▼
controller   HTTP uniquement : passe la requête brute au service, envoie le succès { code, data }
   │   ▲
   │   └── presenter   transforme le résultat du service en réponse JSON (champs choisis un par un)
   ▼
service      valide les entrées (Zod), règles métier, lance TOUTES les erreurs. Ne connaît pas HTTP.
   │
   ▼
repository   seul endroit qui parle à la base (Prisma)
   │
   ▼
PostgreSQL
```

```
apps/api/
├── prisma/
│   ├── schema.prisma          # tables
│   ├── migrations/            # historique SQL versionné
│   └── seed.ts
├── test/                      # outils de test (base de test, remise à zéro)
└── src/
    ├── modules/
    │   ├── companies/         # ✅ CRUD complet : le module de référence
    │   ├── identity/          # ✅ comptes, JWT (access + refresh), /me
    │   ├── notifications/     # ✅ mails envoyés en réaction aux événements (pas de route)
    │   ├── offers/            # README seulement
    │   ├── applications/      # README seulement
    │   ├── interviews/        # README seulement
    │   ├── reminders/         # README seulement
    │   ├── documents/         # README seulement
    │   └── insights/          # README seulement (lecture seule)
    ├── shared/
    │   ├── config/env.ts      # variables d'environnement validées au démarrage
    │   ├── db/                # client Prisma, ping, escapeLike, erreurs Prisma prévues (errors.ts)
    │   ├── http/              # erreurs, handler central, réponses de succès, pagination, auth.ts (JWT)
    │   ├── validation/        # parseInput() : la validation Zod appelée par les services
    │   ├── health/            # GET /health (routes, controller, service)
    │   ├── mail/              # Mailer : envoi SMTP (nodemailer), faux mailer des tests
    │   └── events/            # bus d'événements (publish / subscribe, catalogue typé)
    ├── jobs/                  # tâches planifiées (vide)
    ├── generated/             # client Prisma généré (pas dans git)
    ├── app.ts                 # construit l'app et enregistre les modules
    └── server.ts              # démarre le serveur
```

### Règles d'architecture

- **Un module n'importe jamais le repository d'un autre module**, uniquement son service (R13, vérifié
  par ESLint).
- **Seuls les `*.repository.ts` importent le client Prisma** (R12, vérifié par ESLint). Exceptions :
  `shared/db/`, `server.ts`, les tests, le seed.
- **Le controller passe toujours par le presenter** pour répondre (R16, R82) : jamais un objet Prisma
  envoyé tel quel, sinon toute nouvelle colonne (`userId`, `passwordHash`…) fuiterait dans l'API.
- **Un controller ne contient aucune règle métier ni validation** (R14) et un service ne connaît ni
  `request` ni `reply`.
- **Les succès sont envoyés par les controllers** (R37, vérifié par ESLint), avec `sendData` /
  `sendPage` de `shared/http/responses.ts` : `{ "code", "data", "meta"? }` (R36). Rien à renvoyer →
  `sendData(reply, null)`, 200, jamais 204 (R29).
- **Une erreur vient toujours d'un service** (R38, vérifié par ESLint) : seuls les `*.service.ts` importent
  les classes de `shared/http/errors.ts`, avec un `errCode` précis du tableau R31
  (`new NotFoundError('COMPANY_NOT_FOUND', ...)`). Un nouveau cas d'erreur = une ligne dans R31 **et** le
  type union de la classe. Le handler central (`shared/http/error-handler.ts`) la traduit en HTTP ; il ne
  crée lui-même que `ROUTE_NOT_FOUND`, `BAD_REQUEST`, `REQUEST_ERROR` et `INTERNAL_ERROR`.
- **Format d'erreur unique** : `{ "code", "message", "fields"?, "errCode" }`, à plat (R30). `fields` est un
  objet « champ → message » (R32).
- **Pas d'erreur de la base vers le client** (R39) : un refus prévisible (doublon `P2002`, via
  `shared/db/errors.ts`) est attrapé dans le repository, qui renvoie une valeur (`DUPLICATE_NAME`…) ; le
  service lance alors l'erreur métier. Le reste devient un 500 sans détail.
- **Format de liste unique** : `?page=&limit=` → `{ "code": 200, "data": [...], "meta": { "page", "limit",
"total" } }` (helpers dans `shared/http/pagination.ts` et `responses.ts`).
- **Toutes les routes sont sous `/api/v1`**.
- **Authentification** (R140) : dans `app.ts`, toute route enregistrée dans le bloc `protectedApi` exige un
  access token (hook `authenticate` de `modules/identity/identity.hooks.ts`, qui fait décider
  `identityService.checkAccessToken`). Seuls `/health` et `/auth/*` sont publics.
- **Événements** (R170-R173) : un service publie un événement du catalogue `shared/events/events.ts`
  (`publish('user.registered', …)`) **après** une action réussie, sans secret dans le payload. Un autre
  module réagit avec `subscribe`, en arrière-plan : la réponse n'attend pas, une erreur va dans les logs.
  **Aucun module n'importe `notifications`** (vérifié par ESLint) : seul `app.ts` le branche.
- **Isolation** (R150-R153) : chaque table métier a un `userId`. Le controller lit `currentUserId(request)`,
  le passe au service, et **chaque requête du repository filtre sur `userId`**. La donnée d'un autre
  utilisateur donne 404, jamais 403.
- **Validation** (R38) : schémas Zod dans `*.schemas.ts`. Le controller passe `request.params`,
  `request.query`, `request.body` **bruts** au service, qui les reçoit en `unknown` et les vérifie en
  premier avec `parseInput(schema, data)` (`shared/validation/parse-input.ts`).

### Ajouter un module (recette)

1. Écrire les règles dans `SPEC.md` et les faire valider.
2. Ajouter le modèle dans `prisma/schema.prisma`, **avec `userId` et la relation vers `User`**, puis
   `pnpm db:migrate`.
3. Copier `src/modules/companies/` et renommer (`offers.routes.ts`, etc.).
4. Adapter dans cet ordre : `schemas` → `repository` → `service` → `presenter` → `controller` → `routes`.
   Garder le `userId` à chaque étape, comme `companies`. Le service valide avec `parseInput`, lance les
   erreurs avec de nouveaux `errCode` (à ajouter dans R31 et dans `errors.ts`) ; le controller répond avec
   `sendData` / `sendPage`.
5. Enregistrer les routes dans `src/app.ts`, **dans le bloc protégé** :
   `protectedApi.register(offersRoutes, { prefix: '/offers' })`.
6. Ajouter la nouvelle table dans `resetDatabase()` (`test/helpers.ts`), avant `user` (clé étrangère).
7. Écrire les tests (un ou plusieurs par règle, avec `registerUser(app)` pour avoir un jeton, et des tests
   d'isolation entre deux utilisateurs), mettre à jour le README du module, `docs/explications/` et ce fichier.

## Conventions de code

- Fichiers en `kebab-case`, préfixés par le module : `companies.service.ts`.
- **Imports relatifs avec l'extension `.js`** même si le fichier est un `.ts` (obligatoire en modules ES
  avec Node) : `import { x } from './companies.service.js'`.
- `import type { ... }` pour ce qui n'est qu'un type.
- Les couches sont des **fonctions exportées**, importées en bloc :
  `import * as companiesService from './companies.service.js'`. Pas de classes, pas d'injection de dépendances.
- Types d'entrée et de sortie : toujours `z.infer<typeof schema>`, jamais réécrits à la main.
- Base : tables et colonnes en `snake_case` (`@map`), modèles et champs Prisma en `camelCase`.
- Commentaires : ils expliquent le **pourquoi** et citent la règle du SPEC quand il y en a une.
- Commits : en anglais, style `feat(api): ...`, `test: ...`, `docs: ...`, `chore: ...`.

## Pièges connus

- **Recherche sans tenir compte de la casse** (`mode: 'insensitive'`) : Prisma envoie un `ILIKE`, où `%` et
  `_` sont des jokers. Toujours passer le texte de l'utilisateur par `escapeLike()` (`shared/db/like.ts`).
- **Nom d'entreprise unique par utilisateur** (R66, R153) : vérifié dans le service, plus un index unique sur
  `(user_id, lower(name))` ajouté **à la main** dans la migration `identity` (Prisma ne sait pas le décrire).
  Ne pas le supprimer.
- **`JWT_SECRET`** est obligatoire (32 caractères min.) : sans lui, l'API, le seed et `prisma` refusent de
  démarrer. Les tests ont leur propre secret dans `vitest.config.ts`. Après un logout, l'access token reste
  valable jusqu'à son expiration (15 min) : c'est voulu (voir `docs/explications/06-authentification-jwt.md`).
- **Mails** : en test, `buildApp()` sans option `mailer` n'envoie rien (`silentMailer`). Pour vérifier un
  mail, passer `recordingMailer()` (`test/helpers.ts`) et attendre avec `vi.waitFor` : le mail part
  **après** la réponse. Chaque `buildApp` s'abonne au bus (global au processus) : fermer l'app
  (`app.close()`) la désabonne.
- **Les routes protégées refusent avant de lire le corps** (hook `onRequest`) : un test de JSON mal formé
  ou de validation doit envoyer un jeton, ou viser une route publique.
- **Prisma 7** : ne lit plus `.env` tout seul (voir `prisma.config.ts`), ne régénère plus le client après
  `migrate dev` (le script `db:migrate` le fait), et a besoin d'un adaptateur (`@prisma/adapter-pg`).
- **`prisma init`** crée des dossiers parasites (`.agents`, `.windsurf`, `skills-lock.json`…). Ne pas le relancer.
- **Tests** : ils tournent sur la base `alternance_test` (`TEST_DATABASE_URL`) et vident les tables entre
  chaque test. Les fichiers de test s'exécutent l'un après l'autre (une seule base).
- **pnpm** bloque les scripts d'installation par défaut : les paquets autorisés sont listés dans
  `pnpm-workspace.yaml` (`allowBuilds`). `argon2` y est, car il compile du code natif.
- Dans `.claude/`, seul `settings.json` est dans git (préparation des sessions cloud). `settings.local.json`,
  `skills/` et `agents/` restent sur la machine locale.

## État actuel (mis à jour le 2026-11-18)

**Fait**

- Fondations : monorepo, outillage, Docker Compose, config validée, erreurs, pagination, `GET /health`.
- Module `companies` : CRUD complet (liste paginée avec `?city=` et `?q=`, lecture, création,
  modification, suppression).
- Module `identity` (2026-11-18, étape du cours) : inscription, connexion, access token JWT de 15 min,
  refresh token de 7 jours en cookie httpOnly avec rotation, logout, `GET/PATCH /me`, argon2. Chaque
  entreprise appartient à un utilisateur, isolation stricte. Branche `feat/identity-jwt`.
- Format des réponses (2026-11-18, consigne du cours, SPEC section 5) : succès `{ code, data, meta? }`,
  erreurs `{ code, message, fields?, errCode }` avec des `errCode` précis, validation dans les services,
  doublons simultanés traduits en 409 (R39), règles R37/R38 vérifiées par ESLint. Branche
  `feat/response-format`.
- Événements et mails (2026-11-18, consigne du cours, SPEC section 13) : bus `shared/events/` sur
  `EventEmitter`, module `notifications` (bienvenue, nouvelle connexion, profil modifié), nodemailer +
  Mailpit en dev. La réponse n'attend pas le mail ; un échec est seulement loggé. Branche
  `feat/events-mail`.
- 131 tests, tous verts (119 API + 12 console web). `pnpm lint` propre. Testé pour de vrai avec `curl` et Mailpit.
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

**Prochaine étape probable** : le CRUD d'un deuxième module (`offers`) en suivant la recette ci-dessus,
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
