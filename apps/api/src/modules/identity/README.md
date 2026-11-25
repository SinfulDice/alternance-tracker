# identity

**Responsabilité** : savoir _qui_ fait la requête. Comptes utilisateurs, connexion par JWT, sessions, et
l'isolation stricte des données entre utilisateurs.

**État** : fait le 2026-11-18 (`SPEC.md`, section 11). Explication détaillée :
`docs/explications/06-authentification-jwt.md`.

**Entités** : `User` (email, nom, empreinte argon2 du mot de passe) et `Session` (empreinte SHA-256 du
refresh token, famille, date d'utilisation, date d'expiration ; table `refresh_tokens`). Une famille =
la chaîne des jetons d'une connexion (SPEC R135) ; un jeton déjà utilisé qui revient ferme toute sa
famille (R136, 401 `REFRESH_TOKEN_REUSED`).

## Fichiers (clean architecture, `docs/explications/02-clean-architecture.md`)

| Fichier                                                                                                                                                      | Couche         | Rôle                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------- | ------------------------------------------------------------------------------------------------------------- |
| `domain/user.ts`                                                                                                                                             | domaine        | `User`, objets valeur `Email`, `UserName`, `Password`, `PasswordHash`                                         |
| `domain/session.ts`                                                                                                                                          | domaine        | `Session`, `openSession`, `isSessionExpired`, `isSessionUsed` (R184, R135)                                    |
| `domain/identity.errors.ts`                                                                                                                                  | domaine        | Les erreurs du module (401, 409)                                                                              |
| `application/*.repository.ts`                                                                                                                                | application    | Ports `UserRepository`, `SessionRepository`                                                                   |
| `application/password-hasher.ts`                                                                                                                             | application    | Port `PasswordHasher`                                                                                         |
| `application/token-generator.ts`                                                                                                                             | application    | Port `TokenGenerator`                                                                                         |
| `application/identity.deps.ts`                                                                                                                               | application    | Tous les ports du module, et `SignedIn`                                                                       |
| `application/identity.schemas.ts`                                                                                                                            | application    | Schémas Zod des entrées                                                                                       |
| `application/identity.helpers.ts`                                                                                                                            | application    | `startSession`, `loadUser`                                                                                    |
| `domain/role.ts`                                                                                                                                             | domain         | Les rôles (ensembles de bits), `roleOf`, `isSuspended` (SPEC R301)                                            |
| `application/use-cases/*.ts`                                                                                                                                 | application    | register, login, refresh-session, logout, check-access-token, get-me, update-me, list-users, change-user-role |
| `infrastructure/prisma-*.repository.ts`                                                                                                                      | infrastructure | Tables `users` et `refresh_tokens`                                                                            |
| `infrastructure/argon2-password-hasher.ts`                                                                                                                   | infrastructure | argon2id                                                                                                      |
| `infrastructure/crypto-token-generator.ts`                                                                                                                   | infrastructure | `randomBytes(32)`, SHA-256                                                                                    |
| `interface/http/identity.routes.ts`                                                                                                                          | interface      | `authRoutes` (publiques), `meRoutes` et `adminRoutes` (protégées)                                             |
| `interface/http/identity.controller.ts`                                                                                                                      | interface      | Signe l'access token, écrit et efface le cookie de refresh                                                    |
| `interface/http/identity.hooks.ts`                                                                                                                           | interface      | Hook `authenticate` (le cas d'usage `checkAccessToken` décide du 401/403, renvoie l'acteur)                   |
| `interface/http/identity.cookies.ts`                                                                                                                         | interface      | Nom et options du cookie `refresh_token`                                                                      |
| `interface/http/identity.presenter.ts`                                                                                                                       | interface      | L'utilisateur renvoyé par l'API, sans `passwordHash`                                                          |
| `identity.module.ts`                                                                                                                                         | composition    | Renvoie `authRoutes`, `meRoutes`, `adminRoutes` et `authenticate` à `app.ts`                                  |
| `identity.test.ts`, `roles.test.ts`                                                                                                                          | test           | Intégration (R111 à R144, R300 à R315)                                                                        |
| `domain/identity.domain.test.ts`, `application/use-cases/identity.use-cases.test.ts`, `domain/role.test.ts`, `application/use-cases/roles.use-cases.test.ts` | test           | Unitaires, sans base (R180-R188, R301-R315)                                                                   |

Le branchement dans Fastify (plugins JWT et cookie, `currentActor`) est dans
`src/shared/interface/http/auth.ts`, car tous les modules s'en servent.

## Routes (sous `/api/v1`)

| Méthode | URL                | Accès   | Réponse                                                                            |
| ------- | ------------------ | ------- | ---------------------------------------------------------------------------------- |
| `POST`  | `/auth/register`   | public  | 201 `data: { user, accessToken }` + cookie, ou 400 / 409                           |
| `POST`  | `/auth/login`      | public  | 200 `data: { user, accessToken }` + cookie, ou 400 / 401                           |
| `POST`  | `/auth/refresh`    | public  | 200 `data: { accessToken }` + nouveau cookie, ou 401 (dont `REFRESH_TOKEN_REUSED`) |
| `POST`  | `/auth/logout`     | public  | 200 `data: null`, famille supprimée, cookie effacé                                 |
| `GET`   | `/me`              | protégé | 200 l'utilisateur, ou 401                                                          |
| `PATCH` | `/me`              | protégé | 200 l'utilisateur à jour (seulement `name`), ou 400 / 401 / 403 (`PROFILE_WRITE`)  |
| `GET`   | `/admin/users`     | protégé | 200 liste paginée, `?role=` (`USER_READ`), ou 403                                  |
| `PATCH` | `/admin/users/:id` | protégé | 200 `{ role }` changé (`USER_MANAGE`), ou 400 / 403 / 404 / 409                    |

**Événements** (SPEC R171) : après une action réussie, le cas d'usage publie `user.registered`,
`user.logged_in`, `user.updated`, `session.reuse_detected` ou `user.role_changed` par le port `EventPublisher` (`src/shared/application/events.ts`). Il ne sait pas qui écoute (les mails
du module `notifications`, et le flux en direct du module `realtime`).

**Rôles et permissions** (SPEC section 16, document `docs/explications/09-roles-et-permissions.md`) :
les droits sont des bits dans `users.permissions`, relus en base à chaque requête par `checkAccessToken`.
Un utilisateur renvoyé contient `role` et `permissions` (les noms), jamais le nombre.

**Pour les autres modules** : un module qui a besoin de l'utilisateur connecté appelle
`currentActor(request)` dans son controller, et passe l'acteur à son cas d'usage, qui commence par
`requirePermission(actor, PERMISSIONS.X)` (catalogue unique `shared/domain/permissions.ts`). Toute route enregistrée dans le
bloc protégé de `app.ts` exige un jeton.

## Plus tard

Changer d'email ou de mot de passe, supprimer son compte, limiter les tentatives de connexion, détecter
la réutilisation d'un refresh token volé (`SPEC.md`, section 12).
