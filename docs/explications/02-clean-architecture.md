# 2. Clean architecture

C'est la consigne du cours depuis le 2026-11-25 (avant, le projet était en n-tiers : routes → controller →
service → repository). Les règles exactes sont dans `SPEC.md`, sections 3 et 14.

## L'idée en une phrase

**Le métier est au centre et ne dépend de rien. Les outils techniques (Prisma, Fastify, argon2,
nodemailer) sont à l'extérieur et se branchent sur lui.**

En n-tiers, le service appelait le repository, qui appelait Prisma : le métier _dépendait_ de la base. En
clean architecture, c'est l'inverse. Le métier dit « j'ai besoin de quelque chose qui sait sauver une
entreprise », et c'est l'extérieur qui fournit ce quelque chose. On appelle ça l'**inversion des
dépendances**.

```
          ┌──────────────────────────────────────────────┐
          │  interface        (Fastify, écouteurs)       │
          │   ┌──────────────────────────────────────┐   │
          │   │  application   (cas d'usage, ports)  │   │
          │   │   ┌──────────────────────────────┐   │   │
          │   │   │  domain   (entités, règles)  │   │   │
          │   │   └──────────────────────────────┘   │   │
          │   └──────────────────────────────────────┘   │
          │  infrastructure   (Prisma, argon2, SMTP…)    │
          └──────────────────────────────────────────────┘
     Les imports vont TOUJOURS de l'extérieur vers l'intérieur.
```

## Les quatre couches (R11)

Chaque module (`modules/companies/`, `modules/identity/`…) et `shared/` ont les mêmes dossiers :

| Couche               | Contient                                                | A le droit d'importer                 |
| -------------------- | ------------------------------------------------------- | ------------------------------------- |
| `domain/`            | entités, objets valeur, erreurs métier, fonctions pures | `domain/` seulement (et Zod)          |
| `application/`       | **ports** (types), schémas d'entrée, **cas d'usage**    | `domain/`, `application/`             |
| `infrastructure/`    | **adaptateurs** : Prisma, argon2, `node:crypto`, SMTP…  | `domain/`, `application/`, les outils |
| `interface/`         | routes, controllers, presenters, hooks, écouteurs       | `domain/`, `application/`, Fastify    |
| `<module>.module.ts` | la **composition** : branche tout ensemble              | tout son module                       |

`interface/` et `infrastructure/` sont toutes les deux « à l'extérieur », mais ne se connaissent pas : un
controller n'importe jamais Prisma, un adaptateur Prisma n'importe jamais Fastify. **ESLint le vérifie**
(R12, R17, document 5) : un mauvais import fait échouer `pnpm lint`.

**Pourquoi ?** Chaque morceau devient remplaçable et testable seul :

- changer de base → on réécrit un adaptateur, le métier ne bouge pas ;
- ajouter une entrée autre que HTTP (tâche planifiée, extension Chrome prévue) → elle appelle les **cas
  d'usage**, toutes les règles sont réutilisées ;
- tester une règle métier → on donne au cas d'usage de **faux adaptateurs en mémoire**, sans base ni
  serveur (document 5). Ces tests tournent en quelques millisecondes.

## Les mots à connaître

- **Entité** : un objet métier avec une identité (un `id`) et des règles. Ici `Company`, `User`, `Session`.
- **Objet valeur** : une valeur qui porte sa règle. Un `CompanyName` n'est pas « un texte », c'est « un
  texte de 1 à 200 caractères sans espaces autour ».
- **Cas d'usage** : une action que l'utilisateur peut faire : créer une entreprise, se connecter… Un
  fichier par cas d'usage.
- **Port** : un **type** TypeScript qui décrit ce dont le métier a besoin (« trouver une entreprise par
  son id »). Il dit _quoi_, jamais _comment_.
- **Adaptateur** : du vrai code qui implémente un port avec un outil (Prisma, argon2…).
- **Composition** : l'endroit où l'on choisit quels adaptateurs donner à quels cas d'usage.

## Le module `companies`, couche par couche

C'est le **module de référence** : les prochains modules (offres, candidatures…) le copieront.

```
modules/companies/
├── domain/
│   ├── company.ts                     entité + objets valeur + fonctions pures
│   └── company.errors.ts              companyNotFound(), companyNameTaken()
├── application/
│   ├── company.repository.ts          le PORT CompanyRepository
│   ├── companies.deps.ts              la liste des ports dont le module a besoin
│   ├── companies.schemas.ts           ce que les cas d'usage acceptent (Zod)
│   ├── company-lookups.ts             2 vérifications partagées
│   └── use-cases/                     create-, get-, list-, update-, delete-company.ts
├── infrastructure/
│   └── prisma-company.repository.ts   l'ADAPTATEUR Prisma
├── interface/http/
│   ├── companies.routes.ts, companies.controller.ts, companies.presenter.ts
│   └── companies.response-schemas.ts  ce que l'API renvoie
└── companies.module.ts                la composition
```

