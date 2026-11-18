# 4. Validation, erreurs, pagination, configuration

Tout ce qui est dans `apps/api/src/shared/` : le socle commun à tous les modules.

## La configuration : `shared/config/env.ts`

L'API lit ses réglages dans des **variables d'environnement** (`DATABASE_URL`, `PORT`…), écrites dans
`apps/api/.env` en local. Ce fichier n'est jamais commité : `.env.example` en montre la liste sans les
valeurs sensibles (R21).

Problème : `process.env.PORT` est toujours du **texte**, et peut être absent ou faux. On le vérifie donc
avec Zod **au démarrage** :

```ts
PORT: z.coerce.number().int().min(1).max(65535).default(3000),
```

(`env.ts:11`) : `coerce` convertit `"3000"` en `3000`, puis on vérifie que c'est un entier valide, sinon on
prend 3000 par défaut.

`env.ts:34-43` : si une variable est mauvaise, l'API **refuse de démarrer** avec un message clair
(`DATABASE_URL: is required`). C'est mieux que démarrer puis planter plus tard, de façon incompréhensible
(R20).

Les variables de l'authentification (`env.ts:17-24`, R110) suivent la même logique : `JWT_SECRET` n'a **pas de
valeur par défaut** et doit faire au moins 32 caractères (un secret court se devine), `JWT_ACCESS_TTL` vaut
`15m` par défaut et `REFRESH_TOKEN_TTL_DAYS` vaut `7`.

`env.ts:46` : la config est chargée une seule fois. Les autres fichiers font `import { config }` et
reçoivent des valeurs typées et sûres.

## La validation des requêtes : `shared/http/validate.ts`

Règle d'or : **ne jamais faire confiance à ce qu'envoie le client**.

- `validate.ts:10-20` : `parseOrThrow(schema, data)` vérifie les données avec un schéma Zod.
  - Si c'est bon, il renvoie la version **nettoyée** (espaces retirés, valeurs par défaut, nombres convertis).
  - Sinon, il lance une `ValidationError` qui liste chaque champ en cause.
- `validate.ts:31-37` : `validate({ params, query, body })` fabrique un hook Fastify qui valide les trois
  parties de la requête, puis **remplace** leur contenu par la version propre.

Résultat : le controller reçoit des données sûres et n'a aucune vérification à faire.

Exemple de réponse pour `POST /companies` avec `{ "name": "" }` :

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request data",
    "details": [{ "path": "name", "message": "Too small: expected string to have >=1 characters" }]
  }
}
```

## Les erreurs

### Les classes d'erreur : `shared/http/errors.ts`

Le service ne connaît pas HTTP, mais il doit pouvoir dire « introuvable ». Il **lance** donc une erreur
métier :

```ts
throw new NotFoundError(`Company ${id} not found`);
```

- `errors.ts:10-22` : `AppError` est une classe **abstraite** (on ne l'utilise jamais directement), dont
  héritent toutes les erreurs métier. Chacune fixe son statut HTTP et son code :

  | Classe                    | HTTP | `code`                |
  | ------------------------- | ---- | --------------------- |
  | `ValidationError`         | 400  | `VALIDATION_ERROR`    |
  | `UnauthorizedError`       | 401  | `UNAUTHORIZED`        |
  | `NotFoundError`           | 404  | `NOT_FOUND`           |
  | `ConflictError`           | 409  | `CONFLICT`            |
  | `ServiceUnavailableError` | 503  | `SERVICE_UNAVAILABLE` |

- `this.name = new.target.name` (`errors.ts:19`) : le nom de l'erreur devient celui de la vraie classe
  (`NotFoundError`), ce qui rend les logs plus lisibles.

Le `code` est fait pour les **programmes** (le front teste `code === 'NOT_FOUND'`). Le `message` est fait
pour les **humains** et peut changer sans rien casser.

### Le gestionnaire central : `shared/http/error-handler.ts`

Toute erreur lancée n'importe où pendant une requête arrive dans `setErrorHandler` (`error-handler.ts:18`).
Il y a trois cas :

1. **Une erreur métier** (`AppError`, `:20-24`) : on renvoie son statut et son code.
2. **Une erreur de Fastify** avant notre code, comme un JSON mal formé (`:27-31`) : on garde son statut 4xx
   mais on la met au même format (R35).
3. **Tout le reste** (`:34-35`) : c'est un bug ou une panne. On écrit **tout** dans les logs, mais le client
   reçoit seulement `500 Internal server error`, sans détail technique (R33). Un message SQL ou une _stack
   trace_ donnerait des indices à un attaquant.

`:39-43` : une URL inconnue renvoie aussi le même format (R34).

**Pourquoi un seul endroit ?** Le format `{ "error": { "code", "message", "details"? } }` est ainsi garanti
partout (R30), et personne n'écrit `reply.status(404)` à la main.

## La pagination : `shared/http/pagination.ts`

Une liste peut contenir des milliers d'entreprises : on la renvoie **par pages**.

- `pagination.ts:13-16` : le schéma de `?page=&limit=`, avec les valeurs par défaut (page 1, 20 éléments)
  et un maximum de 100. Une valeur invalide donne un 400 : on ne la corrige pas en silence (R42).
- `pagination.ts:26-28` : `toSkipTake` traduit la page en langage de base de données. Page 3 de 20 →
  sauter 40 lignes (`skip`), en prendre 20 (`take`).
- `pagination.ts:31-33` : `paginated` construit la réponse standard :

  ```json
  { "data": [ … ], "meta": { "page": 3, "limit": 20, "total": 57 } }
  ```

  `total` permet au front de calculer le nombre de pages (57 / 20 → 3 pages).

`Paginated<T>` (`:20-23`) est un **type générique** : `T` est un « trou » rempli plus tard.
`Paginated<Company>` est une page d'entreprises, `Paginated<Offer>` sera une page d'offres. On écrit le
type une seule fois.

Un module réutilise le schéma en l'étendant : `paginationQuerySchema.extend({ city, q })`
(`companies.schemas.ts:39`).

## La route de santé : `shared/http/health.routes.ts`

`GET /api/v1/health` répond `{ "status": "ok", "db": "up" }`, ou 503 si la base ne répond pas. Un hébergeur
ou un outil de surveillance l'appelle régulièrement pour savoir si l'API va bien.

La fonction qui teste la base est reçue **en option** (`health.routes.ts:4,11`). En test, on lui passe une
fonction qui échoue exprès, pour vérifier le 503 sans arrêter PostgreSQL (`app.ts:12,33`).

## Les logs

Fastify intègre **pino**, un logger qui écrit une ligne par événement (`app.ts:56-65`) :

- en développement, des lignes colorées et lisibles (`pino-pretty`) ;
- en production, du JSON, facile à analyser par des outils ;
- en test, rien du tout, pour garder une sortie lisible.
