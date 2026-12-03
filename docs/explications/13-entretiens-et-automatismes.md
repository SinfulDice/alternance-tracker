# Entretiens et automatismes

Ce document explique le lot du 2026-12-03 : le module `interviews`, la candidature qui change toute
seule de statut quand on ajoute un entretien (R248), et la tâche planifiée qui passe en « sans réponse »
les candidatures oubliées (R249, R290). Règles exactes : `SPEC.md`, section 15.

## 1. Le module `interviews`

Il suit exactement la recette de `offers` (voir [11-coeur-metier.md](11-coeur-metier.md)) : entité,
schémas Zod, cas d'usage, adaptateur Prisma, routes. Ce qui change :

- **Il dépend d'une candidature**, comme une offre dépend d'une entreprise. `interviews` n'importe pas
  `applications` (R13) : il déclare un port, `ApplicationLookup`
  (`modules/interviews/application/application-lookup.ts`), et `app.ts:73` le branche sur
  `applications.lookups` (`modules/applications/applications.module.ts:41`).
- **Deux préfixes d'URL.** Les routes « vues de la candidature » (`/applications/:id/interviews`) et
  les routes « à plat » (`/interviews`) sont deux fonctions de `interviews.routes.ts`, montées à
  `app.ts:99-100`. Fastify accepte deux plugins sous le même préfixe `/applications` tant que leurs URL
  ne se chevauchent pas.
- **Une date-heure, pas un jour** : `scheduledAt` est un instant ISO avec fuseau (`Z` ou `+01:00`),
  converti en `Date` par le schéma (`interviews.schemas.ts`). Une offre, elle, a un jour (`YYYY-MM-DD`).
- **Deux nouveaux bits** : `INTERVIEW_READ` (bit 9) et `INTERVIEW_WRITE` (bit 10),
  `shared/domain/permissions.ts:44-46`. Les rôles changent donc de valeur (`role.ts:22-28`) : `demo`
  673, `user` 2023, `admin` 2047. La migration `interviews` ajoute ces bits aux comptes existants avec
  un `UPDATE … SET permissions = permissions | …` : c'est l'opérateur `|` (« ajouter un bit ») en SQL.

## 2. Un contexte qui réagit à un autre (R248)

C'est la partie importante. Quand on ajoute un entretien à une candidature envoyée, elle doit passer
à `interview`. La solution naïve serait que `interviews` appelle `applications` : les deux modules
seraient alors collés l'un à l'autre. À la place :

```
POST /applications/:id/interviews
  → createInterview (interviews)            enregistre, puis publie « interview.scheduled »
        ↓ bus d'événements (core)
  → moveToInterview (applications)          relit la candidature, demande au domaine, enregistre
        → publie « application.status_changed »
        ↓
  → realtime                                 pousse les deux événements au navigateur
```

Dans le code :

1. `create-interview.ts:44` publie l'événement **après** l'enregistrement (R171). Le cas d'usage ne
   sait pas qui écoute : il dit ce qui s'est passé, c'est tout.
2. L'événement est déclaré une fois dans le catalogue du core, `shared/application/events.ts:43` :
   publier un champ manquant ne compile pas.
3. `applications` écoute dans **sa** couche `interface/` : `interface/events/applications.listeners.ts:16`.
   C'est une porte d'entrée, comme une route : elle relie un événement à un cas d'usage, sans règle.
4. Le cas d'usage `move-to-interview.ts:30` décide : candidature disparue entre-temps → rien ; statut
   pas dans `MOVED_BY_AN_INTERVIEW` (`domain/application.ts:270`) → rien ; sinon `changeStatus` du
   domaine (`move-to-interview.ts:32`), avec `source: 'automatic'` et le commentaire `Entretien ajouté`.
5. Il enregistre et publie `application.status_changed` (`:38-39`), comme un changement fait à la main.
6. `app.ts:76` branche l'écoute : `applications.listen(app)`. C'est le seul endroit qui connaît les deux.

Pourquoi c'est mieux :

- **Découplage** : on peut supprimer `interviews` sans toucher `applications`, et ajouter demain un
  autre écouteur (un mail « bon courage pour ton entretien ») sans toucher `interviews`.
- **La règle reste dans le domaine** : c'est le même `changeStatus` qu'à la main, avec le même tableau de
  transitions (R241).
- **Une erreur ne casse pas la requête** : l'entretien est déjà enregistré ; si le changement de statut
  échoue, il est loggé (`applications.listeners.ts`, R172), la réponse 201 est partie.

Le test : `modules/interviews/interviews.test.ts` (« R248 ») attend le changement avec `vi.waitFor`,
car il arrive en arrière-plan.

## 3. La tâche planifiée (R249, R290)

Une candidature `sent` ou `viewed` qui n'a pas bougé depuis 21 jours passe à `no_response`.

**Le planificateur** (`shared/infrastructure/scheduler/scheduler.ts`) fait 30 lignes, sans bibliothèque :
il lance toutes les tâches une fois au démarrage (`:32`), puis toutes les heures avec `setInterval`
(`:33`), l'une après l'autre. Une tâche qui lève une erreur est signalée, la suivante part quand même.

> Piège trouvé par le test : `onDone?.(job.name, await job.run())` n'exécute **pas** la tâche quand
> `onDone` est absent. Avec `?.()`, si la fonction n'existe pas, ses arguments ne sont même pas évalués.
> D'où les deux lignes séparées (`:24`).

**Qui le démarre** : `server.ts:7-8`, et seulement lui, si `JOBS_ENABLED` vaut `true` (par défaut).
`buildApp()` ne le démarre que si on lui passe `jobs` (`app.ts:77`, `registerJobs` à `app.ts:150`) :
les tests, qui appellent `buildApp()` sans rien, ne lancent jamais de tâche en douce.

**La tâche elle-même** est une porte d'entrée de plus, `applications/interface/jobs/applications.jobs.ts` :
elle appelle le cas d'usage `markStaleApplications` (`mark-stale-applications.ts:22`), qui :

1. calcule la date limite avec `staleCutoff(now)` (`domain/application.ts:281`), `now` venant du port
   `Clock` : un test avance une fausse horloge de 21 jours au lieu d'attendre ;
2. demande au dépôt `findStale` (`:24`), la seule lecture sans `userId` : elle sert une tâche, pas une
   requête d'utilisateur ;
3. fait passer chacune à `no_response` par le domaine, avec `source: 'automatic'`, et publie l'événement.

**La requête Prisma** (`prisma-application.repository.ts:88`) : « le dernier changement date d'avant la
limite » se dit « aucune ligne d'historique après la limite » :

```ts
where: { status: { in: ['sent', 'viewed'] }, history: { none: { at: { gt: cutoff } } } }
```

## À retenir

- Deux contextes se parlent par un **événement du core**, jamais par un import : `interviews` annonce,
  `applications` réagit.
- Trois portes d'entrée dans `applications/interface/` : `http/` (requêtes), `events/` (événements),
  `jobs/` (tâches planifiées). Aucune ne contient de règle métier.
- Le temps vient toujours du port `Clock` : c'est ce qui rend « 21 jours » testable en une milliseconde.
