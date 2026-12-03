# Comprendre l'application

Des explications simples, partie par partie, pour comprendre le code et pouvoir le justifier.
Chaque document cite les fichiers avec leur ligne (`fichier:ligne`) : ouvre-les à côté pendant la lecture.

Ordre de lecture conseillé :

1. [Vue d'ensemble](01-vue-d-ensemble.md) : les outils, les dossiers, et le trajet complet d'une requête.
2. [Clean architecture](02-clean-architecture.md) : les couches domain → application → infrastructure / interface, les ports, les factories, module par module.
3. [Base de données](03-base-de-donnees.md) : PostgreSQL, Docker, Prisma, migrations, seed, base de test.
4. [Réponses, erreurs, validation, pagination, configuration](04-validation-et-erreurs.md) : les formats du cours `{ data, meta }` et `{ code, message, fields?, details? }`, l'identifiant de requête, qui lance les erreurs, la validation dans les services, les doublons de la base, `?page=&limit=`.
5. [Tests et qualité](05-tests-et-qualite.md) : Vitest, `app.inject()`, ESLint qui vérifie l'architecture (et ses tests), Prettier.
6. [Authentification JWT](06-authentification-jwt.md) : comptes, access et refresh tokens, cookie, argon2, familles de refresh tokens et détection du rejeu, isolation des données entre utilisateurs.
7. [Événements et mails](07-evenements-et-mails.md) : le bus d'événements, le module `notifications`, nodemailer et Mailpit.
8. [La console web](08-console-web.md) : la page qui appelle l'API, le proxy de Vite, le jeton en mémoire, le refresh automatique.
9. [Rôles et permissions](09-roles-et-permissions.md) : les droits rangés en bits dans un entier, les rôles, `requirePermission`, les routes d'administration.
10. [Le flux en direct (SSE)](10-flux-en-direct-sse.md) : `GET /events`, le module `realtime`, garder une réponse ouverte, lire le flux avec `fetch` dans la console.
11. [Le cœur métier](11-coeur-metier.md) : contacts, offres, candidatures, les ports entre modules, les suppressions refusées par la base, la machine à états et l'annulation.
12. [Documentation de l'API (Swagger)](12-documentation-swagger.md) : OpenAPI généré depuis les schémas Zod, `describeRoute`, pourquoi Fastify ne valide pas avec.
13. [Entretiens et automatismes](13-entretiens-et-automatismes.md) : le module `interviews`, un contexte qui réagit à l'événement d'un autre, le planificateur de tâches.
14. [Le front](14-front.md) : `apps/front`, le kanban, la fiche, les erreurs en français, le direct par SSE, les jetons de style.

Ces documents expliquent le _comment_ et le _pourquoi_. Les règles exactes (ce que l'API doit faire)
sont dans `SPEC.md` : en cas de doute, c'est lui qui fait foi.
