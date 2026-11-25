# Rôles et permissions par bits

Ce document explique comment l'API décide **ce qu'un utilisateur a le droit de faire** (SPEC section 16,
R300 à R317). Il suit le support de cours « Système de rôles avec des bits ». Les chemins partent de
`apps/api/src/`.

## L'idée : un nombre, un bit par droit

Tous les droits d'un utilisateur tiennent dans **un seul entier**, le _mask_, rangé dans la colonne
`users.permissions` (`prisma/schema.prisma:30`). En binaire, chaque chiffre (un **bit**) vaut 0 ou 1 :
chaque bit est un droit. Chaque bit a un **poids**, une puissance de 2 : bit 0 = 1, bit 1 = 2, bit 2 = 4…

```
bit :         4        3        2         1         0
droit :      USER     USER     PROFILE   COMPANY   COMPANY
             _MANAGE  _READ    _WRITE    _WRITE    _READ
user  (7)  :  0        0        1         1         1       = 4 + 2 + 1
demo  (1)  :  0        0        0         0         1
admin (31) :  1        1        1         1         1
```

**Pourquoi c'est pratique** (le cours le compare à des tables `users_roles` et `role_permissions`) : pas
de jointure, un seul entier à lire, une seule opération pour vérifier, et on combine les droits à la volée.
**La limite** : le nombre est illisible pour un humain. C'est pour ça que l'API ne le renvoie jamais tel quel
(R310).

## Le catalogue : un seul fichier, `shared/domain/permissions.ts`

Le cours demande de **garder un fichier source unique** (une constante) : toutes les permissions sont
déclarées dans `permissions.ts:24`. Avec un seul fichier, deux permissions ne peuvent pas prendre le même
bit sans qu'on le voie, et le test `R300` vérifie que chaque bit n'est utilisé qu'une fois.

```ts
export const PERMISSIONS = {
  COMPANY_READ: 1n << 0n, // 0b00001 = 1
  COMPANY_WRITE: 1n << 1n, // 0b00010 = 2
  PROFILE_WRITE: 1n << 2n, // 0b00100 = 4
  USER_READ: 1n << 3n, // 0b01000 = 8
  USER_MANAGE: 1n << 4n, // 0b10000 = 16
} as const;
```

Les règles du cours, appliquées ici :

- **Nommer par domaine** : `<DOMAINE>_<ACTION>`, comme `USER_READ` ou `ARTICLE_PUBLISH` dans le cours.
- **Documenter** chaque permission : son bit, sa description et son **propriétaire** (le module qui la
  vérifie). C'est le commentaire au-dessus de chaque ligne, et le tableau R300 dans `SPEC.md`.
- **Ne jamais changer le numéro d'un bit, ni réutiliser un bit supprimé** : les nombres déjà enregistrés en
  base changeraient de sens. Le test `R300` écrit les valeurs en dur pour que ça casse tout de suite.
- Une nouvelle permission (`OFFER_READ`, `DOCUMENT_UPLOAD`…) prend le bit libre suivant, quand son module
  existe.

`<<` est le **décalage à gauche** : `1n << 3n` pousse le 1 de trois cases vers la gauche, ce qui donne
`0b1000n`, soit 8. Chaque permission a donc **un seul bit** allumé. (`0b…` est la façon d'écrire un nombre
en binaire en JavaScript.)

## Pourquoi `BIGINT` et le suffixe `n`

Le cours stocke le mask dans un **`BIGINT`** (64 bits) en base. En TypeScript, Prisma le lit comme un
**`bigint`**, un type différent de `number`. On l'écrit avec un `n` à la fin : `7n`, `1n << 3n`.

**Pourquoi pas un `number` ?** JavaScript fait les opérations sur les bits d'un `number` sur **32 bits
seulement** :

```ts
1 << 31; // -2147483648 : le bit du signe, déjà faux
1 << 40; // 256 : le bit 40 est perdu
1n << 40n; // 1099511627776n : juste, un bigint n'a pas cette limite
```

Avec un `bigint`, on a les 63 bits utiles d'un `BIGINT` (de 0 à 62). Le test `R303` le montre.

**Les pièges du `bigint`** :

- on ne peut pas mélanger `bigint` et `number` : `7n & 1` est une erreur de TypeScript. Il faut écrire
  `7n & 1n` ;
- `JSON.stringify` refuse un `bigint`. Ce n'est pas un problème ici : l'API n'envoie jamais le mask, seulement
  le nom du rôle et la liste des noms (R310) ;
- `0n` et `0` ne sont pas égaux avec `===`. D'où `!== 0n` dans `hasAnyPermission`.

La migration `permissions_bigint` a changé le type de la colonne et converti les comptes existants vers les
nouveaux noms (`user` 3 → 7, `admin` 27 → 31).

## Les opérations (`permissions.ts:50-80`)

| Opération                     | Code                       | Exemple                          |
| ----------------------------- | -------------------------- | -------------------------------- |
| a-t-il le droit ?             | `(mask & P) === P`         | `0b111n & 0b010n = 0b010n` → oui |
| a-t-il au moins un des deux ? | `(mask & (A \| B)) !== 0n` | `0b001n & 0b11000n = 0n` → non   |
| donner un droit               | `mask \| P`                | `0b001n \| 0b010n = 0b011n`      |
| retirer un droit              | `mask & ~P`                | `0b111n & ~0b010n = 0b101n`      |

- `&` (ET bit à bit) garde seulement les bits allumés **dans les deux** nombres.
- `|` (OU bit à bit) allume les bits allumés dans **l'un ou l'autre**.
- `~` inverse tous les bits. Avec `&`, ça éteint seulement le bit visé.

