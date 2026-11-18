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
expect(response.json().data.name).toBe('Acme'); // { code: 201, data: { … } }
```

La requête traverse **toutes** les couches : routes, controller, service (et sa validation), repository,
**vraie base** de test. Ce sont des tests d'**intégration**.

**Pourquoi pas de « mocks »** (de faux repositories qui imitent la base) ? Un mock vérifie que ton code
appelle bien le mock, pas que la vraie requête SQL marche. Les vrais bugs (index unique, majuscules,
`%` dans une recherche) se cachent justement dans la base.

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

`registerUser(app)` (`test/helpers.ts:36-60`) crée un compte **par la vraie API** (`POST /auth/register`),
avec un email unique à chaque appel, et renvoie le jeton, le cookie et l'en-tête prêt à l'emploi.

`vitest.config.ts:28` : `fileParallelism: false` lance les fichiers **l'un après l'autre**. Tous partagent
la même base : si deux fichiers tournaient en même temps, l'un viderait les tables de l'autre.

## Les autres fichiers de test

| Fichier                                         | Ce qu'il vérifie                                                             |
| ----------------------------------------------- | ---------------------------------------------------------------------------- |
| `shared/config/env.test.ts`                     | R20 : une variable manquante ou fausse empêche le démarrage                  |
| `shared/http/http.test.ts`                      | format d'erreur, 404 sur une route inconnue, JSON mal formé, `/health`, R31  |
| `shared/validation/parse-input.test.ts`         | R32 : la forme de `fields` (champ imbriqué, champ inconnu, sans champ)       |
| `shared/lint-rules.test.ts`                     | R12, R13, R37, R38, R173 : ESLint refuse bien les imports interdits          |
| `shared/events/bus.test.ts`                     | R170, R172 : le bus d'événements seul (document 7)                           |
| `modules/notifications/notifications.test.ts`   | R171 à R179 : quels mails partent, et quand l'envoi échoue (document 7)      |
| `apps/web/src/api/client.test.ts`               | R102 à R104 : le client de la console web, avec un faux `fetch` (document 8) |
| `shared/config/env.test.ts` (suite)             | R110 : `JWT_SECRET` obligatoire et assez long, durées des jetons             |
| `modules/companies/companies.test.ts`           | toutes les règles du module (R60 à R82) et l'isolation (R150 à R153)         |
| `modules/identity/identity.test.ts`             | comptes, connexion, jetons, cookie, routes protégées, logs (R111-R144)       |
| `modules/companies/companies.presenter.test.ts` | R82 : le presenter ne laisse sortir aucun champ en trop                      |

## ESLint : il vérifie aussi l'architecture

ESLint lit le code sans l'exécuter et signale les problèmes. La config est à la racine,
`eslint.config.mjs`.

En plus des règles classiques (`:63-64`), elle **fait respecter l'architecture** avec
`no-restricted-imports`. Chaque type d'import interdit est décrit une fois (`:17-48`) :

- `noPrismaClient` : le client Prisma (R12) ;
- `noForeignRepository` : le repository d'un **autre** module (R13) ;
- `noErrors` : les classes d'erreur de `shared/http/errors.ts` (R38). `allowTypeImports: true` laisse
  passer `import type`, car un type ne peut rien lancer ;
- `noResponses` : les fonctions de succès de `shared/http/responses.ts` (R37) ;
- `noNotifications` : le module `notifications`, que seul `app.ts` branche (R173, document 7).

`forbid(...)` (`:50`) fabrique la règle à partir d'une liste. Puis chaque **couche** reçoit la liste de ce
qu'elle n'a **pas** le droit d'importer. ESLint applique tous les blocs dont les `files` correspondent, et le
dernier gagne :

| Bloc   | Fichiers                                               | Interdit                                                    |
| ------ | ------------------------------------------------------ | ----------------------------------------------------------- |
| `:69`  | tout le code de l'API                                  | Prisma, repository étranger, erreurs, succès, notifications |
| `:74`  | `app.ts`                                               | Prisma, repository étranger, erreurs, succès                |
| `:79`  | `*.repository.ts`                                      | repository étranger, erreurs, succès, notifications         |
| `:84`  | `*.service.ts`, `parse-input.ts`, `error-handler.ts`   | Prisma, repository étranger, succès, notifications          |
| `:95`  | `*.controller.ts`, `responses.ts`                      | Prisma, repository étranger, erreurs, notifications         |
| `:100` | infrastructure (`shared/db`, `server.ts`, tests, seed) | rien                                                        |

Les tests ont le droit d'interroger la base directement, pour vérifier ce qui a **vraiment** été
enregistré (par exemple que le mot de passe est bien haché, R113).

Ces règles sont elles-mêmes testées (`shared/lint-rules.test.ts`) : le test donne à ESLint de petits
morceaux de code **comme s'ils étaient** dans tel fichier (`lintText` avec un `filePath`), sans rien écrire
sur le disque, et vérifie qu'il refuse ce qu'il doit refuser.

Si quelqu'un (toi, moi, ou une IA) écrit `import { prisma } from …` dans un service, `pnpm lint` échoue
avec le message « Only \*.repository.ts files may use the Prisma client (SPEC R12) ». L'architecture n'est
pas qu'une bonne intention : elle est **vérifiée par une machine**.

## Prettier : la mise en forme

Prettier réécrit le code dans un style unique (guillemets, indentation, longueur des lignes). Fini les
discussions de style : `pnpm format` reformate tout, `pnpm lint` vérifie que c'est fait.

`eslint-config-prettier` (`eslint.config.mjs:125`) désactive les règles ESLint qui contrediraient
Prettier.

## TypeScript strict

`pnpm typecheck` vérifie les types de tout le projet sans rien compiler. Le mode `strict` interdit par
exemple d'utiliser une valeur qui peut être `null` sans l'avoir vérifiée :

```ts
const company = await companiesRepository.findById(userId, id); // Company | null
company.name;                     // ❌ erreur : company est peut-être null
if (!company) throw new NotFoundError('COMPANY_NOT_FOUND', …);
company.name;                     // ✅ ici TypeScript sait que ce n'est pas null
```

C'est exactement ce que fait `companies.service.ts:80-84`.

## Vérifier que les tests savent échouer

Un test qui passe ne prouve rien s'il passerait aussi avec un code faux. Pour l'auth, on a donc cassé le
code **exprès**, puis remis en place :

- `findById` sans le filtre `userId` → le test R152 échoue (on verrait l'entreprise d'un autre) ;
- le hook `authenticate` retiré → tous les tests des routes protégées échouent.

Même chose pour R39 (doublons simultanés) : sans la ligne `if (user === DUPLICATE_EMAIL) throw …`, le test
des inscriptions simultanées échoue. Pour les entreprises, 5 requêtes simultanées ne suffisaient pas à
provoquer la course (le test passait même avec le code cassé, donc il ne prouvait rien) : avec 20, il
échoue à chaque fois sans la protection. D'où le `count = 20` dans le test.

Les tests détectent bien ces failles. C'est une version manuelle de ce qu'on appelle le _mutation
testing_.

## Avant de rendre la main

```bash
pnpm lint && pnpm test
```

Ensuite, essayer les routes pour de vrai avec `curl`, l'API lancée par `pnpm dev`.
