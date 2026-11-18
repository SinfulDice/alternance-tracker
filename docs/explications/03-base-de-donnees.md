# 3. La base de données

## PostgreSQL dans Docker

**PostgreSQL** est une base de données relationnelle : les données sont rangées dans des **tables**
(comme des tableaux Excel très stricts), avec des colonnes typées.

On ne l'installe pas sur la machine : **Docker** la lance dans un _conteneur_, une petite machine isolée.
Tout est décrit dans `docker-compose.yml` :

- `docker-compose.yml:8` : l'image `postgres:17-alpine` (PostgreSQL 17, version légère).
- `:9-12` : l'utilisateur, le mot de passe et le nom de la base (`alternance`). Ce ne sont pas des
  secrets : ils ne servent qu'en local.
- `:13-14` : le port 5432 du conteneur est rendu accessible sur ta machine.
- `:16` : un **volume** (`pgdata`) garde les données même quand le conteneur est arrêté ou supprimé.
- `:17` : au tout premier démarrage, `docker/postgres/init.sql` crée une **deuxième base**,
  `alternance_test`, réservée aux tests.
- `:18-22` : un _healthcheck_ demande régulièrement à PostgreSQL s'il est prêt.

```bash
docker compose up -d     # démarre (-d = en arrière-plan)
docker compose ps        # état des conteneurs
docker compose down      # arrête (les données restent dans le volume)
```

## Prisma : parler à la base en TypeScript

Un **ORM** traduit des appels de fonctions en SQL. Au lieu d'écrire :

```sql
SELECT * FROM companies WHERE id = '…';
```

on écrit `prisma.company.findUnique({ where: { id } })`, et le résultat est **typé** : TypeScript sait
qu'il a un `name` de type `string`.

### Le schéma : `apps/api/prisma/schema.prisma`

C'est la description des tables. Prisma s'en sert pour deux choses : créer le SQL des migrations et
générer le client TypeScript.

```prisma
model Company {
  id        String   @id @default(uuid()) @db.Uuid
  name      String   @db.VarChar(200)
  sector    String?  @db.VarChar(100)
  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")
  @@map("companies")
}
```

(`schema.prisma:22-37`, raccourci). À lire ainsi :

- `@id @default(uuid())` : la clé primaire est un **UUID** (`a3f1…`) généré automatiquement. Contrairement
  à un compteur `1, 2, 3`, un UUID ne laisse pas deviner combien d'entreprises existent.
- `String?` : le `?` veut dire « facultatif » (la colonne accepte `NULL`).
- `@db.VarChar(200)` : en base, texte limité à 200 caractères.
- `@updatedAt` : Prisma met la date à jour tout seul à chaque modification.
- `@map("created_at")` et `@@map("companies")` : en TypeScript on écrit `createdAt` (camelCase), en base la
  colonne s'appelle `created_at` (snake_case, la convention SQL).
- `enum CompanySize` (`:15-20`) : seules les valeurs `TPE`, `PME`, `ETI`, `GE` sont acceptées, par la base
  elle-même.

### Les migrations : l'historique de la base

Une **migration** est un fichier SQL qui fait passer la base d'un état au suivant. Elles sont dans
`apps/api/prisma/migrations/` et **commitées dans git** : tout le monde (toi, la session cloud, un futur
serveur) obtient exactement la même base.

`pnpm db:migrate` (`apps/api/package.json:14`) :

1. compare `schema.prisma` à la base ;
2. écrit le SQL de la différence dans un nouveau dossier (ex. `20261116142133_init/migration.sql`) ;
3. l'applique ;
4. régénère le client Prisma (Prisma 7 ne le fait plus tout seul).

Il y a un ajout fait **à la main** dans la première migration
(`migrations/20261116142133_init/migration.sql:22-25`) :

```sql
CREATE UNIQUE INDEX "companies_name_lower_key" ON "companies" (lower("name"));
```

