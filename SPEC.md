# SPEC — Suivi de candidatures d'alternance

Statut : **validé le 2026-11-16** ; section 11 (`identity`) **validée le 2026-11-18**. Sections 10 (console web) et 13 (événements et mails) **validées le 2026-11-18**. Section 5 (format des réponses et erreurs) et règles marquées « modifiée le 2026-11-18 : nouveau format » : **validées le 2026-11-18**. (Toute modification passe par ce fichier, puis les tests, puis le code.)

Ce fichier liste tout ce qui a été décidé, sous forme de règles numérotées.
Chaque règle marquée `[test]` a au moins un test automatique dont le nom cite son numéro (ex. `R23`).
Les règles marquées `[lint]` sont vérifiées par ESLint, celles marquées `[manuel]` sont vérifiées à la main avant de livrer.

Les points marqués **⚠ CHOIX** sont des décisions que ton brief ne tranchait pas : c'est surtout eux qu'il faut relire.

---

## 1. Périmètre

**v1 (cette session)** : fondations du monorepo, socle partagé, module `companies` en CRUD complet,
dossiers + README des autres modules, docs du domaine, seed, squelette web.

**Étape en cours (2026-11-18)** : bus d'événements et mails envoyés à l'utilisateur (section 13). Faits : authentification JWT et isolation des données (section 11), format des réponses (section 5).

**Plus tard (pas codé maintenant)** : contacts, offres, candidatures + machine à états

