# b3-internship-tracker-api

Mode : prof
Cours : back-end B3 — rendu : vendredi 2026-12-04 avant 15 h 13 — seul (modalités : `consignes/rendu.md`, grille de notation : `consignes/notation.md`)
API (puis front) de suivi d'une recherche d'alternance : entreprises, offres, candidatures, entretiens, relances, documents, statistiques. D'abord projet de cours, ensuite outil personnel.

## Consignes

Node.js imposé ; architecture **orientée métier** en **clean architecture** complète (consigne du 2026-11-25 : entités riches, sur toute l'API, avec des fonctions). Les 5 PDF du cours font foi ; en cas de conflit avec le hub, suis-les et signale-le en une ligne.
Ne code pas au-delà de l'étape du cours en cours : les évolutions sont dans `docs/roadmap.md`.

## Règles communes (recopiées pour les sessions cloud, qui ne voient pas le hub)

- Mode prof : explique simplement chaque notion nouvelle ; après du code, explique le code lui-même (`fichier:ligne`, pourquoi ce choix). Invite les questions. Demande avant les gros changements.
- `SPEC.md` fait foi : règles numérotées, ordre SPEC → tests → code, jamais de règle validée changée sans accord. Un test par règle, nommé `it('R66: ...')`.
- Avis honnête ; préviens-le s'il va faire une erreur.
- Réponses courtes, sans récapitulatif. Échanges et docs en français ; code, messages d'erreur de l'API et commits en anglais (R8).
- Ne lis ni n'affiche jamais un `.env` ou un secret. Ne change pas de langage ni de framework sans accord.
- `STATE.md` : où on en est, réécrit en fin de session. `JOURNAL.md` : une entrée datée par session, ne lis que la dernière.
- Jamais de push sans demande explicite. Une session cloud ne voit que ce qui est poussé.
- Avant de rendre la main : `pnpm lint`, `pnpm test`, et les routes testées pour de vrai (`curl`).
- `docs/explications/` à jour : un document par grosse partie (numéros de ligne compris), sommaire dans son `README.md`.

## Stack

- Monorepo pnpm (`apps/api`, `apps/web`), Node.js 24, modules ES, TypeScript 6 strict (**pas TS 7** : typescript-eslint ne le gère pas).
- Fastify 5 (pino), PostgreSQL 17 (Docker), Prisma 7 + `@prisma/adapter-pg` (**fixé à 7.10.1** : `latest` pointe sur une RC v8), Zod 4.
- Vitest + `app.inject()` sur une vraie base de test, ESLint 10 + Prettier, Mailpit en dev.
- `apps/web` : Vite + React 19, **console de test de l'API** sans design, pas le vrai front.

## Commandes (depuis la racine)

```bash
pnpm install && cp apps/api/.env.example apps/api/.env   # première fois
docker compose up -d                 # PostgreSQL (+ base de test) + Mailpit
pnpm db:migrate && pnpm db:seed      # seed : demo@example.com / demo-password (lecture seule)
pnpm dev                             # API http://localhost:3000
pnpm dev:web                         # console http://localhost:5173 ; Mailpit http://localhost:8025
pnpm test | pnpm lint | pnpm typecheck | pnpm build
pnpm --filter api exec vitest run -t "R66"   # tests d'une règle
pnpm --filter api exec prisma studio
```

Après un changement de `schema.prisma` : `pnpm db:migrate`.

## Sessions cloud

`.claude/settings.json` lance `scripts/cloud/session-start.sh` au démarrage (rien en local) : Node 24, PostgreSQL 16 de l'image, `.env`, install, migrations, seed. Journal : `/tmp/cloud-session-start.log`. Si `Cloud setup FAILED` : lire le journal, corriger, relancer le script. Les skills `.claude/skills/` ne sont pas dans git : absents du cloud.

## Architecture

Clean architecture, un dossier par module métier, 4 couches `domain/ ← application/ ← infrastructure/, interface/`, composées par `<module>.module.ts` puis `app.ts`. Une requête : `routes → controller → cas d'usage → port → adaptateur Prisma`, puis `presenter → sendData`.
**Avant de toucher au code, lis `docs/architecture.md`** : règles (R12–R19, R28–R39, R140, R150, R170, R180, R300…), recette pour ajouter un module, conventions de code. Explication : `docs/explications/02-clean-architecture.md`.
Le vrai front suit `docs/front-rules.md` (pas la console de test).

## Pièges connus

- Recherche insensible à la casse : toujours `escapeLike()` (`%` et `_` sont des jokers dans `ILIKE`).
- Index unique `(user_id, lower(name))` ajouté à la main dans la migration `identity` : ne pas le supprimer.
- `JWT_SECRET` obligatoire (32 caractères min.) ; après logout, l'access token vit encore 15 min (voulu).
- `bigint` (R303) : jamais mélangé avec `number`, jamais dans du JSON.
- Compte démo en lecture seule (R316) : pour écrire, l'admin du seed ou un compte `/auth/register` ; en test `setPermissions`.
- SSE : pas testable avec `app.inject()` → `app.listen({ port: 0 })` + `fetch`. Route `hijack` : `x-request-id` remis à la main.
- Rejeu strict (R137) : deux refresh simultanés ferment la famille. Voulu, ne pas « réparer ».
- `DomainError` porte un `kind`, pas un `statusCode` (R38).
- Mails : `silentMailer` par défaut en test ; `recordingMailer()` + `vi.waitFor`. Toujours `app.close()`.
- Routes protégées : le jeton est vérifié avant le corps → un test de validation doit envoyer un jeton.
- Dates et id viennent de `deps.clock` / `IdGenerator`, jamais `new Date()` dans un cas d'usage.
- ESLint lit la liste des modules avec `readdirSync` ; dans le `.mjs`, `import.meta.dirname`.
- Prisma 7 : ne lit pas `.env` seul, ne régénère pas après `migrate dev` (le script le fait). Ne pas relancer `prisma init`.
- Tests sur `alternance_test`, tables vidées entre chaque test, fichiers en série.
- pnpm : scripts d'installation autorisés dans `pnpm-workspace.yaml` (`allowBuilds`, argon2).
- `.claude/` : seul `settings.json` est dans git.
