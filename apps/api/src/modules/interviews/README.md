# interviews

**État** : codé (SPEC R250–R252, R205). Explication : `docs/explications/13-entretiens-et-automatismes.md`.

**Responsabilité** : les entretiens d'une candidature (prévus ou passés), avec la préparation et le
compte rendu.

**Entité** : `Interview` (`domain/interview.ts`) : candidature, date et heure (`scheduledAt`, une date
passée est permise), type (`phone`, `video`, `on_site`), interlocuteur, lieu ou lien, préparation,
compte rendu.

## Routes (sous `/api/v1`, protégées ; `INTERVIEW_READ` / `INTERVIEW_WRITE`)

| Méthode  | URL                            | Réponse                                                             |
| -------- | ------------------------------ | ------------------------------------------------------------------- |
| `POST`   | `/applications/:id/interviews` | 201, ou 400 / 404 `APPLICATION_NOT_FOUND`                           |
| `GET`    | `/applications/:id/interviews` | 200, tous, par date croissante (pas de pagination)                  |
| `GET`    | `/interviews`                  | 200, liste paginée par date croissante (`?upcoming=true` : à venir) |
| `GET`    | `/interviews/:id`              | 200, ou 404 `INTERVIEW_NOT_FOUND`                                   |
| `PATCH`  | `/interviews/:id`              | 200 ; jamais `applicationId` (400)                                  |
| `DELETE` | `/interviews/:id`              | 200 `{ deleted: true }`                                             |

**Événement** : la création publie `interview.scheduled`. `applications` y réagit (R248) : la
candidature passe à `interview` si elle était `sent`, `viewed` ou `no_response`. `interviews` ne le sait
pas : il annonce, c'est tout. Le flux en direct le transmet aussi (R298).

**Dépendances** : `applications`, par le port `ApplicationLookup` (`application/application-lookup.ts`),
branché dans `app.ts`. Supprimer une candidature supprime ses entretiens (clé étrangère en cascade, R235).

## Plus tard

- `GET /interviews.ics` (export calendrier, `docs/roadmap.md`).
