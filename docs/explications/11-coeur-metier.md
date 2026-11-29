# 11. Le cœur métier : contacts, offres, candidatures et machine à états

Les modules `companies` (contacts), `offers` et `applications`. Les règles exactes sont dans `SPEC.md`,
section 15 (lot v1 : R200–R247, R296, R298) et R205 pour les permissions. Chemins relatifs à
`apps/api/src/`.

## Vue d'ensemble

```
Company ──< Contact
   │  └──< Offer
   └──────< Application >── Offer?   (0 ou 1 offre : sinon candidature spontanée)
                 │      >── Contact? (l'interlocuteur)
                 └──< StatusChange    (l'historique des statuts)
```

Chaque table a un `userId` (R201) : un utilisateur ne voit que ses données, et l'objet d'un autre donne
404, jamais 403.

## 1. Un module qui a besoin d'un autre : les ports (R202)

`offers` doit vérifier que l'entreprise envoyée existe. Il **n'importe pas** `companies` (R13, vérifié
par ESLint). À la place :

1. `offers` déclare **ce dont il a besoin**, sous forme de type : le port `CompanyLookup`
   (`modules/offers/application/company-lookup.ts`) ;
2. `companies` expose de petites fonctions dans son module (`lookups`,
   `modules/companies/companies.module.ts:35`) ;
3. `app.ts:57` les branche ensemble : `offersModule({ companies: companies.lookups })`.

TypeScript vérifie que les formes correspondent (typage structurel), sans aucun import entre les deux
modules. `applications` fait pareil avec trois ports (`application/lookups.ts`), branchés en
`app.ts:58-62`.

Pourquoi ce détour ? Si demain les entreprises vivent dans un autre service, seul le branchement change.
Et dans les tests unitaires, on donne un faux port en une ligne (`applications.use-cases.test.ts`).

## 2. Les suppressions refusées : la base décide (R212, R213, R223)

On ne peut pas supprimer une entreprise qui a des offres. Plutôt que de compter les offres avant de
supprimer (deux requêtes, et une course possible entre elles), c'est **la clé étrangère** qui refuse :
dans `prisma/schema.prisma:168`, `onDelete: NoAction`.

- PostgreSQL refuse le `DELETE` → Prisma lance l'erreur `P2003` ;
- l'adaptateur la reconnaît (`isForeignKeyViolation`, `shared/infrastructure/db/errors.ts`) et renvoie
  une **valeur**, `COMPANY_IN_USE` (`companies/infrastructure/prisma-company.repository.ts:101`) ;
- le cas d'usage transforme cette valeur en erreur métier 409 (`delete-company.ts:27`).