### 1. Le domaine : `domain/company.ts`

Aucun import technique : pas de Prisma, pas de Fastify, pas même `new Date()`.

**Les objets valeur** (`company.ts:21`) :

```ts
export const companyNameSchema = z.string().trim().min(1).max(200).brand<'CompanyName'>();
export type CompanyName = z.infer<typeof companyNameSchema>;
```

`.brand<'CompanyName'>()` ajoute une **marque** au type (on parle de _branded type_). Pour TypeScript, un
`CompanyName` est « un texte qui est passé par ce schéma ». Une simple chaîne n'en est pas un :

```ts
const ok: CompanyName = companyNameSchema.parse('  Acme '); // ✅ 'Acme', vérifié
const ko: CompanyName = 'Acme'; // ❌ ne compile pas : pas vérifié (R182)
```

La marque n'existe **que pour le compilateur** : à l'exécution, c'est un texte normal. Elle garantit qu'on
ne peut pas construire une entreprise avec un nom qui n'a pas été vérifié. Même idée pour `Website`
(`:35`), et `CompanySize` (`:45`) n'a pas besoin de marque : son type est déjà la liste des 4 mots permis.

**L'entité** (`company.ts:55`) est un type `Readonly<{ … }>` : aucun champ ne peut être modifié après
coup (R180). Pour « modifier », on en fabrique une nouvelle :

- `createCompany` (`:87`) reçoit l'`id` et l'heure `now` **en paramètre** (R183). Le domaine reste pur :
  pour les mêmes entrées, toujours le même résultat. Un champ non envoyé devient `null` (R62).
- `updateCompany` (`:114`) renvoie une **nouvelle** entreprise : un champ `undefined` garde sa valeur,
  `null` l'efface (R75), `updatedAt` devient `now`.

  ```ts
  const after = updateCompany(before, { size: 'PME' }, now);
  // before n'a pas changé ; after est un nouvel objet
  ```

- `isNameTakenBy` (`:132`) : la règle « le nom est pris, sauf si c'est l'entreprise qu'on modifie » (R66).

Les erreurs métier sont dans `company.errors.ts:10` et `:14`. Elles ne connaissent pas HTTP : elles disent
seulement « introuvable » ou « conflit » (document 4).

### 2. L'application : le port et les cas d'usage

**Le port** (`application/company.repository.ts:23`) :

```ts
export type CompanyRepository = {
  findById(userId: string, id: string): Promise<Company | null>;
  insert(company: Company): Promise<void | typeof DUPLICATE_NAME>;
  // …
};
```

C'est **seulement un type** : il ne contient aucun code. Il dit ce qu'on doit pouvoir faire, en parlant
le langage du domaine (`Company`, pas « ligne de la table `companies` »).

**Un cas d'usage** (`application/use-cases/create-company.ts:22`) :

```ts
export function makeCreateCompany({ companies, ids, clock }: CompaniesDeps) {
  return async function createCompany(actor: Actor, rawBody: unknown): Promise<Company> {
    requirePermission(actor, PERMISSIONS.COMPANY_WRITE); // 0. le droit d'écrire (R308, document 9)
    const { userId } = actor;
    const fields = parseInput(createCompanySchema, rawBody); // 1. valider (R38)
    await assertNameIsFree(companies, userId, fields.name); // 2. règle qui a besoin du stockage
    const company = newCompany({ id: ids.newId(), userId, fields, now: clock.now() }); // 3. le domaine construit
    if ((await companies.insert(company)) === DUPLICATE_NAME) throw companyNameTaken(fields.name); // 4. sauver
    return company; // 5. renvoyer l'entité
  };
}
```

C'est une **factory** (« usine ») : une fonction qui **reçoit ses outils** (`companies`, `ids`, `clock`) et
**renvoie** le cas d'usage prêt à servir. Grâce à une _closure_, la fonction renvoyée se « souvient » des
outils reçus :

```ts
function makeHello(name: string) {
  return () => `Bonjour ${name}`; // la fonction renvoyée garde `name`
}
const hello = makeHello('Ana');
hello(); // 'Bonjour Ana'
```

C'est notre **injection de dépendances** (R18), sans classes ni bibliothèque. Le cas d'usage ne sait pas
si `companies` parle à PostgreSQL ou à une `Map` en mémoire : il ne connaît que le port.

