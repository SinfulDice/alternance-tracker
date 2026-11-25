# notifications

**État** : fait (SPEC section 13, 2026-11-18).

**Responsabilité** : prévenir l'utilisateur de ce qui arrive à son compte, par mail. Plus tard : le récap
quotidien et les relances (`docs/roadmap.md`).

**Pas de route ni de table.** Le module écoute les événements du bus (port `EventSubscriber`,
`src/shared/application/events.ts`) et envoie les mails par son port `Mailer`. Aucun module ne l'importe :
seul `app.ts` le branche (R173, vérifié par ESLint).

| Fichier                                                 | Couche         | Rôle                                                              |
| ------------------------------------------------------- | -------------- | ----------------------------------------------------------------- |
| `application/mailer.ts`                                 | application    | Port `Mailer` et type `Mail`                                      |
| `application/notifications.deps.ts`                     | application    | `{ mailer, mailFrom }`                                            |
| `application/paris-date.ts`                             | application    | La date en français, heure de Paris                               |
| `application/use-cases/send-*.ts`                       | application    | Un cas d'usage par mail (bienvenue, connexion, profil, rejeu)     |
| `infrastructure/smtp-mailer.ts`                         | infrastructure | Adaptateur nodemailer (SMTP), et `silentMailer`                   |
| `interface/events/notifications.listeners.ts`           | interface      | Relie chaque événement à un cas d'usage (l'équivalent des routes) |
| `notifications.module.ts`                               | composition    | `registerNotifications(app, { mailer?, subscriber? })`            |
| `notifications.test.ts`                                 | test           | Intégration (R171 à R175, R179)                                   |
| `application/use-cases/notifications.use-cases.test.ts` | test           | Unitaires, faux mailer (R186, R188)                               |

## Mails envoyés

| Événement                | Sujet                               |
| ------------------------ | ----------------------------------- |
| `user.registered`        | `Bienvenue sur Alternance Tracker`  |
| `user.logged_in`         | `Nouvelle connexion à ton compte`   |
| `user.updated`           | `Ton profil a été modifié`          |
| `session.reuse_detected` | `Alerte : une session a été fermée` |

Un mail qui échoue est écrit dans les logs ; l'action de l'utilisateur réussit quand même (R172).

En développement, les mails arrivent dans **Mailpit** : http://localhost:8025 (`docker compose up -d`).
