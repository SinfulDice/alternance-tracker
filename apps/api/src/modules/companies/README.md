# companies

**Responsabilité** : les entreprises ciblées (et plus tard leurs contacts).

**État** : CRUD des entreprises terminé. Depuis le 2026-11-18, chaque entreprise appartient à un
utilisateur (`userId`) : toutes les routes demandent un access token, et chacun ne voit que ses
entreprises (SPEC R150 à R153). L'entreprise d'un autre donne 404, comme si elle n'existait pas. C'est le **module de référence** : pour créer un nouveau module,
copier ce dossier et adapter (voir « Ajouter un module » dans le `CLAUDE.md` à la racine).

## Fichiers

| Fichier                       | Rôle                                                                    |
| ----------------------------- | ----------------------------------------------------------------------- |
| `companies.routes.ts`         | Liste des URL, branche la validation et le controller                   |
| `companies.controller.ts`     | HTTP uniquement : lit la requête, appelle le service, choisit le statut |
| `companies.service.ts`        | Règles métier (404, nom unique…)                                        |
| `companies.presenter.ts`      | Transforme une entreprise en réponse JSON (champs choisis un par un)    |
| `companies.repository.ts`     | Seul fichier qui parle à la base                                        |
| `companies.schemas.ts`        | Schémas Zod (entrées, sorties) et types dérivés                         |
| `companies.test.ts`           | Tests d'intégration, nommés d'après les règles de `SPEC.md`             |
| `companies.presenter.test.ts` | Tests unitaires du presenter (aucun champ en trop, R82)                 |

## Routes (sous `/api/v1`, toutes protégées : `Authorization: Bearer <accessToken>`, sinon 401)

| Méthode  | URL              | Réponse                                       |
| -------- | ---------------- | --------------------------------------------- |
| `GET`    | `/companies`     | 200, liste paginée (`?page=&limit=&city=&q=`) |
| `GET`    | `/companies/:id` | 200, ou 404 `COMPANY_NOT_FOUND`               |
| `POST`   | `/companies`     | 201, ou 400 / 409 `COMPANY_NAME_TAKEN`        |
| `PATCH`  | `/companies/:id` | 200, ou 400 / 404 / 409                       |
| `DELETE` | `/companies/:id` | 200 `{ code: 200, data: null }`, ou 404       |

Succès : `{ "code", "data", "meta"? }`. Erreurs : `{ "code", "message", "fields"?, "errCode" }` (SPEC
section 5). Sans jeton : 401 `INVALID_ACCESS_TOKEN`.

## Plus tard

- Entité `Contact` (personne dans une entreprise) : `GET/POST /companies/:id/contacts`, `PATCH/DELETE /contacts/:id`.
- Décider quoi faire à la suppression d'une entreprise qui a des candidatures (SPEC, section 12).
