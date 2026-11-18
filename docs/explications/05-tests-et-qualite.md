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
expect(response.json().name).toBe('Acme');
```

La requête traverse **toutes** les couches : routes, validation, controller, service, repository,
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
beforeEach(resetDatabase); // table vide avant chaque test
afterAll(async () => {
  await app.close();
  await closeDatabase();
});
```

Chaque test part donc d'une base **vide** : un test ne dépend jamais du précédent, et on peut les lancer
dans n'importe quel ordre.

`vitest.config.ts:23` : `fileParallelism: false` lance les fichiers **l'un après l'autre**. Tous partagent
la même base : si deux fichiers tournaient en même temps, l'un viderait les tables de l'autre.

## Les autres fichiers de test

| Fichier                                         | Ce qu'il vérifie                                                       |
| ----------------------------------------------- | ---------------------------------------------------------------------- |
| `shared/config/env.test.ts`                     | R20 : une variable manquante ou fausse empêche le démarrage            |
| `shared/http/http.test.ts`                      | format d'erreur, 404 sur une route inconnue, JSON mal formé, `/health` |
| `modules/companies/companies.test.ts`           | toutes les règles du module (R60 à R82)                                |
| `modules/companies/companies.presenter.test.ts` | R82 : le presenter ne laisse sortir aucun champ en trop                |

## ESLint : il vérifie aussi l'architecture

ESLint lit le code sans l'exécuter et signale les problèmes. La config est à la racine,
`eslint.config.mjs`.

En plus des règles classiques (`:34-35`), elle **fait respecter l'architecture** avec
`no-restricted-imports` :

- `eslint.config.mjs:12-15` : importer le client Prisma est **interdit** (R12)…
- `:46-51` : …sauf dans les `*.repository.ts` ;
- `:18-21` : importer le repository d'un **autre** module est interdit (R13) ;
- `:53-61` : exceptions pour l'infrastructure (`shared/db`, `server.ts`, tests, seed).

Si quelqu'un (toi, moi, ou une IA) écrit `import { prisma } from …` dans un service, `pnpm lint` échoue
avec le message « Only \*.repository.ts files may use the Prisma client (SPEC R12) ». L'architecture n'est
pas qu'une bonne intention : elle est **vérifiée par une machine**.

## Prettier : la mise en forme

Prettier réécrit le code dans un style unique (guillemets, indentation, longueur des lignes). Fini les
discussions de style : `pnpm format` reformate tout, `pnpm lint` vérifie que c'est fait.

`eslint-config-prettier` (`eslint.config.mjs:75`) désactive les règles ESLint qui contrediraient
Prettier.

## TypeScript strict

`pnpm typecheck` vérifie les types de tout le projet sans rien compiler. Le mode `strict` interdit par
exemple d'utiliser une valeur qui peut être `null` sans l'avoir vérifiée :

```ts
const company = await companiesRepository.findById(id); // Company | null
company.name;                     // ❌ erreur : company est peut-être null
if (!company) throw new NotFoundError(…);
company.name;                     // ✅ ici TypeScript sait que ce n'est pas null
```

C'est exactement ce que fait `companies.service.ts:27-31`.

## Avant de rendre la main

```bash
pnpm lint && pnpm test
```

Ensuite, essayer les routes pour de vrai avec `curl`, l'API lancée par `pnpm dev`.
