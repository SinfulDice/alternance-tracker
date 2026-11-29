# applications

**État** : codé (SPEC R230–R247, R298). Explication : `docs/explications/11-coeur-metier.md`.

**Responsabilité** : les candidatures et leur avancement. C'est le cœur du produit.

**Entités** (`domain/application.ts`) : `Application` (entreprise, offre éventuelle, contact éventuel,
statut, `sentAt`, canal, notes) et `StatusChange` (une ligne d'historique : ancien statut, nouveau,
commentaire, source `user` / `undo`, date). La machine à états est le tableau `TRANSITIONS`.

## Routes (sous `/api/v1`, protégées ; `APPLICATION_READ` / `APPLICATION_WRITE`)

| Méthode  | URL                             | Réponse                                                               |
| -------- | ------------------------------- | --------------------------------------------------------------------- |
| `GET`    | `/applications`                 | 200, liste paginée (`?status=&companyId=`), dernière modifiée d'abord |
| `GET`    | `/applications/:id`             | 200, ou 404 `APPLICATION_NOT_FOUND`                                   |
| `POST`   | `/applications`                 | 201 (`draft`), 400, 404, 409 `OFFER_ALREADY_APPLIED`                  |
| `PATCH`  | `/applications/:id`             | 200 : `channel`, `notes`, `contactId` seulement                       |
| `DELETE` | `/applications/:id`             | 200 `{ deleted: true }` (l'historique part avec)                      |
| `POST`   | `/applications/:id/status`      | 200, ou 409 `INVALID_STATUS_TRANSITION`                               |
| `POST`   | `/applications/:id/status/undo` | 200, ou 409 `NOTHING_TO_UNDO`                                         |
| `GET`    | `/applications/:id/history`     | 200, la plus ancienne ligne d'abord                                   |

**À retenir** : le statut ne change jamais par `PATCH` (400 `unknown_field`). Chaque changement écrit une
ligne d'historique dans la même transaction et publie `application.status_changed` (flux en direct).

**Dépendances** : `companies` (entreprise, contact) et `offers`, par les ports de `application/lookups.ts`,
branchés dans `app.ts`.

## Plus tard

- Passage automatique à `interview` quand un entretien est ajouté (R248), à `no_response` après 21 jours (R249).
