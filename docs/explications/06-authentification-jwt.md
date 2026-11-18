# 6. Authentification avec JWT

> Codée le 2026-11-18. Règles : `SPEC.md`, section 11 (R110 à R161). Tests :
> `apps/api/src/modules/identity/identity.test.ts` et la fin de `companies.test.ts` (isolation).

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
     ← 201/200 { code, data: { user, accessToken } }   + cookie refresh_token

2. GET /api/v1/companies
     Authorization: Bearer <accessToken>
     ← 200 (seulement MES entreprises)

3. … 15 minutes plus tard, le même appel …
     ← 401 { …, errCode: INVALID_ACCESS_TOKEN }   (jeton expiré)

4. POST /auth/refresh    (le navigateur envoie le cookie tout seul)
     ← 200 { code, data: { accessToken } }  + NOUVEAU cookie ; l'ancien est supprimé

5. on refait l'appel de l'étape 2 avec le nouveau jeton → 200

6. POST /auth/logout  → le refresh token est supprimé en base, le cookie effacé
     ← 200 { code: 200, data: null }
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

| Paquet            | Rôle                                                                     |
| ----------------- | ------------------------------------------------------------------------ |
| `@fastify/jwt`    | plugin officiel : `reply.jwtSign()` signe, `request.jwtVerify()` vérifie |
| `@fastify/cookie` | `request.cookies` pour lire, `reply.setCookie()` pour écrire             |
| `argon2`          | hache et vérifie les mots de passe (code natif en C, très rapide)        |

`argon2` contient du code natif compilé à l'installation : il a fallu l'autoriser dans
`pnpm-workspace.yaml` (`allowBuilds`), sinon pnpm bloque son script d'installation.

### Le branchement : `shared/http/auth.ts`

- `auth.ts:12-17` : **declaration merging**. On _ajoute_ nos types à ceux de `@fastify/jwt`, pour que
  TypeScript sache qu'un jeton contient `{ sub: string }`. Sans ça, `request.user.sub` serait de type
  inconnu.
- `auth.ts:24-32` : `registerAuth` enregistre les deux plugins pour toute l'app. `sign` fixe l'algorithme
  (HS256) et la durée (`JWT_ACCESS_TTL`). `verify: { algorithms: ['HS256'] }` **refuse tout autre
  algorithme**. Une attaque classique envoie un jeton marqué `"alg": "none"` (non signé) : il est refusé
  (testé dans R141).
- `auth.ts:38-40` : `currentUserId(request)`, l'id de l'utilisateur connecté.

### Le hook qui protège les routes : `identity.hooks.ts`

Une erreur vient toujours d'un service (R38, document 4). Le hook ne décide donc rien lui-même :

```ts
export async function authenticate(request: FastifyRequest): Promise<void> {
  await identityService.checkAccessToken(() => request.jwtVerify());
}
```

(`identity.hooks.ts:12-14`). `() => request.jwtVerify()` est une **fonction qu'on passe sans l'appeler** :
le service l'appellera lui-même. `jwtVerify()` lit l'en-tête `Authorization: Bearer …`, vérifie la
signature et l'expiration, puis remplit `request.user`.

`checkAccessToken` (`identity.service.ts:116-122`) appelle cette vérification dans un `try`. Quelle que
soit l'erreur, **le service** lance `UnauthorizedError('INVALID_ACCESS_TOKEN', …)` → 401 au format standard
(R141). Le service reste sans `request` ni `reply` : il reçoit juste « une vérification à faire ».

Le hook est rangé dans le module `identity`, pas dans `shared/` : savoir qui est connecté est une règle
du métier « comptes ».

### Quelles routes sont protégées : `app.ts`

```ts
api.register(healthRoutes, …);                    // public
api.register(authRoutes, { prefix: '/auth' });    // public
api.register(async (protectedApi) => {
  protectedApi.addHook('onRequest', authenticate);
  protectedApi.register(meRoutes, { prefix: '/me' });
  protectedApi.register(companiesRoutes, { prefix: '/companies' });
});
```

