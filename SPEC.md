# SPEC — Suivi de candidatures d'alternance

Statut : **validé le 2026-11-16** ; section 11 (`identity`) **validée le 2026-11-18**. Sections 10 (console web) et 13 (événements et mails) **validées le 2026-11-18**. Section 5 (format des réponses et erreurs) et règles marquées « modifiée le 2026-11-18 : nouveau format » : **validées le 2026-11-18**. Section 3, R37–R39, R170, R173, R176, R177 et section 14 (clean architecture) **réécrites le 2026-11-25 : à valider**. Section 16 (rôles et permissions) **validée le 2026-11-25**. (Toute modification passe par ce fichier, puis les tests, puis le code.)

Ce fichier liste tout ce qui a été décidé, sous forme de règles numérotées.
Chaque règle marquée `[test]` a au moins un test automatique dont le nom cite son numéro (ex. `R23`).
Les règles marquées `[lint]` sont vérifiées par ESLint, celles marquées `[manuel]` sont vérifiées à la main avant de livrer.

Les points marqués **⚠ CHOIX** sont des décisions que ton brief ne tranchait pas : c'est surtout eux qu'il faut relire.

---

## 1. Périmètre

**v1 (cette session)** : fondations du monorepo, socle partagé, module `companies` en CRUD complet,
dossiers + README des autres modules, docs du domaine, seed, squelette web.

**Étape en cours (2026-11-25, consigne du cours)** : passage de tout le code de l'API en **clean architecture** (sections 3 et 14), sans changer le comportement de l'API. Faits : événements et mails (section 13), authentification JWT et isolation des données (section 11), format des réponses (section 5).

**Plus tard (pas codé maintenant)** : contacts, offres, candidatures + machine à états

- historique, entretiens, relances planifiées, documents, stats, import via extension Chrome + Ollama,
  récap Discord/email, export .ics, front React (kanban, page « Aujourd'hui »), PWA.

## 2. Stack et outillage

- **R1** `[manuel]` Monorepo pnpm workspaces : `apps/api`, `apps/web` (`packages/` seulement si un besoin apparaît).
- **R2** `[manuel]` API : Node.js LTS, TypeScript en mode `strict`, Fastify. (Contrainte du cours : Node.js + architecture orientée métier, en clean architecture depuis le 2026-11-25, section 3.)
- **R3** `[manuel]` Base : PostgreSQL, accès via Prisma, migrations versionnées dans le repo.
- **R4** `[manuel]` Validation avec Zod ; les types TypeScript des entrées/sorties sont dérivés des schémas Zod (jamais écrits deux fois).
- **R5** `[manuel]` Scripts à la racine : `dev`, `build`, `test`, `lint`, `db:migrate`, `db:seed`.
- **R6** `[manuel]` `docker compose up -d` démarre PostgreSQL (port 5432) ; l'API peut aussi tourner en mode dev dans Compose.
- **R7** `[manuel]` Les tests utilisent une base séparée (`alternance_test`) : lancer les tests n'efface jamais les données de dev.
- **R8** `[manuel]` **⚠ CHOIX** Langue : code, noms de fichiers, messages d'erreur de l'API et commits en anglais ; documentation (`docs/`, README, CLAUDE.md, SPEC.md) en français.

## 3. Architecture _(réécrite le 2026-11-25, consigne du cours : clean architecture)_

Le métier est au centre et ne dépend de rien ; les outils techniques (Prisma, Fastify, argon2,
nodemailer…) sont à l'extérieur et se branchent sur lui. Les imports pointent toujours vers le centre :

```
interface (Fastify, écouteurs)  ──►  application (cas d'usage, ports)  ──►  domain (entités)
infrastructure (Prisma, argon2…) ──►  application / domain
composition (*.module.ts, app.ts) : le seul endroit qui assemble les couches
```

- **R10** `[manuel]` Le code de l'API est rangé par contexte métier dans `src/modules/<module>/` (identity, companies, notifications, health, et plus tard offers, applications, interviews, reminders, documents, insights), plus `src/shared/` (ce qui sert à plusieurs modules) et `src/jobs/`. _(Modifiée le 2026-11-25 : `health` devient un module.)_
- **R11** `[manuel]` Chaque module, et `shared/`, est découpé en **quatre couches**, plus un fichier de composition :
  - `domain/` : entités, objets valeur, erreurs métier, règles pures (aucune entrée-sortie) ;
  - `application/` : les **ports** (types qui décrivent ce dont le métier a besoin : « sauver une entreprise », « hacher un mot de passe »…), les schémas d'entrée, et les **cas d'usage**, un par fichier dans `application/use-cases/` ;
  - `infrastructure/` : les **adaptateurs** qui implémentent les ports avec un outil (Prisma, argon2, `node:crypto`, nodemailer, `EventEmitter`, lecture de la config) ;
  - `interface/` : ce qui fait entrer une demande dans l'application : `interface/http/` (routes, controllers, presenters, hooks Fastify) et `interface/events/` (écouteurs d'événements) ;
  - `<module>.module.ts` : la composition du module (voir R18).
    _(Modifiée le 2026-11-25 : remplace routes → controller → service → repository.)_
