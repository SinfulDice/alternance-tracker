# 6. Authentification avec JWT

> Codée le 2026-11-18. Règles : `SPEC.md`, section 11 (R110 à R161). Tests :
> `apps/api/src/modules/identity/identity.test.ts` (intégration), `domain/identity.domain.test.ts` et
> `application/use-cases/identity.use-cases.test.ts` (unitaires), la fin de `companies.test.ts` (isolation).
> Passée en clean architecture le 2026-11-25 (document 2). Chemins depuis `apps/api/src/modules/identity/`
> sauf mention contraire.

## Deux questions différentes

- **Authentification** : _qui es-tu ?_ On le prouve avec un email et un mot de passe.
- **Autorisation** : _qu'as-tu le droit de faire ?_ Ici, la règle est simple : chacun ne voit et ne
  modifie **que ses propres données** (isolation).

## Le problème : HTTP oublie tout

Chaque requête HTTP est indépendante : le serveur ne se souvient pas que tu t'es connecté il y a 2 minutes.
Il faut donc que **chaque requête** prouve qui l'envoie. Renvoyer le mot de passe à chaque fois serait
dangereux et lent. À la place, le serveur donne un **jeton** (_token_) après la connexion.

## Le JWT (JSON Web Token)

Un JWT est un texte en trois parties séparées par des points :

```
eyJhbGciOiJIUzI1NiJ9 . eyJzdWIiOiI0MmYzLi4uIiwiZXhwIjoxNzYzNDc4MDAwfQ . 4pZ8…signature…
      en-tête                          contenu (payload)                     signature
```

- L'**en-tête** dit comment c'est signé (`HS256`).
- Le **contenu** est du JSON simplement encodé en base64 :
  `{ "sub": "42f3…", "iat": 1763477100, "exp": 1763478000 }`. `sub` (_subject_) est l'id de l'utilisateur,
  `iat` (_issued at_) la date de création, `exp` la date d'expiration (en secondes).
- La **signature** est calculée à partir de l'en-tête, du contenu et d'une **clé secrète** que seul le
  serveur connaît (`JWT_SECRET`, R110).

⚠ Le contenu n'est **pas chiffré** : n'importe qui peut le lire (essaie sur jwt.io). On n'y met donc
jamais de mot de passe ni de donnée privée. Par contre, il est **infalsifiable** : si quelqu'un change
`sub` pour se faire passer pour un autre, la signature ne correspond plus et le serveur refuse.

**L'intérêt** : pour vérifier le jeton, le serveur recalcule la signature. Il n'a **pas besoin de
consulter la base** pour savoir qui tu es.

Le test `forgeJwt` (`identity.test.ts`) fabrique un JWT **à la main** en quelques lignes, avec
`createHmac('sha256', secret)`. C'est la meilleure façon de voir qu'il n'y a rien de magique.

## Access token et refresh token

Le défaut du JWT : une fois donné, il reste valable jusqu'à `exp`, même si on veut le révoquer. On combine
donc deux jetons :

|             | **Access token**                | **Refresh token**                          |
| ----------- | ------------------------------- | ------------------------------------------ |
| Forme       | JWT signé                       | suite aléatoire de 32 octets (R114)        |
| Durée       | **15 minutes** (R110)           | **7 jours** (R110)                         |
| Sert à      | chaque requête vers l'API       | seulement à obtenir un nouvel access token |
| Voyage dans | `Authorization: Bearer <jeton>` | un **cookie httpOnly** (R125)              |
| Vérifié     | par la signature, sans la base  | **en base** (donc révocable : vrai logout) |

S'il est volé, l'access token ne sert que 15 minutes. Le refresh token est puissant, mais il est bien
protégé (cookie illisible par JavaScript) et on peut le supprimer en base.

**Conséquence à connaître** : après un logout, l'access token déjà donné marche **encore** jusqu'à son
expiration (15 minutes au plus). Le logout ferme la session, pas les jetons déjà en circulation. C'est le
compromis des JWT : on gagne une vérification sans base, on perd la révocation immédiate. D'où la durée
courte.

