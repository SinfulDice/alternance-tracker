# Rôles et permissions par bits

Ce document explique comment l'API décide **ce qu'un utilisateur a le droit de faire** (SPEC section 16,
R300 à R318). Les chemins partent de `apps/api/src/`.

## L'idée : un nombre, un bit par droit

Tous les droits d'un utilisateur tiennent dans **un seul entier**, la colonne `users.permissions`
(`prisma/schema.prisma:30`). En binaire, chaque chiffre (un **bit**) vaut 0 ou 1 : chaque bit est un
droit.

```
bit :          4        3        2          1        0
droit :       USERS    USERS    (réservé)  DATA     DATA
              _MANAGE  _READ    documents  _WRITE   _READ
déclaré par : identity identity —          noyau    noyau
user  (3)  :   0        0        0          1        1
demo  (1)  :   0        0        0          0        1
admin (27) :   1        1        0          1        1
```

Le rôle `user` vaut donc 3, parce que 3 s'écrit `00011` en binaire : les bits 0 et 1 sont allumés.

**Pourquoi c'est pratique** : une seule colonne, une vérification très rapide, et on ajoute un droit sans
changer la structure de la base (il suffit d'un nouveau bit). **La limite** : le nombre est illisible pour un
humain. C'est pour ça que l'API ne le renvoie jamais tel quel (R310).

**Pourquoi un `INT` et pas un `BIGINT` ?** JavaScript calcule `&`, `|`, `~` et `<<` sur des entiers de 32
bits : `1 << 31` est déjà négatif et `1 << 32` revient à 1. Un `BIGINT` obligerait à utiliser le type `bigint`
partout (`1n << 3n`, impossible à mélanger avec un `number`, impossible à mettre dans du JSON) pour des bits
qu'on n'utiliserait pas. Il reste 26 bits libres (R300 : un bit va de 0 à 30).

## Noyau et contextes : qui déclare quoi

Les permissions sont rangées **comme l'architecture** (document 2) :

| Où                                                             | Quoi                                                                              |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| **noyau** `shared/domain/permissions.ts`                       | le mécanisme, et seulement les droits communes à tous : `DATA_READ`, `DATA_WRITE` |
| **contexte** `modules/identity/domain/identity.permissions.ts` | les droits d'`identity` : `USERS_READ`, `USERS_MANAGE`                            |
| **composition** `app.ts:47`                                    | vérifie au démarrage que deux contextes ne prennent jamais le même bit            |

**Pourquoi ce découpage ?** Avant, le noyau contenait aussi `USERS_READ` (qui ne concerne que les comptes)
et des droits de modules qui n'existent pas encore (`DOCUMENTS_UPLOAD`…). `shared/` « connaissait » donc le
métier des modules, alors qu'il ne doit dépendre d'aucun (R13). Maintenant, chaque contexte possède ses
droits, et le noyau n'a que ce qui sert à tout le monde.

**Le risque du découpage** : deux contextes pourraient choisir le même bit sans le savoir, et donner sans le
vouloir un droit à la place d'un autre. Deux protections :

1. le **registre** de R300 (dans `SPEC.md`) attribue chaque numéro de bit à un contexte, y compris les bits
   réservés (2 pour `documents`, 5 pour `insights`, 6 pour le partage) ;
2. `assertDistinctPermissions` (`permissions.ts:65`) est appelée par `app.ts:47` : un bit ou un nom en double
   et **l'app refuse de démarrer** (R318). La vérification est faite **en premier** dans `buildApp`, avant de
   créer Fastify ou de s'abonner au bus d'événements : rien n'est à moitié construit quand elle échoue. Une erreur de ce genre doit casser tout de suite, pas en production
   trois semaines plus tard.

## Le mécanisme : `shared/domain/permissions.ts`

Une permission est un petit objet (`permissions.ts:23`) : son nom, son numéro de bit et la valeur de ce bit.
Un contexte les déclare avec `definePermissions` (`:41`) en donnant seulement les **numéros** :

```ts
export const CORE_PERMISSIONS = definePermissions({
  DATA_READ: 0, // → { name: 'DATA_READ', bit: 0, value: 1 << 0 = 1 }
  DATA_WRITE: 1, // → { name: 'DATA_WRITE', bit: 1, value: 1 << 1 = 2 }
});
```

(`permissions.ts:55`). `<<` est le **décalage à gauche** : `1 << 3` pousse le 1 de trois cases vers la
gauche, ce qui donne `0b1000`, soit 8. Chaque permission a donc **un seul bit** allumé. (`0b…` est la façon
d'écrire un nombre en binaire en JavaScript.) `definePermissions` refuse un bit hors de 0 à 30 (`:32`).

Nouvelle syntaxe : `<const T extends Record<string, number>>`. C'est un **générique** : `T` est « le type de
l'objet qu'on m'a donné ». Le mot `const` demande à TypeScript de garder les noms exacts : il sait que
`CORE_PERMISSIONS` a une clé `DATA_READ`, et `CORE_PERMISSIONS.DATA_RAED` (faute de frappe) ne compile pas.

Règle importante (R300) : **un bit ne change jamais de numéro.** Si on échangeait `DATA_READ` et
`DATA_WRITE`, tous les nombres déjà enregistrés en base changeraient de sens. Les tests `R300` écrivent les
valeurs en dur pour que ça casse tout de suite.

Les opérations sur les bits (`permissions.ts:81-104`) :

| Opération            | Code                             | Exemple                    |
| -------------------- | -------------------------------- | -------------------------- |
| assembler des droits | `combine(DATA_READ, DATA_WRITE)` | `0b01 \| 0b10 = 0b11` = 3  |
| a-t-il le droit ?    | `(p & DROIT) === DROIT`          | `0b11 & 0b10 = 0b10` → oui |
| donner un droit      | `p \| DROIT`                     | `0b01 \| 0b10 = 0b11`      |
| retirer un droit     | `p & ~DROIT`                     | `0b1011 & ~0b10 = 0b1001`  |

- `&` (ET bit à bit) garde seulement les bits allumés **dans les deux** nombres.
- `|` (OU bit à bit) allume les bits allumés dans **l'un ou l'autre**.
- `~` inverse tous les bits : `~0b010` vaut `…1101`. Avec `&`, ça éteint seulement le bit visé.

`permissionNames(3, known)` (`permissions.ts:110`) donne `["DATA_READ", "DATA_WRITE"]` : c'est ce que voit
le client. Il reçoit la liste des permissions **connues** : un bit que personne ne déclare n'a pas de nom, il
n'est donc pas affiché.

## Les rôles : `modules/identity/domain/role.ts`

`identity` connaît les droits du noyau et les siens (`role.ts:13`) :

```ts
export const KNOWN_PERMISSIONS = assertDistinctPermissions(CORE_PERMISSIONS, IDENTITY_PERMISSIONS);
```

Un rôle n'est qu'un **nom** donné à une combinaison de bits (`role.ts:22`) :

```ts
export const ROLES = {
  suspended: 0,
  demo: combine(DATA_READ), // 1
  user: combine(DATA_READ, DATA_WRITE), // 3
  admin: combine(...KNOWN_PERMISSIONS), // 27 : tous les droits connus
} as const;
```

La base ne stocke **que le nombre**, pas le nom. `roleOf(3)` (`role.ts:37`) retrouve le nom, ou renvoie
`custom` si aucun rôle n'a exactement ce nombre. `...KNOWN_PERMISSIONS` est la **décomposition** (_spread_) :
elle passe chaque élément du tableau comme un argument séparé, `combine(a, b, c, d)`.

Les rôles sont dans `identity`, et non dans `shared/`, parce que c'est ce module qui gère les comptes. Les
autres modules n'ont besoin que des permissions, jamais des noms de rôle.

**Ce qui a changé avec le découpage** (migration `roles_split`, R303) : les bits réservés ont été effacés des
comptes existants. `user` est passé de 7 à 3, `admin` de 127 à 27, et le rôle `coach` a disparu : il
reviendra avec le partage. La requête est `UPDATE users SET permissions = permissions & ~100` : 100 =
4 + 32 + 64, les bits 2, 5 et 6.

## Qui vérifie, et quand

### 1. À chaque requête protégée : `checkAccessToken`

`modules/identity/application/use-cases/check-access-token.ts:18` :

1. le hook a vérifié le JWT (signature, expiration) ;
2. le cas d'usage **relit le compte en base**, pour avoir ses permissions à jour (R305) ;
3. compte disparu → 401 `ACCOUNT_NOT_FOUND` ; compte suspendu (0) → 403 `ACCOUNT_SUSPENDED` (`:30`) ;
4. il renvoie l'**acteur**, `{ userId, permissions }`, que le hook range dans `request.actor`
   (`modules/identity/interface/http/identity.hooks.ts:17`).

**Pourquoi relire en base, et pas mettre les permissions dans le JWT ?** Un JWT ne peut pas être modifié
après sa signature. Si les permissions étaient dedans, un compte suspendu garderait ses droits jusqu'à
l'expiration du jeton (15 min). Avec la base, la suspension s'applique **tout de suite**, au prix d'une
petite requête de plus par appel. Le test `R305` le vérifie : le même jeton est refusé dès que le rôle change.

### 2. Dans chaque cas d'usage : `requirePermission`

Le controller lit l'acteur avec `currentActor(request)` (`shared/interface/http/auth.ts:61`) et le passe
**en premier argument** au cas d'usage. Le cas d'usage commence par exiger son droit :

```ts
export function makeCreateCompany({ companies, ids, clock }: CompaniesDeps) {
  return async function createCompany(actor: Actor, rawBody: unknown): Promise<Company> {
    requirePermission(actor, CORE_PERMISSIONS.DATA_WRITE); // avant tout le reste
    const fields = parseInput(createCompanySchema, rawBody);
```

(`modules/companies/application/use-cases/create-company.ts:22-26`). `requirePermission`
(`permissions.ts:129`) lance une `ForbiddenError` : genre `forbidden`, `errCode` `PERMISSION_DENIED`. Le
gestionnaire central la traduit en **403** (`shared/interface/http/error-handler.ts:17-24`), comme toutes les
erreurs (document 4).

**Pourquoi dans le cas d'usage, pas dans un hook Fastify ?** Pour la même raison que la validation (R38) :
la règle « un compte démo ne peut pas écrire » est une règle **métier**. Elle doit tenir quel que soit
l'appelant : la route HTTP aujourd'hui, une tâche planifiée ou un import demain. Et elle se teste sans
serveur (`companies.use-cases.test.ts`, test `R309`).

**Pourquoi avant la validation ?** Un compte démo qui envoie un corps invalide reçoit 403, pas 400 (R309).
Lui répondre « ce champ est faux » serait l'aider à préparer une requête qu'il n'a de toute façon pas le
droit de faire.

### 403 ou 404 ?

- **403** : « tu es bien connecté, mais ton rôle ne permet pas cette action ».
- **404** : « cette donnée n'existe pas **pour toi** ». La donnée d'un autre utilisateur reste un 404, même
  pour un admin (R152, test `R309 R152`). La permission dit **ce qu'on peut faire**, pas **à qui c'est**.

### Les comptes suspendus

Un compte suspendu (0) est arrêté à trois endroits :

- toute route protégée → 403 (`check-access-token.ts:30`) ;
- le login → 403, mais **seulement après le bon mot de passe** (`login.ts:22`). Sinon, l'API dirait
  « ce compte existe et il est suspendu » à quelqu'un qui ne connaît pas le mot de passe (R124, R307) ;
- le refresh → 403, et la session est supprimée (`refresh-session.ts`).

## Les routes d'administration

Dans le module `identity` (c'est lui qui gère les comptes), sous `/api/v1/admin` :

- `GET /admin/users` (`application/use-cases/list-users.ts`) : liste paginée, triée par email, avec
  `?role=`. Il demande `USERS_READ` (`list-users.ts:13`). Filtrer par rôle revient à filtrer par **nombre** :
  `?role=demo` cherche `permissions = 1`.
- `PATCH /admin/users/:id` avec `{ "role": "demo" }` (`application/use-cases/change-user-role.ts`) :
  - demande `USERS_MANAGE` (`:20`) ;
  - refuse de changer **son propre** rôle, en 409 (`:24`, R313), sinon un admin pourrait se retirer ses
    droits et ne plus avoir aucun admin ;
  - le domaine fabrique le nouvel utilisateur, `changeRole` (`:28`, `domain/user.ts`) ;
  - passer à `suspended` supprime **toutes** ses sessions (`:32`, R314) : il est déconnecté partout.

## Ce que voit le client

Le presenter (`modules/identity/interface/http/identity.presenter.ts:19-20`) transforme le nombre en texte :

```json
{ "id": "…", "email": "ana@example.com", "name": "Ana",
  "role": "user", "permissions": ["DATA_READ", "DATA_WRITE"], … }
```

Le futur front pourra cacher le bouton « Ajouter » quand `permissions` ne contient pas `DATA_WRITE`. Mais
c'est l'API qui décide : cacher un bouton ne protège rien.

## Le seed et le premier admin

- Le compte de démo `demo@example.com` est en **lecture seule** (R316). Une démonstration ne peut plus
  casser ses données.
- **Aucune route publique ne crée d'admin** (R304) : l'inscription donne toujours le rôle `user`, et un
  champ `role` dans le corps est refusé.
- Le premier admin vient du seed (R317) : avec `ADMIN_EMAIL` et `ADMIN_PASSWORD` dans `apps/api/.env`,
  `pnpm db:seed` crée ce compte en `admin` (ou passe en `admin` un compte qui existe déjà).

## Les tests

| Fichier                                                               | Ce qu'il vérifie                                                               |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `shared/domain/permissions.test.ts`                                   | le noyau : les bits, `&`, `\|`, `~`, les collisions (R300-R308, R318)          |
| `modules/identity/domain/role.test.ts`                                | les droits d'`identity`, les rôles, `roleOf`, `changeRole` (R300-R312)         |
| `modules/identity/application/use-cases/roles.use-cases.test.ts`      | les cas d'usage sans base (R305-R315)                                          |
| `modules/companies/application/use-cases/companies.use-cases.test.ts` | un compte démo lit mais n'écrit pas (R309)                                     |
| `modules/identity/roles.test.ts`                                      | tout, en HTTP, avec la vraie base, et l'app qui refuse de démarrer (R303-R318) |

Dans les tests d'intégration, `setPermissions(userId, n)` (`test/helpers.ts`) change les bits directement en
base : c'est le seul moyen de fabriquer un admin, puisque l'API n'en crée jamais par une route publique. Pour
R318, `buildApp({ extraPermissions })` ajoute un faux contexte qui prend un bit déjà utilisé : `buildApp`
doit lancer une erreur.

## Ajouter une permission dans un nouveau module

1. Réserver son bit dans le registre de R300 (`SPEC.md`), s'il ne l'est pas déjà.
2. La déclarer dans le domaine du module : `modules/documents/domain/documents.permissions.ts` avec
   `definePermissions({ DOCUMENTS_UPLOAD: 2 })`.
3. L'exporter par `documents.module.ts` (`export const permissions = …`, comme
   `identity.module.ts`) et l'ajouter à l'appel de `app.ts:47`.
4. La faire connaître à `identity` (pour l'afficher et l'inclure dans `admin`), branchée dans `app.ts`.
5. Une migration qui la donne aux rôles concernés (`UPDATE users SET permissions = permissions | 4 WHERE …`).

## Ce qui viendra plus tard

- `DOCUMENTS_UPLOAD` (bit 2) : déclaré par le module `documents` (SPEC section 15, en attente).
- `STATS_GLOBAL` (bit 5) : des statistiques de toute l'app pour l'admin, dans `insights`.
- `SHARED_READ` (bit 6) et le rôle `coach` : un utilisateur partage ses candidatures avec un conseiller. Il
  faudra des droits **par objet** (« peut lire les données de Ana »), que les bits seuls ne savent pas exprimer.
