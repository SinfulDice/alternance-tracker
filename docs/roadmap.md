# Feuille de route

Ce qui est fait, et ce qui vient. L'ordre des étapes de cours suit le prof ; les étapes « perso » viendront
après. Rien de ce qui est sous « À venir » n'est codé.

## Fait

- [x] Monorepo, outillage (TypeScript, ESLint, Prettier, Vitest), Docker Compose
- [x] Socle partagé : config validée, client Prisma, erreurs, pagination, `GET /health`, logs
- [x] Module `companies` : CRUD complet et testé (module de référence)
- [x] Squelette du front (`apps/web`), sans design
- [x] **Authentification et multi-utilisateurs** (`identity`, 2026-11-18) : comptes, JWT (access + refresh
      token en cookie httpOnly), chaque entreprise porte un `userId`, isolation stricte. Faite plus tôt que
      prévu, à la demande du cours : les modules suivants naissent donc directement avec leur `userId`.

- [x] **Cœur métier, lot v1** (2026-11-29, SPEC section 15) : contacts, `offers`, `applications` avec la
      machine à états, l'historique et l'annulation ; ports entre modules (R202) ; permissions par module (R205).
- [x] **Cœur métier, lot v2** (2026-12-03) : `interviews` ; passages automatiques de statut (R248 par
      événement, R249 par tâche planifiée) ; planificateur (R290).

## À venir : le cœur (cours)

1. **CRUD des autres modules** : ~~`interviews`~~ (fait le 2026-12-03), `reminders`, `documents` (SPEC
   section 15, « plus tard »).
2. ~~Relations entre modules~~ : faites (ports `CompanyLookup`, `OfferLookup`, `ContactLookup`).
3. ~~Machine à états~~ : faite, avec les passages automatiques (R248, R249) le 2026-12-03.
4. ~~Authentification et multi-utilisateurs~~ : faite (voir « Fait »). Chaque nouveau module ajoute un
   `userId` à sa table et filtre dessus dans son adaptateur Prisma, comme `companies`.
5. **Statistiques** (`insights`), en lecture seule.

## À venir : l'automatisation

6. ~~**Bus d'événements interne** (`shared/infrastructure/events`)~~ : fait le 2026-11-18, avec les premiers mails
   (module `notifications` : bienvenue, nouvelle connexion, profil modifié). `application.status_changed`
   est publié depuis le 2026-11-29.
7. **Relances automatiques** : le planificateur existe (`shared/infrastructure/scheduler/`, R290) ; reste
   le module `reminders` (R260–R264).
8. **Récap quotidien** par Discord ou email.
9. **Export calendrier** `.ics` des entretiens et relances.
10. **Import d'offres** : extension Chrome qui envoie la page à l'API, puis un LLM local (Ollama)
    en extrait le titre, l'entreprise, le lieu, etc.

## À venir : le front

11. ~~**Direction visuelle**~~ : `apps/front/DESIGN.md` (« Nuit »), validée le 2026-12-03.
12. ~~**Kanban des candidatures**~~ (`apps/front`, SPEC section 19, fait le 2026-12-03). Reste : page **« Aujourd'hui »**, glisser-déposer, entreprises et offres complètes.
13. **PWA** : application installable sur téléphone.

## Pourquoi l'architecture actuelle tient la route

| Évolution                 | Ce qui est déjà prêt                                                                                                          |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Machine à états           | Les règles métier sont dans le domaine (entités riches), testées sans base                                                    |
| Tâches planifiées         | Une tâche appellera un cas d'usage, comme le fait un controller                                                               |
| Import par extension, LLM | Ce sera une nouvelle « entrée » (`interface/`) qui appelle les cas d'usage `offers` ; le LLM sera un port avec son adaptateur |
| Multi-utilisateurs        | Seuls les adaptateurs Prisma touchent la base : le filtre `userId` est là                                                     |
| Front, PWA                | L'API est versionnée (`/api/v1`) avec un format d'erreur et de liste unique                                                   |
