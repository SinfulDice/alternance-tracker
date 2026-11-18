# 2. Architecture n-tiers orientée métier

C'est la contrainte du cours. Deux idées sont combinées :

1. **Orientée métier** : le code est rangé **par sujet** (`modules/companies/`, `modules/offers/`…) plutôt
   que par type de fichier (tous les controllers ensemble, etc.). Pour travailler sur les entreprises,
   tout est dans un seul dossier.
2. **N-tiers** (_n couches_) : dans chaque module, le travail est découpé en couches. Chaque couche a
   **un seul rôle** et ne parle qu'à la couche juste en dessous.

```
routes      → quelle URL, quelle validation, quelle fonction
controller  → HTTP seulement : lit la requête, choisit le statut (201, 204…)
  presenter → transforme le résultat en JSON
service     → les règles métier (« introuvable », « nom déjà pris »)
repository  → le seul endroit qui parle à la base
```

**Pourquoi tant de fichiers ?** Parce que chaque changement ne touche alors qu'un seul endroit :

- changer de base de données → seulement les repositories ;
- ajouter une entrée autre que HTTP (une tâche planifiée, l'extension Chrome prévue) → elle appelle
  le **service**, et réutilise toutes les règles métier sans les copier ;
- ajouter un champ secret en base → il reste invisible tant que le presenter ne l'ajoute pas.

## Le module `companies`, fichier par fichier

C'est le **module de référence** : les prochains modules seront des copies adaptées.

### `companies.schemas.ts` : la forme des données

Les schémas **Zod** décrivent ce que l'API accepte et renvoie.

- `companies.schemas.ts:16` : `createCompanySchema`. Par exemple `name: z.string().trim().min(1).max(200)`
  veut dire « un texte, sans espaces autour, de 1 à 200 caractères » (règle R61).
- `strictObject` (`:16`) refuse les champs inconnus (R67) : si on envoie `{ "name": "A", "nmae": "B" }`,
  la faute de frappe est signalée au lieu d'être ignorée.
- `:29` : le schéma de modification réutilise celui de création, avec tous les champs facultatifs
  (`.partial()`), mais exige au moins un champ (`.refine`, R74).
- `:57-61` : les **types TypeScript** sont _déduits_ des schémas avec `z.infer`. Exemple :

  ```ts
  const schema = z.object({ name: z.string() });
  type Input = z.infer<typeof schema>; // = { name: string }
  ```

  Comme le type est calculé à partir du schéma, les deux ne peuvent jamais se contredire (R4).

### `companies.routes.ts` : la table des matières

Chaque route dit : _cette URL → validée par ce schéma → traitée par cette fonction_.

```ts
app.post('/', { preValidation: validate({ body: createCompanySchema }) }, controller.create);
```

- `preValidation` est un **hook** Fastify : une fonction qui s'exécute _avant_ le controller.
- `validate(...)` (expliqué dans le document 4) vérifie le corps de la requête et le remplace par sa
  version nettoyée.
- Les `<{ Body: CreateCompanyInput }>` (`companies.routes.ts:33`) indiquent à TypeScript ce que contiendra
  la requête une fois validée.

### `companies.controller.ts` : HTTP et rien d'autre

```ts
export async function create(request, reply) {
  const company = await companiesService.createCompany(currentUserId(request), request.body);
  return reply.status(201).send(toCompanyResponse(company));
}
```

(`companies.controller.ts:37-43`). Trois étapes : lire la requête, appeler le service, répondre.
`currentUserId(request)` (`shared/http/auth.ts:51`) donne l'id de l'utilisateur connecté, lu dans son
jeton JWT : le controller le passe au service, qui le passe au repository (voir le document 6).
Il n'y a **aucun `if` métier** (R14). Si le nom est déjà pris, c'est le service qui lance l'erreur,
et le controller ne s'en occupe pas.

Quand une fonction **renvoie** une valeur (`:23-28`), Fastify l'envoie avec le statut 200 par défaut.
`reply.status(...)` sert seulement quand on veut un autre statut (201 « créé », 204 « vide »).

### `companies.service.ts` : les règles métier

Le service reçoit des données simples, applique les règles, et renvoie des données simples. Il ne connaît
**ni `request` ni `reply`** : on pourrait l'appeler depuis un script ou une tâche planifiée.

- `companies.service.ts:33-40` : `getCompany` lance une `NotFoundError` si l'entreprise n'existe pas,
  **ou si elle appartient à un autre utilisateur** : même réponse, pour ne rien révéler (R152).
- `:47-57` : `updateCompany` vérifie d'abord que l'entreprise existe (en réutilisant `getCompany`), puis
  que le nouveau nom est libre.
- `:72-77` : `assertNameIsFree` applique la règle R66 (pas deux fois le même nom **chez un même
  utilisateur**, R153). Le paramètre `exceptId`
  permet à une entreprise de garder son propre nom quand on la modifie.

### `companies.repository.ts` : le seul qui parle à la base

- `companies.repository.ts:51-53` : `findById` → `prisma.company.findFirst({ where: { id, userId } })`.
  Le filtre `userId` fait qu'un utilisateur ne peut même pas _trouver_ l'entreprise d'un autre.
- `:20-48` : `findMany` construit le filtre (dont `userId`, `:29`), puis lance **deux requêtes dans une transaction**
  (`$transaction`, `:37`) : la page demandée et le nombre total. La transaction garantit que les deux
  résultats décrivent la base au même moment.
- Pas de règle métier ici : seulement « lis ceci », « écris cela ».

Seuls les fichiers `*.repository.ts` ont le droit d'importer Prisma (R12). C'est **ESLint qui le vérifie**
(document 5) : si tu l'importes dans un service, `pnpm lint` échoue.

### `companies.presenter.ts` : ce qui sort de l'API

```ts
return { id: company.id, name: company.name /* … chaque champ … */ };
```

(`companies.presenter.ts:13-26`). Chaque champ est recopié **à la main, exprès**. Écrire `return company`
enverrait aussi toute colonne ajoutée plus tard. Avec l'auth, la table aura un `userId`, et celle des
utilisateurs un `passwordHash` qui ne doit **jamais** sortir de l'API (R82).

Le presenter transforme aussi les dates en texte ISO (`:23`) : `2026-11-16T14:26:46.644Z`.

## Comment les fichiers s'importent

```ts
import * as companiesService from './companies.service.js';
companiesService.createCompany(...);
```

- `import * as X` importe toutes les fonctions du fichier sous un seul nom. On lit alors clairement
  `companiesService.createCompany` : on sait de quelle couche vient la fonction.
- L'extension est `.js` alors que le fichier est un `.ts`. C'est obligatoire avec les modules ES de
  Node : le code est compilé en `.js`, et l'import doit désigner le fichier qui existera à l'exécution.
- Pas de classes ni d'injection de dépendances : de simples fonctions exportées. C'est plus court et
  suffisant pour ce projet.

## Les règles entre modules

- Un module n'importe **jamais le repository d'un autre** (R13). Quand `offers` aura besoin de vérifier
  qu'une entreprise existe, il appellera `companiesService.getCompany(id)`. Ainsi, la règle « introuvable
  → 404 » reste écrite à un seul endroit.
- `shared/` contient ce qui n'appartient à aucun sujet métier : la config, la connexion à la base, les
  erreurs, la pagination.
