# 4. Réponses, erreurs, validation, pagination, configuration

Tout ce qui est dans `apps/api/src/shared/` : le socle commun à tous les modules.

## Les trois principes (consigne du cours, section 5 du SPEC)

1. **Les succès sont renvoyés par les controllers** (R37).
2. **Une erreur vient toujours d'un service** (R38), y compris les erreurs de validation.
3. **Une erreur de la base n'est jamais renvoyée au client** (R39).

Et deux formats, les mêmes partout :

```json
// succès (R36)
{ "code": 200, "data": { "id": "…", "name": "Acme" } }

// liste (R40) : meta en plus
{ "code": 200, "data": [ … ], "meta": { "page": 1, "limit": 20, "total": 8 } }

// erreur (R30)
{ "code": 404, "message": "Company … not found", "errCode": "COMPANY_NOT_FOUND" }

// erreur de validation (R32) : fields en plus
{
  "code": 400,
  "message": "Invalid request data",
  "fields": { "name": "Too small: expected string to have >=1 characters", "website": "Invalid URL" },
  "errCode": "VALIDATION_ERROR"
}
```

- `code` répète le **statut HTTP**. C'est redondant avec l'en-tête HTTP, mais pratique : le front a tout
  dans le corps de la réponse.
- `message` est fait pour les **humains** et peut changer sans rien casser.
- `errCode` est fait pour les **programmes** : le front teste `errCode === 'COMPANY_NAME_TAKEN'` pour
  afficher « ce nom est déjà pris » sous le bon champ. Il ne doit donc **jamais changer**.

## Les succès : `shared/http/responses.ts`

Deux petites fonctions, utilisées par tous les controllers :

- `responses.ts:23-26` : `sendData(reply, data, statusCode = 200)` envoie `{ code, data }`.
  `statusCode = 200` est un **paramètre par défaut** : `sendData(reply, company)` envoie un 200, et
  `sendData(reply, company, 201)` un 201.
- `responses.ts:29-32` : `sendPage(reply, page)` envoie une liste avec son `meta`.

Une suppression ou un logout n'a rien à renvoyer : `sendData(reply, null)` donne
`{ "code": 200, "data": null }` (R29). On n'utilise plus `204 No Content`, pour que **tous** les succès
aient la même forme.

`SuccessBody<T>` (`:13-17`) est un **type générique** : `T` est un « trou » rempli plus tard.
`SuccessBody<CompanyResponse>` a un `data` qui est une entreprise.

**Qui a le droit d'utiliser ce fichier ?** Seulement les `*.controller.ts` : c'est ESLint qui le vérifie
(R37, voir le document 5). Un service renvoie des données simples, et ne sait pas qu'elles partiront en HTTP.

## Les erreurs

### Les classes d'erreur : `shared/http/errors.ts`

Le service ne connaît pas HTTP, mais il doit pouvoir dire « introuvable ». Il **lance** donc une erreur
métier :

```ts
throw new NotFoundError('COMPANY_NOT_FOUND', `Company ${id} not found`);
```

