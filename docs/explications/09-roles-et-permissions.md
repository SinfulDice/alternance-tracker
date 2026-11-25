# Rôles et permissions par bits

Ce document explique comment l'API décide **ce qu'un utilisateur a le droit de faire** (SPEC section 16,
R300 à R317). Les chemins partent de `apps/api/src/`.

## L'idée : un nombre, un bit par droit

Tous les droits d'un utilisateur tiennent dans **un seul entier**, la colonne `users.permissions`
(`prisma/schema.prisma:30`). En binaire, chaque chiffre (un **bit**) vaut 0 ou 1 : chaque bit est un
droit.

```
bit :         6       5       4       3       2       1       0
droit :      SHARED  STATS   USERS   USERS   DOCS    DATA    DATA
             _READ   _GLOBAL _MANAGE _READ   _UPLOAD _WRITE  _READ
user  (7)  :  0       0       0       0       1       1       1     = 4 + 2 + 1
demo  (1)  :  0       0       0       0       0       0       1
admin (127):  1       1       1       1       1       1       1
```

Le rôle `user` vaut donc 7, parce que 7 s'écrit `0000111` en binaire : les bits 0, 1 et 2 sont allumés.

**Pourquoi c'est pratique** : une seule colonne, une vérification très rapide, et on ajoute un droit sans
toucher à la base (il suffit d'un nouveau bit). **La limite** : le nombre est illisible pour un humain. C'est
pour ça que l'API ne le renvoie jamais tel quel (R310).

## Les permissions : `shared/domain/permissions.ts`

`permissions.ts:23` définit chaque permission avec `1 << n` :

```ts
DATA_READ: 1 << 0,  // 0b0000001 = 1
DATA_WRITE: 1 << 1, // 0b0000010 = 2
```

`<<` est le **décalage à gauche** : `1 << 3` pousse le 1 de trois cases vers la gauche, ce qui donne
`0b1000`, soit 8. Chaque permission a donc **un seul bit** allumé. (`0b…` est la façon d'écrire un nombre
en binaire en JavaScript.)

Règle importante (R300) : **un bit ne change jamais de numéro.** Si on échangeait `DATA_READ` et
`DATA_WRITE`, tous les nombres déjà enregistrés en base changeraient de sens. Le test `R300` écrit les
valeurs en dur pour que ça casse tout de suite.

Les trois opérations sur les bits (`permissions.ts:49-61`) :

| Opération         | Code                    | Exemple                       |
| ----------------- | ----------------------- | ----------------------------- |
| a-t-il le droit ? | `(p & DROIT) === DROIT` | `0b111 & 0b010 = 0b010` → oui |
| donner un droit   | `p \| DROIT`            | `0b001 \| 0b010 = 0b011`      |
| retirer un droit  | `p & ~DROIT`            | `0b111 & ~0b010 = 0b101`      |

- `&` (ET bit à bit) garde seulement les bits allumés **dans les deux** nombres.
- `|` (OU bit à bit) allume les bits allumés dans **l'un ou l'autre**.
- `~` inverse tous les bits : `~0b010` vaut `…1101`. Avec `&`, ça éteint seulement le bit visé.

`permissionNames(7)` (`permissions.ts:64`) donne `["DATA_READ", "DATA_WRITE", "DOCUMENTS_UPLOAD"]` :
c'est ce que voit le client.

Ce fichier est dans `shared/domain/` parce que **tous les modules** vérifient des permissions. Il ne dépend
de rien, sauf des erreurs du domaine.

## Les rôles : `modules/identity/domain/role.ts`

Un rôle n'est qu'un **nom** donné à une combinaison de bits (`role.ts:11`) :

```ts
export const ROLES = {
  suspended: 0,
  demo: DATA_READ, // 1
  user: DATA_READ | DATA_WRITE | DOCUMENTS_UPLOAD, // 7
  coach: SHARED_READ, // 64, pas encore attribuable
  admin: ALL_PERMISSIONS, // 127
} as const;
```

La base ne stocke **que le nombre**, pas le nom. `roleOf(7)` (`role.ts:32`) retrouve le nom, ou renvoie
`custom` si aucun rôle n'a exactement ce nombre. `coach` a son bit réservé, mais il ne peut pas encore être
attribué (`assignableRoleSchema`, `role.ts:25`) : la fonction de partage qu'il demande n'existe pas.

Les rôles sont dans `identity`, et non dans `shared/`, parce que c'est ce module qui gère les comptes. Les
autres modules n'ont besoin que des permissions, jamais des noms de rôle.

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
    requirePermission(actor, PERMISSIONS.DATA_WRITE); // avant tout le reste
    const fields = parseInput(createCompanySchema, rawBody);
```

(`modules/companies/application/use-cases/create-company.ts:22-26`). `requirePermission`
(`permissions.ts:82`) lance une `ForbiddenError` : genre `forbidden`, `errCode` `PERMISSION_DENIED`. Le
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
  `?role=`. Il demande `USERS_READ` (`list-users.ts:16`). Filtrer par rôle revient à filtrer par **nombre** :
  `?role=demo` cherche `permissions = 1`.
- `PATCH /admin/users/:id` avec `{ "role": "demo" }` (`application/use-cases/change-user-role.ts`) :
  - demande `USERS_MANAGE` (`:23`) ;
  - refuse de changer **son propre** rôle, en 409 (`:27`, R313), sinon un admin pourrait se retirer ses
    droits et ne plus avoir aucun admin ;
  - le domaine fabrique le nouvel utilisateur, `changeRole` (`:31`, `domain/user.ts`) ;
  - passer à `suspended` supprime **toutes** ses sessions (`:35`, R314) : il est déconnecté partout.

## Ce que voit le client

Le presenter (`modules/identity/interface/http/identity.presenter.ts:19-20`) transforme le nombre en texte :

```json
{ "id": "…", "email": "ana@example.com", "name": "Ana",
  "role": "user", "permissions": ["DATA_READ", "DATA_WRITE", "DOCUMENTS_UPLOAD"], … }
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

| Fichier                                                               | Ce qu'il vérifie                                          |
| --------------------------------------------------------------------- | --------------------------------------------------------- |
| `shared/domain/permissions.test.ts`                                   | les bits, `&`, `\|`, `~`, `requirePermission` (R300-R308) |
| `modules/identity/domain/role.test.ts`                                | les rôles, `roleOf`, `changeRole` (R301-R312)             |
| `modules/identity/application/use-cases/roles.use-cases.test.ts`      | les cas d'usage sans base (R305-R315)                     |
| `modules/companies/application/use-cases/companies.use-cases.test.ts` | un compte démo lit mais n'écrit pas (R309)                |
| `modules/identity/roles.test.ts`                                      | tout, en HTTP, avec la vraie base (R303-R314)             |

Dans les tests d'intégration, `setPermissions(userId, n)` (`test/helpers.ts`) change les bits directement en
base : c'est le seul moyen de fabriquer un admin, puisque l'API n'en crée jamais par une route publique.

## Ce qui viendra plus tard

- `DOCUMENTS_UPLOAD` : vérifié par le module `documents` (SPEC section 15, en attente).
- `STATS_GLOBAL` : des statistiques de toute l'app pour l'admin.
- `SHARED_READ` et le rôle `coach` : un utilisateur partage ses candidatures avec un conseiller. Il faudra
  des droits **par objet** (« peut lire les données de Ana »), que les bits seuls ne savent pas exprimer.
