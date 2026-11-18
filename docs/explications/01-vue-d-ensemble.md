# 1. Vue d'ensemble

## Ce que fait l'application aujourd'hui

Une **API REST** : un programme qui tourne sur un serveur, reçoit des requêtes HTTP (`GET`, `POST`…) et
répond en JSON. Pour l'instant, elle sait gérer deux choses : les **comptes utilisateurs** (inscription, connexion avec
des jetons JWT) et les **entreprises** de chaque utilisateur (créer, lister, lire, modifier, supprimer :
c'est ce qu'on appelle un « CRUD »).

```bash
curl -H "Authorization: Bearer <jeton>" http://localhost:3000/api/v1/companies?city=bordeaux
# → { "data": [ { "id": "…", "name": "Garonne Digital", … } ], "meta": { "page": 1, "limit": 20, "total": 4 } }
```

## Les outils, en une phrase chacun

| Outil                | À quoi il sert ici                                                                                    |
| -------------------- | ----------------------------------------------------------------------------------------------------- |
| **Node.js**          | Fait tourner du JavaScript en dehors du navigateur, sur le serveur.                                   |
| **TypeScript**       | JavaScript + des types : `PORT` est un `number`, pas un texte. Les erreurs se voient avant de lancer. |
| **pnpm workspaces**  | Gère plusieurs applications dans un seul dépôt (_monorepo_) : `apps/api` et `apps/web`.               |
| **Fastify**          | Le serveur HTTP : il reçoit la requête et appelle la bonne fonction.                                  |
| **PostgreSQL**       | La base de données, où les entreprises sont enregistrées.                                             |
| **Docker**           | Lance PostgreSQL dans un « conteneur », sans l'installer sur ta machine.                              |
| **Prisma**           | L'ORM : il permet d'écrire `prisma.company.findMany()` au lieu de SQL à la main.                      |
| **Zod**              | Vérifie que les données reçues ont la bonne forme (nom présent, URL valide…).                         |
| **Vitest**           | Lance les tests automatiques.                                                                         |
| **ESLint, Prettier** | ESLint cherche les erreurs et vérifie l'architecture ; Prettier met le code en forme.                 |

## Les dossiers

```
.
├── apps/
│   ├── api/                  ← le backend (tout ce qui est expliqué ici)
│   │   ├── prisma/           ← description des tables, migrations SQL, seed
│   │   ├── src/
│   │   │   ├── server.ts     ← démarre le serveur
│   │   │   ├── app.ts        ← construit l'application
│   │   │   ├── modules/      ← un dossier par sujet métier (identity, companies…)
│   │   │   └── shared/       ← ce qui sert à tous les modules (config, base, erreurs…)
│   │   └── test/             ← outils pour les tests
│   └── web/                  ← le futur front React (squelette vide)
├── docker-compose.yml        ← la base PostgreSQL
├── docs/                     ← documentation (tu es ici)
├── SPEC.md                   ← toutes les règles numérotées (R1, R60…)
└── CLAUDE.md                 ← mémoire du projet
```

## Le démarrage : `server.ts` et `app.ts`

Deux fichiers séparés, exprès :

- `apps/api/src/app.ts:22` : `buildApp()` **construit** l'application (logger, gestion des erreurs, routes)
  mais **n'écoute pas** de port.
- `apps/api/src/server.ts:6` l'appelle, puis `server.ts:22` lance vraiment l'écoute sur le port 3000.

**Pourquoi séparer ?** Les tests appellent `buildApp()` et envoient de fausses requêtes, sans ouvrir de
port réseau. Ils testent donc exactement la même application que la vraie (voir le document 5).

`server.ts:14-19` gère aussi l'arrêt propre : quand tu fais `Ctrl+C`, le serveur finit les requêtes en
cours, ferme la connexion à la base (`server.ts:9-11`), puis s'arrête.

`app.ts:30-45` enregistre les routes. Tout est mis sous le préfixe `/api/v1` (règle R15) : le jour où on
changera l'API de façon incompatible, on pourra créer `/api/v2` sans casser les anciens clients.

## Le trajet complet d'une requête

Exemple : `GET /api/v1/companies?city=bordeaux`.

```
1. Fastify reçoit la requête, trouve la route          companies.routes.ts:25
   le hook authenticate vérifie le jeton JWT           shared/http/auth.ts:42
2. validate() vérifie ?city= et ?page= avec Zod         shared/http/validate.ts:31
3. le controller lit l'utilisateur, appelle le service companies.controller.ts:23
4. le service prépare la pagination                     companies.service.ts:21
5. le repository interroge PostgreSQL (ses entreprises) companies.repository.ts:20
6. le presenter choisit les champs à renvoyer           companies.presenter.ts:29
7. Fastify envoie le JSON avec le statut 200
```

Si quelque chose échoue à n'importe quelle étape (jeton absent, paramètre invalide, entreprise
introuvable, base en panne), une erreur est **lancée** (`throw`). Elle remonte toute seule jusqu'au gestionnaire central,
qui la transforme en réponse HTTP (`shared/http/error-handler.ts:18`). C'est expliqué dans le document 4.

## Les commandes du quotidien

```bash
docker compose up -d   # démarre PostgreSQL
pnpm dev               # lance l'API ; elle redémarre à chaque sauvegarde
pnpm test              # lance tous les tests
pnpm lint              # vérifie le code (ESLint) et sa mise en forme (Prettier)
```

`pnpm dev` utilise **tsx** (`apps/api/package.json:8`) : un outil qui exécute directement les fichiers
`.ts`, sans étape de compilation. Pour la production, `pnpm build` compile en JavaScript dans `dist/`.
