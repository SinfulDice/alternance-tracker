# 5. Tests et qualité

## Le principe : une règle du SPEC = au moins un test

Chaque règle `[test]` de `SPEC.md` a un test dont le nom commence par son numéro :

```ts
it('R70 R60: creates a company and returns 201 with the full company', async () => { … });
```

Si un test casse, son nom dit **quelle règle** n'est plus respectée. Pour lancer seulement les tests
d'une règle :

```bash
pnpm --filter api exec vitest run -t "R66"
```

## Vitest et `app.inject()`

**Vitest** lance les fichiers `*.test.ts` (`apps/api/vitest.config.ts:19`). Les mots à connaître :

- `describe('POST /companies', …)` regroupe des tests ;
- `it('R70: …', async () => { … })` est un test ;
- `expect(x).toBe(201)` est une vérification : si elle est fausse, le test échoue ;
- `beforeAll`, `beforeEach`, `afterAll` s'exécutent avant tous les tests, avant chacun, et à la fin.

**`app.inject()`** est une fonction de Fastify qui envoie une **fausse requête HTTP** directement à
l'application, sans réseau :

```ts
const response = await app.inject({
  method: 'POST',
  url: '/api/v1/companies',
  payload: { name: 'Acme' },
});
expect(response.statusCode).toBe(201);
expect(response.json().data.name).toBe('Acme'); // { data: { … }, meta: { … } }
```

La requête traverse **toutes** les couches : routes, controller, cas d'usage (et sa validation), adaptateur
Prisma, **vraie base** de test. Ce sont des tests d'**intégration**. Ils n'ont pas changé d'une ligne avec
la clean architecture (R189) : c'est la preuve que l'API répond exactement comme avant.

## Deux sortes de tests

| Sorte           | Ce qui tourne                                        | Vitesse        | Pour vérifier                                 |
| --------------- | ---------------------------------------------------- | -------------- | --------------------------------------------- |
| **Intégration** | toute l'app, vraie base PostgreSQL, `app.inject()`   | ~10 s au total | HTTP, SQL, index uniques, cookies, l'ensemble |
| **Unitaire**    | une entité ou un cas d'usage, avec de **faux ports** | quelques ms    | les règles métier, une par une (R188)         |

Les tests unitaires sont possibles **grâce** à la clean architecture : un cas d'usage ne connaît que des
ports (des types), donc on peut lui donner des adaptateurs écrits pour le test, qui gardent tout dans une
`Map` en mémoire. Ils sont dans `apps/api/test/fakes/` :

- `clock-and-ids.ts` : `fakeClock('2026-11-25T10:00:00Z')`, une horloge qu'on avance à la main
  (`clock.advance(7 * DAY)` pour tester l'expiration d'une session), et `sequentialIds()`, des id connus
  d'avance ;
- `in-memory-company.repository.ts` : le port `CompanyRepository` sur une `Map` ;
- `identity-fakes.ts` : faux utilisateurs, sessions, hacheur (`'hashed:' + mot de passe`, au lieu d'argon2
  qui prend du temps), générateur de jetons, et un `recordingPublisher` qui **note** les événements publiés.

```ts
const { register, events } = setup(); // vrais cas d'usage, faux ports
const { user } = await register({ email: 'Ana@Example.com', password: 'correct-horse', name: 'Ana' });
expect(events.published).toEqual([{ name: 'user.registered', payload: { userId: user.id, … } }]);
```

(`modules/identity/application/use-cases/identity.use-cases.test.ts`).

**Pourquoi garder les deux ?** Un faux port vérifie la règle métier, pas que la vraie requête SQL marche.
Les vrais bugs de base (index unique, majuscules, `%` dans une recherche) restent couverts par les tests
d'intégration. Un test d'intégration vérifie d'ailleurs que l'adaptateur Prisma enregistre bien les dates
choisies par le domaine (`R183`, dans `companies.test.ts`).

## Le déroulement d'un fichier de test

Dans `src/modules/companies/companies.test.ts` :

```ts
beforeAll(() => {
  app = buildApp();
}); // une seule app pour tout le fichier
let me: TestUser;
beforeEach(async () => {
  await resetDatabase(); // tables vides avant chaque test
  me = await registerUser(app); // et un utilisateur connecté tout neuf
});
afterAll(async () => {
  await app.close();
  await closeDatabase();
});
```

Chaque test part donc d'une base **vide** : un test ne dépend jamais du précédent, et on peut les lancer
dans n'importe quel ordre.

Les routes des entreprises sont protégées : chaque requête doit envoyer un jeton. Plutôt que de l'ajouter
à la main 40 fois, le fichier définit une petite fonction `inject()` qui appelle `app.inject()` en ajoutant
l'en-tête `Authorization` de `me`. Pour agir **comme un autre utilisateur** (tests d'isolation R150 à R153),
on lui passe d'autres en-têtes.

