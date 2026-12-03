# SPEC — Suivi de candidatures d'alternance

Statut : **validé le 2026-11-16** ; section 11 (`identity`) **validée le 2026-11-18**. Sections 10 (console web) et 13 (événements et mails) **validées le 2026-11-18**. Section 5 (format des réponses et erreurs) et règles marquées « modifiée le 2026-11-18 : nouveau format » : **validées le 2026-11-18**. Section 3, R37–R39, R170, R173, R176, R177 et section 14 (clean architecture) **réécrites le 2026-11-25 : à valider**. Section 16 (rôles et permissions) **validée le 2026-11-25**. Alignement sur les PDF du cours (R27–R32, R36, R40, R131–R138, R171, R174, section 17) **écrit le 2026-11-25 à la demande de l'auteur (« fais-moi tout ça ») : à relire**, surtout les ⚠ CHOIX. Section 15 (cœur métier) : **lot v1 validé le 2026-11-29** (voir le début de la section), le reste « plus tard ». Section 18 (Swagger), R105 et R297 (console étendue) **écrites le 2026-11-29 à la demande de l'auteur : à relire**. (Toute modification passe par ce fichier, puis les tests, puis le code.)

Ce fichier liste tout ce qui a été décidé, sous forme de règles numérotées.
Chaque règle marquée `[test]` a au moins un test automatique dont le nom cite son numéro (ex. `R23`).
Les règles marquées `[lint]` sont vérifiées par ESLint, celles marquées `[manuel]` sont vérifiées à la main avant de livrer.

Les points marqués **⚠ CHOIX** sont des décisions que ton brief ne tranchait pas : c'est surtout eux qu'il faut relire.

---

## 1. Périmètre

**v1 (cette session)** : fondations du monorepo, socle partagé, module `companies` en CRUD complet,
dossiers + README des autres modules, docs du domaine, seed, squelette web.

**Étape en cours (2026-11-25, consigne du cours)** : passage de tout le code de l'API en **clean architecture** (sections 3 et 14), sans changer le comportement de l'API. Faits : événements et mails (section 13), authentification JWT et isolation des données (section 11), format des réponses (section 5).

**Lot suivant (2026-11-25, à valider)** : le cœur métier (section 15) : contacts, offres, candidatures
et leur machine à états avec historique, entretiens, relances (avec un mail le jour J), documents,
statistiques, tâches planifiées.

