# realtime

**Responsabilité** : le flux en direct. `GET /api/v1/events` garde la réponse ouverte et envoie à
l'utilisateur connecté **ses** événements au format Server-Sent Events.

**État** : fait le 2026-11-25 (`SPEC.md`, section 17, R320-R328). Explication détaillée :
`docs/explications/10-flux-en-direct-sse.md`.

Pas d'entité ni de table : le module ne fait que **réagir** aux événements du bus (comme `notifications`).
Aucun module ne l'importe ; seul `app.ts` le branche (R13, R327).

## Fichiers

| Fichier                                       | Couche      | Rôle                                                                     |
| --------------------------------------------- | ----------- | ------------------------------------------------------------------------ |
| `application/live-events.ts`                  | application | Événements transmis et leurs champs (`toLiveEvent`, `closesStream`)      |
| `application/use-cases/watch-events.ts`       | application | S'abonner au bus pour un acteur, filtrer sur son `userId`, se désabonner |
| `interface/http/sse.ts`                       | interface   | Le format texte SSE (`sseMessage`, `SSE_PING`)                           |
| `interface/http/realtime.routes.ts`           | interface   | La route : `hijack`, en-têtes, `ready`, ping, nettoyage, `preClose`      |
| `realtime.module.ts`                          | composition | Bus → cas d'usage → route ; ping toutes les 25 s par défaut              |
| `realtime.test.ts`                            | test        | Intégration sur un vrai port, lu avec `fetch` (R320-R326)                |
| `*.test.ts` dans `application/`, `interface/` | test        | Unitaires (R322, R324, R326, format)                                     |

## Route (sous `/api/v1`, protégée)

| Méthode | URL       | Réponse                                                                             |
| ------- | --------- | ----------------------------------------------------------------------------------- |
| `GET`   | `/events` | 200 `text/event-stream` qui reste ouvert : `ready`, puis les événements ; 401 / 403 |

Événements transmis : `company.created`, `company.updated`, `company.deleted` (`{ companyId, name }`),
`user.updated` (`{ name }`), `user.role_changed` (`{ role }`), `session.reuse_detected` (`{ at }`).
Une suspension envoie `user.role_changed` puis ferme le flux (R324).