- historique, entretiens, relances planifiées, documents, stats, import via extension Chrome + Ollama,
  récap Discord/email, export .ics, front React (kanban, page « Aujourd'hui »), PWA.

## 2. Stack et outillage

- **R1** `[manuel]` Monorepo pnpm workspaces : `apps/api`, `apps/web` (`packages/` seulement si un besoin apparaît).
- **R2** `[manuel]` API : Node.js LTS, TypeScript en mode `strict`, Fastify. (Contrainte du cours : Node.js + architecture n-tiers orientée métier.)
- **R3** `[manuel]` Base : PostgreSQL, accès via Prisma, migrations versionnées dans le repo.
- **R4** `[manuel]` Validation avec Zod ; les types TypeScript des entrées/sorties sont dérivés des schémas Zod (jamais écrits deux fois).
- **R5** `[manuel]` Scripts à la racine : `dev`, `build`, `test`, `lint`, `db:migrate`, `db:seed`.
- **R6** `[manuel]` `docker compose up -d` démarre PostgreSQL (port 5432) ; l'API peut aussi tourner en mode dev dans Compose.
- **R7** `[manuel]` Les tests utilisent une base séparée (`alternance_test`) : lancer les tests n'efface jamais les données de dev.
- **R8** `[manuel]` **⚠ CHOIX** Langue : code, noms de fichiers, messages d'erreur de l'API et commits en anglais ; documentation (`docs/`, README, CLAUDE.md, SPEC.md) en français.

## 3. Architecture

- **R10** `[manuel]` Le code de l'API est rangé par contexte métier dans `src/modules/<module>/` (identity, companies, offers, applications, interviews, reminders, documents, insights), plus `src/shared/` (http, db, events, config, validation, health, mail) et `src/jobs/`. _(validation et health ajoutés le 2026-11-18, R38 ; mail ajouté le 2026-11-18, R177.)_
- **R11** `[manuel]` Chaque module est découpé en couches : `routes` → `controller` → `service` → `repository`, plus `schemas` et `test`.
- **R12** `[lint]` Seul un fichier `*.repository.ts` a le droit d'importer le client Prisma. Exceptions : `shared/db/`, `server.ts` (fermeture propre), les tests et le seed.
- **R13** `[lint]` Un module n'importe jamais le repository d'un autre module (il passe par son service).
- **R14** `[manuel]` Un controller ne contient aucune règle métier ni aucune validation : il lit la requête, la passe telle quelle au service, renvoie la réponse (R37). _(Modifiée le 2026-11-18 : la validation passe dans les services, R38.)_
- **R16** `[manuel]` Chaque module a un **presenter** (`*.presenter.ts`) qui transforme les données renvoyées par le service en réponse HTTP. C'est le controller qui l'appelle ; le service ne connaît pas le format des réponses. _(Ajoutée le 2026-11-16.)_
- **R15** `[test]` Toutes les routes sont sous le préfixe `/api/v1`.

## 4. Configuration

- **R20** `[test]` Les variables d'environnement sont validées au démarrage avec Zod. S'il en manque une ou qu'une valeur est invalide, l'API refuse de démarrer et le message nomme la variable en cause.
- **R21** `[manuel]` Un fichier `.env.example` liste toutes les variables ; `.env` n'est jamais commité.

## 5. Format des réponses et erreurs _(réécrite le 2026-11-18, consigne du cours)_

Trois principes : **les succès sont renvoyés par les controllers**, **une erreur vient toujours d'un
service**, **une erreur de la base n'est jamais renvoyée au client**.

### Succès

- **R36** `[test]` Tout succès a la forme `{ "code", "data", "meta"? }` : `code` répète le statut HTTP (nombre, ex. `200`, `201`), `data` contient le résultat, `meta` n'existe que pour les listes (R40).
- **R37** `[lint]` Seuls les controllers construisent une réponse de succès (avec l'outil commun `shared/http/responses.ts`). Un service, un repository ou un presenter ne l'importent jamais.
- **R29** `[test]` **⚠ CHOIX** Une action réussie qui n'a rien à renvoyer (suppression, logout) répond **200** `{ "code": 200, "data": null }` (plus de 204 sans corps : tous les succès ont la même forme).

### Erreurs

- **R30** `[test]` Toute erreur renvoyée par l'API a la forme `{ "code", "message", "fields"?, "errCode" }` (à plat, sans enveloppe) : `code` répète le statut HTTP (nombre), `message` est une phrase en anglais pour les humains, `errCode` un code stable en majuscules pour les programmes, `fields` n'existe que pour une erreur de validation (R32).
- **R31** `[test]` Les `errCode` sont **précis** (un par cas). Liste complète :

  | `errCode`               | HTTP | Quand                                                           |
  | ----------------------- | ---- | --------------------------------------------------------------- |
  | `VALIDATION_ERROR`      | 400  | données envoyées invalides (corps, paramètres d'URL, query)     |
  | `BAD_REQUEST`           | 400  | requête illisible avant notre code (JSON mal formé…), R35       |
  | `INVALID_CREDENTIALS`   | 401  | login : email inconnu ou mauvais mot de passe (R124)            |
  | `INVALID_ACCESS_TOKEN`  | 401  | access token absent, mal formé, faux ou expiré (R141)           |
  | `INVALID_REFRESH_TOKEN` | 401  | cookie de refresh absent, inconnu ou expiré (R132)              |
  | `ACCOUNT_NOT_FOUND`     | 401  | jeton valide mais le compte n'existe plus                       |
  | `COMPANY_NOT_FOUND`     | 404  | entreprise inexistante ou d'un autre utilisateur (R71, R152)    |
  | `ROUTE_NOT_FOUND`       | 404  | URL inconnue (R34)                                              |
  | `EMAIL_ALREADY_USED`    | 409  | inscription avec un email déjà pris (R122)                      |
  | `COMPANY_NAME_TAKEN`    | 409  | nom d'entreprise déjà pris par cet utilisateur (R66)            |
  | `REQUEST_ERROR`         | 4xx  | autre refus de Fastify avant notre code (corps trop gros…), R35 |
  | `INTERNAL_ERROR`        | 500  | bug ou panne imprévue (R33)                                     |
  | `DATABASE_UNAVAILABLE`  | 503  | la base ne répond pas (R51)                                     |

  Un nouveau cas d'erreur = une nouvelle ligne ici, avant le code.

- **R32** `[test]` **⚠ CHOIX** Pour une erreur de validation (`VALIDATION_ERROR`), `fields` est un objet « champ → message » : `{ "name": "Too small: …", "website": "Invalid URL" }`. Un champ imbriqué s'écrit avec des points (`address.city`). Un champ inconnu apparaît sous son nom avec le message `Unknown field`. S'il y a plusieurs messages pour un champ, seul le premier est gardé. Une erreur qui ne vise aucun champ (ex. `PATCH` avec `{}`) devient le `message`, et `fields` est absent s'il est vide ; sinon `message` vaut `Invalid request data`.
- **R38** `[lint]` **Une erreur vient toujours d'un service.** Seuls les fichiers `*.service.ts` lancent les erreurs de `shared/http/errors.ts`, y compris la **validation** : chaque service valide lui-même ses entrées avec Zod (corps, paramètres d'URL, query). Le controller lui passe la requête brute. Le contrôle de l'access token est décidé par `identity.service.ts` (le hook `authenticate` ne fait que lui transmettre le résultat de la vérification). Les controllers, routes, repositories, presenters et hooks n'importent jamais `errors.ts`. **Seules exceptions**, gérées par le handler central : les refus de Fastify avant notre code (R34, R35) et les bugs imprévus (R33).
- **R39** `[test]` **Une erreur de la base n'est jamais renvoyée au client.** Un refus de la base que l'on sait prévoir (doublon refusé par un index unique, code Prisma `P2002`) est reconnu dans le repository, qui le signale au service ; le service lance l'erreur métier habituelle (ex. `COMPANY_NAME_TAKEN`, `EMAIL_ALREADY_USED`). Toute autre erreur de base devient un 500 `INTERNAL_ERROR` sans aucun détail (R33).
- **R33** `[test]` Une erreur 500 ne montre jamais le détail technique au client (pas de stack, pas de message SQL) ; le détail est seulement dans les logs.
- **R34** `[test]` Une route inconnue renvoie 404 `ROUTE_NOT_FOUND` avec le même format. _(Modifiée le 2026-11-18 : nouveau format.)_
- **R35** `[test]` Une erreur levée par Fastify avant notre code garde son statut 4xx et utilise le même format : `BAD_REQUEST` pour un 400 (JSON mal formé…), `REQUEST_ERROR` pour les autres 4xx. _(Modifiée le 2026-11-18 : nouveau format.)_

## 6. Pagination

- **R40** `[test]` Les listes acceptent `?page=&limit=` et renvoient `{ "code": 200, "data": [...], "meta": { "page", "limit", "total" } }`. _(Modifiée le 2026-11-18 : nouveau format.)_
- **R41** `[test]` **⚠ CHOIX** Valeurs par défaut : `page=1`, `limit=20`. Maximum : `limit=100`.
- **R42** `[test]` **⚠ CHOIX** `page` ou `limit` invalide (0, négatif, pas un entier, `limit` > 100) → 400 `VALIDATION_ERROR` (on ne corrige pas en silence).
- **R43** `[test]` Demander une page après la dernière renvoie 200 avec `data: []` et le vrai `total`.

## 7. Santé

- **R50** `[test]` `GET /api/v1/health` renvoie 200 `{ "code": 200, "data": { "status": "ok", "db": "up" } }` quand la base répond. _(Modifiée le 2026-11-18 : nouveau format.)_
- **R51** `[test]` Si la base ne répond pas : 503 `DATABASE_UNAVAILABLE` (format R30). _(Modifiée le 2026-11-18 : nouveau format.)_
- **R52** `[manuel]` Les requêtes sont loggées avec pino (le logger intégré à Fastify).

## 8. Module `companies` (module de référence)

### Données

- **R60** `[test]` Une entreprise a : `id` (uuid généré par le serveur), `name`, `sector`, `city`, `website`, `size`, `notes`, `createdAt`, `updatedAt`.
- **R61** `[test]` `name` est obligatoire : 1 à 200 caractères après suppression des espaces au début et à la fin.
- **R62** `[test]` `sector`, `city`, `website`, `size`, `notes` sont facultatifs ; absents, ils valent `null` dans la réponse.
- **R63** `[test]` `website`, s'il est fourni, doit être une URL en `http://` ou `https://`.
- **R64** `[test]` **⚠ CHOIX** `size` vaut `TPE` (moins de 10 salariés), `PME` (10–249), `ETI` (250–4999) ou `GE` (5000 et plus). Toute autre valeur → 400.
- **R65** `[test]` Longueurs maximales : `sector` 100, `city` 100, `website` 500, `notes` 5000.
- **R66** `[test]` **⚠ CHOIX** Deux entreprises **d'un même utilisateur** ne peuvent pas avoir le même nom, sans tenir compte des majuscules (`Acme` = `acme`) → 409 `COMPANY_NAME_TAKEN`, y compris quand deux requêtes arrivent au même instant (R39). Vaut à la création et à la modification. _(« par utilisateur » ajouté le 2026-11-18, voir R153 ; `errCode` et cas simultané ajoutés le 2026-11-18.)_
- **R67** `[test]` Un champ inconnu dans le corps de la requête → 400, nommé dans `fields` (pas ignoré en silence). `id`, `createdAt`, `updatedAt` ne peuvent pas être envoyés par le client.

### Routes (toutes sous `/api/v1`)

- **R70** `[test]` `POST /companies` crée l'entreprise et renvoie 201 avec l'entreprise complète dans `data`. _(Modifiée le 2026-11-18 : nouveau format.)_
- **R71** `[test]` `GET /companies/:id` renvoie 200 avec l'entreprise dans `data`, ou 404 `COMPANY_NOT_FOUND` si elle n'existe pas. _(Modifiée le 2026-11-18 : nouveau format.)_
- **R72** `[test]` Un `:id` qui n'est pas un uuid → 400 `VALIDATION_ERROR` (sur toutes les routes avec `:id`).
- **R73** `[test]` `PATCH /companies/:id` modifie seulement les champs envoyés et renvoie 200 avec l'entreprise à jour dans `data` ; `updatedAt` change. 404 `COMPANY_NOT_FOUND` si elle n'existe pas. _(Modifiée le 2026-11-18 : nouveau format.)_
- **R74** `[test]` `PATCH` avec un corps vide (`{}`) → 400.
- **R75** `[test]` `PATCH` peut remettre un champ facultatif à vide en envoyant `null`.
- **R76** `[test]` **⚠ CHOIX** `DELETE /companies/:id` supprime définitivement et renvoie 200 `{ "code": 200, "data": null }` (R29) ; 404 `COMPANY_NOT_FOUND` si elle n'existe pas. _(204 remplacé par 200 le 2026-11-18.)_ (Quand les candidatures existeront, il faudra décider quoi faire d'une entreprise qui en a : à trancher à ce moment-là.)
- **R77** `[test]` `GET /companies` renvoie la liste paginée (R40–R43).
- **R78** `[test]` **⚠ CHOIX** La liste est triée par `name` de A à Z (puis par `id` pour un ordre stable).
- **R79** `[test]` `?city=` filtre sur la ville exacte, sans tenir compte des majuscules (`bordeaux` trouve `Bordeaux`).
- **R80** `[test]` `?q=` cherche un morceau de texte dans le nom, sans tenir compte des majuscules. Les caractères `%` et `_` sont cherchés tels quels (pas de joker SQL) ; même chose pour `?city=` et pour l'unicité du nom (R66).
- **R81** `[test]` `city` et `q` se combinent (les deux conditions doivent être vraies) et `meta.total` compte les résultats filtrés.

### Réponses

- **R82** `[test]` Une entreprise renvoyée par l'API (seule ou dans une liste) contient **exactement** les champs de R60, choisis un par un par le presenter : une colonne ajoutée plus tard en base (ex. `userId`) n'apparaît jamais dans l'API sans décision. Les dates sont du texte ISO 8601 en UTC (`2026-11-16T14:26:46.644Z`). _(Ajoutée le 2026-11-16.)_

## 9. Autres modules, docs, seed

- **R90** `[manuel]` Les modules `offers`, `applications`, `interviews`, `reminders`, `documents`, `insights` contiennent seulement un `README.md` (responsabilité, entités, futures routes). Aucun code.
- **R91** `[manuel]` `docs/domain.md` décrit les entités, leurs relations et la future machine à états des candidatures ; `docs/roadmap.md` liste les étapes futures.
- **R92** `[manuel]` `pnpm db:seed` insère quelques entreprises bordelaises fictives, appartenant au compte de démo (R160) ; le relancer ne crée pas de doublons.
- **R93** `[manuel]` `CLAUDE.md` à la racine suffit pour reprendre le projet sans cette conversation, et contient la section « Règles front » recopiée telle quelle.

## 10. Web : console de test de l'API _(validée le 2026-11-18)_

`apps/web` est un **outil pour appeler l'API** depuis le navigateur, à la place de `curl` (développement, démo à l'oral). Ce n'est **pas** le vrai front : celui-ci viendra plus tard, avec la méthode des « Règles front » (`CLAUDE.md`).