**Plus tard (pas codé maintenant)** : import via extension Chrome + Ollama, récap quotidien
Discord/email, export .ics, front React (kanban, page « Aujourd'hui »), PWA.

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

## 5. Format des réponses et erreurs _(réécrite le 2026-11-18, consigne du cours ; alignée le 2026-11-25 sur le PDF « Gestion des erreurs »)_

Trois principes : **les succès sont renvoyés par les controllers**, **une erreur vient toujours du
domaine ou d'un cas d'usage** (avant le 2026-11-25 : « d'un service »), **une erreur de la base n'est
jamais renvoyée au client**.

### Succès

- **R36** `[test]` Tout succès a la forme `{ "data", "meta" }` : `data` contient le résultat (ou `null`), `meta` les infos transverses : toujours `requestId` (R28) et `timestamp` (date ISO de la réponse), plus `page`, `limit`, `total` pour une liste (R40). Le statut HTTP n'est **que** dans la ligne de statut, plus dans le corps. _(Modifiée le 2026-11-25 : support de cours « Gestion des erreurs ».)_
- **R37** `[lint]` Seuls les controllers construisent une réponse de succès (avec l'outil commun `shared/interface/http/responses.ts`). Aucun autre fichier ne l'importe (presenter compris). _(Modifiée le 2026-11-25 : emplacement.)_
- **R29** `[test]` **⚠ CHOIX** Une suppression réussie répond **200** `{ "data": { "deleted": true }, "meta" }` (exemple du cours). Une action sans résultat (logout) répond 200 avec `"data": null`. Jamais de 204 sans corps : tous les succès ont la même forme. _(Modifiée le 2026-11-25 : support de cours « Gestion des erreurs ».)_

### Erreurs

- **R30** `[test]` Toute erreur renvoyée par l'API a la forme `{ "code", "message", "fields"?, "details"? }` (à plat, sans enveloppe) : `code` est le **code stable** en majuscules pour les programmes (R31, ex. `COMPANY_NOT_FOUND`), `message` une phrase en anglais pour les humains, `fields` les erreurs par champ (R32), `details` un contexte métier sans risque (R27). Le statut HTTP n'est pas dans le corps (le cours : « on ne le met pas dans la réponse »). _(Modifiée le 2026-11-25 : support de cours « Gestion des erreurs ».)_
- **R31** `[test]` Les `code` d'erreur sont **précis** (un par cas). Liste complète :

  | `code`                      | HTTP | Quand                                                                  |
  | --------------------------- | ---- | ---------------------------------------------------------------------- |
  | `VALIDATION_ERROR`          | 400  | données envoyées invalides (corps, paramètres d'URL, query)            |
  | `BAD_REQUEST`               | 400  | requête illisible avant notre code (JSON mal formé…), R35              |
  | `INVALID_CREDENTIALS`       | 401  | login : email inconnu ou mauvais mot de passe (R124)                   |
  | `INVALID_ACCESS_TOKEN`      | 401  | access token absent, mal formé, faux ou expiré (R141)                  |
  | `INVALID_REFRESH_TOKEN`     | 401  | cookie de refresh absent, inconnu ou expiré (R132)                     |
  | `REFRESH_TOKEN_REUSED`      | 401  | refresh token déjà utilisé : rejeu, la famille est fermée (R136)       |
  | `ACCOUNT_NOT_FOUND`         | 401  | jeton valide mais le compte n'existe plus                              |
  | `PERMISSION_DENIED`         | 403  | le rôle n'a pas la permission demandée (R308)                          |
  | `ACCOUNT_SUSPENDED`         | 403  | compte suspendu (R306, R307)                                           |
  | `COMPANY_NOT_FOUND`         | 404  | entreprise inexistante ou d'un autre utilisateur (R71, R152)           |
  | `ROUTE_NOT_FOUND`           | 404  | URL inconnue (R34)                                                     |
  | `USER_NOT_FOUND`            | 404  | `PATCH /admin/users/:id` d'un compte inconnu (R312)                    |
  | `EMAIL_ALREADY_USED`        | 409  | inscription avec un email déjà pris (R122)                             |
  | `COMPANY_NAME_TAKEN`        | 409  | nom d'entreprise déjà pris par cet utilisateur (R66)                   |
  | `CANNOT_CHANGE_OWN_ROLE`    | 409  | un admin change son propre rôle (R313)                                 |
  | `REQUEST_ERROR`             | 4xx  | autre refus de Fastify avant notre code (corps trop gros…), R35        |
  | `INTERNAL_ERROR`            | 500  | bug ou panne imprévue (R33)                                            |
  | `DATABASE_UNAVAILABLE`      | 503  | la base ne répond pas (R51)                                            |
  | `UNSUPPORTED_FILE`          | 400  | document qui n'est ni un PDF ni un DOCX (R271)                         |
  | `CONTACT_NOT_FOUND`         | 404  | contact inexistant ou d'un autre utilisateur (R211)                    |
  | `OFFER_NOT_FOUND`           | 404  | offre inexistante ou d'un autre utilisateur (R223)                     |
  | `APPLICATION_NOT_FOUND`     | 404  | candidature inexistante ou d'un autre utilisateur (R233)               |
  | `INTERVIEW_NOT_FOUND`       | 404  | entretien inexistant ou d'un autre utilisateur (R251)                  |
  | `REMINDER_NOT_FOUND`        | 404  | relance inexistante ou d'un autre utilisateur (R262)                   |
  | `DOCUMENT_NOT_FOUND`        | 404  | document inexistant, d'un autre utilisateur, ou pas joint (R273, R275) |
  | `COMPANY_IN_USE`            | 409  | entreprise qui a des offres ou des candidatures (R213)                 |
  | `CONTACT_IN_USE`            | 409  | contact noté sur une candidature (R212)                                |
  | `OFFER_IN_USE`              | 409  | offre qui a une candidature (R223)                                     |
  | `DOCUMENT_IN_USE`           | 409  | document joint à une candidature (R274)                                |
  | `OFFER_ALREADY_APPLIED`     | 409  | deuxième candidature pour la même offre (R232)                         |
  | `INVALID_STATUS_TRANSITION` | 409  | passage de statut interdit (R242)                                      |
  | `NOTHING_TO_UNDO`           | 409  | aucun changement de statut à annuler (R246)                            |
  | `DOCUMENT_ALREADY_ATTACHED` | 409  | document déjà joint à cette candidature (R275)                         |

  _(Lignes `UNSUPPORTED_FILE` à `DOCUMENT_ALREADY_ATTACHED` ajoutées le 2026-11-25 : cœur métier.)_

  Un nouveau cas d'erreur = une nouvelle ligne ici, avant le code.

- **R32** `[test]` **⚠ CHOIX** Pour une erreur de validation (`VALIDATION_ERROR`), `fields` est un objet « champ → **liste de codes** » en minuscules, comme dans le cours (`{ "availabilities": ["duplicate_entry"] }`) : `{ "name": ["too_small"], "website": ["invalid_format"] }`. Les codes sont ceux de Zod (`too_small`, `too_big`, `invalid_type`, `invalid_format`, `invalid_value`…), sauf un champ inconnu : `unknown_field`. Un champ imbriqué s'écrit avec des points (`address.city`). Chaque code n'apparaît qu'une fois par champ. Une erreur qui ne vise aucun champ (ex. `PATCH` avec `{}`) devient le `message`, et `fields` est absent s'il est vide ; sinon `message` vaut `Invalid request data`. Le front traduit les codes (ce ne sont plus des phrases). _(Modifiée le 2026-11-25 : support de cours « Gestion des erreurs ».)_
- **R27** `[test]` Une erreur peut porter `details` : un objet de **contexte métier sans risque** (jamais un secret, une requête SQL ou une stack). Aujourd'hui : `PERMISSION_DENIED` → `{ "permission": "COMPANY_WRITE" }` (la permission manquante), `COMPANY_NAME_TAKEN` → `{ "name": "Acme" }` (le nom en conflit). Absent quand il n'y a rien à dire. _(Ajoutée le 2026-11-25 : support de cours.)_
- **R28** `[test]` Chaque requête reçoit un identifiant `req_` suivi de 8 caractères hexadécimaux (ex. `req_7f3c2c8a`), créé par Fastify. Il est dans `meta.requestId` des succès, dans l'en-tête `x-request-id` de **toutes** les réponses (succès et erreurs) et dans chaque ligne de log de la requête : un client qui signale un problème donne cet id, on retrouve ses logs. _(Ajoutée le 2026-11-25 : support de cours, `meta.requestId`.)_
- **R38** `[lint]` **Une erreur métier vient toujours du domaine ou d'un cas d'usage.** Les classes d'erreur (`shared/domain/errors.ts`) **ne connaissent pas HTTP** : chacune porte une _sorte_ et un `code` de R31. Seuls les fichiers de `domain/` et `application/` les créent et les lancent (importer seulement un **type** d'erreur est permis partout). La **validation** en fait partie : chaque cas d'usage reçoit les données brutes (corps, paramètres d'URL, query) et les vérifie lui-même avec Zod (`parseInput`, `shared/application/`). Le contrôle de l'access token est décidé par le cas d'usage `checkAccessToken` d'`identity` (le hook Fastify ne fait que lui transmettre le résultat de la vérification). Le handler central (`shared/interface/http/error-handler.ts`) traduit la sorte en statut HTTP :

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

- **R40** `[test]` Les listes acceptent `?page=&limit=` et renvoient `{ "data": [...], "meta": { "requestId", "timestamp", "page", "limit", "total" } }`. _(Modifiée le 2026-11-25 : format du cours, R36.)_
- **R41** `[test]` **⚠ CHOIX** Valeurs par défaut : `page=1`, `limit=20`. Maximum : `limit=100`.
- **R42** `[test]` **⚠ CHOIX** `page` ou `limit` invalide (0, négatif, pas un entier, `limit` > 100) → 400 `VALIDATION_ERROR` (on ne corrige pas en silence).
- **R43** `[test]` Demander une page après la dernière renvoie 200 avec `data: []` et le vrai `total`.

## 7. Santé

- **R50** `[test]` `GET /api/v1/health` renvoie 200 avec `data: { "status": "ok", "db": "up" }` quand la base répond. _(Modifiée le 2026-11-18 : nouveau format.)_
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
- **R76** `[test]` **⚠ CHOIX** `DELETE /companies/:id` supprime définitivement et renvoie 200 avec `data: { "deleted": true }` (R29) ; 404 `COMPANY_NOT_FOUND` si elle n'existe pas. _(204 remplacé par 200 le 2026-11-18.)_ Une entreprise qui a des offres ou des candidatures ne peut pas être supprimée : voir R213. _(Modifiée le 2026-11-25 : cœur métier.)_
- **R77** `[test]` `GET /companies` renvoie la liste paginée (R40–R43).
- **R78** `[test]` **⚠ CHOIX** La liste est triée par `name` de A à Z (puis par `id` pour un ordre stable).
- **R79** `[test]` `?city=` filtre sur la ville exacte, sans tenir compte des majuscules (`bordeaux` trouve `Bordeaux`).
- **R80** `[test]` `?q=` cherche un morceau de texte dans le nom, sans tenir compte des majuscules. Les caractères `%` et `_` sont cherchés tels quels (pas de joker SQL) ; même chose pour `?city=` et pour l'unicité du nom (R66).
- **R81** `[test]` `city` et `q` se combinent (les deux conditions doivent être vraies) et `meta.total` compte les résultats filtrés.

### Réponses

- **R82** `[test]` Une entreprise renvoyée par l'API (seule ou dans une liste) contient **exactement** les champs de R60, choisis un par un par le presenter : une colonne ajoutée plus tard en base (ex. `userId`) n'apparaît jamais dans l'API sans décision. Les dates sont du texte ISO 8601 en UTC (`2026-11-16T14:26:46.644Z`). _(Ajoutée le 2026-11-16.)_

## 9. Autres modules, docs, seed

- **R90** `[manuel]` Chaque module a un `README.md` (responsabilité, entités, routes, dépendances). _(Modifiée le 2026-11-25 : cœur métier ; avant, les modules futurs n'avaient qu'un README.)_
- **R91** `[manuel]` `docs/domain.md` décrit les entités, leurs relations et la future machine à états des candidatures ; `docs/roadmap.md` liste les étapes futures.
- **R92** `[manuel]` `pnpm db:seed` insère quelques entreprises bordelaises fictives, appartenant au compte de démo (R160) ; le relancer ne crée pas de doublons.
- **R93** `[manuel]` `CLAUDE.md` à la racine suffit pour reprendre le projet sans cette conversation, et contient la section « Règles front » recopiée telle quelle.

## 10. Web : console de test de l'API _(validée le 2026-11-18)_

`apps/web` est un **outil pour appeler l'API** depuis le navigateur, à la place de `curl` (développement, démo). Ce n'est **pas** le vrai front : celui-ci viendra plus tard, avec la méthode des « Règles front » (`CLAUDE.md`).

- **R100** `[manuel]` Vite + React + TypeScript. **Aucun design** : les styles par défaut du navigateur (police, champs, boutons natifs). Un seul fichier CSS, limité à la mise en page (espacements, colonnes, largeur) : aucune couleur, aucune police, aucune ombre. _(Modifiée le 2026-11-18 : le squelette devient une console de test.)_
- **R102** `[test]` Tous les appels passent par une seule fonction cliente (`src/api/client.ts`), qui renvoie le statut HTTP et le corps JSON **tels quels**. La page affiche toujours la **dernière réponse brute** (méthode, URL, statut, JSON) : on voit exactement le format `{ data, meta }` ou `{ code, message, fields?, details? }`. _(Modifiée le 2026-11-25 : format du cours.)_
- **R103** `[test]` **⚠ CHOIX** L'access token est gardé **en mémoire seulement** (variable JavaScript), jamais dans `localStorage` : un script malveillant injecté dans la page ne pourrait pas le lire après coup. Le refresh token reste dans son cookie httpOnly, géré par le navigateur. Au chargement de la page, la console appelle `POST /auth/refresh` pour retrouver la session (si le cookie existe).
- **R104** `[test]` Si une route protégée répond 401 `INVALID_ACCESS_TOKEN`, le client appelle `POST /auth/refresh` **une fois**, puis rejoue la requête avec le nouveau jeton. Si le refresh échoue, la console passe à l'état « déconnecté ». La réponse affichée est celle de la requête rejouée.
- **R105** `[manuel]` Sections de la page :
  - **Santé** : un bouton `GET /health`.
  - **Compte** : inscription, connexion, déconnexion, `GET /me`, `PATCH /me` (nom). En haut, l'état : « connecté en tant que … » ou « déconnecté ».
  - **Entreprises** : liste paginée (`page`, `limit`, `city`, `q`) affichée en tableau, création et modification (tous les champs de R61 à R65 ; un champ laissé vide n'est pas envoyé à la création, et vaut `null` à la modification), suppression.
  - **Contacts** _(ajouté le 2026-11-29, R297)_ : pour une entreprise choisie par son id, la liste de ses contacts, la création (tous les champs de R210) et la suppression.
  - **Offres** _(ajouté le 2026-11-29, R297)_ : liste paginée (`companyId`, `q`, `closed`) en tableau, création (tous les champs de R221), « clôturer / rouvrir » (`PATCH closed`), suppression.
  - **Candidatures** _(ajouté le 2026-11-29, R297)_ : liste paginée (`status`, `companyId`) en tableau, création (entreprise, offre, contact, canal, notes), et pour une candidature choisie : changement de statut (seuls les statuts permis par R241 sont proposés, avec un commentaire), « Annuler le dernier changement » (R246), historique, suppression.
  - **Documentation** _(ajouté le 2026-11-29)_ : un lien vers la documentation Swagger (R331).
  - **Mails** : un lien vers Mailpit (http://localhost:8025).
- **R106** `[manuel]` Une erreur de l'API s'affiche à côté du formulaire concerné : `code`, `message`, et les codes de `fields` sous leur champ (`too_small`…, la console ne les traduit pas).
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
- **R131** `[test]` `POST /auth/refresh` avec un cookie de refresh valide → 200 avec `data: { "accessToken": "..." }` + un **nouveau** cookie (**rotation**). L'ancien refresh token n'est plus utilisable : il est **marqué utilisé** (`usedAt`) et gardé en base jusqu'à son expiration, pour reconnaître un rejeu (R136). Le nouveau token reste dans la même famille (R135). _(Modifiée le 2026-11-25 : support de cours « Authentification », détection du rejeu.)_
- **R132** `[test]` Cookie absent, inconnu ou expiré → 401 `INVALID_REFRESH_TOKEN`. _(Modifiée le 2026-11-18 : nouveau format.)_
- **R133** `[test]` `POST /auth/logout` supprime en base **toute la famille** du refresh token du cookie (le token actuel et ses anciens, R135), efface le cookie, et renvoie 200 avec `data: null` (R29). Sans cookie ou avec un cookie inconnu : même réponse (rien à faire). _(Modifiée le 2026-11-25 : familles.)_
- **R134** `[test]` Chaque connexion (register, login) crée sa propre session : se connecter sur un deuxième appareil ne déconnecte pas le premier, et le logout ne ferme que la session de son cookie.
- **R135** `[test]` Chaque connexion (register, login) ouvre une **famille** de refresh tokens (`familyId`, un uuid) ; chaque refresh crée le token suivant **dans la même famille**. Une famille = un appareil connecté. _(Ajoutée le 2026-11-25 : support de cours « Authentification ».)_
- **R136** `[test]` **Rejeu** (le cours : « considérer la réutilisation d'un ancien refresh token comme un signal de compromission ») : un refresh token **déjà utilisé** renvoyé à `POST /auth/refresh` → 401 `REFRESH_TOKEN_REUSED`, et **toute sa famille est supprimée** : le voleur comme le vrai utilisateur de cet appareil doivent se reconnecter. Les autres familles (autres appareils) ne sont pas touchées. L'événement `session.reuse_detected` est publié (R171). Ordre des contrôles : token inconnu → `INVALID_REFRESH_TOKEN` ; déjà utilisé → `REFRESH_TOKEN_REUSED` ; expiré → `INVALID_REFRESH_TOKEN`. _(Ajoutée le 2026-11-25.)_
- **R137** `[test]` **⚠ CHOIX** Strict, comme le cours : deux refresh **simultanés** avec le même token comptent comme un rejeu. Au moins l'un reçoit 401 `REFRESH_TOKEN_REUSED`, et **aucun token de la famille ne survit**, même celui que l'autre requête vient peut-être de recevoir (selon l'ordre exact, l'autre reçoit 200 avec un token déjà fermé, ou 401 lui aussi). C'est pour ça que la console ne lance qu'un refresh à la fois (R104). Pas de délai de grâce. _(Ajoutée le 2026-11-25.)_
- **R138** `[test]` Ménage : à chaque connexion (register, login) et à chaque refresh, les refresh tokens **expirés** de l'utilisateur sont supprimés (les tokens utilisés ne restent donc pas plus de `REFRESH_TOKEN_TTL_DAYS`). _(Ajoutée le 2026-11-25.)_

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

- Auth, plus tard : changer d'email ou de mot de passe, supprimer son compte, limiter les tentatives de connexion (anti force brute), détecter la réutilisation d'un refresh token volé (fermer alors toutes les sessions), CORS avec cookies quand le front appellera l'API.
- Module `offers` : la branche `claude/vigilant-hypatia-g3t4j8` (2026-11-16, jamais validée) n'est pas reprise : le module est réécrit d'après la section 15. Elle peut être supprimée.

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
- **R171** `[test]` Événements publiés, **seulement après une action réussie** _(complétée le 2026-11-25 : rejeu, rôle, entreprises, pour R136 et la section 17)_ :

  | Événement                | Quand                                  | Payload                                            |
  | ------------------------ | -------------------------------------- | -------------------------------------------------- |
  | `user.registered`        | inscription réussie (R120)             | `userId`, `email`, `name`                          |
  | `user.logged_in`         | connexion réussie (R123)               | `userId`, `email`, `name`, `at` (date)             |
  | `user.updated`           | `PATCH /me` réussi (R143)              | `userId`, `email`, `name` (le nouveau)             |
  | `session.reuse_detected` | rejeu d'un refresh token (R136)        | `userId`, `email`, `name`, `at` (date)             |
  | `user.role_changed`      | `PATCH /admin/users/:id` réussi (R312) | `userId` (le compte modifié), `role` (le nouveau)  |
  | `company.created`        | `POST /companies` réussi (R60)         | `userId`, `companyId`, `name`                      |
  | `company.updated`        | `PATCH /companies/:id` réussi (R73)    | `userId`, `companyId`, `name` (après modification) |
  | `company.deleted`        | `DELETE /companies/:id` réussi (R76)   | `userId`, `companyId`, `name`                      |

  Un payload ne contient jamais de mot de passe, d'empreinte ni de jeton. Une action refusée (400, 401, 409) ne publie rien. Un refresh normal et le logout ne publient rien.

- **R172** `[test]` **⚠ CHOIX** Le bus n'attend pas les écouteurs : la réponse HTTP part sans attendre l'envoi du mail. Si un écouteur échoue (serveur mail éteint…), l'erreur est écrite dans les logs (niveau `error`) et **n'atteint jamais le client** : l'inscription, la connexion ou la modification réussit quand même. Pas de nouvel essai.
- **R173** `[lint]` Aucun module n'importe le module `notifications` : il est branché une seule fois dans `app.ts`. Un module ne communique avec lui que par les événements. (Cas particulier de R13.)

### Mails (module `notifications`)

- **R174** `[test]` Mails envoyés **en français, en texte brut** (pas de HTML), à l'email de l'utilisateur, depuis `MAIL_FROM` :
  | Événement                | Sujet                               | Le texte contient                                                                                                                          |
  | ------------------------ | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
  | `user.registered`        | `Bienvenue sur Alternance Tracker`  | le nom de l'utilisateur                                                                                                                    |
  | `user.logged_in`         | `Nouvelle connexion à ton compte`   | la date et l'heure (heure de Paris), et « si ce n'est pas toi, change ton mot de passe »                                                   |
  | `user.updated`           | `Ton profil a été modifié`          | le nouveau nom                                                                                                                             |
  | `session.reuse_detected` | `Alerte : une session a été fermée` | la date et l'heure (heure de Paris), « un ancien jeton de connexion a été réutilisé », et « si ce n'est pas toi, change ton mot de passe » |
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
- **R189** `[test]` Les tests HTTP existants (R15–R179) passent **sans changer ce qu'ils vérifient** : c'est la preuve que le passage en clean architecture n'a pas changé le comportement de l'API. Seuls leurs imports et les tests des règles d'architecture (`[lint]`) sont adaptés. _(Le 2026-11-25, le passage au format du cours (section 5) change ensuite volontairement ce qu'ils vérifient sur le format.)_

## 15. Cœur métier : contacts, offres, candidatures, entretiens, relances, documents, statistiques _(ajoutée le 2026-11-25 ; lot v1 validé le 2026-11-29)_

**Lot v1 (validé le 2026-11-29, pour le rendu du 4/12)** : R200–R205, R210–R213, R220–R225, R230–R247,
R296 (contacts, offres et candidatures seulement) et R298 (seulement `application.status_changed`).
**Lot v2 (validé le 2026-12-03, pour le rendu du 4/12)** : entretiens et tâches planifiées : R248, R249,
R250–R252, R290–R291 (sans R263 ni `notifyDueReminders`), R295 et R298 pour `interview.scheduled`,
R296 pour les 2 entretiens.
**Plus tard** : relances, documents, statistiques (R253–R289, R295 et R298 pour `reminder.due`). En
attendant, R213 et R235 ne suppriment que ce qui existe (contacts ; historique, entretiens).

Décisions prises avec l'auteur le 2026-11-25 : tout le cœur d'un coup ; retour arrière possible vers le
statut précédent ; une entreprise qui a des offres ou des candidatures ne se supprime pas (409) ; vrais
fichiers sur disque pour les documents ; `no_response` automatique après 21 jours ; un entretien fait
passer la candidature à `interview` par un événement ; une relance vise une candidature ou une
entreprise ; suppressions prudentes ; les trois statistiques ; un mail le jour d'une relance.
Le reste (marqué **⚠ CHOIX**) est proposé par Claude.

### Règles communes

- **R200** `[manuel]` Chaque nouveau module suit les sections 3 et 14 : 4 couches, entités `Readonly`, objets valeur brandés, factories `makeX(deps)`, ids et dates par `IdGenerator` et `Clock`, faux adaptateurs en mémoire et tests unitaires (R188). Les `README.md` des modules décrivent ce qui est codé.
- **R201** `[test]` Isolation (R150–R153) : chaque nouvelle table a un `userId`. L'objet d'un autre utilisateur donne 404 avec son propre `code`. Un id d'un autre utilisateur envoyé dans un corps (`companyId`, `offerId`, `contactId`, `applicationId`, `documentId`) donne 404 avec le `code` de l'objet visé (ex. `COMPANY_NOT_FOUND`).
- **R202** `[lint]` Un module qui a besoin d'un autre déclare un **port** dans son `application/` (ex. `CompanyLookup` dans `offers`) ; `app.ts` le branche sur l'adaptateur de l'autre module (R13). Aucun import entre modules.
- **R203** `[test]` Mêmes conventions que `companies` pour toutes les nouvelles routes : champ inconnu → 400 (R67, y compris `id`, `userId`, les dates gérées par le serveur et `status`) ; `:id` qui n'est pas un uuid → 400 (R72) ; `PATCH` avec `{}` → 400 (R74) ; `null` vide un champ facultatif (R75) ; textes sans les espaces autour, un texte facultatif vide est refusé (R65) ; `DELETE` → 200 `data: { "deleted": true }` (R29) ; réponses `{ data, meta }` (R28) ; listes paginées (R40–R43) ; le presenter choisit chaque champ renvoyé (R82).
- **R205** `[test]` **⚠ CHOIX** Permissions (section 16, ajoutée le 2026-11-29) : chaque nouveau module a un bit `_READ` et un bit `_WRITE` à la suite du catalogue R300, ajoutés **avec leur module** : `OFFER_READ` (bit 5), `OFFER_WRITE` (6), `APPLICATION_READ` (7), `APPLICATION_WRITE` (8) dans le lot v1 ; `INTERVIEW_READ` (9), `INTERVIEW_WRITE` (10) dans le lot v2 ; plus tard `REMINDER_*`, `DOCUMENT_*`, `INSIGHTS_READ`. Les contacts utilisent `COMPANY_READ` / `COMPANY_WRITE`. `demo` reçoit tous les `_READ`, `user` les `_READ` et `_WRITE`, `admin` tout. Sans la permission → 403 `PERMISSION_DENIED` (R308), contrôlée dans le cas d'usage.
- **R204** `[test]` **⚠ CHOIX** Un **instant** (`scheduledAt`) s'envoie en ISO 8601 avec son fuseau (`2026-12-03T14:00:00+01:00`) et revient en UTC (`…Z`). Un **jour** (`dueOn`, `publishedAt`) s'écrit `YYYY-MM-DD`. « Aujourd'hui » et les semaines se comptent à l'heure de Paris (`Europe/Paris`).

### Contacts (dans le module `companies`)

- **R210** `[test]` Un contact a : `id`, `companyId`, `firstName` (obligatoire, 1–100), `lastName` (≤ 100), `role` (≤ 100), `email` (email valide, en minuscules), `phone` (≤ 30), `linkedinUrl` (http(s), ≤ 500), `notes` (≤ 5000), `createdAt`, `updatedAt`. Seul `firstName` est obligatoire ; les autres valent `null` s'ils sont absents.
- **R211** `[test]` Routes : `GET /companies/:id/contacts` (paginée, triée par `lastName`, `firstName`, puis `id`), `POST /companies/:id/contacts` (201 ; 404 `COMPANY_NOT_FOUND`), `GET /contacts/:id`, `PATCH /contacts/:id`, `DELETE /contacts/:id` (404 `CONTACT_NOT_FOUND`). Un contact ne change pas d'entreprise (`companyId` dans un `PATCH` → 400).
- **R212** `[test]` **⚠ CHOIX** Supprimer un contact noté sur une candidature → 409 `CONTACT_IN_USE`.
- **R213** `[test]` `DELETE /companies/:id` d'une entreprise qui a au moins une offre ou une candidature → 409 `COMPANY_IN_USE`. Sinon l'entreprise est supprimée avec ses contacts et ses relances (**⚠ CHOIX**, elles n'ont plus de sens sans elle). (Remplace la question laissée ouverte par R76.)

### Offres (module `offers`)

- **R220** `[test]` Une offre a : `id`, `companyId`, `title`, `url`, `location`, `contractType`, `remote`, `source`, `publishedAt`, `description`, `closed`, `createdAt`, `updatedAt`.
- **R221** `[test]` `title` obligatoire (1–200) ; `companyId` obligatoire ; `contractType` obligatoire : `apprenticeship` (apprentissage), `professionalization` (professionnalisation), `internship` (stage) ou `other`. Facultatifs : `url` (http(s), ≤ 500), `location` (≤ 200), `remote` (`on_site`, `hybrid`, `remote`), `source` (`welcome_to_the_jungle`, `indeed`, `linkedin`, `company_site`, `school`, `other`), `publishedAt` (un jour), `description` (≤ 10 000), `closed` (booléen, `false` par défaut : l'annonce n'est plus en ligne).
- **R222** `[test]` `POST /offers` → 201 ; `companyId` inconnu → 404 `COMPANY_NOT_FOUND`.
- **R223** `[test]` `GET /offers/:id`, `PATCH /offers/:id`, `DELETE /offers/:id` (404 `OFFER_NOT_FOUND`). Une offre ne change pas d'entreprise (`companyId` dans un `PATCH` → 400). Supprimer une offre qui a une candidature → 409 `OFFER_IN_USE`.
- **R224** `[test]` **⚠ CHOIX** `GET /offers` : paginée, la plus récente d'abord (`createdAt` décroissant, puis `id`). Filtres combinables : `?companyId=`, `?q=` (morceau du titre, sans tenir compte des majuscules, `%` et `_` cherchés tels quels), `?closed=true|false`. `meta.total` compte les résultats filtrés.
- **R225** `[test]` **⚠ CHOIX** Pas d'unicité du titre : une entreprise peut publier deux offres de même titre.

### Candidatures (module `applications`)

- **R230** `[test]` Une candidature a : `id`, `companyId`, `offerId` (ou `null` : spontanée), `contactId` (ou `null`), `status`, `sentAt` (ou `null`), `channel` (ou `null`), `notes` (ou `null`), `createdAt`, `updatedAt`.
- **R231** `[test]` `POST /applications` : `companyId` obligatoire ; facultatifs : `offerId`, `contactId`, `channel` (`email`, `company_site`, `job_board`, `linkedin`, `in_person`, `other`), `notes` (≤ 5000). Le statut est toujours `draft` à la création. Un id inconnu → 404 de l'objet visé. Une offre ou un contact d'une **autre entreprise** → 400 `VALIDATION_ERROR` sur le champ `offerId` ou `contactId`. → 201.
- **R232** `[test]` Une seule candidature par offre → 409 `OFFER_ALREADY_APPLIED`, y compris pour deux requêtes simultanées (index unique, R39). Pas de limite pour les candidatures spontanées.
- **R233** `[test]` `GET /applications/:id`, `PATCH /applications/:id`, `DELETE /applications/:id` (404 `APPLICATION_NOT_FOUND`). Le `PATCH` ne change que `channel`, `notes` et `contactId` ; `status`, `sentAt`, `companyId`, `offerId` → 400.
- **R234** `[test]` **⚠ CHOIX** `GET /applications` : paginée, la dernière modifiée d'abord (`updatedAt` décroissant, puis `id`). Filtres combinables : `?status=` (un statut de R240), `?companyId=`.
- **R235** `[test]` Supprimer une candidature supprime son historique, ses entretiens et ses relances, et détache ses documents (les documents restent).

### Machine à états des candidatures

- **R240** `[test]` Statuts : `draft`, `sent`, `viewed`, `interview`, `offer`, `accepted`, `declined`, `rejected`, `no_response`. Finaux : `accepted`, `declined`, `rejected`.
- **R241** `[test]` Passages autorisés (ceux de `docs/domain.md`, plus deux ajouts **⚠ CHOIX** pour une réponse tardive : `no_response → viewed` et `no_response → rejected`) :

  | De            | Vers                                             |
  | ------------- | ------------------------------------------------ |
  | `draft`       | `sent`                                           |
  | `sent`        | `viewed`, `interview`, `rejected`, `no_response` |
  | `viewed`      | `interview`, `rejected`, `no_response`           |
  | `interview`   | `offer`, `rejected`                              |
  | `offer`       | `accepted`, `declined`                           |
  | `no_response` | `interview`, `viewed`, `rejected`                |
  | finaux        | aucun                                            |

- **R242** `[test]` `POST /applications/:id/status` avec `{ "status", "comment"? }` (`comment` ≤ 1000) → 200 avec la candidature à jour. Un passage absent du tableau (y compris vers le même statut) → 409 `INVALID_STATUS_TRANSITION`, dont le message nomme les deux statuts. Un statut inconnu → 400.
- **R243** `[test]` Le premier passage à `sent` met `sentAt` à l'heure actuelle ; les passages suivants ne le changent plus. Revenir à `draft` par une annulation (R246) remet `sentAt` à `null`.
- **R244** `[test]` Chaque changement ajoute une ligne d'historique : `id`, `fromStatus` (`null` pour la création), `toStatus`, `comment`, `source` (`user`, `automatic` ou `undo`), `at`. La création ajoute la ligne `null → draft`.
- **R245** `[test]` `GET /applications/:id/history` renvoie toutes les lignes, la plus ancienne d'abord (pas de pagination).
- **R246** `[test]` **⚠ CHOIX** `POST /applications/:id/status/undo` annule le **dernier changement pas encore annulé** (ni la création, ni une annulation) : le statut revient à son `fromStatus`, et une ligne `source: "undo"` est ajoutée. Plusieurs annulations reculent d'un pas chacune. Rien à annuler → 409 `NOTHING_TO_UNDO`. L'annulation ne passe pas par le tableau R241 (elle peut quitter un statut final).
- **R247** `[test]` Chaque changement (utilisateur, automatique, annulation) publie `application.status_changed` (R295).
- **R248** `[test]` Quand un entretien est ajouté (R252) à une candidature au statut `sent`, `viewed` ou `no_response`, elle passe à `interview` (`source: "automatic"`, commentaire `Entretien ajouté`). Pour les autres statuts, rien ne change. C'est `applications` qui réagit à l'événement `interview.scheduled`, en arrière-plan comme R172.
- **R249** `[test]` Une tâche planifiée (R290) passe à `no_response` les candidatures au statut `sent` ou `viewed` dont le dernier changement de statut date d'**au moins 21 jours** (`source: "automatic"`, commentaire `Pas de réponse depuis 21 jours`).

### Entretiens (module `interviews`)

- **R250** `[test]` Un entretien a : `id`, `applicationId`, `scheduledAt` (obligatoire), `type` (obligatoire : `phone`, `video`, `on_site`), `interviewer` (≤ 200), `location` (≤ 500 : adresse ou lien), `preparation` (≤ 5000), `report` (≤ 5000, le compte rendu), `createdAt`, `updatedAt`. Une date passée est permise (saisie après coup).
- **R251** `[test]` Routes : `POST /applications/:id/interviews` (201 ; 404 `APPLICATION_NOT_FOUND`), `GET /applications/:id/interviews` (tous, par date croissante, pas de pagination), `GET /interviews` (paginée, par date croissante ; `?upcoming=true` ne garde que ceux à venir), `GET /interviews/:id`, `PATCH /interviews/:id`, `DELETE /interviews/:id` (404 `INTERVIEW_NOT_FOUND`). Un entretien ne change pas de candidature.
- **R252** `[test]` La création publie `interview.scheduled` (R295). Modifier ou supprimer ne publie rien et ne change pas le statut de la candidature.

### Relances (module `reminders`)

- **R260** `[test]` Une relance a : `id`, `applicationId` (ou `null`), `companyId` (ou `null`), `dueOn` (un jour, obligatoire), `message` (obligatoire, 1–500), `doneAt` (ou `null`), `createdAt`, `updatedAt`.
- **R261** `[test]` Il faut `applicationId` ou `companyId`, sinon 400. **⚠ CHOIX** Avec `applicationId`, `companyId` est pris sur la candidature ; envoyer un autre `companyId` → 400.
- **R262** `[test]` Routes : `POST /reminders` (201), `GET /reminders` (paginée, par `dueOn` croissant puis `createdAt` ; filtres `?status=todo|overdue|done`, `?applicationId=`, `?companyId=` ; `overdue` = pas faite et `dueOn` avant aujourd'hui), `GET /reminders/:id`, `PATCH /reminders/:id` (`dueOn` et `message` seulement), `DELETE /reminders/:id`, `POST /reminders/:id/done` (`doneAt` = maintenant ; déjà faite : inchangée), `POST /reminders/:id/undone` (`doneAt` = `null`). 404 `REMINDER_NOT_FOUND`.
- **R263** `[test]` Une tâche planifiée (R290) publie `reminder.due` pour chaque relance pas faite, dont `dueOn` est aujourd'hui ou avant, et jamais signalée. Une relance n'est signalée **qu'une fois**, même si le mail échoue (R172). **⚠ CHOIX** Changer `dueOn` la rend à nouveau signalable.
- **R264** `[test]` `notifications` envoie alors un mail (texte brut, en français) : sujet `Relance à faire : <message>` (message coupé à 60 caractères), texte avec le message et le jour en toutes lettres (`3 décembre 2026`). L'email et le nom viennent d'un port `UserDirectory` de `notifications`, branché sur `identity` dans `app.ts`.

### Documents (module `documents`)

- **R270** `[test]` Un document a : `id`, `kind` (`cv`, `cover_letter`, `other`), `name` (1–200), `version` (entier ≥ 1), `fileName` (nom d'origine), `mimeType`, `sizeBytes`, `createdAt`. **⚠ CHOIX** Pas de `PATCH` : une nouvelle version est un nouvel envoi.
- **R271** `[test]` `POST /documents` en `multipart/form-data` avec `kind`, `name` et `file` → 201. **⚠ CHOIX** `version` = 1 + la plus haute version des documents de cet utilisateur portant le même nom (sans tenir compte des majuscules). Seuls les PDF (contenu commençant par `%PDF-`) et les DOCX (contenu commençant par `PK`, nom en `.docx`) sont acceptés → sinon 400 `UNSUPPORTED_FILE`. Fichier absent → 400 `VALIDATION_ERROR`. Plus de 5 Mo → 413 `REQUEST_ERROR` (R35).
- **R272** `[test]` Les fichiers sont rangés sur le disque dans `UPLOAD_DIR` (par défaut `storage/documents`, ignoré par git), nommés par l'`id` du document (jamais par le nom envoyé), derrière un port `FileStorage` (`save`, `read`, `remove`).
- **R273** `[test]` `GET /documents` (paginée, par `name` puis `version` décroissante ; filtre `?kind=`), `GET /documents/:id` (les informations), `GET /documents/:id/download` (le fichier, avec son `Content-Type` et `Content-Disposition: attachment; filename="…"` : seule réponse qui n'est pas du JSON R36). 404 `DOCUMENT_NOT_FOUND`.
- **R274** `[test]` `DELETE /documents/:id` d'un document joint à une candidature → 409 `DOCUMENT_IN_USE` ; sinon la ligne **et** le fichier sont supprimés.
- **R275** `[test]` `POST /applications/:id/documents` avec `{ "documentId" }` joint le document → 200 avec la liste des documents joints ; déjà joint → 409 `DOCUMENT_ALREADY_ATTACHED`. `GET /applications/:id/documents` → la liste (pas de pagination). `DELETE /applications/:id/documents/:documentId` le détache → 200 `data: { "deleted": true }` ; pas joint → 404 `DOCUMENT_NOT_FOUND`.

### Statistiques (module `insights`)

- **R280** `[test]` Lecture seule : seulement des `GET`, rien n'est écrit. Les calculs sont des fonctions pures du `domain/`, testées sans base ; un adaptateur Prisma de lecture leur fournit les données.
- **R281** `[test]` `GET /insights/summary` → `{ total, byStatus, sent, responded, responseRate, averageResponseDays }`. `byStatus` a les 9 statuts (0 compris). `sent` = candidatures avec `sentAt`.
- **R282** `[test]` **⚠ CHOIX** Une candidature a « répondu » si son historique contient, après `sentAt`, un passage (pas annulé) vers `viewed`, `interview`, `offer`, `accepted`, `declined` ou `rejected`. `responseRate` = `responded / sent`, arrondi à 2 décimales, `null` si `sent` = 0. `averageResponseDays` = moyenne, en jours (1 décimale), entre `sentAt` et la première réponse ; `null` sans réponse.
- **R283** `[test]` `GET /insights/weekly` → les 12 dernières semaines, la plus ancienne d'abord, semaine en cours comprise, du lundi au dimanche à l'heure de Paris : `[{ "weekStart": "2026-11-23", "sent": 3 }, …]`. Les semaines à 0 sont présentes. Compté sur `sentAt`.
- **R284** `[test]` `GET /insights/today` → `{ overdueReminders, todayReminders, upcomingInterviews, staleApplications }` : relances pas faites en retard / du jour ; entretiens des 7 prochains jours (par date) ; **⚠ CHOIX** candidatures `sent` ou `viewed` sans changement de statut depuis au moins 14 jours, avec `daysWithoutNews`, la plus ancienne d'abord.

### Tâches planifiées

- **R290** `[test]` **⚠ CHOIX** Un petit planificateur (`shared/infrastructure/scheduler/`, avec `setInterval`) lance les tâches déclarées par les modules dans leur `interface/jobs/` : au démarrage puis toutes les `JOBS_INTERVAL_MINUTES` minutes (60 par défaut), R249 puis R263. Il est démarré par `server.ts` seulement (jamais dans les tests) et coupé par `JOBS_ENABLED=false`. Une tâche qui échoue est loggée ; la suivante part normalement. Le dossier vide `src/jobs/` est supprimé.
- **R291** `[test]` Chaque tâche appelle un cas d'usage (`markStaleApplications`, `notifyDueReminders`) qui reçoit le port `Clock` : un test lui donne une fausse heure au lieu d'attendre.

### Événements

- **R295** `[test]` Nouveaux événements, publiés **après** une action réussie, sans secret :

  | Événement                    | Publié par     | Payload                                                              | Écouté par             |
  | ---------------------------- | -------------- | -------------------------------------------------------------------- | ---------------------- |
  | `application.status_changed` | `applications` | `userId`, `applicationId`, `companyId`, `from`, `to`, `source`, `at` | personne (plus tard)   |
  | `interview.scheduled`        | `interviews`   | `userId`, `interviewId`, `applicationId`, `scheduledAt`              | `applications` (R248)  |
  | `reminder.due`               | `reminders`    | `userId`, `reminderId`, `message`, `dueOn`                           | `notifications` (R264) |

- **R298** `[test]` **⚠ CHOIX** Le flux en direct (section 17, R322) transmet aussi les trois événements de R295, sans changer leur payload sauf `userId` retiré (ajoutée le 2026-11-29).

### Seed et console

- **R296** `[manuel]` Le seed ajoute au compte de démo : 3 contacts, 4 offres, 5 candidatures à des statuts différents (avec leur historique), 2 entretiens et 3 relances. Aucun document. Aucun mail (R176). Le relancer ne crée pas de doublons.
- **R297** `[manuel]` La console web (section 10) couvre aussi ce lot (voir R105). _(Modifiée le 2026-11-29 à la demande de l'auteur : la console n'était pas étendue ; elle l'est, pour que le produit soit utilisable en démonstration. À relire.)_

## 16. Rôles et permissions par bits _(consigne du cours, validée le 2026-11-25)_

### Principe

Les droits d'un utilisateur tiennent dans **un seul nombre entier** (le _mask_), la colonne `permissions` de
la table `users`. Chaque **bit** de ce nombre est une permission : le bit vaut 1 si l'utilisateur a le droit,
0 sinon. Un **rôle** est juste un nom donné à une combinaison de bits toute prête. Exemple : `user` =
1 + 2 + 4 = 7 (binaire `00111`).

```
bit:          4        3        2         1         0
permission:  USER     USER     PROFILE   COMPANY   COMPANY
             _MANAGE  _READ    _WRITE    _WRITE    _READ
user (7):     0        0        1         1         1
admin (31):   1        1        1         1         1
```

_(Revu le 2026-11-25 pour suivre le support de cours « Système de rôles avec des bits » : fichier source
unique, noms par domaine, `BIGINT`, test « au moins une ». Le découpage noyau / contextes essayé avant a été
annulé.)_

### Permissions et rôles

- **R300** `[test]` Le **catalogue** des permissions, dans **un seul fichier source**,
  `shared/domain/permissions.ts` (une constante). Chaque permission est **nommée par domaine**
  (`<DOMAINE>_<ACTION>`) et documentée : bit, description, propriétaire (le module qui la vérifie) :

  | Bit | Nom                 | Valeur | Permet                                        | Propriétaire   |
  | --- | ------------------- | ------ | --------------------------------------------- | -------------- |
  | 0   | `COMPANY_READ`      | 1      | lire ses entreprises                          | `companies`    |
  | 1   | `COMPANY_WRITE`     | 2      | créer, modifier, supprimer ses entreprises    | `companies`    |
  | 2   | `PROFILE_WRITE`     | 4      | modifier son profil (`PATCH /me`)             | `identity`     |
  | 3   | `USER_READ`         | 8      | voir la liste des comptes                     | `identity`     |
  | 4   | `USER_MANAGE`       | 16     | changer le rôle d'un compte                   | `identity`     |
  | 5   | `OFFER_READ`        | 32     | lire ses offres                               | `offers`       |
  | 6   | `OFFER_WRITE`       | 64     | créer, modifier, supprimer ses offres         | `offers`       |
  | 7   | `APPLICATION_READ`  | 128    | lire ses candidatures et leur historique      | `applications` |
  | 8   | `APPLICATION_WRITE` | 256    | créer, modifier, supprimer, changer le statut | `applications` |
  | 9   | `INTERVIEW_READ`    | 512    | voir les entretiens                           | `interviews`   |
  | 10  | `INTERVIEW_WRITE`   | 1024   | créer, modifier, supprimer un entretien       | `interviews`   |

  _(Bits 5 à 8 ajoutés le 2026-11-29 : cœur métier ; bits 9 et 10 le 2026-12-03 : entretiens, R205.)_

  **Un bit ne change jamais de numéro, et un bit supprimé n'est jamais réutilisé** : les nombres déjà en base
  deviendraient faux. Une nouvelle permission prend le bit libre suivant, et seulement quand son module
  existe (`OFFER_READ`, `DOCUMENT_UPLOAD`… plus tard).

- **R301** `[test]` Les rôles, dans `modules/identity/domain/role.ts`, tous attribuables :

  | Rôle        | Permissions                              | Valeur |
  | ----------- | ---------------------------------------- | ------ |
  | `suspended` | aucune                                   | 0      |
  | `demo`      | tous les `_READ`                         | 673    |
  | `user`      | les `_READ` et `_WRITE`, `PROFILE_WRITE` | 2023   |
  | `admin`     | toutes                                   | 2047   |

  _(Valeurs changées le 2026-12-03 par R205 : bits 9 `INTERVIEW_READ` et 10 `INTERVIEW_WRITE`. La
  migration `interviews` les donne à qui avait `APPLICATION_READ` / `APPLICATION_WRITE` : `demo`
  161 → 673, `user` 487 → 2023, `admin` 511 → 2047.)_
  _(Valeurs changées le 2026-11-29 par R205 : avant, `demo` 1, `user` 7, `admin` 31. La migration
  `core_permissions` ajoute les nouveaux bits aux comptes existants : qui avait `COMPANY_READ` reçoit
  `OFFER_READ` et `APPLICATION_READ`, qui avait `COMPANY_WRITE` reçoit `OFFER_WRITE` et `APPLICATION_WRITE`.)_

  Quand une permission est ajoutée, une migration la donne aux rôles concernés. Le rôle `coach` arrivera avec
  le partage (plus tard).

- **R302** `[test]` Les opérations sur les bits sont des fonctions pures du domaine, sur des `bigint` :
  `hasPermission(mask, p)` (`(mask & p) === p`), `hasAnyPermission(mask, a, b…)` (au moins une :
  `(mask & (a | b)) !== 0n`), `grant` (`|`), `revoke` (`& ~`), `permissionNames(mask)` (la liste des noms,
  dans l'ordre des bits), et `roleOf(mask)` (le nom du rôle dont la valeur est exactement celle-là, sinon
  `custom`).
- **R303** `[test]` En base, `users.permissions` est un `BIGINT NOT NULL DEFAULT 2023` (487 avant le 2026-12-03, 7 avant le 2026-11-29) (64 bits, comme le
  support de cours) ; en TypeScript, un `bigint` (`7n`). Un bit va donc de 0 à 62. La migration
  `permissions_bigint` change le type et convertit les comptes existants vers le nouveau catalogue
  (`user` 3 → 7, `admin` 27 → 31, `demo` reste 1).
- **R304** `[test]` L'inscription (R120) crée toujours un compte `user` (2023). Envoyer `role` ou `permissions` à
  l'inscription → 400 (champ inconnu, R121). **Aucune route publique ne crée d'admin.**

### Vérification

- **R305** `[test]` Les permissions sont **relues en base à chaque requête protégée** (pas mises dans le JWT, qui ne contient toujours que `sub`, R130) : un changement de rôle s'applique tout de suite. Le cas d'usage `checkAccessToken` vérifie le jeton, charge le compte et renvoie l'**acteur** (`{ userId, permissions }`), que le hook range sur la requête.
- **R306** `[test]` Compte disparu → 401 `ACCOUNT_NOT_FOUND` sur **toute** route protégée (avant : seulement `/me`). Compte `suspended` (0) → 403 `ACCOUNT_SUSPENDED` sur toute route protégée.
- **R307** `[test]` `POST /auth/login` et `POST /auth/refresh` d'un compte suspendu → 403 `ACCOUNT_SUSPENDED`. Pour le login, seulement **après** un mot de passe correct (sinon 401 `INVALID_CREDENTIALS` comme d'habitude, R124 : on ne révèle rien sans le mot de passe). Aucune session n'est créée ; au refresh, la session est supprimée.
- **R308** `[test]` C'est **le cas d'usage** qui exige une permission (R38) : il reçoit l'acteur et appelle `requirePermission(actor, p)`, qui lance une `ForbiddenError` (nouvelle sorte `forbidden` → 403, `errCode` `PERMISSION_DENIED`). Le controller ne décide rien.
- **R309** `[test]` Permissions demandées :

  | Route                                    | Permission                      |
  | ---------------------------------------- | ------------------------------- |
  | `GET /me`                                | aucune (connecté, pas suspendu) |
  | `PATCH /me`                              | `PROFILE_WRITE`                 |
  | `GET /companies`, `GET /companies/:id`   | `COMPANY_READ`                  |
  | `POST`, `PATCH`, `DELETE /companies…`    | `COMPANY_WRITE`                 |
  | `GET /offers…`                           | `OFFER_READ`                    |
  | `POST`, `PATCH`, `DELETE /offers…`       | `OFFER_WRITE`                   |
  | `GET /applications…`                     | `APPLICATION_READ`              |
  | `POST`, `PATCH`, `DELETE /applications…` | `APPLICATION_WRITE`             |
  | `GET /admin/users`                       | `USER_READ`                     |
  | `PATCH /admin/users/:id`                 | `USER_MANAGE`                   |

  La permission est vérifiée **avant** les données (le corps n'est pas validé, rien n'est lu en base) : un compte `demo` qui envoie un corps invalide reçoit 403, pas 400. La donnée d'un autre utilisateur reste un 404 (R152) : la permission dit ce qu'on peut faire, pas à qui c'est.

### Réponses

- **R310** `[test]` Un utilisateur renvoyé par l'API (R112) contient en plus `role` (R302) et `permissions` (la liste des noms, dans l'ordre des bits : `["COMPANY_READ", "COMPANY_WRITE", "PROFILE_WRITE", "OFFER_READ", "OFFER_WRITE", "APPLICATION_READ", "APPLICATION_WRITE"]` pour un `user`). Le nombre brut n'est pas renvoyé. _(Complète R112.)_

### Administration (module `identity`)

- **R311** `[test]` `GET /admin/users` : liste paginée (R40–R43) de tous les comptes, triée par email ; filtre `?role=` (un rôle de R301). Format R310.
- **R312** `[test]` `PATCH /admin/users/:id` avec `{ "role" }` (un rôle de R301 ; `custom` ou autre → 400) → 200 avec le compte à jour (`updatedAt` change). Compte inconnu → 404 `USER_NOT_FOUND`.
- **R313** `[test]` **⚠ CHOIX** Un admin ne peut pas changer **son propre** rôle → 409 `CANNOT_CHANGE_OWN_ROLE` (sinon il pourrait se retirer ses droits et ne plus avoir aucun admin).
- **R314** `[test]` **⚠ CHOIX** Passer un compte à `suspended` supprime toutes ses sessions (refresh tokens) : il est déconnecté partout. Ses access tokens sont refusés tout de suite (R305, R306).
- **R315** `[test]` **⚠ CHOIX** Changer un rôle publie `user.role_changed` (R171), seulement pour le flux en direct (section 17), et **n'envoie aucun mail**. _(Modifiée le 2026-11-25 : avant, aucun événement.)_

### Seed et configuration

- **R316** `[manuel]` Le compte de démo `demo@example.com` devient `demo` : **lecture seule**. Ce qu'il voit ne peut plus être cassé (ni par la console web, ni par une démonstration).
- **R317** `[manuel]` Deux variables facultatives, lues **seulement par le seed** : `ADMIN_EMAIL` et `ADMIN_PASSWORD` (8 caractères minimum). Si elles sont présentes, le seed crée ce compte en `admin` (ou passe en `admin` un compte existant, sans changer son mot de passe). Absentes : pas d'admin. `apps/api/.env.example` donne des valeurs de développement (`admin@example.com` / `admin-password`).

## 17. Événements en direct : Server-Sent Events _(ajoutée le 2026-11-25, support de cours « Authentification », dernière slide)_

### Principe

Le **SSE** (Server-Sent Events) est une réponse HTTP **qui ne se termine pas** : le serveur garde la connexion
ouverte et écrit un message chaque fois qu'il a quelque chose à dire. C'est un sens unique (serveur → client),
en texte (`Content-Type: text/event-stream`). Ici, chaque utilisateur reçoit en direct **ses** événements :
la console voit apparaître « entreprise créée » quand on en crée une depuis un autre onglet.

```
cas d'usage ──publish──▶ bus ──▶ module realtime (filtre : cet utilisateur ?) ──▶ GET /events ouvert ──▶ navigateur
```

### Règles

- **R320** `[test]` `GET /api/v1/events` est **protégé** comme les autres routes (R140) : sans access token → 401, compte suspendu → 403. Sinon : 200, en-têtes `Content-Type: text/event-stream`, `Cache-Control: no-cache`, `Connection: keep-alive`, `x-request-id` (R28), et la réponse **reste ouverte**. C'est la seule réponse qui n'a pas le format R36 : c'est un flux, pas un JSON.
- **R321** `[test]` Chaque message suit le format SSE : `event: <nom>` puis `data: <JSON>` puis une ligne vide. Le premier message, envoyé dès l'ouverture, est `event: ready` avec `data: {}` : le client sait que l'écoute a commencé.
- **R322** `[test]` **Isolation** (R150) : un utilisateur ne reçoit **que** les événements qui le concernent (`userId` du payload = le sien). Événements transmis, et ce que contient `data` (jamais d'email, de mot de passe ni de jeton, R171) :

  | Événement (bus)          | `data` envoyé             |
  | ------------------------ | ------------------------- |
  | `company.created`        | `{ "companyId", "name" }` |
  | `company.updated`        | `{ "companyId", "name" }` |
  | `company.deleted`        | `{ "companyId", "name" }` |
  | `user.updated`           | `{ "name" }`              |
  | `user.role_changed`      | `{ "role" }`              |
  | `session.reuse_detected` | `{ "at" }` (date ISO)     |

  `user.registered` et `user.logged_in` ne sont pas transmis.

- **R323** `[test]` **⚠ CHOIX** Aucune permission demandée en plus : tout compte actif peut écouter **ses** événements (un compte démo aussi). Le contrôle d'accès est fait une fois, à l'ouverture : le flux reste ouvert même après l'expiration de l'access token.
- **R324** `[test]` Quand le compte passe en `suspended` (R314), le flux envoie `user.role_changed` puis **se ferme**.
- **R325** `[test]` **⚠ CHOIX** Toutes les 25 secondes, le serveur écrit une ligne de commentaire `: ping` (ignorée par les clients), pour que les proxys ne coupent pas une connexion silencieuse.
- **R326** `[test]` Quand le client se déconnecte, l'écoute du bus est retirée (pas de fuite de mémoire). Quand l'API s'arrête, tous les flux ouverts sont fermés proprement.
- **R327** `[lint]` Architecture : un module `realtime`. Le choix des événements transmis et de leur `data` est une fonction pure de `application/` (`live-events.ts` : elle lit le catalogue des événements, qui est un type de l'application, donc elle ne peut pas être dans `domain/`, R12) ; le cas d'usage `watchEvents(actor, stream, onError)` s'abonne au bus par le port `EventSubscriber` et filtre sur l'acteur ; seule la route (`interface/http/`) connaît Fastify et le format SSE. Aucun module n'importe `realtime` (R13) : il est branché dans `app.ts`.
- **R328** `[test]` Console web (section 10), nouvelle section **Événements en direct** : boutons « Écouter » / « Arrêter » et la liste des messages reçus (heure, nom, `data`). **⚠ CHOIX** Elle lit le flux avec `fetch` et non avec `EventSource` (l'outil montré dans le cours) : `EventSource` ne sait pas envoyer l'en-tête `Authorization`, et l'access token n'est pas dans un cookie (R103). Si l'ouverture répond 401 `INVALID_ACCESS_TOKEN`, la console fait un refresh (R104) et réessaie une fois. Le découpage des messages SSE est une fonction testée (`parseSse`).

## 18. Documentation de l'API : OpenAPI et Swagger _(ajoutée le 2026-11-29 à la demande de l'auteur, grille de notation « doc/readme/swagger » : à relire)_

### Principe

La documentation des routes est **générée depuis le code** : les schémas Zod qui valident déjà les entrées (cas d'usage) et décrivent les réponses (tests) produisent un document **OpenAPI 3.1**, affiché par **Swagger UI**. Une seule source : la doc ne peut pas mentir sur un champ.

### Règles

- **R330** `[test]` `GET /api/v1/docs/json` (public, R140) renvoie le document OpenAPI 3.1 de l'API : **toutes** les routes de l'API y sont, sauf la documentation elle-même. Chaque route a un `tag` (son module), un résumé, et les codes de réponse possibles.
- **R331** `[test]` `GET /api/v1/docs` (public) affiche Swagger UI. On peut s'y connecter (bouton « Authorize », schéma `bearer`) et appeler les routes protégées.
- **R332** `[test]` Les corps, paramètres et query de chaque route sont décrits par **le même schéma Zod** que celui du cas d'usage (`z.toJSONSchema`) ; les réponses par le schéma de réponse du module, dans l'enveloppe `{ data, meta }` (R36), et les erreurs par `{ code, message, fields?, details? }` (R27). Les routes protégées déclarent la sécurité `bearer`.
- **R333** `[test]` **⚠ CHOIX** Les schémas servent **uniquement à la documentation** : Fastify ne valide ni ne sérialise avec eux. La validation reste dans les cas d'usage (R38) et les réponses restent identiques (formats R27, R36 inchangés, codes `fields` inchangés). Raison : une seule validation, au même endroit, avec nos propres codes d'erreur.
- **R334** `[lint]` La description d'une route est déclarée **à côté de la route**, dans `interface/http/` de son module (`<module>.routes.ts`), avec une fonction partagée `describe…` de `shared/interface/http/openapi.ts`. Ni `domain/` ni `application/` ne connaissent OpenAPI.

## 19. Front : l'application `apps/front` _(validée le 2026-12-03)_

Le **vrai** front, à côté de la console de test (section 10, inchangée). Méthode : `docs/front-rules.md` ;
direction visuelle : `apps/front/DESIGN.md` (« Nuit »). Interface en français ; code en anglais.
Version 1 : le minimum utile pour suivre ses candidatures au quotidien.

### Socle

- **R400** `[manuel]` Vite + React + TypeScript, dans `apps/front` (port 5174, `pnpm dev:front`). Même
  proxy que la console (R107). Aucune bibliothèque d'interface : composants maison. Polices Space Grotesk
  et Space Mono par `@fontsource` (pas de CDN).
- **R401** `[manuel]` Toutes les couleurs, polices, tailles et espacements viennent des jetons de
  `src/styles/tokens.css` (DESIGN.md) ; aucune valeur en dur ailleurs.
- **R402** `[manuel]` Favicon : celle du projet (R101, colonnes de kanban bleu nuit, crème et ambre), en
  SVG, plus un PNG 180×180 en `apple-touch-icon`.
- **R403** `[test]` Un seul client d'API (`src/api/client.ts`), mêmes règles que la console : access token
  en mémoire seulement (R103), un seul refresh puis rejeu sur 401 (R104), session retrouvée au chargement.
- **R404** `[test]` Les erreurs de l'API s'affichent en français : un message par `code` connu
  (`INVALID_CREDENTIALS` → « E-mail ou mot de passe incorrect »…), un message par code de `fields` sous le
  champ concerné (`too_small`, `too_big`, `invalid_format`…), sinon un message générique avec le `code`.

### Écrans

- **R405** `[manuel]` **Connexion** : connexion et inscription sur le même écran (deux onglets). Après
  succès, le kanban. Un lien « essayer avec le compte de démo » remplit `demo@example.com`.
- **R406** `[test]` **Kanban** : les candidatures de l'utilisateur (toutes, jusqu'à 100), une colonne par
  statut dans l'ordre `draft`, `sent`, `viewed`, `interview`, `no_response`, `offer`, puis une colonne
  « terminées » qui regroupe `accepted`, `declined`, `rejected`. En-tête : libellé et nombre. Une ligne :
  entreprise, titre de l'offre (ou « candidature spontanée »), depuis combien de jours elle est dans ce
  statut (`updatedAt`).
- **R407** `[test]` **Libellés** des statuts : brouillon, envoyée, vue, entretien, sans réponse, offre,
  acceptée, refusée par moi, refusée.
- **R408** `[manuel]` Au-dessus du kanban, **« à venir »** : les entretiens futurs (`GET /interviews?upcoming=true`),
  au plus 3, avec date, heure, entreprise et type. Rien à venir : la bande n'apparaît pas.
- **R409** `[manuel]` **Nouvelle candidature** : un formulaire court : entreprise (choisie dans la liste, ou
  un nouveau nom, qui crée l'entreprise d'abord), notes. Elle arrive en brouillon.
- **R410** `[manuel]` **Fiche** d'une candidature (panneau latéral, adresse `#/applications/:id` pour y
  revenir) : entreprise, offre, statut ; les boutons des seuls statuts permis (R241) avec un commentaire
  facultatif ; « annuler le dernier changement » (R246) ; l'historique (le plus récent en haut, « auto »
  pour `source: automatic`) ; les entretiens et un formulaire d'ajout (date, heure, type, interlocuteur,
  lieu) ; les notes.
- **R411** `[manuel]` **En direct** : le front écoute `GET /events` (section 17) et recharge le kanban et la
  fiche ouverte à chaque `application.status_changed` ou `interview.scheduled`. Ajouter un entretien à
  une candidature envoyée la fait donc changer de colonne sous les yeux (R248).
- **R412** `[test]` **Lecture seule** : si `GET /me` ne donne pas `APPLICATION_WRITE`, les actions
  d'écriture sont masquées et un repère « lecture seule » est affiché (compte de démo).

### Qualité

- **R413** `[manuel]` Accessible au clavier (focus visible en ambre, ordre logique, `Échap` ferme la
  fiche), contrastes AA (DESIGN.md), libellés visibles, `prefers-reduced-motion` respecté.
- **R414** `[manuel]` Mobile (moins de 720px) : un sélecteur de statut affiche une colonne à la fois ; la
  fiche prend tout l'écran. Pas de défilement horizontal de la page.
- **R415** `[manuel]` Avant de déclarer la version finie : captures Playwright desktop et mobile, clic sur
  chaque élément interactif, correction des défauts (docs/front-rules.md, étape 3).

**Plus tard** : glisser-déposer entre colonnes, entreprises et offres complètes, page « Aujourd'hui »,
PWA (roadmap 12-13).
