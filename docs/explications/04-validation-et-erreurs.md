# 4. Réponses, erreurs, validation, pagination, configuration

Le socle commun à tous les modules, dans `apps/api/src/shared/`. Chaque morceau est rangé dans sa couche
(document 2) : les erreurs dans `domain/`, la validation et la pagination dans `application/`, la config
dans `infrastructure/`, les réponses HTTP dans `interface/http/`.

## Les trois principes (consigne du cours, section 5 du SPEC)

1. **Les succès sont renvoyés par les controllers** (R37).
2. **Une erreur vient toujours du domaine ou d'un cas d'usage** (R38), y compris les erreurs de validation.
3. **Une erreur de la base n'est jamais renvoyée au client** (R39).

Et deux formats, les mêmes partout, **ceux du support de cours** (section 5 du SPEC) :

```json
// succès (R36)
{ "data": { "id": "…", "name": "Acme" },
  "meta": { "requestId": "req_7f3c2c8a", "timestamp": "2026-11-25T10:00:00.000Z" } }

// liste (R40) : la pagination s'ajoute dans meta
{ "data": [ … ],
  "meta": { "requestId": "req_…", "timestamp": "…", "page": 1, "limit": 20, "total": 8 } }

// erreur (R30)
{ "code": "COMPANY_NOT_FOUND", "message": "Company … not found" }

// erreur de validation (R32) : fields = une liste de codes par champ
{ "code": "VALIDATION_ERROR", "message": "Invalid request data",
  "fields": { "name": ["too_small"], "website": ["invalid_format"], "colour": ["unknown_field"] } }

// erreur avec du contexte (R27) : details
{ "code": "PERMISSION_DENIED", "message": "…", "details": { "permission": "COMPANY_WRITE" } }
```

- Le **statut HTTP** n'est plus répété dans le corps : il est dans la ligne de statut (`HTTP/1.1 404`),
  comme dans le cours.
- `meta.requestId` est l'identifiant de la requête (R28) : le même que dans l'en-tête `x-request-id` et
  dans les logs. Un utilisateur qui signale un bug donne cet id, et on retrouve tout de suite ses lignes
  de log.
- `message` est fait pour les **humains** et peut changer sans rien casser.
- `code` est fait pour les **programmes** : le front teste `code === 'COMPANY_NAME_TAKEN'` pour
  afficher « ce nom est déjà pris ». Il ne doit donc **jamais changer**.
- `fields` donne des **codes** (`too_small`), pas des phrases : c'est le front qui choisit comment le dire
  (« Le nom est obligatoire »), dans sa langue.
- `details` donne un contexte sûr (jamais un secret) : la permission qui manque pour un 403, le nom déjà
  pris pour un 409 `COMPANY_NAME_TAKEN`.

## Les succès : `shared/interface/http/responses.ts`

Deux petites fonctions, utilisées par tous les controllers :

