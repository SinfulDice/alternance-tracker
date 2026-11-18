# 6. Authentification avec JWT

> **État : pas encore codé.** Ce document explique les notions et le plan décidé le 2026-11-18
> (`SPEC.md`, section 11, règles R110 à R161, en attente de validation). Il sera complété avec les
> références `fichier:ligne` une fois le code écrit.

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
  `{ "sub": "42f3…", "exp": 1763478000 }`. `sub` (_subject_) est l'id de l'utilisateur, `exp` la date
  d'expiration.
- La **signature** est calculée à partir de l'en-tête, du contenu et d'une **clé secrète** que seul le
  serveur connaît (`JWT_SECRET`, R110).

⚠ Le contenu n'est **pas chiffré** : n'importe qui peut le lire (essaie sur jwt.io). On n'y met donc
jamais de mot de passe ni de donnée privée. Par contre, il est **infalsifiable** : si quelqu'un change
`sub` pour se faire passer pour un autre, la signature ne correspond plus et le serveur refuse.

**L'intérêt** : pour vérifier le jeton, le serveur recalcule la signature. Il n'a **pas besoin de
consulter la base** pour savoir qui tu es.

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

## Le parcours complet

```
1. POST /auth/register  ou  POST /auth/login   { email, password }
     ← 200/201 { user, accessToken }   + cookie refresh_token

2. GET /api/v1/companies
     Authorization: Bearer <accessToken>
     ← 200 (seulement MES entreprises)

3. … 15 minutes plus tard, le même appel …
     ← 401 UNAUTHORIZED   (jeton expiré)

4. POST /auth/refresh    (le navigateur envoie le cookie tout seul)
     ← 200 { accessToken }  + NOUVEAU cookie ; l'ancien refresh token est supprimé

5. on refait l'appel de l'étape 2 avec le nouveau jeton → 200

6. POST /auth/logout  → le refresh token est supprimé en base, le cookie effacé → 204
```

### La rotation (R131)

À chaque `/auth/refresh`, l'ancien refresh token est **supprimé** et un nouveau est donné. Un refresh
token volé ne sert donc qu'**une seule fois**. Si le voleur l'utilise en premier, le vrai utilisateur sera
déconnecté au refresh suivant, et devra se reconnecter.

## Pourquoi un cookie httpOnly ?

Un cookie est un petit texte que le navigateur garde et renvoie tout seul au serveur. Les options
choisies (R125) :

- `HttpOnly` : le JavaScript de la page **ne peut pas le lire**. Si un script malveillant est injecté
  dans la page (attaque **XSS**), il ne peut pas voler le refresh token.
- `SameSite=Strict` : le navigateur ne l'envoie pas si la requête vient d'un autre site (protège de
  l'attaque **CSRF**).
- `Path=/api/v1/auth` : il n'est envoyé qu'aux routes d'authentification, pas à chaque requête.
- `Secure` en production : seulement en HTTPS.

## Le mot de passe : jamais en clair

On ne stocke **jamais** le mot de passe, seulement son **empreinte** (_hash_), calculée avec **argon2**
(R113) :

```ts
const hash = await argon2.hash('mon-mot-de-passe');
// "$argon2id$v=19$m=65536,t=3,p=4$Qx…$7a…"   ← enregistré en base
await argon2.verify(hash, 'mon-mot-de-passe'); // true
await argon2.verify(hash, 'autre'); // false
```

- Un hash est **à sens unique** : on ne peut pas retrouver le mot de passe à partir de lui. À la
  connexion, on hache ce qui est tapé et on compare.
- argon2 est **lent exprès** (et gourmand en mémoire) : quelqu'un qui volerait la base ne pourrait tester
  que peu de mots de passe par seconde. Les hachages rapides (MD5, SHA-256) sont donc interdits pour les
  mots de passe.
- Chaque hash contient un **sel** aléatoire : deux personnes avec le même mot de passe ont des hash
  différents.

Le refresh token, lui, est haché avec **SHA-256** (rapide), et c'est correct (R114) : c'est une suite
aléatoire de 32 octets, impossible à deviner, donc la lenteur ne sert à rien. Le hacher protège seulement
en cas de fuite de la base.

## Les messages d'erreur ne doivent rien révéler

- Email inconnu **ou** mauvais mot de passe → la **même** réponse, `401 Invalid email or password`
  (R124). Sinon, un attaquant pourrait tester quels emails ont un compte.
- L'entreprise d'un autre utilisateur → **404**, comme si elle n'existait pas (R152). Un 403 avouerait
  qu'elle existe.

## Comment ça s'intégrera dans l'architecture

| Pièce                        | Rôle                                                                                 |
| ---------------------------- | ------------------------------------------------------------------------------------ |
| `@fastify/jwt`               | plugin officiel : signe les access tokens et les vérifie                             |
| `@fastify/cookie`            | lit et écrit le cookie de refresh                                                    |
| `argon2`                     | hache et vérifie les mots de passe                                                   |
| `modules/identity/`          | nouveau module avec les mêmes couches que `companies` (routes, controller, service…) |
| un hook « authentification » | avant chaque route protégée : vérifie le jeton, sinon 401 (R140, R141)               |
| `UnauthorizedError`          | nouvelle classe dans `shared/http/errors.ts` → 401 `UNAUTHORIZED`                    |
| `companies`                  | le service reçoit le `userId` connecté ; le repository filtre `where: { userId }`    |

Le dernier point montre l'intérêt des couches : le controller lit `userId` dans le jeton, le passe au
service, qui le passe au repository. Le filtre « seulement mes données » est ajouté **à un seul endroit**
par module, et testé (R150 à R153).

Côté base, deux nouvelles tables (`users`, `refresh_tokens`) et une colonne `user_id` dans `companies`
(voir le document 3).

## Ce qui viendra plus tard

Changer d'email ou de mot de passe, supprimer son compte, limiter les tentatives de connexion (contre les
attaques par force brute), détecter la réutilisation d'un refresh token volé (`SPEC.md`, section 12).