`registerUser(app)` (`test/helpers.ts:36`) crée un compte **par la vraie API** (`POST /auth/register`),
avec un email unique à chaque appel, et renvoie le jeton, le cookie et l'en-tête prêt à l'emploi.

`vitest.config.ts:28` : `fileParallelism: false` lance les fichiers **l'un après l'autre**. Tous partagent
la même base : si deux fichiers tournaient en même temps, l'un viderait les tables de l'autre.

## Les fichiers de test

Chemins depuis `apps/api/src/`. Les tests unitaires sont **à côté** du fichier qu'ils testent.

| Fichier                                                                                     | Sorte                  | Ce qu'il vérifie                                                     |
| ------------------------------------------------------------------------------------------- | ---------------------- | -------------------------------------------------------------------- |
| `modules/companies/companies.test.ts`                                                       | intégration            | les règles du module (R60 à R82), l'isolation (R150-R153), R39, R183 |
| `modules/companies/domain/company.test.ts`                                                  | unitaire               | l'entité : immuable, `null`/`undefined`, objets valeur (R180-R183)   |
| `modules/companies/application/use-cases/companies.use-cases.test.ts`                       | unitaire               | les 5 cas d'usage avec le faux dépôt (R188)                          |
| `modules/companies/interface/http/companies.presenter.test.ts`                              | unitaire               | R82 : le presenter ne laisse sortir aucun champ en trop              |
| `modules/identity/identity.test.ts`                                                         | intégration            | comptes, connexion, jetons, cookie, routes protégées, logs           |
| `modules/identity/domain/identity.domain.test.ts`                                           | unitaire               | `User` et `Session` : email normalisé, expiration (R181, R184)       |
| `modules/identity/application/use-cases/identity.use-cases.test.ts`                         | unitaire               | les 7 cas d'usage, événements publiés ou non (R188)                  |
| `modules/notifications/notifications.test.ts`                                               | intégration            | R171 à R179 : quels mails partent, et quand l'envoi échoue           |
| `modules/notifications/application/use-cases/notifications.use-cases.test.ts`               | unitaire               | le texte des 3 mails (R174, R186)                                    |
| `modules/identity/roles.test.ts` et `application/use-cases/roles.use-cases.test.ts`         | intégration / unitaire | R300 à R317 : rôles, bits, 403, administration                       |
| `modules/realtime/realtime.test.ts`                                                         | intégration            | R320 à R326 : le flux en direct, sur un vrai port, lu avec `fetch`   |
| `modules/realtime/application/use-cases/watch-events.test.ts`, `interface/http/sse.test.ts` | unitaire               | R322, R324, R326 et le format SSE                                    |
| `modules/health/application/use-cases/check-health.test.ts`                                 | unitaire               | R50, R51, R187                                                       |
| `shared/infrastructure/config/env.test.ts`                                                  | unitaire               | R20, R110 : une variable manquante ou fausse empêche le démarrage    |
| `shared/interface/http/http.test.ts`                                                        | intégration            | format d'erreur, route inconnue, JSON mal formé, `/health`, R31 R38  |
| `shared/application/parse-input.test.ts`                                                    | unitaire               | R32 : la forme de `fields`                                           |
| `shared/infrastructure/events/bus.test.ts`                                                  | unitaire               | R170, R172 : le bus d'événements seul (document 7)                   |
| `shared/lint-rules.test.ts`                                                                 | —                      | R12, R13, R17, R37, R38, R173 : ESLint refuse les imports interdits  |
| `apps/web/src/api/sse.test.ts` (hors API)                                                   | unitaire               | R328 : `parseSse` découpe le flux                                    |
| `apps/web/src/api/client.test.ts` (hors API)                                                | unitaire               | R102 à R104 : le client de la console web (document 8)               |

## ESLint : il vérifie aussi l'architecture

ESLint lit le code sans l'exécuter et signale les problèmes. La config est à la racine,
`eslint.config.mjs`.

En plus des règles classiques (`:154-155`), elle **fait respecter la clean architecture** avec
`no-restricted-imports`. Chaque type d'import interdit est décrit une fois, avec un message qui cite la
règle du SPEC :