- `responses.ts:25-27` : `baseMeta(reply)` fabrique le `meta` commun : `requestId` (lu sur
  `reply.request.id`) et `timestamp` (l'heure en texte ISO).
- `responses.ts:33-36` : `sendData(reply, data, statusCode = 200)` envoie `{ data, meta }`.
  `statusCode = 200` est un **paramètre par défaut** : `sendData(reply, company)` envoie un 200, et
  `sendData(reply, company, 201)` un 201.
- `responses.ts:39-42` : `sendPage(reply, page)` envoie une liste ; `{ ...baseMeta(reply), ...page.meta }`
  **fusionne** les deux objets (le `...` copie toutes les clés de l'un, puis de l'autre).

Une suppression renvoie `{ "data": { "deleted": true }, "meta": … }` (R29), comme dans le cours. Un logout
n'a rien à dire : `sendData(reply, null)`. On n'utilise jamais `204 No Content`, pour que **tous** les
succès aient la même forme.

`SuccessBody<T>` (`:22`) est un **type générique** : `T` est un « trou » rempli plus tard.
`SuccessBody<CompanyResponse>` a un `data` qui est une entreprise. `SuccessMeta` (`:17-20`) utilise
`Partial<…>` : « les mêmes clés, mais toutes facultatives », car seule une liste a `page`, `limit`, `total`.

### L'identifiant de requête (R28)

- `shared/infrastructure/request-id.ts:9-11` : `newRequestId()` renvoie `req_` suivi de 8 caractères
  hexadécimaux tirés au hasard (`randomBytes(4)`).
- `app.ts:37` : `Fastify({ …, genReqId: newRequestId })` demande à Fastify d'utiliser cette fonction pour
  chaque requête. Fastify range l'id dans `request.id` et l'écrit dans chaque ligne de log (`reqId`).
- `app.ts:42` : un hook `onRequest` à la racine ajoute l'en-tête `x-request-id` à **toutes** les réponses,
  y compris les erreurs et les 404.

**Qui a le droit d'utiliser `responses.ts` ?** Seulement les `*.controller.ts` : c'est ESLint qui le
vérifie (R37, voir le document 5). Un cas d'usage renvoie des entités, et ne sait pas qu'elles partiront
en HTTP.

## Les erreurs

### Les classes d'erreur : `shared/domain/errors.ts`

Le cas d'usage ne connaît pas HTTP, mais il doit pouvoir dire « introuvable ». Il **lance** donc une erreur
métier. Chaque module range ses erreurs dans une petite fabrique, par exemple
`modules/companies/domain/company.errors.ts:10` (et `:14` pour `companyNameTaken(name)`, qui met le nom
dans `details`) :

```ts
export const companyNotFound = (id: string) =>
  new NotFoundError('COMPANY_NOT_FOUND', `Company ${id} not found`);
```

Ces erreurs sont dans le **domaine** : elles ne contiennent **aucun statut HTTP**. Elles disent seulement
quel **genre** de problème c'est.

- `errors.ts:24-25` : `ErrorKind`, la liste des genres : `validation`, `unauthorized`, `forbidden`,
  `not_found`, `conflict`, `unavailable`.
- `errors.ts:29-44` : `DomainError` est une classe **abstraite** (on ne l'utilise jamais directement), dont
  héritent toutes les erreurs métier. Elle porte `kind`, `code` et, si besoin, `fields` (validation) et
  `details` (contexte, R27).
- `errors.ts:37-39` : l'option `cause` garde l'erreur d'origine (par exemple celle de la base). Elle part
  dans les logs, **jamais** dans la réponse (R33).
- `this.name = new.target.name` (`:40`) : le nom de l'erreur devient celui de la vraie classe
  (`NotFoundError`), ce qui rend les logs plus lisibles.

**Différence avec le cours** : la `DomainError` du support porte un `statusCode` (404…). Ici, elle porte
un `kind` (`not_found`), et c'est la couche HTTP qui le traduit. Raison : la clean architecture veut un
domaine qui ne connaît pas HTTP (R38). Le résultat envoyé au client est le même.

Chaque classe n'accepte **que les `code` de son genre** (le tableau R31) :

| Classe              | Genre (`kind`) | HTTP | `code` acceptés                                                                                                     |
| ------------------- | -------------- | ---- | ------------------------------------------------------------------------------------------------------------------- |
| `ValidationError`   | `validation`   | 400  | `VALIDATION_ERROR` (toujours)                                                                                       |
| `UnauthorizedError` | `unauthorized` | 401  | `INVALID_CREDENTIALS`, `INVALID_ACCESS_TOKEN`, `INVALID_REFRESH_TOKEN`, `REFRESH_TOKEN_REUSED`, `ACCOUNT_NOT_FOUND` |
| `ForbiddenError`    | `forbidden`    | 403  | `PERMISSION_DENIED`, `ACCOUNT_SUSPENDED` (document 9)                                                               |
| `NotFoundError`     | `not_found`    | 404  | `COMPANY_NOT_FOUND`, `USER_NOT_FOUND`                                                                               |
| `ConflictError`     | `conflict`     | 409  | `EMAIL_ALREADY_USED`, `COMPANY_NAME_TAKEN`, `CANNOT_CHANGE_OWN_ROLE`                                                |
| `UnavailableError`  | `unavailable`  | 503  | `DATABASE_UNAVAILABLE`                                                                                              |

La colonne HTTP n'est **pas** dans ce fichier : c'est le gestionnaire central qui la décide (section
suivante).

Les codes acceptés sont un **type union** (`errors.ts:55-60`, `73`, `91`, `103`, `116`) :

```ts
export type NotFoundCode = 'COMPANY_NOT_FOUND' | 'USER_NOT_FOUND';
```

« Un texte qui vaut exactement l'une de ces valeurs ». Si tu écris
`new NotFoundError('EMAIL_ALREADY_USED', …)`, TypeScript refuse de compiler. Une faute de frappe
(`'COMPANY_NAME_TAKN'`) est refusée de la même façon.

Nouvelle syntaxe dans les constructeurs (`errors.ts:65-68`) :

```ts
constructor(
  readonly code: UnauthorizedCode,
  message: string,
) {
```

`readonly` **devant un paramètre** est un raccourci de TypeScript (une « propriété de paramètre ») : il
crée la propriété `this.code` et la remplit avec le paramètre, sans avoir à écrire
`this.code = code`.

### Le gestionnaire central : `shared/interface/http/error-handler.ts`

C'est ici, et **seulement ici**, qu'un genre d'erreur devient un statut HTTP (R38) :

```ts
const HTTP_STATUS: Record<ErrorKind, number> = {
  validation: 400,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  unavailable: 503,
};
```

(`error-handler.ts:26-33`). `Record<ErrorKind, number>` veut dire « un objet qui a **une clé par genre**,
chacune avec un nombre ». Si on ajoute un genre dans le domaine sans lui donner de statut, TypeScript
refuse de compiler. `httpStatusOf(error)` (`:36-38`) lit ce tableau.

**Pourquoi séparer ?** Le domaine reste utilisable sans HTTP : une tâche planifiée qui reçoit une
`NotFoundError` sait ce qui s'est passé sans parler de « 404 ».

Toute erreur lancée pendant une requête arrive dans `setErrorHandler` (`error-handler.ts:61`).
Il y a trois cas :

1. **Une erreur métier** (`instanceof DomainError`, `:63-68`) : on renvoie le statut de son genre, son
   `code`, son message, ses `fields` et ses `details`. Si c'est une 5xx (base en panne), on l'écrit aussi
   dans les logs (`:66`).
2. **Une erreur de Fastify** avant notre code (`:71-75`) : on garde son statut 4xx, au même format (R35).
   `BAD_REQUEST` pour un 400 (JSON mal formé), `REQUEST_ERROR` pour les autres (corps trop gros → 413).
3. **Tout le reste** (`:79-80`) : c'est un bug ou une panne, y compris une erreur de base qu'aucun
   adaptateur n'avait prévue. On écrit **tout** dans les logs, mais le client reçoit seulement
   `500 Internal server error` (R33, R39). Un message SQL ou une _stack trace_ donnerait des indices à un
   attaquant.

`:84-88` : une URL inconnue renvoie `404 ROUTE_NOT_FOUND`, au même format (R34).

`errorBody` (`:41-50`) n'ajoute `fields` et `details` que s'ils existent : une erreur 404 n'a pas de
`fields: undefined` qui traîne.

**Pourquoi un seul endroit ?** Le format est garanti partout (R30), et personne n'écrit
`reply.status(404)` à la main.

### « Une erreur vient toujours du domaine ou d'un cas d'usage » (R38)

Concrètement, **seuls** les fichiers de `domain/` et `application/` importent les classes de `errors.ts`
(ou les fabriques `*.errors.ts`), et ESLint le vérifie (document 5). Un controller, un presenter ou un
adaptateur Prisma ne peut pas en lancer. Les trois erreurs créées par `error-handler.ts` (route inconnue,
refus de Fastify, bug) sont les seules exceptions : elles arrivent avant notre code, ou en dehors.

Deux conséquences :

- **La validation est faite par le cas d'usage** (section suivante).
- **Le 401 de l'access token est décidé par le cas d'usage `checkAccessToken`.** Le hook `authenticate`
  (`modules/identity/interface/http/identity.hooks.ts:13`) ne décide rien : il lui passe la vérification
  du jeton, et `checkAccessToken` lance le 401 (ou le 403 d'un compte suspendu) si elle échoue. Le détail
  est dans les documents 6 et 9.
- **Le 403 d'une permission manquante est décidé par chaque cas d'usage**, avec `requirePermission`
  (`shared/domain/permissions.ts`, document 9).

Importer **seulement un type** de `errors.ts` (`import type { ErrorFields }`) reste permis partout : un
type ne peut rien lancer.

### « Pas d'erreur de la base renvoyée au client » (R39) : `shared/infrastructure/db/errors.ts`

Exemple concret : deux requêtes créent l'entreprise `Acme` **au même instant**.

1. Les deux appellent `assertNameIsFree` : à ce moment, aucune `Acme` n'existe, donc les deux passent.
2. Les deux font l'`INSERT`. L'index unique de PostgreSQL sur `(user_id, lower(name))` accepte le premier et
   **refuse** le second.
3. Prisma lance alors une erreur avec le code `P2002` (« contrainte d'unicité violée »).

Sans précaution, cette erreur remonterait jusqu'au gestionnaire central et donnerait un 500. À la place :

- `shared/infrastructure/db/errors.ts:14` : `isUniqueViolation(error)` reconnaît une erreur `P2002`.
- L'**adaptateur Prisma** l'attrape et renvoie une valeur simple au lieu de planter
  (`modules/companies/infrastructure/prisma-company.repository.ts:68`) :

  ```ts
  try {
    await prisma.company.create({ data: { ...company } });
  } catch (error) {
    if (isUniqueViolation(error)) return DUPLICATE_NAME; // refus prévu : on le signale
    throw error; // erreur imprévue : reste un 500 sans détail
  }
  ```

- Le **cas d'usage** lance l'erreur métier habituelle
  (`modules/companies/application/use-cases/create-company.ts:32`) :

  ```ts
  if ((await companies.insert(company)) === DUPLICATE_NAME) throw companyNameTaken(fields.name);
  ```

Résultat : le client reçoit le même `409 COMPANY_NAME_TAKEN` que d'habitude. Même mécanisme pour deux
inscriptions simultanées avec le même email (`modules/identity/infrastructure/prisma-user.repository.ts:28`
renvoie `DUPLICATE_EMAIL`, `modules/identity/application/use-cases/register.ts:24` lance
`409 EMAIL_ALREADY_USED`).

**Pourquoi l'adaptateur ne lance-t-il pas directement une `ConflictError` ?** Parce que l'erreur doit venir
du métier (R38). L'adaptateur sait seulement « la base a refusé un doublon », pas ce que ça veut dire
pour le métier. Le **port** le dit dans son type de retour (`application/company.repository.ts:39`) :
`Promise<void | typeof DUPLICATE_NAME>`, soit rien (c'est enregistré), soit le texte `'duplicate-name'`.
TypeScript oblige alors le cas d'usage à traiter les deux cas.

## La validation : `shared/application/parse-input.ts`

Règle d'or : **ne jamais faire confiance à ce qu'envoie le client**.

Le controller passe la requête **telle quelle** au cas d'usage (`request.body`, `request.params`,
`request.query`), et le cas d'usage la vérifie en premier :

```ts
return async function createCompany(actor: Actor, rawBody: unknown): Promise<Company> {
  requirePermission(actor, PERMISSIONS.COMPANY_WRITE); // le droit d'abord (R309, document 9)
  const { userId } = actor;
  const fields = parseInput(createCompanySchema, rawBody);
```

(`modules/companies/application/use-cases/create-company.ts:24-26`). `unknown` veut dire « ça peut être
n'importe quoi ». TypeScript interdit d'utiliser une valeur `unknown` avant de l'avoir vérifiée : on ne
peut pas oublier la validation. Après `parseInput`, `fields` a le bon type, avec des **objets valeur**
(`name` est un `CompanyName`, document 2) : le domaine ne reçoit que des valeurs vérifiées.

Avantage : le métier est protégé **quel que soit l'appelant**. Une future tâche planifiée ou l'extension
Chrome passera par les mêmes vérifications.

Les schémas d'entrée (`application/companies.schemas.ts`) sont construits avec les objets valeur du
domaine : la règle « 200 caractères » est écrite une seule fois, dans `domain/company.ts` (R181).

- `parse-input.ts:14-21` : `parseInput(schema, data)` vérifie les données avec un schéma Zod. Si c'est bon,
  il renvoie la version **nettoyée** (espaces retirés, valeurs par défaut, nombres convertis). Sinon, il
  lance une `ValidationError` (`:18`).
- `parse-input.ts:36-65` : `describeIssues` transforme la liste des problèmes de Zod en
  `{ champ: [codes] }` (R32), comme le cours (`{ availabilities: ['duplicate_entry'] }`) :
  - le code est celui de Zod (`too_small`, `too_big`, `invalid_type`, `invalid_format`…) (`:55`) ;
  - un champ imbriqué s'écrit avec des points : `address.city` (`:49`) ;
  - un champ inconnu reçoit `unknown_field` (`:50-53`) ;
  - `addField` (`:43-46`) ajoute un code une seule fois par champ. `fields[name] ??= []` veut dire
    « crée la liste seulement s'il n'y a encore rien » ;
  - un problème qui ne vise aucun champ (`PATCH` avec `{}` → « At least one field is required ») devient le
    `message`, et `fields` est absent (`:61-63`).

`parse-input.ts` est dans `shared/application/` : c'est un outil que les cas d'usage appellent, l'erreur
part donc bien du métier.

## La pagination

Une liste peut contenir des milliers d'entreprises : on la renvoie **par pages**. Le sujet est coupé en
deux, selon les couches :

- `shared/application/pagination.ts:13` : le schéma de `?page=&limit=`, avec les valeurs par défaut (page 1,
  20 éléments) et un maximum de 100. Une valeur invalide donne un 400 : on ne la corrige pas en silence (R42).
- `shared/application/pagination.ts:28` : `paginated` construit `{ data, meta }`, que le controller envoie
  avec `sendPage` : `{ "data": [ … ], "meta": { "requestId": …, "timestamp": …, "page": 3, "limit": 20, "total": 57 } }`.
  `total` permet au front de calculer le nombre de pages (57 / 20 → 3 pages).
- `shared/infrastructure/db/pagination.ts:8` : `toSkipTake` traduit la page en langage de base de données.
  Page 3 de 20 → sauter 40 lignes (`skip`), en prendre 20 (`take`). C'est un détail de Prisma, donc il est
  dans l'infrastructure : le cas d'usage ne parle que de « page » et de « limite ».

Un module réutilise le schéma en l'étendant : `paginationQuerySchema.extend({ city, q })`
(`modules/companies/application/companies.schemas.ts:41`).

## La route de santé : le module `health`

`GET /api/v1/health` répond `{ "data": { "status": "ok", "db": "up" }, "meta": … }`, ou
`503 DATABASE_UNAVAILABLE` si la base ne répond pas. Un hébergeur ou un outil de surveillance l'appelle
régulièrement pour savoir si l'API va bien.

C'est le plus petit module (R10, R187), donc un bon exemple des couches :

- `application/database-ping.ts` : le port `DatabasePing`, une simple fonction `() => Promise<void>` ;
- `application/use-cases/check-health.ts:14-23` : le cas d'usage. Si le ping échoue, il lance la
  `UnavailableError`, avec l'erreur d'origine en `cause` (pour les logs) ;
- `infrastructure/prisma-database-ping.ts` : l'adaptateur (`SELECT 1`) ;
- `interface/http/health.routes.ts:12` et `health.controller.ts:12` : la route et le controller ;
- `health.module.ts:11-16` : la composition.

Le ping est un port, donc il se remplace facilement. En test, `buildApp({ pingDatabase })` en donne un qui
échoue exprès, pour vérifier le 503 sans arrêter PostgreSQL (`app.ts:16,41`).

## La configuration : `shared/infrastructure/config/env.ts`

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

`env.ts:51` : la config est chargée une seule fois. Elle est dans l'infrastructure : **seuls** les fichiers
de composition (`*.module.ts`, `app.ts`) et les adaptateurs l'importent (R17). Un cas d'usage reçoit la
valeur dont il a besoin en paramètre (`sessionTtlDays`, `mailFrom`…), il ne lit jamais la config lui-même.

## Les logs

Fastify intègre **pino**, un logger qui écrit une ligne par événement (`app.ts:73-82`) :

- en développement, des lignes colorées et lisibles (`pino-pretty`) ;
- en production, du JSON, facile à analyser par des outils ;
- en test, rien du tout, pour garder une sortie lisible.