(`app.ts:41-51`). C'est l'**encapsulation** de Fastify : chaque `register` crée un « contexte », et un hook
ajouté dans un contexte ne s'applique **qu'aux routes de ce contexte**. Tout ce qui est enregistré dans
`protectedApi` exige un jeton (R140). Un futur module `offers` y sera ajouté avec une ligne, et il sera
protégé automatiquement : impossible d'oublier.

`onRequest` est le tout premier moment du traitement, avant même la lecture du corps : une requête sans
jeton est refusée sans rien faire d'autre.

### Le module `identity`

Mêmes couches que `companies` :

| Fichier                  | Rôle                                                         |
| ------------------------ | ------------------------------------------------------------ |
| `identity.schemas.ts`    | Zod : inscription, connexion, `PATCH /me`, réponses          |
| `identity.repository.ts` | tables `users` et `refresh_tokens`                           |
| `identity.service.ts`    | règles : email unique, mot de passe, sessions, rotation      |
| `identity.presenter.ts`  | l'utilisateur renvoyé, **sans** `passwordHash` (R112)        |
| `identity.cookies.ts`    | nom et options du cookie (R125)                              |
| `identity.hooks.ts`      | le hook `authenticate` des routes protégées                  |
| `identity.controller.ts` | HTTP : signe l'access token, écrit le cookie                 |
| `identity.routes.ts`     | deux groupes : `authRoutes` (public) et `meRoutes` (protégé) |

**Les schémas** (`identity.schemas.ts`) : l'email est nettoyé **avant** d'être vérifié :
`z.string().trim().toLowerCase().pipe(z.email())`. `.pipe()` passe le texte nettoyé à un deuxième
schéma. Ainsi `" Ana@Mail.COM "` devient `"ana@mail.com"`, et deux écritures du même email ne peuvent pas
créer deux comptes (R121, R122).

**Qui fait quoi entre service et controller ?** Le service décide **qui** est authentifié et gère les
sessions en base. Le controller s'occupe de la façon dont l'identité **voyage en HTTP** : il signe l'access
token (`reply.jwtSign`) et écrit le cookie (`reply.setCookie`), voir `identity.controller.ts:55-59`. Le
service ne connaît donc toujours ni `request` ni `reply` (R14).

**Les erreurs du module** ont chacune leur `errCode` (R31) : `INVALID_CREDENTIALS` (mauvais login),
`INVALID_ACCESS_TOKEN`, `INVALID_REFRESH_TOKEN`, `ACCOUNT_NOT_FOUND` (jeton valide mais compte supprimé),
toutes en 401, et `EMAIL_ALREADY_USED` en 409. Comme pour `companies`, deux inscriptions simultanées avec le
même email ne donnent jamais de 500 : l'index unique de la base refuse la deuxième, le repository répond
`DUPLICATE_EMAIL` (`identity.repository.ts:27-40`) et le service lance le 409 (`identity.service.ts:53`,
R39).

### Le mot de passe : argon2

```ts
const hash = await argon2.hash('mon-mot-de-passe', { type: argon2.argon2id });
// "$argon2id$v=19$m=65536,t=3,p=4$Qx…$7a…"   ← enregistré en base
await argon2.verify(hash, 'mon-mot-de-passe'); // true
await argon2.verify(hash, 'autre'); // false
```

(`identity.service.ts:37-39`). À retenir :

- Un hash est **à sens unique** : on ne peut pas retrouver le mot de passe à partir de lui. À la
  connexion, on hache ce qui est tapé et on compare (`argon2.verify`, `:67`).
- argon2 est **lent exprès** (et gourmand en mémoire : `m=65536` = 64 Mo). Quelqu'un qui volerait la base
  ne pourrait tester que peu de mots de passe par seconde. Les hachages rapides (MD5, SHA-256) sont donc
  interdits pour les mots de passe.
- Chaque hash contient un **sel** aléatoire : deux personnes avec le même mot de passe ont des hash
  différents.

### Le login ne doit rien révéler : `identity.service.ts:59-80`

- Email inconnu **ou** mauvais mot de passe → la **même** réponse, `401 INVALID_CREDENTIALS`, message
  `Invalid email or password` (R124).
  Sinon, un attaquant pourrait tester quels emails ont un compte.
