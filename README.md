# Suivi de candidatures d'alternance

Une API (et bientôt un front) pour suivre une recherche d'alternance : entreprises, offres, candidatures,
entretiens, relances, documents et statistiques.

Projet de cours de backend (B3), destiné à devenir un outil personnel.
**État** : authentification (JWT), rôles et permissions, entreprises et contacts, offres, candidatures
avec machine à états, historique et annulation, mails (Mailpit), flux en direct (SSE), documentation Swagger.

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

Documentation des routes (Swagger) : http://localhost:3000/api/v1/docs.
Console de test de l'API : `pnpm dev:web`, puis http://localhost:5173. Mails : http://localhost:8025.

## Vérifier

```bash
pnpm test       # tests de l'API (vraie base de test) et de la console
pnpm lint
pnpm typecheck
```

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

Node.js, TypeScript, Fastify, PostgreSQL, Prisma, Zod, Vitest, pnpm workspaces. Front : Vite + React.