| Motif (ligne)                   | Interdit                                                        | Règle |
| ------------------------------- | --------------------------------------------------------------- | ----- |
| `layerRule` (`:28-37`)          | une couche intérieure qui importe une couche extérieure         | R12   |
| `noComposition` (`:39`)         | importer un `*.module.ts` ou `app.ts` (sauf depuis `app.ts`)    | R12   |
| `noInfrastructureTools` (`:45`) | Prisma, argon2, nodemailer, `node:events`, la config hors infra | R17   |
| `noFastify` (`:51`)             | Fastify hors `interface/`                                       | R17   |
| `noOtherModule` (`:58`)         | un fichier d'un **autre** module                                | R13   |
| `noModuleFromShared` (`:62`)    | `shared/` qui importe un module                                 | R13   |
| `noNotifications` (`:69`)       | le module `notifications` (sauf `app.ts`)                       | R173  |
| `noResponses` (`:75`)           | `sendData`/`sendPage` hors des controllers                      | R37   |
| `noErrors` (`:84`)              | les classes d'erreur hors `domain/` et `application/`           | R38   |

`layerRule` lit un petit tableau (`FORBIDDEN_LAYERS`, `:28-33`) : le domaine n'importe ni application, ni
infrastructure, ni interface ; l'application n'importe ni infrastructure ni interface ; infrastructure et
interface ne s'importent pas l'une l'autre. `noErrors` a `allowTypeImports: true` : `import type` passe,
car un type ne peut rien lancer.

`apiRules(...)` (`:95-106`) choisit les motifs selon le fichier : son **propriétaire** (quel module, ou
`shared`) et sa **couche**. Puis `apiArchitectureBlocks` (`:115`) fabrique **un bloc par module et par
couche**. La liste des modules est lue dans le dossier `modules/` (`readdirSync`, `:20-22`) : un nouveau
module est protégé automatiquement, sans toucher à la config.

ESLint applique tous les blocs dont les `files` correspondent, et **le dernier gagne** : les blocs les plus
précis (controllers, `*.module.ts`, `error-handler.ts`, `app.ts`) viennent donc après. Le bloc `:168`
désactive ces règles pour `server.ts`, les tests et le seed : ils sont en dehors des couches (un test a le
droit de lire la base pour vérifier ce qui a **vraiment** été enregistré, ou de fabriquer de faux ports).

Ces règles sont elles-mêmes testées (`shared/lint-rules.test.ts`) : le test donne à ESLint de petits
morceaux de code **comme s'ils étaient** dans tel fichier (`lintText` avec un `filePath`), sans rien écrire
sur le disque, et vérifie qu'il refuse ce qu'il doit refuser **et** accepte ce qu'il doit accepter.

Si quelqu'un (toi, moi, ou une IA) écrit `import { prisma } from …` dans un cas d'usage, `pnpm lint`
échoue avec le message « Prisma, argon2, nodemailer, node:events and the config are only used in
infrastructure/ (SPEC R17). Declare a port instead. ». L'architecture n'est pas qu'une bonne intention :
elle est **vérifiée par une machine**.

## Prettier : la mise en forme

Prettier réécrit le code dans un style unique (guillemets, indentation, longueur des lignes). Fini les
discussions de style : `pnpm format` reformate tout, `pnpm lint` vérifie que c'est fait.

`eslint-config-prettier` (`eslint.config.mjs:188`) désactive les règles ESLint qui contrediraient
Prettier.

## TypeScript strict

`pnpm typecheck` vérifie les types de tout le projet sans rien compiler. Le mode `strict` interdit par
exemple d'utiliser une valeur qui peut être `null` sans l'avoir vérifiée :

```ts
const company = await companies.findById(userId, id); // Company | null
company.name; // ❌ erreur : company est peut-être null
if (!company) throw companyNotFound(id);
company.name; // ✅ ici TypeScript sait que ce n'est pas null
```

C'est exactement ce que fait `modules/companies/application/company-lookups.ts:16-18`.

## Vérifier que les tests savent échouer

Un test qui passe ne prouve rien s'il passerait aussi avec un code faux. Pour l'auth, on a donc cassé le
code **exprès**, puis remis en place :

- `findById` sans le filtre `userId` → le test R152 échoue (on verrait l'entreprise d'un autre) ;
- le hook `authenticate` retiré → tous les tests des routes protégées échouent.

Même chose pour R39 (doublons simultanés) : sans la ligne `if (… === DUPLICATE_EMAIL) throw emailAlreadyUsed()`, le test
des inscriptions simultanées échoue. Pour les entreprises, 5 requêtes simultanées ne suffisaient pas à
provoquer la course (le test passait même avec le code cassé, donc il ne prouvait rien) : avec 20, il
échoue à chaque fois sans la protection. D'où le `count = 20` dans le test.

Pour les règles d'ESLint, même chose : un import interdit ajouté exprès dans `domain/company.ts` a bien
fait échouer `pnpm lint` (3 erreurs), puis le fichier a été remis en place.

Les tests détectent bien ces failles. C'est une version manuelle de ce qu'on appelle le _mutation
testing_.

## Avant de rendre la main

```bash
pnpm lint && pnpm test
```

Ensuite, essayer les routes pour de vrai avec `curl`, l'API lancée par `pnpm dev`.