- Plus subtil, le **temps de réponse** : vérifier un mot de passe avec argon2 prend environ 50 ms. Si l'API
  répondait tout de suite pour un email inconnu, il suffirait de chronométrer pour savoir si un compte
  existe. Donc, même quand l'email est inconnu, on vérifie le mot de passe contre un faux hash
  (`dummyHash`, `:66` et `:167-171`) : la réponse prend le même temps.

### Les sessions (refresh tokens)

- `openSession` (`identity.service.ts:147-156`) : `randomBytes(32)` tire 32 octets **vraiment** aléatoires
  (générateur cryptographique), encodés en `base64url` (des caractères qu'on peut mettre dans un cookie).
  En base, on n'enregistre que l'**empreinte** SHA-256 (`fingerprint`, `:162-164`).
- Pourquoi SHA-256 est correct ici, alors qu'il est interdit pour les mots de passe ? Un mot de passe
  humain se devine (dictionnaire), donc il faut un hachage lent. 32 octets aléatoires, c'est 2²⁵⁶
  possibilités : impossible à deviner, même vite. L'empreinte protège seulement en cas de fuite de la base.
- Chaque connexion crée **sa propre ligne** : se connecter sur le téléphone ne déconnecte pas
  l'ordinateur (R134).

### La rotation : `identity.service.ts:86-101`

À chaque `/auth/refresh`, l'ancien refresh token est **supprimé** et un nouveau est donné (R131). Un refresh
token volé ne sert donc qu'**une seule fois**.

Détail important, `:94-95` : on supprime avec `deleteRefreshToken`, qui renvoie `true` seulement si la ligne
était encore là (`identity.repository.ts:66-69`, avec `deleteMany` qui renvoie le nombre de lignes
supprimées). Si deux requêtes utilisent le même jeton **au même instant**, une seule obtient `true` : l'autre
reçoit un 401 `INVALID_REFRESH_TOKEN`. Sans ça, les deux pourraient passer la vérification avant que l'une supprime la ligne, et un
jeton servirait deux fois. C'est une **condition de course** (_race condition_).

Un jeton expiré est aussi supprimé au passage : il ne servira plus jamais.

### Le cookie : `identity.cookies.ts`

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

Pour supprimer un cookie (`logout`, `identity.controller.ts:36`), le navigateur a besoin du **même `path`**
que celui donné à sa création, d'où `refreshCookieOptions().path`.

### L'isolation des données dans `companies`

Le chemin de l'id de l'utilisateur :

```
jeton JWT { sub } → authenticate remplit request.user
  → controller : currentUserId(request)            companies.controller.ts:17-44
  → service : listCompanies(userId, …)             companies.service.ts:27
  → repository : where: { userId, … }              companies.repository.ts:37, 60, 66, 76
```

- La liste ne montre que ses entreprises (R151).
- `findById(userId, id)` (`companies.repository.ts:59-61`) cherche avec `{ id, userId }` : l'entreprise d'un
  autre est **introuvable**, donc `404 COMPANY_NOT_FOUND`, exactement comme si elle n'existait pas (R152). Un 403 avouerait
  qu'elle existe.
- `create(userId, data)` (`:71-81`) : le propriétaire est fixé par le serveur. Le client ne peut pas
  envoyer de `userId` : le schéma strict le refuse (R150).
- Le nom est unique **par utilisateur** (R153), dans le service et par l'index de la base (document 3).

C'est l'intérêt des couches : le filtre « seulement mes données » est ajouté **à un seul endroit** (le
repository), et testé.

### Les logs ne doivent contenir aucun secret (R144)

Par défaut, Fastify ne loggue ni les en-têtes ni le corps des requêtes. Par sécurité, `app.ts:69` ajoute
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

## Ce qui viendra plus tard

Changer d'email ou de mot de passe, supprimer son compte, limiter les tentatives de connexion (contre les
attaques par force brute), détecter la réutilisation d'un refresh token volé, CORS avec cookies quand le
front appellera l'API (`SPEC.md`, section 12).