- **R100** `[manuel]` Vite + React + TypeScript. **Aucun design** : les styles par défaut du navigateur (police, champs, boutons natifs). Un seul fichier CSS, limité à la mise en page (espacements, colonnes, largeur) : aucune couleur, aucune police, aucune ombre. _(Modifiée le 2026-11-18 : le squelette devient une console de test.)_
- **R102** `[test]` Tous les appels passent par une seule fonction cliente (`src/api/client.ts`), qui renvoie le statut HTTP et le corps JSON **tels quels**. La page affiche toujours la **dernière réponse brute** (méthode, URL, statut, JSON) : on voit exactement le format `{ code, data, meta? }` ou `{ code, message, fields?, errCode }`.
- **R103** `[test]` **⚠ CHOIX** L'access token est gardé **en mémoire seulement** (variable JavaScript), jamais dans `localStorage` : un script malveillant injecté dans la page ne pourrait pas le lire après coup. Le refresh token reste dans son cookie httpOnly, géré par le navigateur. Au chargement de la page, la console appelle `POST /auth/refresh` pour retrouver la session (si le cookie existe).
- **R104** `[test]` Si une route protégée répond 401 `INVALID_ACCESS_TOKEN`, le client appelle `POST /auth/refresh` **une fois**, puis rejoue la requête avec le nouveau jeton. Si le refresh échoue, la console passe à l'état « déconnecté ». La réponse affichée est celle de la requête rejouée.
- **R105** `[manuel]` Sections de la page :
  - **Santé** : un bouton `GET /health`.
  - **Compte** : inscription, connexion, déconnexion, `GET /me`, `PATCH /me` (nom). En haut, l'état : « connecté en tant que … » ou « déconnecté ».
  - **Entreprises** : liste paginée (`page`, `limit`, `city`, `q`) affichée en tableau, création et modification (tous les champs de R61 à R65 ; un champ laissé vide n'est pas envoyé à la création, et vaut `null` à la modification), suppression.
  - **Mails** : un lien vers Mailpit (http://localhost:8025).
- **R106** `[manuel]` Une erreur de l'API s'affiche à côté du formulaire concerné : `errCode`, `message`, et chaque entrée de `fields` sous son champ.
- **R107** `[manuel]` La console passe par le proxy de Vite (`/api` → `http://localhost:3000`) : même origine pour le navigateur, donc pas de CORS à configurer dans l'API.
- **R101** `[manuel]` Favicon propre au projet (jamais le logo Vite) : un SVG représentant des colonnes de kanban (trois barres verticales de hauteurs différentes), avec `<link rel="icon" type="image/svg+xml" href="/favicon.svg">`.

## 11. Module `identity` : comptes, JWT, isolation _(étape du cours, validée le 2026-11-18)_

### Principe

Connexion par email + mot de passe. L'API renvoie deux jetons :

- un **access token** (JWT signé, 15 min) envoyé par le client à chaque requête dans `Authorization: Bearer <jeton>` ;
- un **refresh token** (7 jours) rangé dans un **cookie httpOnly**, qui sert seulement à obtenir un nouvel access token sans retaper le mot de passe. Il est enregistré en base, ce qui permet un vrai logout.

### Configuration

- **R110** `[test]` Nouvelles variables, validées comme les autres (R20) : `JWT_SECRET` (obligatoire, 32 caractères minimum), `JWT_ACCESS_TTL` (défaut `15m`), `REFRESH_TOKEN_TTL_DAYS` (défaut `7`). Sans `JWT_SECRET` valide, l'API refuse de démarrer.

### Données

- **R111** `[test]` Un utilisateur a : `id` (uuid), `email`, `name`, `passwordHash`, `createdAt`, `updatedAt`.
- **R112** `[test]` Un utilisateur renvoyé par l'API contient **exactement** `id`, `email`, `name`, `createdAt`, `updatedAt` (choisis par le presenter, comme R82). `passwordHash` n'apparaît jamais.
- **R113** `[test]` Le mot de passe est haché avec **argon2** (argon2id) avant d'être enregistré ; il n'est jamais stocké ni loggé en clair.
- **R114** `[test]` **⚠ CHOIX** Le refresh token est une suite aléatoire de 32 octets (pas un JWT : on le vérifie de toute façon en base). En base, on ne garde que son **empreinte SHA-256**, avec l'utilisateur et la date d'expiration : une fuite de la base ne donne pas de jetons utilisables.

### Inscription et connexion (routes publiques)

- **R120** `[test]` `POST /auth/register` avec `{ email, password, name }` crée le compte et renvoie 201 avec `data: { "user": {...}, "accessToken": "..." }` + le cookie de refresh (R125) : l'utilisateur est connecté directement.
- **R121** `[test]` `email` : email valide, enregistré sans espaces autour et en minuscules. `name` : 1 à 100 caractères après suppression des espaces autour. `password` : 8 à 128 caractères, sans autre contrainte. Champ manquant, invalide ou inconnu → 400.
- **R122** `[test]` Un email déjà utilisé (sans tenir compte des majuscules) → 409 `EMAIL_ALREADY_USED`, y compris pour deux inscriptions simultanées (R39). _(Modifiée le 2026-11-18 : nouveau format.)_
- **R123** `[test]` `POST /auth/login` avec `{ email, password }` corrects → 200, même corps que R120 + nouveau cookie de refresh. L'email est comparé sans tenir compte des majuscules.
- **R124** `[test]` **⚠ CHOIX** Email inconnu **ou** mauvais mot de passe → 401 `INVALID_CREDENTIALS` avec **le même message** (`Invalid email or password`) : on ne révèle pas quels emails ont un compte.
- **R125** `[test]` **⚠ CHOIX** Le cookie s'appelle `refresh_token` : `HttpOnly`, `SameSite=Strict`, `Path=/api/v1/auth`, durée = `REFRESH_TOKEN_TTL_DAYS`, `Secure` quand `NODE_ENV=production`.

### Jetons

- **R130** `[test]` L'access token est un JWT signé HS256 avec `JWT_SECRET`, qui contient `sub` (l'id de l'utilisateur) et expire après `JWT_ACCESS_TTL`.
- **R131** `[test]` `POST /auth/refresh` avec un cookie de refresh valide → 200 avec `data: { "accessToken": "..." }` + un **nouveau** cookie. L'ancien refresh token est supprimé en base (**rotation**) : le réutiliser → 401.
- **R132** `[test]` Cookie absent, inconnu ou expiré → 401 `INVALID_REFRESH_TOKEN`. _(Modifiée le 2026-11-18 : nouveau format.)_
- **R133** `[test]` `POST /auth/logout` supprime en base le refresh token du cookie, efface le cookie, et renvoie 200 `{ "code": 200, "data": null }` (R29). Sans cookie ou avec un cookie inconnu : même réponse (rien à faire). _(Modifiée le 2026-11-18 : nouveau format.)_
- **R134** `[test]` Chaque connexion (register, login) crée sa propre session : se connecter sur un deuxième appareil ne déconnecte pas le premier, et le logout ne ferme que la session de son cookie.

### Routes protégées

- **R140** `[test]` Toutes les routes demandent un access token valide, **sauf** `GET /health`, `POST /auth/register`, `/auth/login`, `/auth/refresh` et `/auth/logout`.
- **R141** `[test]` En-tête `Authorization` absent, mal formé, jeton à la signature fausse ou expiré → 401 `INVALID_ACCESS_TOKEN` (format R30). Le client réagit à ce 401 en appelant `/auth/refresh`. _(Modifiée le 2026-11-18 : nouveau format.)_
- **R142** `[test]` `GET /me` renvoie 200 avec l'utilisateur connecté dans `data` (format R112). Jeton valide mais compte disparu → 401 `ACCOUNT_NOT_FOUND`.
- **R143** `[test]` `PATCH /me` permet seulement de changer `name` (règles de R121) → 200 avec l'utilisateur à jour. Corps vide, `email`, `password` ou tout autre champ → 400.
- **R144** `[test]` Les logs ne contiennent jamais l'en-tête `Authorization`, le cookie, ni le mot de passe (masqués par pino).

### Isolation des données

- **R150** `[test]` Chaque entreprise appartient à un utilisateur (`userId`, fixé par le serveur à la création, jamais envoyé par le client). Le `userId` n'apparaît pas dans les réponses (R82 inchangée).
- **R151** `[test]` `GET /companies` ne liste que les entreprises de l'utilisateur connecté ; `meta.total` ne compte que les siennes.
- **R152** `[test]` `GET`, `PATCH` ou `DELETE /companies/:id` sur l'entreprise d'un autre utilisateur → 404 `COMPANY_NOT_FOUND`, exactement comme si elle n'existait pas, et rien n'est modifié.
- **R153** `[test]` L'unicité du nom (R66) devient **par utilisateur** : deux utilisateurs peuvent chacun avoir une entreprise `Acme`, un même utilisateur non.

### Seed et migration

- **R160** `[manuel]` `pnpm db:seed` crée un compte de démo `demo@example.com` / `demo-password`, propriétaire des 8 entreprises fictives. Relancer le seed ne crée pas de doublons (R92).
- **R161** `[manuel]` La migration qui ajoute `user_id` vide la table `companies` (données de dev fictives, recréées par le seed).

## 12. Décisions reportées (à trancher plus tard, notées ici pour ne pas les oublier)

- Suppression d'une entreprise liée à des candidatures (voir R76).
- Auth, plus tard : changer d'email ou de mot de passe, supprimer son compte, limiter les tentatives de connexion (anti force brute), détecter la réutilisation d'un refresh token volé (fermer alors toutes les sessions), CORS avec cookies quand le front appellera l'API.
- Module `offers` : un CRUD complet existe sur la branche `claude/vigilant-hypatia-g3t4j8` (session cloud du 2026-11-16, jamais validé). Écrit avant l'auth : ses numéros de règles (R110–R129) entrent en collision, les offres n'ont pas de `userId`, sa migration est datée d'avant celle d'`identity`. À porter sur `main` quand le cours arrivera aux offres (règles renumérotées, `userId`, nouveau format R29–R39).

## 13. Événements et mails _(étape du cours, validée le 2026-11-18)_

### Principe

Un module **annonce** ce qui vient de se passer (« un utilisateur s'est inscrit ») sur un **bus
d'événements** interne, sans savoir qui écoute. Le module `notifications` **écoute** ces annonces et
envoie les mails. Ainsi `identity` ne sait même pas que les mails existent : ajouter ou retirer un mail
ne touche pas à son code.

```
identity.service ──publish('user.registered')──▶ bus (shared/events) ──▶ notifications.service ──▶ shared/mail ──▶ SMTP
```

### Bus d'événements

- **R170** `[test]` `src/shared/events/` fournit un bus construit sur `EventEmitter` de Node (`node:events`), avec deux fonctions typées : `publish(name, payload)` et `subscribe(name, handler)`. Un nom d'événement inconnu ou un payload de la mauvaise forme ne compile pas.
- **R171** `[test]` Événements publiés par `identity`, **seulement après une action réussie** :

  | Événement         | Quand                      | Payload                                |
  | ----------------- | -------------------------- | -------------------------------------- |
  | `user.registered` | inscription réussie (R120) | `userId`, `email`, `name`              |
  | `user.logged_in`  | connexion réussie (R123)   | `userId`, `email`, `name`, `at` (date) |
  | `user.updated`    | `PATCH /me` réussi (R143)  | `userId`, `email`, `name` (le nouveau) |

  Un payload ne contient jamais de mot de passe, d'empreinte ni de jeton. Une action refusée (400, 401, 409) ne publie rien. `POST /auth/refresh` et le logout ne publient rien.

- **R172** `[test]` **⚠ CHOIX** Le bus n'attend pas les écouteurs : la réponse HTTP part sans attendre l'envoi du mail. Si un écouteur échoue (serveur mail éteint…), l'erreur est écrite dans les logs (niveau `error`) et **n'atteint jamais le client** : l'inscription, la connexion ou la modification réussit quand même. Pas de nouvel essai.
- **R173** `[lint]` Aucun module n'importe le module `notifications` : il est branché une seule fois dans `app.ts`. Un module ne communique avec lui que par les événements.

### Mails (module `notifications`)

- **R174** `[test]` Mails envoyés **en français, en texte brut** (pas de HTML), à l'email de l'utilisateur, depuis `MAIL_FROM` :
  | Événement         | Sujet                              | Le texte contient                                                                        |
  | ----------------- | ---------------------------------- | ---------------------------------------------------------------------------------------- |
  | `user.registered` | `Bienvenue sur Alternance Tracker` | le nom de l'utilisateur                                                                  |
  | `user.logged_in`  | `Nouvelle connexion à ton compte`  | la date et l'heure (heure de Paris), et « si ce n'est pas toi, change ton mot de passe » |
  | `user.updated`    | `Ton profil a été modifié`         | le nouveau nom                                                                           |
- **R175** `[test]` **⚠ CHOIX** L'inscription envoie **seulement** le mail de bienvenue, pas celui de connexion (même si elle connecte l'utilisateur, R120). Chaque `PATCH /me` réussi envoie un mail, même si le nom n'a pas changé.
- **R176** `[manuel]` Le seed ne déclenche aucun mail (il passe par le repository, pas par le service).

### Envoi et configuration

- **R177** `[manuel]` `src/shared/mail/` envoie les mails en SMTP avec **nodemailer**. Variables (R20), toutes avec une valeur par défaut, aucune n'est un secret en développement : `SMTP_HOST` (`localhost`), `SMTP_PORT` (`1025`), `MAIL_FROM` (`Alternance Tracker <no-reply@alternance.local>`).
- **R178** `[manuel]` En développement, `docker compose up -d` démarre aussi **Mailpit** : un faux serveur mail qui garde tous les mails (SMTP sur le port 1025, boîte de réception lisible sur http://localhost:8025). Aucun mail ne part sur Internet.
- **R179** `[test]` Les tests n'utilisent pas de vrai serveur SMTP : `buildApp` reçoit un faux expéditeur qui garde les mails en mémoire (comme `pingDatabase` pour R51).