## Le parcours complet

```
1. POST /auth/register  ou  POST /auth/login   { email, password }
     ← 201/200 { data: { user, accessToken }, meta }   + cookie refresh_token

2. GET /api/v1/companies
     Authorization: Bearer <accessToken>
     ← 200 (seulement MES entreprises)

3. … 15 minutes plus tard, le même appel …
     ← 401 { code: INVALID_ACCESS_TOKEN, … }   (jeton expiré)

4. POST /auth/refresh    (le navigateur envoie le cookie tout seul)
     ← 200 { data: { accessToken }, meta }  + NOUVEAU cookie ; l'ancien est marqué « utilisé »

5. on refait l'appel de l'étape 2 avec le nouveau jeton → 200

6. POST /auth/logout  → toute la famille du jeton est supprimée en base, le cookie effacé
     ← 200 { data: null, meta }
```

Pour essayer avec `curl` (`-c` enregistre les cookies dans un fichier, `-b` les renvoie) :

```bash
curl -c cookies.txt -H 'content-type: application/json' \
  -d '{"email":"demo@example.com","password":"demo-password"}' \
  http://localhost:3000/api/v1/auth/login
curl -H "Authorization: Bearer <accessToken reçu>" http://localhost:3000/api/v1/companies
curl -b cookies.txt -c cookies.txt -X POST http://localhost:3000/api/v1/auth/refresh
```

## Le code, pièce par pièce

### Les bibliothèques

| Paquet            | Rôle                                                                     | Couche            |
| ----------------- | ------------------------------------------------------------------------ | ----------------- |
| `@fastify/jwt`    | plugin officiel : `reply.jwtSign()` signe, `request.jwtVerify()` vérifie | `interface/`      |
| `@fastify/cookie` | `request.cookies` pour lire, `reply.setCookie()` pour écrire             | `interface/`      |
| `argon2`          | hache et vérifie les mots de passe (code natif en C, très rapide)        | `infrastructure/` |
| `node:crypto`     | jetons aléatoires et empreintes SHA-256                                  | `infrastructure/` |

`argon2` contient du code natif compilé à l'installation : il a fallu l'autoriser dans
`pnpm-workspace.yaml` (`allowBuilds`), sinon pnpm bloque son script d'installation.

### Le module, couche par couche

```
modules/identity/
├── domain/
│   ├── user.ts                  entité User, objets valeur Email, UserName, Password, PasswordHash
│   ├── session.ts               entité Session, openSession(), isSessionExpired()
│   └── identity.errors.ts       invalidCredentials(), emailAlreadyUsed()…
├── application/
│   ├── user.repository.ts       PORT : lire/écrire les utilisateurs
│   ├── session.repository.ts    PORT : lire/écrire/supprimer les sessions
│   ├── password-hasher.ts       PORT : hacher et vérifier un mot de passe
│   ├── token-generator.ts       PORT : tirer un refresh token, calculer son empreinte
│   ├── identity.deps.ts         la liste de tous les ports du module
│   ├── identity.schemas.ts      ce que les cas d'usage acceptent
│   ├── identity.helpers.ts      startSession(), loadUser()
│   └── use-cases/               register, login, refresh-session, logout,
│                                check-access-token, get-me, update-me
├── infrastructure/
│   ├── prisma-user.repository.ts, prisma-session.repository.ts
│   ├── argon2-password-hasher.ts
│   └── crypto-token-generator.ts
├── interface/http/
│   ├── identity.routes.ts       authRoutes (public) et meRoutes (protégé)
│   ├── identity.controller.ts   signe l'access token, écrit le cookie
│   ├── identity.hooks.ts        le hook authenticate des routes protégées
│   ├── identity.cookies.ts      nom et options du cookie (R125)
│   └── identity.presenter.ts    l'utilisateur renvoyé, SANS passwordHash (R112)
└── identity.module.ts           la composition
```