Un **index unique** empêche deux lignes d'avoir la même valeur. Ici la valeur est `lower(name)`, le nom en
minuscules : `Acme` et `acme` sont donc refusés ensemble (R66). Prisma ne sait pas décrire un index sur
une _expression_, d'où le SQL écrit à la main. **Il ne faut pas le supprimer.**

Pourquoi un index en plus de la vérification dans le service (`companies.service.ts:60`) ? Si deux
requêtes arrivent au même instant, elles peuvent toutes les deux passer la vérification avant que l'une
écrive. L'index est le **filet de sécurité** : la base refuse la deuxième insertion.

### Le client Prisma : `shared/db/prisma.ts`

- `prisma.ts:6` : Prisma 7 passe par un **adaptateur** (`@prisma/adapter-pg`), qui utilise le pilote `pg`
  pour se connecter à PostgreSQL avec `DATABASE_URL`.
- `prisma.ts:12` : on crée **un seul** client pour toute l'application. Il garde un groupe de connexions
  ouvertes (_pool_) et les réutilise : ouvrir une connexion à chaque requête serait lent.
- Le client est **généré** dans `src/generated/prisma/` à partir du schéma (`pnpm install` lance
  `prisma generate`, `package.json:7`). Ce dossier n'est pas dans git : il se recrée.
- `prisma.config.ts` : Prisma 7 ne lit plus le fichier `.env` tout seul, donc on le charge ici
  (`prisma.config.ts:5-9`).

### `escapeLike` : un piège de la recherche

La recherche `?q=` utilise `mode: 'insensitive'` (sans tenir compte des majuscules). PostgreSQL utilise
alors `ILIKE`, où `%` veut dire « n'importe quoi » et `_` « un caractère quelconque ». Sans protection,
chercher `100%` trouverait **toutes** les entreprises qui contiennent `100`.

`shared/db/like.ts:7-9` ajoute un `\` devant ces caractères pour qu'ils soient cherchés tels quels. Il est
utilisé partout où du texte de l'utilisateur part dans une recherche (`companies.repository.ts:26,28,52`).

### `pingDatabase` : vérifier que la base répond

`shared/db/health.ts:4-6` lance `SELECT 1`, la requête la plus simple possible. La route `GET /health` s'en
sert : 200 si la base répond, 503 sinon (R50, R51).

## Le seed : des données de départ

`pnpm db:seed` lance `apps/api/prisma/seed.ts`, qui crée 8 entreprises bordelaises fictives.

- Il passe par le **repository** (`seed.ts:72-73`), pas par du SQL : il bénéficie des mêmes fonctions que
  l'API.
- Il est **relançable** (R92) : une entreprise dont le nom existe déjà est sautée (`seed.ts:72`).

## La base de test

Les tests ne touchent **jamais** ta base de développement (R7). Ils utilisent `alternance_test` :

- `apps/api/vitest.config.ts:11-15` remplace `DATABASE_URL` par `TEST_DATABASE_URL` pour toute la durée
  des tests ;
- `test/global-setup.ts:9` applique les migrations sur la base de test avant de commencer
  (`migrate deploy` : applique ce qui manque, sans poser de question) ;
- `test/helpers.ts:10-17` vide les tables avant chaque test. Par sécurité, il **refuse** de tourner si le
  nom de la base ne finit pas par `_test` : une erreur de configuration ne peut pas effacer tes données.

## Voir la base

```bash
pnpm --filter api exec prisma studio
```

ouvre une interface dans le navigateur pour regarder et modifier les tables.

## Ce qui va changer avec l'authentification

Deux nouvelles tables (`users`, `refresh_tokens`) et une colonne `user_id` dans `companies`, qui pointera
vers l'utilisateur propriétaire (une **clé étrangère**). L'index unique deviendra `(user_id, lower(name))` :
le même nom reste possible chez deux utilisateurs différents. Voir le document 6.
