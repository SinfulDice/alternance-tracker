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
  userId    String   @map("user_id") @db.Uuid
  name      String   @db.VarChar(200)
  sector    String?  @db.VarChar(100)
  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")
  @@map("companies")
}
```

(`schema.prisma:54-73`, raccourci). À lire ainsi :

- `@id @default(uuid())` : la clé primaire est un **UUID** (`a3f1…`) généré automatiquement. Contrairement
  à un compteur `1, 2, 3`, un UUID ne laisse pas deviner combien d'entreprises existent.
- `String?` : le `?` veut dire « facultatif » (la colonne accepte `NULL`).
- `@db.VarChar(200)` : en base, texte limité à 200 caractères.
- `@default(uuid())`, `@default(now())`, `@updatedAt` : des valeurs par défaut, gardées comme filet de
  sécurité. Depuis la clean architecture, c'est le **domaine** qui choisit l'id et les dates (R183, document 2) : l'adaptateur les envoie, et Prisma garde la valeur donnée (un test le vérifie, `companies.test.ts`).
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

Il y a deux migrations pour l'instant :

| Migration                 | Ce qu'elle fait                                                                     |
| ------------------------- | ----------------------------------------------------------------------------------- |
| `20261116142133_init`     | crée la table `companies`                                                           |
| `20261118082700_identity` | crée `users` et `refresh_tokens`, ajoute `user_id` à `companies` (authentification) |

Chacune contient un ajout fait **à la main**. Dans la deuxième
(`migrations/20261118082700_identity/migration.sql:54-55`) :

```sql
DROP INDEX "companies_name_lower_key";
CREATE UNIQUE INDEX "companies_user_id_name_lower_key" ON "companies" ("user_id", lower("name"));
```

Un **index unique** empêche deux lignes d'avoir la même valeur. Ici la valeur est le couple
`(user_id, lower(name))` : le propriétaire et le nom en minuscules. Un même utilisateur ne peut donc pas
avoir `Acme` et `acme` (R66), mais deux utilisateurs peuvent chacun avoir leur `Acme` (R153). Prisma ne
sait pas décrire un index sur une _expression_ (`lower(...)`), d'où le SQL écrit à la main. **Il ne faut
pas le supprimer.** (La première migration créait la version sans `user_id`, que la deuxième remplace.)

L'autre ajout à la main, au début de la deuxième migration (`migration.sql:1-4`), est un
`DELETE FROM "companies"` : on ne peut pas ajouter une colonne `user_id` **obligatoire** à des lignes qui
n'ont pas de propriétaire. Prisma l'a signalé en créant la migration. Comme ce sont des données de dev
fictives, on les supprime et le seed les recrée (R161).

Pourquoi un index en plus de la vérification dans le cas d'usage
(`modules/companies/application/company-lookups.ts:28`) ? Si deux requêtes arrivent au même instant,
elles peuvent toutes les deux passer la vérification avant que l'une écrive. L'index est le **filet de
sécurité** : la base refuse la deuxième insertion. L'adaptateur Prisma reconnaît ce refus (erreur `P2002`)
et répond `DUPLICATE_NAME` ; le cas d'usage lance alors le 409 habituel, jamais un 500 (R39, document 4).

### Le client Prisma : `shared/infrastructure/db/prisma.ts`

Il est dans `infrastructure/` : seuls les adaptateurs ont le droit de l'importer (R17, vérifié par ESLint).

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

`shared/infrastructure/db/like.ts:7-9` ajoute un `\` devant ces caractères pour qu'ils soient cherchés tels quels. Il est
utilisé partout où du texte de l'utilisateur part dans une recherche (`modules/companies/infrastructure/prisma-company.repository.ts:32,35,58`).

### `pingDatabase` : vérifier que la base répond

`modules/health/infrastructure/prisma-database-ping.ts:5-7` lance `SELECT 1`, la requête la plus simple
possible. C'est l'adaptateur du port `DatabasePing` (R187). Le cas d'usage `checkHealth` s'en sert :
200 si la base répond, 503 sinon (R50, R51).

## Le seed : des données de départ

`pnpm db:seed` lance `apps/api/prisma/seed.ts`, qui crée 8 entreprises bordelaises fictives.

- Il crée d'abord un **compte de démo**, `demo@example.com` / `demo-password` (R160, `seed.ts:141`), à
  qui appartiennent les 8 entreprises. Il est en **lecture seule** (rôle `demo`, R316). Si `ADMIN_EMAIL` et
  `ADMIN_PASSWORD` sont définis, il crée aussi un **admin** (R317, `seed.ts:98-110`, `:143-146`).
- `ensureAccount` (`seed.ts:112`) trouve le compte ou le crée, puis lui donne son rôle.
- Il construit les entités avec le **domaine** (`registerUser`, `changeRole`, `createCompany`,
  `seed.ts:121,134,154`) et les enregistre avec les **adaptateurs Prisma** (`seed.ts:129,153`), pas avec du
  SQL : mêmes règles que l'API.
  Il n'appelle pas les cas d'usage, pour ne publier **aucun événement** (pas de mail de bienvenue, R176).
- Il est **relançable** (R92) : le compte et les entreprises qui existent déjà sont sautés (`seed.ts:119,152`).

## La base de test

Les tests ne touchent **jamais** ta base de développement (R7). Ils utilisent `alternance_test` :

- `apps/api/vitest.config.ts:11-15` remplace `DATABASE_URL` par `TEST_DATABASE_URL` pour toute la durée
  des tests ;
- `test/global-setup.ts:9` applique les migrations sur la base de test avant de commencer
  (`migrate deploy` : applique ce qui manque, sans poser de question) ;
- `test/helpers.ts:13-23` vide les tables avant chaque test. Par sécurité, il **refuse** de tourner si le
  nom de la base ne finit pas par `_test` : une erreur de configuration ne peut pas effacer tes données.

## Voir la base

```bash
pnpm --filter api exec prisma studio
```

ouvre une interface dans le navigateur pour regarder et modifier les tables.

## Les tables de l'authentification

Depuis le 2026-11-18, il y a trois tables (`schema.prisma:24-73`) :

```
users                       refresh_tokens                 companies
─────────────               ──────────────────             ─────────────
id            ◄──────────── user_id                        id
email (unique)        │     token_hash (unique)            user_id ──────► users.id
name                  │     expires_at                     name, city…
password_hash         │     created_at
                      └──────────────────────────────────── (un utilisateur a plusieurs
                                                             sessions et plusieurs entreprises)
```

- `users` (`schema.prisma:24-36`) : un compte. `email` a un index unique simple, car il est toujours enregistré
  en minuscules (R121, R122). `password_hash` contient l'empreinte argon2, **jamais** le mot de passe.
- `refresh_tokens` (`:40-52`) : une ligne par session ouverte (R114, R134). On n'y garde que l'empreinte
  SHA-256 du jeton (64 caractères hexadécimaux, d'où `@db.Char(64)`).
- `companies.user_id` (`:56`) : le propriétaire de l'entreprise (R150).

`user_id` est une **clé étrangère** (_foreign key_) : la base vérifie qu'elle pointe vers un utilisateur qui
existe vraiment. Dans Prisma, c'est la ligne `@relation(fields: [userId], references: [id])`.
`onDelete: Cascade` veut dire que si un utilisateur est supprimé, ses sessions et ses entreprises le sont
aussi, automatiquement.

`@@index([userId])` crée un **index** simple, une sorte de sommaire qui permet à PostgreSQL de trouver
vite les lignes d'un utilisateur sans lire toute la table. Comme chaque requête filtre sur `user_id`,
c'est important.

Le détail du fonctionnement (JWT, sessions, argon2) est dans le document 6.