- **R12** `[lint]` **Règle des dépendances.** `domain/` n'importe que `domain/` (du module ou de `shared/`). `application/` n'importe que `domain/` et `application/`. `infrastructure/` n'importe jamais `interface/`. `interface/` n'importe jamais `infrastructure/`. Seuls les fichiers de composition (`*.module.ts`, `app.ts`, `server.ts`), le seed et les tests importent plusieurs couches librement. _(Modifiée le 2026-11-25 : remplace « seul un repository importe Prisma », couvert par R17.)_
- **R13** `[lint]` Un module n'importe jamais un fichier d'un autre module ; `shared/` n'importe jamais un module. Seul `app.ts` assemble les modules entre eux. _(Modifiée le 2026-11-25 : avant, un module pouvait importer le service d'un autre.)_
- **R14** `[manuel]` Un controller ne contient aucune règle métier ni aucune validation : il lit la requête, passe les données brutes au cas d'usage, passe le résultat au presenter et envoie la réponse (R37). Un cas d'usage ne connaît ni `request` ni `reply`. _(Modifiée le 2026-11-25 : cas d'usage au lieu de service.)_
- **R15** `[test]` Toutes les routes sont sous le préfixe `/api/v1`.
- **R16** `[manuel]` Chaque module qui répond en HTTP a un **presenter** (`interface/http/*.presenter.ts`) qui transforme l'entité renvoyée par le cas d'usage en réponse HTTP, champ par champ. C'est le controller qui l'appelle ; le cas d'usage ne connaît pas le format des réponses. _(Ajoutée le 2026-11-16, modifiée le 2026-11-25 : emplacement.)_
- **R17** `[lint]` Chaque outil technique n'est importé que dans sa couche : le client Prisma (`generated/prisma`, `shared/infrastructure/db/prisma.ts`), `argon2`, `nodemailer`, `node:events` et la config (`env.ts`) seulement dans `infrastructure/` ; `fastify` et `@fastify/*` seulement dans `interface/`. Exceptions : les fichiers de composition, le seed et les tests. Zod est permis dans `domain/`, `application/` et `interface/` (R181). _(Ajoutée le 2026-11-25.)_
- **R18** `[manuel]` **Injection des dépendances par des fonctions** (pas de classes, pas de conteneur) : un cas d'usage est créé par une _factory_ qui reçoit ses ports, `makeCreateCompany({ companies, ids, clock })`, et renvoie la fonction prête à servir. Le fichier `<module>.module.ts` crée les adaptateurs réels, les donne aux factories et renvoie les routes (ou les écouteurs) du module ; `app.ts` appelle chaque module. Les valeurs de la config dont un cas d'usage ou une route a besoin (durée de session, `MAIL_FROM`…) lui sont passées de la même façon. _(Ajoutée le 2026-11-25.)_
- **R19** `[manuel]` Un port est un **type TypeScript** dans `application/` (ex. `type CompanyRepository = { findById(...): Promise<Company | null>; ... }`). Chaque adaptateur est vérifié par le compilateur contre son port (`satisfies CompanyRepository`). _(Ajoutée le 2026-11-25.)_

## 4. Configuration

- **R20** `[test]` Les variables d'environnement sont validées au démarrage avec Zod. S'il en manque une ou qu'une valeur est invalide, l'API refuse de démarrer et le message nomme la variable en cause.
- **R21** `[manuel]` Un fichier `.env.example` liste toutes les variables ; `.env` n'est jamais commité.

## 5. Format des réponses et erreurs _(réécrite le 2026-11-18, consigne du cours)_

Trois principes : **les succès sont renvoyés par les controllers**, **une erreur vient toujours du
domaine ou d'un cas d'usage** (avant le 2026-11-25 : « d'un service »), **une erreur de la base n'est
jamais renvoyée au client**.

### Succès

- **R36** `[test]` Tout succès a la forme `{ "code", "data", "meta"? }` : `code` répète le statut HTTP (nombre, ex. `200`, `201`), `data` contient le résultat, `meta` n'existe que pour les listes (R40).
- **R37** `[lint]` Seuls les controllers construisent une réponse de succès (avec l'outil commun `shared/interface/http/responses.ts`). Aucun autre fichier ne l'importe (presenter compris). _(Modifiée le 2026-11-25 : emplacement.)_
- **R29** `[test]` **⚠ CHOIX** Une action réussie qui n'a rien à renvoyer (suppression, logout) répond **200** `{ "code": 200, "data": null }` (plus de 204 sans corps : tous les succès ont la même forme).

### Erreurs

- **R30** `[test]` Toute erreur renvoyée par l'API a la forme `{ "code", "message", "fields"?, "errCode" }` (à plat, sans enveloppe) : `code` répète le statut HTTP (nombre), `message` est une phrase en anglais pour les humains, `errCode` un code stable en majuscules pour les programmes, `fields` n'existe que pour une erreur de validation (R32).
- **R31** `[test]` Les `errCode` sont **précis** (un par cas). Liste complète :

  | `errCode`                | HTTP | Quand                                                           |
  | ------------------------ | ---- | --------------------------------------------------------------- |
  | `VALIDATION_ERROR`       | 400  | données envoyées invalides (corps, paramètres d'URL, query)     |
  | `BAD_REQUEST`            | 400  | requête illisible avant notre code (JSON mal formé…), R35       |
  | `INVALID_CREDENTIALS`    | 401  | login : email inconnu ou mauvais mot de passe (R124)            |
  | `INVALID_ACCESS_TOKEN`   | 401  | access token absent, mal formé, faux ou expiré (R141)           |
  | `INVALID_REFRESH_TOKEN`  | 401  | cookie de refresh absent, inconnu ou expiré (R132)              |
  | `ACCOUNT_NOT_FOUND`      | 401  | jeton valide mais le compte n'existe plus                       |
  | `PERMISSION_DENIED`      | 403  | le rôle n'a pas la permission demandée (R308)                   |
  | `ACCOUNT_SUSPENDED`      | 403  | compte suspendu (R306, R307)                                    |
  | `COMPANY_NOT_FOUND`      | 404  | entreprise inexistante ou d'un autre utilisateur (R71, R152)    |
  | `ROUTE_NOT_FOUND`        | 404  | URL inconnue (R34)                                              |
  | `USER_NOT_FOUND`         | 404  | `PATCH /admin/users/:id` d'un compte inconnu (R312)             |
  | `EMAIL_ALREADY_USED`     | 409  | inscription avec un email déjà pris (R122)                      |
  | `COMPANY_NAME_TAKEN`     | 409  | nom d'entreprise déjà pris par cet utilisateur (R66)            |
  | `CANNOT_CHANGE_OWN_ROLE` | 409  | un admin change son propre rôle (R313)                          |
  | `REQUEST_ERROR`          | 4xx  | autre refus de Fastify avant notre code (corps trop gros…), R35 |
  | `INTERNAL_ERROR`         | 500  | bug ou panne imprévue (R33)                                     |
  | `DATABASE_UNAVAILABLE`   | 503  | la base ne répond pas (R51)                                     |

  Un nouveau cas d'erreur = une nouvelle ligne ici, avant le code.

- **R32** `[test]` **⚠ CHOIX** Pour une erreur de validation (`VALIDATION_ERROR`), `fields` est un objet « champ → message » : `{ "name": "Too small: …", "website": "Invalid URL" }`. Un champ imbriqué s'écrit avec des points (`address.city`). Un champ inconnu apparaît sous son nom avec le message `Unknown field`. S'il y a plusieurs messages pour un champ, seul le premier est gardé. Une erreur qui ne vise aucun champ (ex. `PATCH` avec `{}`) devient le `message`, et `fields` est absent s'il est vide ; sinon `message` vaut `Invalid request data`.
- **R38** `[lint]` **Une erreur métier vient toujours du domaine ou d'un cas d'usage.** Les classes d'erreur (`shared/domain/errors.ts`) **ne connaissent pas HTTP** : chacune porte une _sorte_ et un `errCode` de R31. Seuls les fichiers de `domain/` et `application/` les créent et les lancent (importer seulement un **type** d'erreur est permis partout). La **validation** en fait partie : chaque cas d'usage reçoit les données brutes (corps, paramètres d'URL, query) et les vérifie lui-même avec Zod (`parseInput`, `shared/application/`). Le contrôle de l'access token est décidé par le cas d'usage `checkAccessToken` d'`identity` (le hook Fastify ne fait que lui transmettre le résultat de la vérification). Le handler central (`shared/interface/http/error-handler.ts`) traduit la sorte en statut HTTP :

  | Sorte (classe)                        | HTTP |
  | ------------------------------------- | ---- |
  | validation (`ValidationError`)        | 400  |
  | non authentifié (`UnauthorizedError`) | 401  |
  | interdit (`ForbiddenError`)           | 403  |
  | introuvable (`NotFoundError`)         | 404  |
  | conflit (`ConflictError`)             | 409  |
  | indisponible (`UnavailableError`)     | 503  |

  **Seules exceptions**, créées par le handler central : les refus de Fastify avant notre code (R34, R35) et les bugs imprévus (R33). _(Modifiée le 2026-11-25 : « service » devient domaine ou cas d'usage ; les erreurs perdent leur statut HTTP.)_

- **R39** `[test]` **Une erreur de la base n'est jamais renvoyée au client.** Un refus de la base que l'on sait prévoir (doublon refusé par un index unique, code Prisma `P2002`) est reconnu dans l'adaptateur de l'infrastructure (le repository Prisma), qui le signale au cas d'usage par une valeur de retour ; le cas d'usage lance l'erreur métier habituelle (ex. `COMPANY_NAME_TAKEN`, `EMAIL_ALREADY_USED`). Toute autre erreur de base devient un 500 `INTERNAL_ERROR` sans aucun détail (R33). _(Modifiée le 2026-11-25 : adaptateur et cas d'usage.)_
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
register (identity) ──publish('user.registered')──▶ bus (shared/infrastructure/events) ──▶ sendWelcome (notifications) ──▶ Mailer ──▶ SMTP
```

### Bus d'événements

- **R170** `[test]` Le catalogue des événements et les ports `EventPublisher` (`publish(name, payload)`) et `EventSubscriber` (`subscribe(name, handler)`) sont dans `shared/application/` ; le bus qui les implémente, construit sur `EventEmitter` de Node (`node:events`), est dans `shared/infrastructure/events/`. Un nom d'événement inconnu ou un payload de la mauvaise forme ne compile pas. Un cas d'usage reçoit l'`EventPublisher` par injection (R18). _(Modifiée le 2026-11-25 : ports et adaptateur.)_
- **R171** `[test]` Événements publiés par `identity`, **seulement après une action réussie** :

  | Événement         | Quand                      | Payload                                |
  | ----------------- | -------------------------- | -------------------------------------- |
  | `user.registered` | inscription réussie (R120) | `userId`, `email`, `name`              |
  | `user.logged_in`  | connexion réussie (R123)   | `userId`, `email`, `name`, `at` (date) |
  | `user.updated`    | `PATCH /me` réussi (R143)  | `userId`, `email`, `name` (le nouveau) |

  Un payload ne contient jamais de mot de passe, d'empreinte ni de jeton. Une action refusée (400, 401, 409) ne publie rien. `POST /auth/refresh` et le logout ne publient rien.

- **R172** `[test]` **⚠ CHOIX** Le bus n'attend pas les écouteurs : la réponse HTTP part sans attendre l'envoi du mail. Si un écouteur échoue (serveur mail éteint…), l'erreur est écrite dans les logs (niveau `error`) et **n'atteint jamais le client** : l'inscription, la connexion ou la modification réussit quand même. Pas de nouvel essai.
- **R173** `[lint]` Aucun module n'importe le module `notifications` : il est branché une seule fois dans `app.ts`. Un module ne communique avec lui que par les événements. (Cas particulier de R13.)

### Mails (module `notifications`)

- **R174** `[test]` Mails envoyés **en français, en texte brut** (pas de HTML), à l'email de l'utilisateur, depuis `MAIL_FROM` :
  | Événement         | Sujet                              | Le texte contient                                                                        |
  | ----------------- | ---------------------------------- | ---------------------------------------------------------------------------------------- |
  | `user.registered` | `Bienvenue sur Alternance Tracker` | le nom de l'utilisateur                                                                  |
  | `user.logged_in`  | `Nouvelle connexion à ton compte`  | la date et l'heure (heure de Paris), et « si ce n'est pas toi, change ton mot de passe » |
  | `user.updated`    | `Ton profil a été modifié`         | le nouveau nom                                                                           |
- **R175** `[test]` **⚠ CHOIX** L'inscription envoie **seulement** le mail de bienvenue, pas celui de connexion (même si elle connecte l'utilisateur, R120). Chaque `PATCH /me` réussi envoie un mail, même si le nom n'a pas changé.
- **R176** `[manuel]` Le seed ne déclenche aucun mail (il passe par les adaptateurs de l'infrastructure, pas par les cas d'usage). _(Modifiée le 2026-11-25.)_

### Envoi et configuration

- **R177** `[manuel]` Le port `Mailer` est dans `modules/notifications/application/` ; l'adaptateur `modules/notifications/infrastructure/smtp-mailer.ts` envoie les mails en SMTP avec **nodemailer**. _(Emplacement modifié le 2026-11-25 ; avant : `shared/mail/`.)_ Variables (R20), toutes avec une valeur par défaut, aucune n'est un secret en développement : `SMTP_HOST` (`localhost`), `SMTP_PORT` (`1025`), `MAIL_FROM` (`Alternance Tracker <no-reply@alternance.local>`).
- **R178** `[manuel]` En développement, `docker compose up -d` démarre aussi **Mailpit** : un faux serveur mail qui garde tous les mails (SMTP sur le port 1025, boîte de réception lisible sur http://localhost:8025). Aucun mail ne part sur Internet.
- **R179** `[test]` Les tests n'utilisent pas de vrai serveur SMTP : `buildApp` reçoit un faux expéditeur qui garde les mails en mémoire (comme `pingDatabase` pour R51).

## 14. Clean architecture : domaine riche et tests sans base _(ajoutée le 2026-11-25, consigne du cours : à valider)_

### Principe

Les entités ne sont plus de simples lignes de la base : elles portent leurs règles. Le comportement de
l'API (routes, réponses, erreurs, cookies, mails) ne change pas.

### Entités et objets valeur

- **R180** `[test]` Une **entité** (`Company`, `User`, `Session`) est un objet **immuable** (`Readonly`) : on ne la crée et on ne la modifie qu'avec les fonctions de son fichier de domaine (`createCompany`, `updateCompany`, `registerUser`, `renameUser`, `openSession`…). Une modification renvoie une **nouvelle** entité, l'ancienne ne change pas.
- **R181** `[test]` Chaque champ qui a une règle est un **objet valeur** défini une seule fois dans `domain/` avec un schéma Zod « marqué » (`.brand()`) : `CompanyName` (R61), `Website` (R63), `CompanySize` (R64), les textes facultatifs (R65), `Email` (R121, sans espaces et en minuscules), `UserName` (R121), `Password` (R121), `PasswordHash`. Les schémas d'entrée de `application/` réutilisent ces objets valeur : chaque limite n'est écrite qu'**une fois**.
- **R182** `[test]` Une entité ne peut pas être construite avec une valeur non vérifiée : passer une simple chaîne (`'Acme'`) là où un `CompanyName` est attendu **ne compile pas** (vérifié par un test avec `@ts-expect-error` et par `pnpm typecheck`).
- **R183** `[test]` L'**id** (uuid) et les dates `createdAt` / `updatedAt` d'une entité sont fixés par le domaine à sa création et à sa modification, avec deux ports de `shared/application/` : `IdGenerator` et `Clock`. La base ne fait qu'enregistrer ces valeurs. Un test qui donne une fausse horloge obtient exactement ses dates.
- **R184** `[test]` Les règles d'une session sont dans l'entité `Session` du domaine : sa date d'expiration (`REFRESH_TOKEN_TTL_DAYS`, R125) et `isSessionExpired(session, now)` (R132).

### Ports d'`identity` et de `notifications`

- **R185** `[manuel]` `identity` déclare les ports `UserRepository`, `SessionRepository`, `PasswordHasher` (argon2id, R113, y compris la vérification « à vide » qui égalise le temps de réponse, R124) et `TokenGenerator` (jeton aléatoire de 32 octets et son empreinte SHA-256, R114). La signature de l'access token (JWT) et le cookie restent dans `interface/http/` : c'est la façon dont l'identité voyage en HTTP.
- **R186** `[manuel]` Dans `notifications`, le texte des mails (R174) est écrit par les cas d'usage de `application/` ; ils reçoivent le port `Mailer` et `MAIL_FROM` par injection. Les écouteurs (`interface/events/`) relient chaque événement à son cas d'usage.
- **R187** `[manuel]` `health` : le cas d'usage `checkHealth` reçoit le port `DatabasePing` (R50, R51). `buildApp({ pingDatabase })` continue de permettre aux tests de le remplacer.

### Tests

- **R188** `[test]` Chaque cas d'usage a au moins un test **unitaire sans base de données** : il reçoit des adaptateurs **en mémoire** (faux repository, fausse horloge, faux générateur d'ids, faux hasher…) rangés dans `test/fakes/`. Les noms de ces tests citent la règle métier vérifiée (ex. `R66`) et `R188`.
- **R189** `[test]` Les tests HTTP existants (R15–R179) passent **sans changer ce qu'ils vérifient** : c'est la preuve que le passage en clean architecture n'a pas changé le comportement de l'API. Seuls leurs imports et les tests des règles d'architecture (`[lint]`) sont adaptés.

## 16. Rôles et permissions par bits _(consigne du cours, validée le 2026-11-25)_

### Principe

Les droits d'un utilisateur tiennent dans **un seul nombre entier**, la colonne `permissions` de la table
`users`. Chaque **bit** de ce nombre est une permission : le bit vaut 1 si l'utilisateur a le droit, 0 sinon.
Un **rôle** est juste un nom donné à une combinaison de bits toute prête. Exemple : `user` = 1 + 2 = 3
(binaire `00011`).

Les permissions sont **découpées comme l'architecture** _(décidé le 2026-11-25, après la première version)_ :

- le **noyau** (`shared/domain/permissions.ts`) contient le **mécanisme** (opérations sur les bits, acteur,
  `requirePermission`, vérification des collisions) et les permissions **communes à tous les contextes** ;
- chaque **contexte** (module) déclare **ses propres** permissions dans son domaine ;
- `app.ts`, qui assemble les modules, vérifie au démarrage qu'aucun bit n'est pris deux fois.

```
bit:          4        3        2         1        0
permission:  USERS    USERS    (réservé)  DATA     DATA
             _MANAGE  _READ    documents  _WRITE   _READ
contexte:    identity identity —          noyau    noyau
user (3):     0        0        0         1        1
admin (27):   1        1        0         1        1
```

### Permissions et rôles

- **R300** `[test]` Le **registre des bits**. Une permission est déclarée par son contexte, avec un numéro de
  bit fixé ici :

  | Bit | Nom            | Valeur | Déclarée dans                                                 | Permet                                                       |
  | --- | -------------- | ------ | ------------------------------------------------------------- | ------------------------------------------------------------ |
  | 0   | `DATA_READ`    | 1      | noyau, `shared/domain/permissions.ts`                         | lire ses propres données                                     |
  | 1   | `DATA_WRITE`   | 2      | noyau, `shared/domain/permissions.ts`                         | créer, modifier, supprimer ses données ; modifier son profil |
  | 2   | _réservé_      | 4      | futur module `documents` (`DOCUMENTS_UPLOAD`)                 | envoyer des fichiers                                         |
  | 3   | `USERS_READ`   | 8      | `identity`, `modules/identity/domain/identity.permissions.ts` | voir la liste des comptes                                    |
  | 4   | `USERS_MANAGE` | 16     | `identity`, `modules/identity/domain/identity.permissions.ts` | changer le rôle d'un compte                                  |
  | 5   | _réservé_      | 32     | futur module `insights` (`STATS_GLOBAL`)                      | statistiques de toute l'app                                  |
  | 6   | _réservé_      | 64     | futur partage (`SHARED_READ`, rôle `coach`)                   | lire les données partagées par un autre                      |

  Une permission n'existe dans le code **que quand son contexte existe** : un bit réservé n'est qu'une ligne
  de ce tableau. **Un bit ne change jamais de numéro** : les nombres déjà en base deviendraient faux. Un bit
  va de 0 à 30 (`users.permissions` est un `INT` signé de 32 bits, et JavaScript calcule les bits sur 32 bits).

- **R301** `[test]` Les rôles, dans `modules/identity/domain/role.ts`, tous attribuables :

  | Rôle        | Permissions                                             | Valeur |
  | ----------- | ------------------------------------------------------- | ------ |
  | `suspended` | aucune                                                  | 0      |
  | `demo`      | `DATA_READ`                                             | 1      |
  | `user`      | `DATA_READ`, `DATA_WRITE`                               | 3      |
  | `admin`     | toutes les permissions **connues** (noyau + `identity`) | 27     |

  Plus tard : quand un contexte ajoute une permission, une migration la donne aux rôles concernés (par
  exemple `DOCUMENTS_UPLOAD` aux comptes `user` et `admin`) ; le rôle `coach` arrivera avec le partage.

- **R302** `[test]` Les opérations sur les bits sont des fonctions pures du noyau : `hasPermission(permissions, p)` (`(permissions & p) === p`), `grant` (`|`), `revoke` (`& ~`), `permissionNames(permissions, catalogue)` (la liste des noms, dans l'ordre des bits), et dans `identity` `roleOf(permissions)` (le nom du rôle dont la valeur est exactement celle-là, sinon `custom`).
- **R303** `[test]` En base, `users.permissions` est un entier (`INT NOT NULL DEFAULT 3`). La migration `roles_split` met le défaut à 3 et **efface les bits réservés** (2, 5, 6) des comptes existants : `user` 7 → 3, `admin` 127 → 27.
- **R304** `[test]` L'inscription (R120) crée toujours un compte `user` (3). Envoyer `role` ou `permissions` à l'inscription → 400 (champ inconnu, R121). **Aucune route publique ne crée d'admin.**
- **R318** `[test]` Une permission mal déclarée **empêche l'app de démarrer** (`buildApp` lance une erreur) : deux permissions sur le même bit, deux fois le même nom, ou un bit hors de 0 à 30. Chaque contexte qui déclare des permissions les donne à `app.ts` par son `*.module.ts`.

### Vérification

- **R305** `[test]` Les permissions sont **relues en base à chaque requête protégée** (pas mises dans le JWT, qui ne contient toujours que `sub`, R130) : un changement de rôle s'applique tout de suite. Le cas d'usage `checkAccessToken` vérifie le jeton, charge le compte et renvoie l'**acteur** (`{ userId, permissions }`), que le hook range sur la requête.
- **R306** `[test]` Compte disparu → 401 `ACCOUNT_NOT_FOUND` sur **toute** route protégée (avant : seulement `/me`). Compte `suspended` (0) → 403 `ACCOUNT_SUSPENDED` sur toute route protégée.
- **R307** `[test]` `POST /auth/login` et `POST /auth/refresh` d'un compte suspendu → 403 `ACCOUNT_SUSPENDED`. Pour le login, seulement **après** un mot de passe correct (sinon 401 `INVALID_CREDENTIALS` comme d'habitude, R124 : on ne révèle rien sans le mot de passe). Aucune session n'est créée ; au refresh, la session est supprimée.
- **R308** `[test]` C'est **le cas d'usage** qui exige une permission (R38) : il reçoit l'acteur et appelle `requirePermission(actor, p)`, qui lance une `ForbiddenError` (nouvelle sorte `forbidden` → 403, `errCode` `PERMISSION_DENIED`). Le controller ne décide rien.
- **R309** `[test]` Permissions demandées :

  | Route                                  | Permission                      |
  | -------------------------------------- | ------------------------------- |
  | `GET /me`                              | aucune (connecté, pas suspendu) |
  | `PATCH /me`                            | `DATA_WRITE`                    |
  | `GET /companies`, `GET /companies/:id` | `DATA_READ`                     |
  | `POST`, `PATCH`, `DELETE /companies…`  | `DATA_WRITE`                    |
  | `GET /admin/users`                     | `USERS_READ`                    |
  | `PATCH /admin/users/:id`               | `USERS_MANAGE`                  |

  La permission est vérifiée **avant** les données (le corps n'est pas validé, rien n'est lu en base) : un compte `demo` qui envoie un corps invalide reçoit 403, pas 400. La donnée d'un autre utilisateur reste un 404 (R152) : la permission dit ce qu'on peut faire, pas à qui c'est.

### Réponses

- **R310** `[test]` Un utilisateur renvoyé par l'API (R112) contient en plus `role` (R302) et `permissions` (la liste des noms, dans l'ordre des bits : `["DATA_READ", "DATA_WRITE"]` pour un `user`). Le nombre brut n'est pas renvoyé. _(Complète R112.)_

### Administration (module `identity`)

- **R311** `[test]` `GET /admin/users` : liste paginée (R40–R43) de tous les comptes, triée par email ; filtre `?role=` (un rôle de R301). Format R310.
- **R312** `[test]` `PATCH /admin/users/:id` avec `{ "role" }` (un rôle de R301 ; `custom` ou autre → 400) → 200 avec le compte à jour (`updatedAt` change). Compte inconnu → 404 `USER_NOT_FOUND`.
- **R313** `[test]` **⚠ CHOIX** Un admin ne peut pas changer **son propre** rôle → 409 `CANNOT_CHANGE_OWN_ROLE` (sinon il pourrait se retirer ses droits et ne plus avoir aucun admin).
- **R314** `[test]` **⚠ CHOIX** Passer un compte à `suspended` supprime toutes ses sessions (refresh tokens) : il est déconnecté partout. Ses access tokens sont refusés tout de suite (R305, R306).
- **R315** `[test]` **⚠ CHOIX** Changer un rôle ne publie aucun événement et n'envoie aucun mail.

### Seed et configuration

- **R316** `[manuel]` Le compte de démo `demo@example.com` devient `demo` : **lecture seule**. Ce qu'il voit ne peut plus être cassé (ni par la console web, ni par une démonstration).
- **R317** `[manuel]` Deux variables facultatives, lues **seulement par le seed** : `ADMIN_EMAIL` et `ADMIN_PASSWORD` (8 caractères minimum). Si elles sont présentes, le seed crée ce compte en `admin` (ou passe en `admin` un compte existant, sans changer son mot de passe). Absentes : pas d'admin. `apps/api/.env.example` donne des valeurs de développement (`admin@example.com` / `admin-password`).