- `companies.deps.ts:10` liste tous les ports du module. Une factory qui n'en utilise qu'une partie
  l'écrit avec `Pick<CompaniesDeps, 'companies'>` : sa signature dit ce qu'elle touche.
- `companies.schemas.ts:21` : le schéma d'entrée **réutilise** les objets valeur du domaine
  (`name: companyNameSchema`). La limite « 200 caractères » n'est écrite qu'une fois (R181).
- `company-lookups.ts:11` et `:28` : `findOwnCompany` (404 si absente **ou à quelqu'un d'autre**, R152) et
  `assertNameIsFree` (R66). Elles ont besoin du port, donc elles ne peuvent pas être dans le domaine pur.
- `use-cases/companies.use-cases.ts:13` : `makeCompaniesUseCases(deps)` fabrique les 5 cas d'usage d'un coup.

### 3. L'infrastructure : l'adaptateur Prisma

`infrastructure/prisma-company.repository.ts:24` :

```ts
export const prismaCompanyRepository = {
  async findById(userId, id) { … prisma.company.findFirst({ where: { id, userId } }) … },
  // …
} satisfies CompanyRepository;
```

- `satisfies CompanyRepository` (`:91`, R19) demande à TypeScript de **vérifier** que l'objet respecte le
  port : une méthode manquante ou de mauvais type ne compile pas. (Différence avec `: CompanyRepository` :
  `satisfies` vérifie sans changer le type de l'objet.)
- `toCompany` (`:98`) traduit une **ligne de la base** en **entité**. Les textes reçoivent leur marque
  directement (`row.name as CompanyName`, `:102`) : ils ont été vérifiés avant d'être enregistrés, les
  revérifier à chaque lecture serait inutile.
- `findMany` (`:25`) lance la page et le total **dans une transaction** (`$transaction`), pour que les deux
  décrivent la base au même instant.
- `insert` et `update` (`:63`, `:73`) reconnaissent un doublon refusé par la base et répondent
  `DUPLICATE_NAME` au lieu de planter (R39).
- Chaque requête filtre sur `userId` (R150-R153).

C'est le **seul** fichier du module qui importe Prisma (R17, vérifié par ESLint).

### 4. L'interface : HTTP

- **Routes** (`interface/http/companies.routes.ts:11`) : `companiesRoutes(useCases)` reçoit les cas
  d'usage, construit le controller, et renvoie un plugin Fastify : « `POST /` → `controller.create` ».
- **Controller** (`companies.controller.ts:20`) : `makeCompaniesController(useCases)`. Chaque fonction
  passe la requête **brute** au cas d'usage, donne le résultat au presenter, envoie le succès (R14, R37) :

  ```ts
  async create(request, reply) {
    const company = await useCases.createCompany(currentActor(request), request.body);
    return sendData(reply, toCompanyResponse(company), 201);
  },
  ```

  Aucun `if`, aucune erreur : si le nom est pris, l'erreur vient du cas d'usage et remonte toute seule au
  gestionnaire central (document 4).

- **Presenter** (`companies.presenter.ts:13`) : transforme l'entité en JSON, **champ par champ, exprès**.
  `return company` enverrait aussi `userId` (R82). Les dates deviennent du texte ISO (`:23`).
- **Schémas de réponse** (`companies.response-schemas.ts`) : la forme de ce qui sort. Les tests s'en
  servent pour vérifier chaque réponse.

### 5. La composition : `companies.module.ts`

```ts
export function companiesModule(overrides: Partial<CompaniesDeps> = {}) {
  const useCases = makeCompaniesUseCases({
    companies: prismaCompanyRepository,
    ids: uuidGenerator,
    clock: systemClock,
    ...overrides,
  });
  return { routes: companiesRoutes(useCases) };
}
```

(`companies.module.ts:14`). C'est **le seul fichier du module qui connaît toutes les couches** : il prend
les vrais adaptateurs, les donne aux cas d'usage, et les cas d'usage aux routes. `overrides` permet de
remplacer un port (une fausse horloge, par exemple).

`app.ts` appelle chaque module et range ses routes (`app.ts:41-43`, puis `:60`). C'est la **racine de
composition** de toute l'API (R13, R18).

## Le trajet d'une requête

`POST /api/v1/companies` avec `{ "name": "Acme" }` :

```
1. Fastify trouve la route, le hook vérifie le JWT    interface/http/companies.routes.ts:16
   et charge l'acteur (utilisateur + permissions)
2. le controller passe le corps brut au cas d'usage   interface/http/companies.controller.ts:33
3. le cas d'usage exige COMPANY_WRITE                 application/use-cases/create-company.ts:24
   puis valide et vérifie le nom libre                application/use-cases/create-company.ts:26-27
4. le DOMAINE construit l'entité (id, dates)          domain/company.ts:87
5. le cas d'usage la fait sauver par le PORT          application/use-cases/create-company.ts:32
   → l'adaptateur Prisma écrit dans PostgreSQL        infrastructure/prisma-company.repository.ts:63
6. le presenter choisit les champs                    interface/http/companies.presenter.ts:13
7. le controller envoie { data, meta } (201)        shared/interface/http/responses.ts:33
```

## `shared/` : le core, ce qui sert à plusieurs contextes

Dans le vocabulaire du cours, `shared/` est le **core** (noyau partagé) et chaque module est un
**contexte** (un sous-domaine métier). Le core ne connaît aucun contexte ; les contextes ne se connaissent
pas entre eux. Le tableau complet est dans `docs/architecture.md`, « Core et contextes ».

Rangé avec les mêmes couches :

| Dossier                  | Contenu                                                                                                  |
| ------------------------ | -------------------------------------------------------------------------------------------------------- |
| `shared/domain/`         | `errors.ts` : les classes d'erreur métier, sans HTTP (document 4) ; `permissions.ts` : les bits (doc. 9) |
| `shared/application/`    | `parse-input.ts`, `pagination.ts`, les ports `Clock`, `IdGenerator`, `EventPublisher`/`EventSubscriber`  |
| `shared/infrastructure/` | config (`env.ts`), Prisma (`db/`), le bus d'événements, l'horloge système, les uuid                      |
| `shared/interface/http/` | le gestionnaire d'erreurs, `sendData`/`sendPage`, le plugin JWT et `currentActor`                        |

Deux petits ports montrent bien l'idée :

```ts
export type Clock = { now(): Date }; // shared/application/clock.ts
export const systemClock = { now: () => new Date() } satisfies Clock; // shared/infrastructure/system-clock.ts
```

Le domaine reçoit l'heure au lieu de la lire : en test, on lui donne une horloge qui affiche toujours la
même date, et on sait exactement ce que vaudront `createdAt` et `updatedAt`.

## Les règles entre modules (R13, R173)

- Un module n'importe **jamais** un fichier d'un autre module, et `shared/` n'importe jamais un module.
  Seul `app.ts` les assemble. `offers` vérifie qu'une entreprise existe par son propre port
  (`CompanyLookup`), que `app.ts` branche sur `companies` (document 11).
- Les événements sont l'autre chemin : le **catalogue** (`shared/application/events.ts`) et le bus sont
  dans le core ; `identity`, `companies`, `applications` publient ; `notifications` et `realtime`
  écoutent. Personne ne sait qui est en face : c'est la « séparation entre le core et les contextes ».
- Personne n'importe `notifications` : il réagit aux événements (document 7).

## Les autres modules en bref

- **`identity`** (document 6) : entités `User` et `Session`, ports `UserRepository`, `SessionRepository`,
  `PasswordHasher` (argon2), `TokenGenerator` (`node:crypto`). Signer le JWT et poser le cookie restent
  dans `interface/http/` : c'est la façon dont l'identité voyage en HTTP.
- **`notifications`** (document 7) : port `Mailer` ; les cas d'usage écrivent les mails ; l'adaptateur
  SMTP est dans l'infrastructure ; les écouteurs (`interface/events/`) relient un événement à un cas
  d'usage, comme des routes relient une URL à un controller.
- **`health`** : un seul cas d'usage, `checkHealth`, avec le port `DatabasePing`.

## Conventions qui restent

- `import … from './x.js'` avec l'extension `.js`, même pour un fichier `.ts` : c'est obligatoire avec les
  modules ES de Node (le code est compilé en `.js`).
- Pas de classes (sauf les erreurs, pour `instanceof`) : des fonctions et des factories.

## À l'oral : avantages et limites, honnêtement

- **Avantages** : le métier se lit sans bruit technique ; il se teste sans base (les tests unitaires de
  `companies` tournent en quelques millisecondes) ; changer d'outil ne touche qu'un adaptateur ; ESLint
  garantit que la règle des dépendances est respectée.
- **Limites** : beaucoup plus de fichiers (le module `companies` est passé de 6 à 18 fichiers de code) ;
  pour un CRUD simple, une bonne partie est de la « tuyauterie » (ports, factories, composition). Le
  gain grandit avec la quantité de règles métier : il se verra surtout avec les candidatures et leur
  machine à états.