**Les objets valeur** (`domain/user.ts`) : l'email est nettoyé **avant** d'être vérifié (`user.ts:15`) :
`z.string().trim().toLowerCase().pipe(z.email())`. `.pipe()` passe le texte nettoyé à un deuxième
schéma. Ainsi `" Ana@Mail.COM "` devient `"ana@mail.com"`, et deux écritures du même email ne peuvent pas
créer deux comptes (R121, R122).

`PasswordHash` (`user.ts:39`) est une marque **sans schéma** : `string & z.$brand<'PasswordHash'>`. On ne
peut en obtenir un qu'en passant par le port `PasswordHasher`. Résultat : écrire par erreur
`passwordHash: input.password` **ne compile pas** (R182). Le compilateur empêche d'enregistrer un mot de
passe en clair.

**Les ports** sont de simples types. Par exemple `application/password-hasher.ts:7` :

```ts
export type PasswordHasher = {
  hash(password: Password): Promise<PasswordHash>;
  verify(passwordHash: PasswordHash, password: string): Promise<boolean>;
  dummyHash(): Promise<PasswordHash>;
};
```

Le cas d'usage `login` ne sait pas qu'argon2 existe. En test unitaire, on lui donne un faux hacheur qui
répond en un instant (`test/fakes/identity-fakes.ts`, document 5).

**La composition** (`identity.module.ts:23-45`) donne les vrais adaptateurs aux cas d'usage (`prismaUserRepository`,
`argon2PasswordHasher`, `cryptoTokenGenerator`, le bus d'événements, `config.REFRESH_TOKEN_TTL_DAYS`…),
puis renvoie à `app.ts` : `authRoutes`, `meRoutes`, `adminRoutes` (document 9) et le hook `authenticate`.

### Le branchement : `shared/interface/http/auth.ts`

- `auth.ts:12-17` : **declaration merging**. On _ajoute_ nos types à ceux de `@fastify/jwt`, pour que
  TypeScript sache qu'un jeton contient `{ sub: string }`. Sans ça, `request.user.sub` serait de type
  inconnu. Même chose pour Fastify (`auth.ts:21-25`) : chaque requête peut porter un `actor`.
- `auth.ts:40-50` : `registerAuth(app, { secret, accessTokenTtl })` enregistre les deux plugins pour toute
  l'app. Il **reçoit** le secret au lieu de lire la config : l'interface n'importe pas l'infrastructure
  (R12), c'est `app.ts` qui fait le lien. `sign` fixe l'algorithme (HS256) et la durée.
  `verify: { algorithms: ['HS256'] }` **refuse tout autre algorithme**. Une attaque classique envoie un
  jeton marqué `"alg": "none"` (non signé) : il est refusé (testé dans R141).
- `auth.ts:61-64` : `currentActor(request)`, l'utilisateur connecté et ses permissions (document 9).

### Le hook qui protège les routes : `interface/http/identity.hooks.ts`

Une erreur vient toujours du métier (R38, document 4). Le hook ne décide donc rien lui-même :

```ts
export function makeAuthenticate(checkAccessToken: IdentityUseCases['checkAccessToken']) {
  return async function authenticate(request: FastifyRequest): Promise<void> {
    request.actor = await checkAccessToken(() => request.jwtVerify());
  };
}
```

(`identity.hooks.ts:13-17`). C'est encore une factory : elle reçoit le cas d'usage et renvoie le hook.
`() => request.jwtVerify()` est une **fonction qu'on passe sans l'appeler** : le cas d'usage l'appellera
lui-même. `jwtVerify()` lit l'en-tête `Authorization: Bearer …`, vérifie la signature et l'expiration,
puis remplit `request.user`. Le cas d'usage renvoie l'**acteur**, que le hook range dans `request.actor`.