C'est la même recette que pour les noms en double (R39) : l'erreur de la base ne sort jamais telle
quelle. `NoAction` plutôt que `Restrict` : PostgreSQL le vérifie à la **fin** de l'ordre SQL, donc
supprimer un _utilisateur_ (qui supprime tout en cascade d'un coup) marche encore.

À l'inverse, `onDelete: Cascade` (ligne 119) : les contacts partent avec leur entreprise, l'historique
avec sa candidature (ligne 245).

## 3. La machine à états (R240–R246)

Tout est dans **un seul fichier pur** : `modules/applications/domain/application.ts`. Pas de base, pas de
HTTP, pas de `new Date()` : on peut tout tester en quelques millisecondes (`domain/application.test.ts`
vérifie les 81 couples de statuts).

### Le tableau des passages (ligne 32)

```ts
export const TRANSITIONS = {
  draft: ['sent'],
  sent: ['viewed', 'interview', 'rejected', 'no_response'],
  ...
} as const satisfies Record<ApplicationStatus, readonly ApplicationStatus[]>;
```

`satisfies Record<ApplicationStatus, …>` : si on ajoute un statut et qu'on oublie sa ligne, **ça ne
compile pas**. `canMove(from, to)` (ligne 48) regarde juste si `to` est dans la liste de `from`.

### Changer de statut (ligne 194)

`changeStatus(application, to, move)` :

1. refuse si le passage n'est pas dans le tableau → `INVALID_STATUS_TRANSITION` (409) ;
2. sinon appelle `applyMove` (ligne 243), qui renvoie **deux** choses : la **nouvelle** candidature
   (l'ancienne n'est pas modifiée, R180) et la **ligne d'historique** qui explique le changement.

`sentAt` (ligne 249) : rempli au premier passage à `sent`, jamais changé ensuite ; remis à `null` si une
annulation revient à `draft` (R243).

### Annuler (lignes 215 et 232)

Le plus subtil. On veut annuler « le dernier changement **pas encore annulé** », plusieurs fois de suite.
`changeToUndo(history)` lit l'historique **du plus récent au plus ancien**, avec un compteur :

- une ligne `undo` → `pending += 1` (elle annule un changement plus ancien) ;
- un changement normal → si `pending > 0`, il est déjà annulé : `pending -= 1` et on continue ; sinon,
  c'est lui qu'on annule ;
- la ligne de création (`fromStatus: null`) → on s'arrête : rien à annuler.

Exemple : `draft → sent → viewed`, annulation (→ `sent`), puis on annule encore :

```
viewed → sent (undo)   pending = 1
sent → viewed          déjà annulé, pending = 0
draft → sent           ← celui-là : on revient à draft
```

L'annulation n'utilise pas le tableau : elle peut quitter un statut final (`rejected` par erreur).

## 4. Les cas d'usage : charger, appeler le domaine, enregistrer, annoncer

`application/use-cases/change-status.ts` :

```
requirePermission → parseInput → findOwnApplication (404) → changeStatus (le domaine décide)
→ applications.saveMove (ligne 40) → publishMove (ligne 41)
```

Le cas d'usage ne contient **aucune règle** de statut : il orchestre. `saveMove` écrit la candidature
**et** sa ligne d'historique dans **une transaction** (`infrastructure/prisma-application.repository.ts:66`) :
les deux sont enregistrées, ou aucune. L'événement `application.status_changed` part **après** (R171), et
le module `realtime` le transmet au navigateur (R298).

L'historique est trié par `seq` (ligne 75), un numéro auto-incrémenté : deux changements dans la même
milliseconde gardent leur ordre, ce qu'une date seule ne garantit pas.

## 5. Une candidature par offre, même en même temps (R232)

Index unique sur `offer_id`. Deux requêtes simultanées passent toutes les deux les vérifications du cas
d'usage, mais la base n'accepte que la première ; la seconde lève `P2002`, l'adaptateur répond
`OFFER_ALREADY_APPLIED` (ligne 51), le cas d'usage lance le 409. Le test envoie 5 requêtes en parallèle
et attend `[201, 409, 409, 409, 409]`. PostgreSQL accepte plusieurs `NULL` dans une colonne unique :
les candidatures spontanées n'ont donc pas de limite.

## 6. Les permissions (R205)

Quatre bits de plus dans le catalogue (`shared/domain/permissions.ts`) : `OFFER_READ` (5), `OFFER_WRITE`
(6), `APPLICATION_READ` (7), `APPLICATION_WRITE` (8). Les rôles changent de valeur (`user` 7 → 487,
`demo` 1 → 161, `admin` 31 → 511). La migration `core_permissions` convertit les comptes existants
avec des opérations sur les bits :

```sql
"permissions" | (CASE WHEN "permissions" & 1 <> 0 THEN 160 ELSE 0 END)  -- lit les entreprises → lit offres + candidatures
              | (CASE WHEN "permissions" & 2 <> 0 THEN 320 ELSE 0 END)  -- écrit les entreprises → écrit offres + candidatures
```

Les contacts gardent `COMPANY_READ` / `COMPANY_WRITE` : ils font partie des entreprises.

## Questions possibles à l'oral

- _Pourquoi le statut ne se change pas par `PATCH` ?_ Pour que chaque changement passe par la machine à
  états et laisse une ligne d'historique. Un `PATCH` avec `status` répond 400 `unknown_field`.
- _Pourquoi vérifier l'entreprise de l'offre dans le cas d'usage et pas dans le domaine ?_ Il faut lire
  la base (par un port) : le domaine reste pur. Le domaine reçoit des données déjà vérifiées.
- _Pourquoi `COMPANY_NOT_FOUND` est créé aussi dans `offers` ?_ Un module ne peut pas importer les
  erreurs d'un autre (R13) ; le code est le même, c'est ce qui compte pour le client (R31).