- `errors.ts:15-28` : `AppError` est une classe **abstraite** (on ne l'utilise jamais directement), dont
  héritent toutes les erreurs métier. Elle porte `statusCode`, `errCode` et, pour la validation, `fields`.
- `errors.ts:23-24` : l'option `cause` garde l'erreur d'origine (par exemple celle de la base). Elle part
  dans les logs, **jamais** dans la réponse (R33).
- `this.name = new.target.name` (`:25`) : le nom de l'erreur devient celui de la vraie classe
  (`NotFoundError`), ce qui rend les logs plus lisibles.

Chaque classe n'accepte **que les `errCode` de son statut** (le tableau R31) :

| Classe                    | HTTP | `errCode` acceptés                                                                          |
| ------------------------- | ---- | ------------------------------------------------------------------------------------------- |
| `ValidationError`         | 400  | `VALIDATION_ERROR` (toujours)                                                               |
| `UnauthorizedError`       | 401  | `INVALID_CREDENTIALS`, `INVALID_ACCESS_TOKEN`, `INVALID_REFRESH_TOKEN`, `ACCOUNT_NOT_FOUND` |
| `NotFoundError`           | 404  | `COMPANY_NOT_FOUND`                                                                         |
| `ConflictError`           | 409  | `EMAIL_ALREADY_USED`, `COMPANY_NAME_TAKEN`                                                  |
| `ServiceUnavailableError` | 503  | `DATABASE_UNAVAILABLE`                                                                      |

C'est fait avec un **type union** (`errors.ts:39-41`, `53`, `65`, `77`) :

```ts
export type ConflictCode = 'EMAIL_ALREADY_USED' | 'COMPANY_NAME_TAKEN';
```

« Un texte qui vaut exactement l'une de ces valeurs ». Si tu écris
`new ConflictError('COMPANY_NOT_FOUND', …)`, TypeScript refuse de compiler : impossible d'envoyer un 409
avec un code de 404. Une faute de frappe (`'COMPANY_NAME_TAKN'`) est refusée de la même façon.

Nouvelle syntaxe dans les constructeurs (`errors.ts:45-50`) :

```ts
constructor(
  readonly errCode: UnauthorizedCode,
  message: string,
) {
```

`readonly` **devant un paramètre** est un raccourci de TypeScript (une « propriété de paramètre ») : il
crée la propriété `this.errCode` et la remplit avec le paramètre, sans avoir à écrire
`this.errCode = errCode`.

### Le gestionnaire central : `shared/http/error-handler.ts`

Toute erreur lancée pendant une requête arrive dans `setErrorHandler` (`error-handler.ts:26`).
Il y a trois cas :

1. **Une erreur métier** (`AppError`, `:28-34`) : on renvoie son statut, son message, son `errCode` et ses
   `fields`. Si c'est une 5xx (base en panne), on l'écrit aussi dans les logs (`:30`).
2. **Une erreur de Fastify** avant notre code (`:37-41`) : on garde son statut 4xx, au même format (R35).
   `BAD_REQUEST` pour un 400 (JSON mal formé), `REQUEST_ERROR` pour les autres (corps trop gros → 413).
3. **Tout le reste** (`:45-46`) : c'est un bug ou une panne, y compris une erreur de base qu'aucun
   repository n'avait prévue. On écrit **tout** dans les logs, mais le client reçoit seulement
   `500 Internal server error` (R33, R39). Un message SQL ou une _stack trace_ donnerait des indices à un
   attaquant.

`:50-54` : une URL inconnue renvoie `404 ROUTE_NOT_FOUND`, au même format (R34).

`errorBody` (`:12-15`) n'ajoute `fields` que s'il existe : une erreur 404 n'a pas de `fields: undefined`
qui traîne.

**Pourquoi un seul endroit ?** Le format est garanti partout (R30), et personne n'écrit
`reply.status(404)` à la main.

### « Une erreur vient toujours d'un service » (R38)

Concrètement, **seuls** les fichiers `*.service.ts` importent les classes de `errors.ts`, et ESLint le
vérifie (document 5). Les trois erreurs créées par `error-handler.ts` (route inconnue, refus de Fastify,
bug) sont les seules exceptions : elles arrivent avant notre code, ou en dehors.

Ça a changé deux choses :

- **La validation est faite par le service** (section suivante).
- **Le 401 de l'access token est décidé par `identity.service.ts`.** Le hook `authenticate`
  (`modules/identity/identity.hooks.ts:12-14`) ne décide rien : il passe au service la vérification du
  jeton, et `checkAccessToken` (`identity.service.ts:116`) lance le 401 si elle échoue. Le détail est
  dans le document 6.

Importer **seulement un type** de `errors.ts` (`import type { ErrorFields }`) reste permis partout : un
type ne peut rien lancer.

### « Pas d'erreur de la base renvoyée au client » (R39) : `shared/db/errors.ts`

Exemple concret : deux requêtes créent l'entreprise `Acme` **au même instant**.

1. Les deux appellent `assertNameIsFree` : à ce moment, aucune `Acme` n'existe, donc les deux passent.
2. Les deux font l'`INSERT`. L'index unique de PostgreSQL sur `(user_id, lower(name))` accepte le premier et
   **refuse** le second.
3. Prisma lance alors une erreur avec le code `P2002` (« contrainte d'unicité violée »).

Avant, cette erreur remontait jusqu'au gestionnaire central et donnait un 500. Maintenant :

- `shared/db/errors.ts:13-15` : `isUniqueViolation(error)` reconnaît une erreur `P2002`.
- Le **repository** l'attrape et renvoie une valeur simple au lieu de planter
  (`companies.repository.ts:71-81`) :

  ```ts
  try {
    return await prisma.company.create({ data: { ...data, userId } });
  } catch (error) {
    if (isUniqueViolation(error)) return DUPLICATE_NAME; // refus prévu : on le signale
    throw error; // erreur imprévue : reste un 500 sans détail
  }
  ```

- Le **service** lance l'erreur métier habituelle (`companies.service.ts:49`) :

  ```ts
  if (created === DUPLICATE_NAME) throw nameTaken(input.name);
  ```

Résultat : le client reçoit le même `409 COMPANY_NAME_TAKEN` que d'habitude. Même mécanisme pour deux
inscriptions simultanées avec le même email (`identity.repository.ts`, `DUPLICATE_EMAIL` →
`409 EMAIL_ALREADY_USED`, `identity.service.ts:53`).

**Pourquoi le repository ne lance-t-il pas directement une `ConflictError` ?** Parce que l'erreur doit venir
du service (R38). Le repository sait seulement « la base a refusé un doublon », pas ce que ça veut dire
pour le métier. Le type de retour le dit clairement : `Promise<Company | typeof DUPLICATE_NAME>`, soit une
entreprise, soit le texte `'duplicate-name'`. TypeScript oblige alors le service à traiter les deux cas.

## La validation : `shared/validation/parse-input.ts`

Règle d'or : **ne jamais faire confiance à ce qu'envoie le client**.

Le controller passe la requête **telle quelle** au service (`request.body`, `request.params`,
`request.query`), et le service la vérifie en premier :

```ts
export async function createCompany(userId: string, rawBody: unknown): Promise<Company> {
  const input = parseInput(createCompanySchema, rawBody);
```

(`companies.service.ts:45-46`). `unknown` veut dire « ça peut être n'importe quoi ». TypeScript interdit
d'utiliser une valeur `unknown` avant de l'avoir vérifiée : on ne peut pas oublier la validation. Après
`parseInput`, `input` a le bon type (`{ name: string; city?: string | null; … }`).

Avantage : le service est protégé **quel que soit l'appelant**. Une future tâche planifiée ou l'extension
Chrome passera par les mêmes vérifications.

- `parse-input.ts:14-21` : `parseInput(schema, data)` vérifie les données avec un schéma Zod. Si c'est bon,
  il renvoie la version **nettoyée** (espaces retirés, valeurs par défaut, nombres convertis). Sinon, il
  lance une `ValidationError`.
- `parse-input.ts:33-61` : `describeIssues` transforme la liste des problèmes de Zod en
  `{ champ: message }` (R32) :
  - un champ imbriqué s'écrit avec des points : `address.city` (`:45`) ;
  - un champ inconnu apparaît sous son nom avec `Unknown field` (`:46-49`) ;
  - on garde seulement le premier message d'un champ (`:40-42`). `fields[name] ??= message` veut dire
    « mets `message` seulement s'il n'y a encore rien » ;
  - un problème qui ne vise aucun champ (`PATCH` avec `{}` → « At least one field is required ») devient le
    `message`, et `fields` est absent (`:57-59`).

`parse-input.ts` est le seul fichier hors des services qui lance une erreur. C'est un outil que les
services appellent : l'erreur part donc bien du service. ESLint l'autorise nommément.

## La pagination : `shared/http/pagination.ts`

Une liste peut contenir des milliers d'entreprises : on la renvoie **par pages**.

- `pagination.ts:13-16` : le schéma de `?page=&limit=`, avec les valeurs par défaut (page 1, 20 éléments)
  et un maximum de 100. Une valeur invalide donne un 400 : on ne la corrige pas en silence (R42).
- `pagination.ts:26-28` : `toSkipTake` traduit la page en langage de base de données. Page 3 de 20 →
  sauter 40 lignes (`skip`), en prendre 20 (`take`).
- `pagination.ts:31-33` : `paginated` construit `{ data, meta }`, que le controller envoie avec
  `sendPage` : `{ "code": 200, "data": [ … ], "meta": { "page": 3, "limit": 20, "total": 57 } }`.
  `total` permet au front de calculer le nombre de pages (57 / 20 → 3 pages).

Un module réutilise le schéma en l'étendant : `paginationQuerySchema.extend({ city, q })`
(`companies.schemas.ts:39`).

## La route de santé : `shared/health/`

`GET /api/v1/health` répond `{ "code": 200, "data": { "status": "ok", "db": "up" } }`, ou
`503 DATABASE_UNAVAILABLE` si la base ne répond pas. Un hébergeur ou un outil de surveillance l'appelle
régulièrement pour savoir si l'API va bien.

Elle suit les mêmes couches qu'un module, pour respecter R37 et R38 :

- `health.routes.ts:12-14` : la route ;
- `health.controller.ts:6-9` : appelle le service, envoie le succès avec `sendData` ;
- `health.service.ts:10-17` : essaie la base. Si elle ne répond pas, **le service** lance la
  `ServiceUnavailableError`, avec l'erreur d'origine en `cause` (pour les logs).

La fonction qui teste la base est reçue **en option**. En test, on lui passe une fonction qui échoue exprès,
pour vérifier le 503 sans arrêter PostgreSQL (`app.ts:15,41`).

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

`env.ts:39-48` : si une variable est mauvaise, l'API **refuse de démarrer** avec un message clair
(`DATABASE_URL: is required`). C'est mieux que démarrer puis planter plus tard, de façon incompréhensible
(R20).

Les variables des mails (`env.ts:27-29`, R177) ont toutes une valeur par défaut qui vise Mailpit (document 7) : rien à ajouter dans `.env` pour développer.

Les variables de l'authentification (`env.ts:17-24`, R110) suivent la même logique : `JWT_SECRET` n'a **pas de
valeur par défaut** et doit faire au moins 32 caractères (un secret court se devine), `JWT_ACCESS_TTL` vaut
`15m` par défaut et `REFRESH_TOKEN_TTL_DAYS` vaut `7`.

`env.ts:51` : la config est chargée une seule fois. Les autres fichiers font `import { config }` et
reçoivent des valeurs typées et sûres.

## Les logs

Fastify intègre **pino**, un logger qui écrit une ligne par événement (`app.ts:68-77`) :

- en développement, des lignes colorées et lisibles (`pino-pretty`) ;
- en production, du JSON, facile à analyser par des outils ;
- en test, rien du tout, pour garder une sortie lisible.