`checkAccessToken` (`application/use-cases/check-access-token.ts:18-33`) appelle cette vérification dans un
`try`. Quelle que soit l'erreur, il lance `invalidAccessToken()` → 401 `INVALID_ACCESS_TOKEN` au format
standard (R141). Puis il relit le compte en base : disparu → 401 `ACCOUNT_NOT_FOUND`, suspendu → 403
`ACCOUNT_SUSPENDED`, sinon il renvoie `{ userId, permissions }` (R305, R306, document 9). Le cas d'usage reste sans `request` ni `reply` : il reçoit juste « une vérification à
faire ».

### Quelles routes sont protégées : `app.ts`

```ts
api.register(health.routes); // public
api.register(identity.authRoutes, { prefix: '/auth' }); // public
api.register(async (protectedApi) => {
  protectedApi.addHook('onRequest', identity.authenticate);
  protectedApi.register(identity.meRoutes, { prefix: '/me' });
  protectedApi.register(identity.adminRoutes, { prefix: '/admin' });
  protectedApi.register(companies.routes, { prefix: '/companies' });
});
```

(`app.ts:50-61`). C'est l'**encapsulation** de Fastify : chaque `register` crée un « contexte », et un hook
ajouté dans un contexte ne s'applique **qu'aux routes de ce contexte**. Tout ce qui est enregistré dans
`protectedApi` exige un jeton (R140). Un futur module `offers` y sera ajouté avec une ligne, et il sera
protégé automatiquement : impossible d'oublier.

`onRequest` est le tout premier moment du traitement, avant même la lecture du corps : une requête sans
jeton est refusée sans rien faire d'autre.

### Qui fait quoi entre cas d'usage et controller ?

Les cas d'usage décident **qui** est authentifié et gèrent les sessions. Ils renvoient un `SignedIn`
(`application/identity.deps.ts:24`) : l'utilisateur et le refresh token. Le controller s'occupe de la façon
dont l'identité **voyage en HTTP** : il signe l'access token (`reply.jwtSign`) et écrit le cookie
(`reply.setCookie`), voir `interface/http/identity.controller.ts:30-34`. Signer un JWT, c'est du HTTP :
c'est pour ça que ça reste dans `interface/`.

**Les erreurs du module** sont dans `domain/identity.errors.ts`, chacune avec son `code` (R31) :
`INVALID_CREDENTIALS` (mauvais login), `INVALID_ACCESS_TOKEN`, `INVALID_REFRESH_TOKEN`, `ACCOUNT_NOT_FOUND`
(jeton valide mais compte supprimé), toutes de genre `unauthorized` (401), et `EMAIL_ALREADY_USED`, de
genre `conflict` (409). Comme pour `companies`, deux inscriptions simultanées avec le même email ne donnent
jamais de 500 : l'index unique refuse la deuxième, l'adaptateur répond `DUPLICATE_EMAIL`
(`infrastructure/prisma-user.repository.ts:28`) et `register` lance le 409
(`application/use-cases/register.ts:24`, R39).

### L'inscription : `application/use-cases/register.ts`

```ts
const input = parseInput(registerSchema, rawBody);                  // valider (R121)
if (await deps.users.findByEmail(input.email)) throw emailAlreadyUsed();
const user = registerUser({ id: deps.ids.newId(), …,                // le domaine construit
  passwordHash: await deps.hasher.hash(input.password), now: deps.clock.now() });
if ((await deps.users.insert(user)) === DUPLICATE_EMAIL) throw emailAlreadyUsed();
const refreshToken = await startSession(deps, user.id);             // connecté tout de suite (R120)
deps.events.publish('user.registered', { userId: user.id, email: user.email, name: user.name });
```

(`register.ts:12-28`, raccourci). L'événement n'est publié **qu'à la fin**, une fois que tout a réussi
(R171, document 7).

### Le mot de passe : argon2

```ts
const hash = await argon2.hash('mon-mot-de-passe', { type: argon2.argon2id });
// "$argon2id$v=19$m=65536,t=3,p=4$Qx…$7a…"   ← enregistré en base
await argon2.verify(hash, 'mon-mot-de-passe'); // true
await argon2.verify(hash, 'autre'); // false
```

