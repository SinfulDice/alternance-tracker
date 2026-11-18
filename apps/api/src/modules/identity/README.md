# identity

**Responsabilité** : savoir _qui_ fait la requête. Comptes utilisateurs, connexion par JWT, sessions, et
l'isolation stricte des données entre utilisateurs.

**État** : fait le 2026-11-18 (`SPEC.md`, section 11). Explication détaillée :
`docs/explications/06-authentification-jwt.md`.

**Entités** : `User` (email, nom, empreinte argon2 du mot de passe) et `RefreshToken` (une session : empreinte
SHA-256 du jeton, date d'expiration).

## Fichiers

| Fichier                  | Rôle                                                                    |
| ------------------------ | ----------------------------------------------------------------------- |
| `identity.routes.ts`     | `authRoutes` (publiques) et `meRoutes` (protégées)                      |
| `identity.controller.ts` | HTTP : signe l'access token, écrit et efface le cookie de refresh       |
| `identity.hooks.ts`      | Hook `authenticate` des routes protégées (le service décide du 401)     |
| `identity.service.ts`    | Règles : email unique, vérification du mot de passe, sessions, rotation |
| `identity.presenter.ts`  | L'utilisateur renvoyé par l'API, sans `passwordHash`                    |
| `identity.repository.ts` | Tables `users` et `refresh_tokens`                                      |
| `identity.schemas.ts`    | Schémas Zod (entrées, sorties) et types dérivés                         |
| `identity.cookies.ts`    | Nom et options du cookie `refresh_token`                                |
| `identity.test.ts`       | Tests d'intégration (R111 à R144)                                       |

Le branchement dans Fastify (plugins JWT et cookie, `currentUserId`) est dans `src/shared/http/auth.ts`,
car tous les modules s'en servent. Le hook `authenticate` est ici, dans `identity.hooks.ts` : il fait
vérifier le jeton par `identityService.checkAccessToken`, qui décide du 401 (SPEC R38).

## Routes (sous `/api/v1`)

| Méthode | URL              | Accès   | Réponse                                                   |
| ------- | ---------------- | ------- | --------------------------------------------------------- |
| `POST`  | `/auth/register` | public  | 201 `data: { user, accessToken }` + cookie, ou 400 / 409  |
| `POST`  | `/auth/login`    | public  | 200 `data: { user, accessToken }` + cookie, ou 400 / 401  |
| `POST`  | `/auth/refresh`  | public  | 200 `data: { accessToken }` + nouveau cookie, ou 401      |
| `POST`  | `/auth/logout`   | public  | 200 `data: null`, cookie effacé                           |
| `GET`   | `/me`            | protégé | 200 l'utilisateur, ou 401                                 |
| `PATCH` | `/me`            | protégé | 200 l'utilisateur à jour (seulement `name`), ou 400 / 401 |

**Événements** (SPEC R171) : après une action réussie, le service publie `user.registered`,
`user.logged_in` ou `user.updated` sur le bus (`src/shared/events/`). Il ne sait pas qui écoute (les mails
du module `notifications`, aujourd'hui).

**Pour les autres modules** : un module qui a besoin de l'utilisateur connecté appelle
`currentUserId(request)` dans son controller, et le passe à son service. Toute route enregistrée dans le
bloc protégé de `app.ts` exige un jeton.

## Plus tard

Changer d'email ou de mot de passe, supprimer son compte, limiter les tentatives de connexion, détecter
la réutilisation d'un refresh token volé (`SPEC.md`, section 12).
