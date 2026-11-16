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
docker compose up -d                      # PostgreSQL (crée aussi la base de test)
pnpm db:migrate                           # applique les migrations
pnpm db:seed                              # 8 entreprises bordelaises fictives

# Au quotidien
pnpm dev            # API sur http://localhost:3000 (redémarre à chaque sauvegarde)
pnpm dev:web        # front sur http://localhost:5173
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

## Architecture

Le code est rangé **par contexte métier** (un dossier par sujet), et chaque module est découpé **en
couches** (n-tiers). Une requête descend toujours dans le même sens :

```
requête HTTP
   │
   ▼
routes       quelle URL, quelle validation, quelle fonction du controller
   │
   ▼
controller   HTTP uniquement : lit la requête, appelle le service, choisit le statut (201, 204…)
   │
   ▼
service      règles métier : « introuvable », « nom déjà pris »… Ne connaît pas HTTP.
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
    │   ├── identity/          # README seulement
    │   ├── offers/            # README seulement
    │   ├── applications/      # README seulement
    │   ├── interviews/        # README seulement
    │   ├── reminders/         # README seulement
    │   ├── documents/         # README seulement
    │   └── insights/          # README seulement (lecture seule)
    ├── shared/
    │   ├── config/env.ts      # variables d'environnement validées au démarrage
    │   ├── db/                # client Prisma, ping, escapeLike
    │   ├── http/              # erreurs, handler central, validation, pagination, /health
    │   └── events/            # bus d'événements (vide)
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
- **Un controller ne contient aucune règle métier** (R14) et un service ne connaît ni `request` ni `reply`.
- **Erreurs** : le service lance une classe de `shared/http/errors.ts` (`NotFoundError`, `ConflictError`,
  `ValidationError`, `ServiceUnavailableError`). Le handler central (`shared/http/error-handler.ts`) la
  traduit en HTTP. Jamais de `reply.status(404)` écrit à la main.
- **Format d'erreur unique** : `{ "error": { "code", "message", "details"? } }`.
- **Format de liste unique** : `?page=&limit=` → `{ "data": [...], "meta": { "page", "limit", "total" } }`
  (helpers dans `shared/http/pagination.ts`).
- **Toutes les routes sont sous `/api/v1`**.
- **Validation** : schémas Zod dans `*.schemas.ts`, branchés dans `*.routes.ts` avec
  `validate({ params, query, body })`. Le controller reçoit des données déjà propres.

### Ajouter un module (recette)

1. Écrire les règles dans `SPEC.md` et les faire valider.
2. Ajouter le modèle dans `prisma/schema.prisma`, puis `pnpm db:migrate`.
3. Copier `src/modules/companies/` et renommer (`offers.routes.ts`, etc.).
4. Adapter dans cet ordre : `schemas` → `repository` → `service` → `controller` → `routes`.
5. Enregistrer les routes dans `src/app.ts` : `api.register(offersRoutes, { prefix: '/offers' })`.
6. Ajouter la nouvelle table dans `resetDatabase()` (`test/helpers.ts`).
7. Écrire les tests (un ou plusieurs par règle), mettre à jour le README du module et ce fichier.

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
- **Nom d'entreprise unique** (R66) : vérifié dans le service, plus un index unique sur `lower(name)`
  ajouté **à la main** dans la première migration (Prisma ne sait pas le décrire). Ne pas le supprimer.
- **Prisma 7** : ne lit plus `.env` tout seul (voir `prisma.config.ts`), ne régénère plus le client après
  `migrate dev` (le script `db:migrate` le fait), et a besoin d'un adaptateur (`@prisma/adapter-pg`).
- **`prisma init`** crée des dossiers parasites (`.agents`, `.windsurf`, `skills-lock.json`…). Ne pas le relancer.
- **Tests** : ils tournent sur la base `alternance_test` (`TEST_DATABASE_URL`) et vident les tables entre
  chaque test. Les fichiers de test s'exécutent l'un après l'autre (une seule base).
- **pnpm** bloque les scripts d'installation par défaut : les paquets autorisés sont listés dans
  `pnpm-workspace.yaml` (`allowBuilds`).
- Le dossier `.claude/` (skills Impeccable, Playwright CLI) n'est **pas dans git**.

## État actuel (mis à jour le 2026-11-16)

**Fait**

- Fondations : monorepo, outillage, Docker Compose, config validée, erreurs, pagination, `GET /health`.
- Module `companies` : CRUD complet (liste paginée avec `?city=` et `?q=`, lecture, création,
  modification, suppression).
- 47 tests, tous verts. `pnpm lint` propre.
- Seed de 8 entreprises fictives.
- `apps/web` : squelette qui démarre, favicon kanban, **aucun design**.
- Docs : `SPEC.md`, `docs/domain.md`, `docs/roadmap.md`, un README par module.

**Pas fait (volontairement)** : tout le reste. Pas d'authentification, pas d'autres entités, pas de front.

**Prochaine étape probable** : le CRUD d'un deuxième module (`offers`) en suivant la recette ci-dessus,
puis le lien entre une offre et son entreprise. Suivre l'ordre du cours.

**Décisions en attente** (détail dans `SPEC.md`, section 11) : sort d'une entreprise supprimée qui a des
candidatures ; unicité du nom « par utilisateur » quand `identity` arrivera.

## Règles front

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
