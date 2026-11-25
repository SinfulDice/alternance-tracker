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

## À venir : le cœur (cours)

1. **CRUD des autres modules**, en copiant `companies` : `offers`, puis `applications`, `interviews`,
   `reminders`, `documents`. Ajouter `Contact` dans `companies`.
2. **Relations entre modules** : une offre appartient à une entreprise, une candidature vise une
   entreprise. Un module ne connaît jamais l'autre (R13) : il déclare un _port_
   (« trouver une entreprise »), et `app.ts` le branche sur les cas d'usage de `companies`.
3. **Machine à états** sur le statut des candidatures, avec l'historique (`StatusHistory`).
   Voir `docs/domain.md`.
4. ~~Authentification et multi-utilisateurs~~ : faite (voir « Fait »). Chaque nouveau module ajoute un
   `userId` à sa table et filtre dessus dans son adaptateur Prisma, comme `companies`.
5. **Statistiques** (`insights`), en lecture seule.

## À venir : l'automatisation

6. ~~**Bus d'événements interne** (`shared/infrastructure/events`)~~ : fait le 2026-11-18, avec les premiers mails
   (module `notifications` : bienvenue, nouvelle connexion, profil modifié). Reste à publier
   `application.status_changed` quand le module `applications` existera.
7. **Relances automatiques** par tâches planifiées (`src/jobs`).
8. **Récap quotidien** par Discord ou email.
9. **Export calendrier** `.ics` des entretiens et relances.
10. **Import d'offres** : extension Chrome qui envoie la page à l'API, puis un LLM local (Ollama)
    en extrait le titre, l'entreprise, le lieu, etc.

## À venir : le front

11. **Direction visuelle** écrite dans `apps/web/DESIGN.md` et validée (voir « Règles front » dans `CLAUDE.md`).
12. **Kanban des candidatures** (une colonne par statut) et page **« Aujourd'hui »**.
13. **PWA** : application installable sur téléphone.

## Pourquoi l'architecture actuelle tient la route

| Évolution                 | Ce qui est déjà prêt                                                                                                          |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Machine à états           | Les règles métier sont dans le domaine (entités riches), testées sans base                                                    |
| Tâches planifiées         | Une tâche appellera un cas d'usage, comme le fait un controller                                                               |
| Import par extension, LLM | Ce sera une nouvelle « entrée » (`interface/`) qui appelle les cas d'usage `offers` ; le LLM sera un port avec son adaptateur |
| Multi-utilisateurs        | Seuls les adaptateurs Prisma touchent la base : le filtre `userId` est là                                                     |
| Front, PWA                | L'API est versionnée (`/api/v1`) avec un format d'erreur et de liste unique                                                   |
