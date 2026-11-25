# health

**Responsabilité** : dire si l'API et sa base répondent (`GET /api/v1/health`, public). Un hébergeur ou un
outil de surveillance l'appelle régulièrement.

**État** : fait. Devenu un module le 2026-11-25 (SPEC R10, R187) : c'est le plus petit exemple de la clean
architecture, à lire en premier.

| Fichier                                      | Couche         | Rôle                                                  |
| -------------------------------------------- | -------------- | ----------------------------------------------------- |
| `application/database-ping.ts`               | application    | Port `DatabasePing` : `() => Promise<void>`           |
| `application/use-cases/check-health.ts`      | application    | 200 si le ping répond, sinon `UnavailableError` (503) |
| `infrastructure/prisma-database-ping.ts`     | infrastructure | `SELECT 1` avec Prisma                                |
| `interface/http/health.routes.ts`            | interface      | `GET /health`                                         |
| `interface/http/health.controller.ts`        | interface      | Appelle le cas d'usage, envoie `{ code, data }`       |
| `health.module.ts`                           | composition    | `healthModule({ pingDatabase? })`                     |
| `application/use-cases/check-health.test.ts` | test           | Unitaires, faux ping (R50, R51, R187, R188)           |

Pas de `domain/` : il n'y a ni entité ni règle métier, seulement un cas d'usage.

Réponses : `200 { "code": 200, "data": { "status": "ok", "db": "up" } }` ou `503 DATABASE_UNAVAILABLE`.
En test, `buildApp({ pingDatabase })` remplace le ping pour vérifier le 503 sans arrêter PostgreSQL.