(`infrastructure/argon2-password-hasher.ts:10-19`, l'adaptateur du port `PasswordHasher`). À retenir :

- Un hash est **à sens unique** : on ne peut pas retrouver le mot de passe à partir de lui. À la
  connexion, on hache ce qui est tapé et on compare (`argon2.verify`, `:19`).
- argon2 est **lent exprès** (et gourmand en mémoire : `m=65536` = 64 Mo). Quelqu'un qui volerait la base
  ne pourrait tester que peu de mots de passe par seconde. Les hachages rapides (MD5, SHA-256) sont donc
  interdits pour les mots de passe.
- Chaque hash contient un **sel** aléatoire : deux personnes avec le même mot de passe ont des hash
  différents.

### Le login ne doit rien révéler : `application/use-cases/login.ts`

- Email inconnu **ou** mauvais mot de passe → la **même** réponse, `401 INVALID_CREDENTIALS`, message
  `Invalid email or password` (R124, `login.ts:20`). Un compte suspendu reçoit un 403, mais **seulement après** le bon mot de
  passe (R307, `login.ts:22`).
  Sinon, un attaquant pourrait tester quels emails ont un compte.
- Plus subtil, le **temps de réponse** : vérifier un mot de passe avec argon2 prend environ 50 ms. Si l'API
  répondait tout de suite pour un email inconnu, il suffirait de chronométrer pour savoir si un compte
  existe. Donc, même quand l'email est inconnu, on vérifie le mot de passe contre un faux hash
  (`login.ts:17`, `dummyHash`) : la réponse prend le même temps. L'adaptateur argon2 calcule ce faux hash
  une seule fois et le garde (`argon2-password-hasher.ts:20-23`). Le test unitaire vérifie que `dummyHash`
  est bien appelé pour un email inconnu.

### Les sessions (refresh tokens)

Une session est une **entité** du domaine (`domain/session.ts:14-22`, R184) : `id`, `userId`, `familyId`,
`tokenHash`, `usedAt`, `expiresAt`, `createdAt`. Une ligne = **un** refresh token.

- `openSession` (`session.ts:32-48`) calcule `expiresAt` = maintenant + 7 jours. `now` est **donné** par
  l'horloge (port `Clock`) : en test, on sait exactement quand elle expire. Sans `familyId` (une connexion),
  la famille prend l'id de la session elle-même (`:43`) : c'est le début d'une nouvelle famille.
- `isSessionExpired` (`session.ts:52`) : expirée **à partir** de `expiresAt` (`<=`). `isSessionUsed`
  (`:57-58`) : `usedAt` n'est pas vide.
- `startSession` (`application/identity.helpers.ts:19-38`) assemble le tout : effacer d'abord les jetons
  expirés de l'utilisateur (`:25`, R138 : la table ne grossit pas sans fin), tirer un jeton, calculer son
  empreinte, ouvrir la session, l'enregistrer, renvoyer le jeton **en clair** (il ne sera donné qu'une fois,
  au navigateur).