`hasAnyPermission(mask, A, B)` (`permissions.ts:58`) est le « tester plusieurs (au moins une) » du cours.
`...permissions` est un **paramètre rest** : la fonction accepte autant de permissions qu'on veut, rangées
dans un tableau.

`permissionNames(7n)` (`permissions.ts:74`) donne `["COMPANY_READ", "COMPANY_WRITE", "PROFILE_WRITE"]` :
c'est ce que voit le client.

## Les rôles : `modules/identity/domain/role.ts`

Un rôle n'est qu'un **nom** donné à une combinaison de bits (`role.ts:11`) :

```ts
export const ROLES = {
  suspended: 0n,
  demo: COMPANY_READ, // 1
  user: COMPANY_READ | COMPANY_WRITE | PROFILE_WRITE, // 7
  admin: ALL_PERMISSIONS, // 31 : tout le catalogue
} as const;
```

La base ne stocke **que le nombre**, pas le nom. `roleOf(7n)` (`role.ts:26`) retrouve le nom, ou renvoie
`custom` si aucun rôle n'a exactement ce nombre. Les rôles sont dans `identity` parce que c'est ce module qui
gère les comptes : les autres modules n'ont besoin que des permissions.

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
    requirePermission(actor, PERMISSIONS.COMPANY_WRITE); // avant tout le reste
    const fields = parseInput(createCompanySchema, rawBody);
```

(`modules/companies/application/use-cases/create-company.ts:22-26`). `requirePermission`
(`permissions.ts:92`) lance une `ForbiddenError` : genre `forbidden`, code `PERMISSION_DENIED`, avec `details: { permission }` (R27). Le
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
  `?role=`. Il demande `USER_READ` (`list-users.ts:16`). Filtrer par rôle revient à filtrer par **nombre** :
  `?role=demo` cherche `permissions = 1`.
- `PATCH /admin/users/:id` avec `{ "role": "demo" }` (`application/use-cases/change-user-role.ts`) :
  - demande `USER_MANAGE` (`:23`) ;
  - refuse de changer **son propre** rôle, en 409 (`:27`, R313), sinon un admin pourrait se retirer ses
    droits et ne plus avoir aucun admin ;
  - le domaine fabrique le nouvel utilisateur, `changeRole` (`:31`, `domain/user.ts`) ;
  - passer à `suspended` supprime **toutes** ses sessions (`:35`, R314) : il est déconnecté partout.

## Ce que voit le client

Le presenter (`modules/identity/interface/http/identity.presenter.ts:19-20`) transforme le nombre en texte :

```json
{ "id": "…", "email": "ana@example.com", "name": "Ana",
  "role": "user", "permissions": ["COMPANY_READ", "COMPANY_WRITE", "PROFILE_WRITE"], … }
```

Le futur front pourra cacher le bouton « Ajouter » quand `permissions` ne contient pas `COMPANY_WRITE`. Mais
c'est l'API qui décide : cacher un bouton ne protège rien.

## Le seed et le premier admin

- Le compte de démo `demo@example.com` est en **lecture seule** (R316). Une démonstration ne peut plus
  casser ses données.
- **Aucune route publique ne crée d'admin** (R304) : l'inscription donne toujours le rôle `user`, et un
  champ `role` dans le corps est refusé.
- Le premier admin vient du seed (R317) : avec `ADMIN_EMAIL` et `ADMIN_PASSWORD` dans `apps/api/.env`,
  `pnpm db:seed` crée ce compte en `admin` (ou passe en `admin` un compte qui existe déjà).

## Les tests

| Fichier                                                               | Ce qu'il vérifie                                                     |
| --------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `shared/domain/permissions.test.ts`                                   | le catalogue, `&`, `\|`, `~`, « au moins une », `bigint` (R300-R308) |
| `modules/identity/domain/role.test.ts`                                | les rôles, `roleOf`, `changeRole` (R301-R312)                        |
| `modules/identity/application/use-cases/roles.use-cases.test.ts`      | les cas d'usage sans base (R305-R315)                                |
| `modules/companies/application/use-cases/companies.use-cases.test.ts` | un compte démo lit mais n'écrit pas (R309)                           |
| `modules/identity/roles.test.ts`                                      | tout, en HTTP, avec la vraie base (R303-R314)                        |

Dans les tests d'intégration, `setPermissions(userId, 7n)` (`test/helpers.ts`) change les bits directement en
base : c'est le seul moyen de fabriquer un admin, puisque l'API n'en crée jamais par une route publique.

## Ajouter une permission (quand un nouveau module arrive)

1. L'ajouter au tableau R300 de `SPEC.md`, avec le bit libre suivant, sa description et son propriétaire.
2. L'ajouter à `PERMISSIONS` dans `shared/domain/permissions.ts` (le seul fichier), avec le même bit.
3. Une migration qui la donne aux rôles concernés : `UPDATE users SET permissions = permissions | 32 WHERE …`.
   Le rôle `admin` (`ALL_PERMISSIONS`) l'a tout de suite dans le code, mais les comptes déjà en base
   gardent leur ancien nombre : c'est la migration qui les met à jour.
4. Le cas d'usage du module appelle `requirePermission(actor, PERMISSIONS.NOUVELLE)`.

## Ce qui viendra plus tard

- Les permissions des modules du cœur métier (`OFFER_*`, `APPLICATION_*`, `DOCUMENT_UPLOAD`…), avec la
  section 15 du SPEC.
- Le rôle `coach` : un utilisateur partage ses candidatures avec un conseiller. Il faudra des droits **par
  objet** (« peut lire les données de Ana »), que les bits seuls ne savent pas exprimer.
