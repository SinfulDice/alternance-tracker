# Suivi de candidatures d'alternance

Une API (et bientôt un front) pour suivre une recherche d'alternance : entreprises, offres, candidatures,
entretiens, relances, documents et statistiques.

Projet de cours de backend (B3), destiné à devenir un outil personnel.
**État** : fondations + module `companies` (CRUD complet).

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
curl "http://localhost:3000/api/v1/companies?city=bordeaux"
```

## Vérifier

```bash
pnpm test    # 47 tests
pnpm lint
```

## Se repérer

| Fichier                           | Contenu                                                   |
| --------------------------------- | --------------------------------------------------------- |
| `SPEC.md`                         | Les règles du produit, numérotées, chacune avec ses tests |
| `CLAUDE.md`                       | Architecture, conventions, commandes, état du projet      |
| `docs/domain.md`                  | Entités, relations, machine à états des candidatures      |
| `docs/roadmap.md`                 | Ce qui est fait et ce qui vient                           |
| `apps/api/src/modules/companies/` | Le module de référence, à copier pour les suivants        |

## Stack

Node.js, TypeScript, Fastify, PostgreSQL, Prisma, Zod, Vitest, pnpm workspaces. Front : Vite + React.