- L'adaptateur `crypto-token-generator.ts:7` : `randomBytes(32)` tire 32 octets **vraiment** aléatoires
  (générateur cryptographique), encodés en `base64url` (des caractères qu'on peut mettre dans un cookie).
  En base, on n'enregistre que l'**empreinte** SHA-256 (`fingerprint`, `:13`).
- Pourquoi SHA-256 est correct ici, alors qu'il est interdit pour les mots de passe ? Un mot de passe
  humain se devine (dictionnaire), donc il faut un hachage lent. 32 octets aléatoires, c'est 2²⁵⁶
  possibilités : impossible à deviner, même vite. L'empreinte protège seulement en cas de fuite de la base.

### Les familles (R135)

Une **famille** est la chaîne des jetons d'**une** connexion : le jeton du login, puis celui qui l'a
remplacé, puis le suivant… Tous ont le même `familyId`.

```
login sur l'ordinateur → A1 ─refresh→ A2 ─refresh→ A3     famille A
login sur le téléphone → B1 ─refresh→ B2                  famille B
```

Se connecter sur le téléphone ne déconnecte pas l'ordinateur (R134) : ce sont deux familles. Le logout
(`use-cases/logout.ts:11-12`) supprime **toute** la famille du jeton (R133), donc seulement cet appareil.

En base, la colonne `family_id` a un index (`prisma/schema.prisma`, `@@index([familyId])`), car on
supprime souvent « toute la famille X ». La migration `20261125152936_refresh_token_families` a été
retouchée à la main : les jetons déjà en base reçoivent leur propre id comme famille, avant que la colonne
devienne obligatoire.

### La rotation et le rejeu : `application/use-cases/refresh-session.ts`

À chaque `/auth/refresh`, un nouveau jeton est donné, et l'ancien n'est **pas supprimé** : il est marqué
**utilisé** (`usedAt`), et gardé jusqu'à son expiration (R131). Pourquoi le garder ? Pour reconnaître un
**rejeu** : si un jeton déjà utilisé revient, quelqu'un en a fait une copie (un voleur, ou le vrai
utilisateur pendant que le voleur a pris la suite). On ne sait pas qui est qui, donc on ferme **toute la
famille** (R136), comme le demande le cours : « considérer la réutilisation d'un ancien refresh token
comme un signe de compromission ».

Les vérifications, dans l'ordre (`refresh-session.ts:27-57`) :

1. pas de jeton, ou jeton inconnu → 401 `INVALID_REFRESH_TOKEN` (`:28-31`) ;
2. jeton **déjà utilisé** → rejeu (`:34`) ;
3. jeton expiré → on supprime sa famille, 401 `INVALID_REFRESH_TOKEN` (`:36-39`) ;
4. on le marque utilisé ; si c'est refusé, une autre requête vient de l'utiliser → rejeu (`:42-44`) ;
5. compte suspendu → famille supprimée, 403 (`:46-50`, document 9) ;
6. nouveau jeton **dans la même famille** (`:51`).

`replayDetected` (`:61-73`) supprime la famille, publie l'événement `session.reuse_detected` (le module
`notifications` envoie alors un mail d'alerte, document 7), puis lance le 401 `REFRESH_TOKEN_REUSED`.
Le type de retour `Promise<never>` veut dire « cette fonction ne revient jamais normalement » : elle
finit toujours par lancer une erreur.

**Deux requêtes en même temps** (R137, une _condition de course_). `markUsed`
(`prisma-session.repository.ts:21`) fait un `updateMany` avec la condition `usedAt IS NULL` : la base
n'accepte qu'une seule des deux, qui reçoit `true`. L'autre est traitée comme un rejeu. Mais attention :
la gagnante peut encore être en train d'enregistrer son nouveau jeton quand la perdante supprime la
famille, et ce nouveau jeton survivrait. D'où la dernière vérification (`:55`) : après avoir enregistré,
la gagnante vérifie que l'ancien jeton existe encore ; s'il a disparu, la famille a été fermée, et elle
se ferme aussi. Résultat : aucun jeton de la famille ne survit.

⚠️ Conséquence pratique : deux onglets qui font un refresh **au même moment** avec le même cookie sont
déconnectés. La console web ne fait qu'un refresh à la fois (document 8), donc ça n'arrive qu'avec
plusieurs onglets ouverts. C'est le comportement strict demandé par le cours.

### Le cookie : `interface/http/identity.cookies.ts`

