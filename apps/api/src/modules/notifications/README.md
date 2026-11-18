# notifications

**État** : fait (SPEC section 13, 2026-11-18).

**Responsabilité** : prévenir l'utilisateur de ce qui arrive à son compte, par mail. Plus tard : le récap
quotidien et les relances (`docs/roadmap.md`).

**Pas de route ni de table.** Le module écoute les événements du bus (`src/shared/events/`) et envoie les
mails avec `src/shared/mail/`. Aucun module ne l'importe : seul `app.ts` le branche (R173, vérifié par
ESLint).

| Fichier                      | Rôle                                                                       |
| ---------------------------- | -------------------------------------------------------------------------- |
| `notifications.listeners.ts` | Relie chaque événement à une fonction du service (l'équivalent des routes) |
| `notifications.service.ts`   | Écrit les mails (français, texte brut) et les envoie                       |
| `notifications.test.ts`      | Tests d'intégration (R171 à R175, R179)                                    |

## Mails envoyés

| Événement         | Sujet                              |
| ----------------- | ---------------------------------- |
| `user.registered` | `Bienvenue sur Alternance Tracker` |
| `user.logged_in`  | `Nouvelle connexion à ton compte`  |
| `user.updated`    | `Ton profil a été modifié`         |

Un mail qui échoue est écrit dans les logs ; l'action de l'utilisateur réussit quand même (R172).

En développement, les mails arrivent dans **Mailpit** : http://localhost:8025 (`docker compose up -d`).