| Option              | Pourquoi                                                                       |
| ------------------- | ------------------------------------------------------------------------------ |
| `httpOnly`          | le JavaScript de la page **ne peut pas le lire** : protège du vol par **XSS**  |
| `sameSite=strict`   | pas envoyé par une requête venant d'un autre site : protège du **CSRF**        |
| `path=/api/v1/auth` | envoyé seulement aux routes d'authentification, pas à chaque requête           |
| `maxAge`            | 7 jours, en secondes ; ensuite le navigateur l'oublie                          |
| `secure`            | en production, seulement en HTTPS (en local on est en http, d'où le paramètre) |

- **XSS** (_cross-site scripting_) : un script malveillant réussit à s'exécuter dans ta page.
- **CSRF** (_cross-site request forgery_) : un autre site fait envoyer une requête à ton navigateur, qui
  y joindrait tes cookies.

`refreshCookieOptions({ nodeEnv, ttlDays })` (`identity.cookies.ts:17-28`) **reçoit** ses réglages : c'est
la composition (`identity.module.ts:37`) qui les lit dans la config.

Pour supprimer un cookie (`logout`, `identity.controller.ts:55`), le navigateur a besoin du **même `path`**
que celui donné à sa création, d'où `cookieOptions.path`.

### L'isolation des données dans `companies`

Le chemin de l'id de l'utilisateur (chemins depuis `modules/companies/`) :

```
jeton JWT { sub } → authenticate range l'acteur { userId, permissions } dans request.actor
  → controller : currentActor(request)           interface/http/companies.controller.ts:23-47
  → cas d'usage : listCompanies(actor, …)        application/use-cases/list-companies.ts:15
  → port → adaptateur : where: { userId, … }     infrastructure/prisma-company.repository.ts:30, 52, 58, 79
```

- La liste ne montre que ses entreprises (R151).
- `findById(userId, id)` (`prisma-company.repository.ts:51-54`) cherche avec `{ id, userId }` : l'entreprise
  d'un autre est **introuvable**, donc `404 COMPANY_NOT_FOUND`, exactement comme si elle n'existait pas
  (R152). Un 403 avouerait qu'elle existe.
- `createCompany({ id, userId, fields, now })` (`domain/company.ts:87`) : le propriétaire est fixé par le
  serveur. Le client ne peut pas envoyer de `userId` : le schéma strict le refuse (R150).
- Le nom est unique **par utilisateur** (R153), dans le cas d'usage et par l'index de la base (document 3).

Le filtre « seulement mes données » est écrit **à un seul endroit** (l'adaptateur), et testé deux fois :
en intégration (vraie base) et en unitaire (le faux dépôt en mémoire filtre aussi sur `userId`).

### Les logs ne doivent contenir aucun secret (R144)

Par défaut, Fastify ne loggue ni les en-têtes ni le corps des requêtes. Par sécurité, `app.ts:75` ajoute
quand même un `redact` : si un jour l'en-tête `authorization` ou un cookie se retrouvait dans un log, pino
le remplacerait par `[Redacted]`. Le test R144 lance l'app avec un vrai logger et vérifie qu'on n'y trouve
ni le mot de passe, ni l'access token, ni le refresh token.

## Les variables d'environnement

| Variable                 | Défaut | Rôle                                               |
| ------------------------ | ------ | -------------------------------------------------- |
| `JWT_SECRET`             | aucun  | signe les access tokens ; 32 caractères minimum    |
| `JWT_ACCESS_TTL`         | `15m`  | durée de l'access token (`30s`, `15m`, `1h`, `1d`) |
| `REFRESH_TOKEN_TTL_DAYS` | `7`    | durée du refresh token, en jours                   |

`JWT_SECRET` est le secret le plus important de l'API : **qui le connaît peut fabriquer un jeton pour
n'importe quel utilisateur**. Il ne doit jamais être commité. Pour en générer un :
`openssl rand -base64 48`.

## Le compte de démo

`pnpm db:seed` crée `demo@example.com` / `demo-password`, propriétaire des 8 entreprises fictives (R160).
Depuis la section 16, ce compte est en **lecture seule** (rôle `demo`, R316) ; le seed crée aussi un admin si
`ADMIN_EMAIL` et `ADMIN_PASSWORD` sont définis (R317, document 9).

## Ce qui viendra plus tard

Changer d'email ou de mot de passe, supprimer son compte, limiter les tentatives de connexion (contre les
attaques par force brute), CORS avec cookies quand le
front appellera l'API (`SPEC.md`, section 12).
