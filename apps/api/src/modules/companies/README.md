# companies

**Responsabilité** : les entreprises ciblées (et plus tard leurs contacts).

**État** : CRUD des entreprises terminé. Depuis le 2026-11-18, chaque entreprise appartient à un
utilisateur (`userId`) : toutes les routes demandent un access token, et chacun ne voit que ses
entreprises (SPEC R150 à R153). L'entreprise d'un autre donne 404, comme si elle n'existait pas. C'est le **module de référence** : pour créer un nouveau module,
copier ce dossier et adapter (voir « Ajouter un module » dans le `CLAUDE.md` à la racine).

## Fichiers (clean architecture, `docs/explications/02-clean-architecture.md`)

| Fichier                                                                                                                     | Couche         | Rôle                                                                         |
| --------------------------------------------------------------------------------------------------------------------------- | -------------- | ---------------------------------------------------------------------------- |
| `domain/company.ts`                                                                                                         | domaine        | Entité `Company` (immuable), objets valeur, `createCompany`, `updateCompany` |
| `domain/company.errors.ts`                                                                                                  | domaine        | `companyNotFound()`, `companyNameTaken()`                                    |
| `application/company.repository.ts`                                                                                         | application    | Port `CompanyRepository` (un type)                                           |
| `application/companies.deps.ts`                                                                                             | application    | Les ports du module : `companies`, `ids`, `clock`                            |
| `application/companies.schemas.ts`                                                                                          | application    | Schémas Zod des entrées, faits avec les objets valeur                        |
| `application/company-lookups.ts`                                                                                            | application    | `findOwnCompany` (404, R152), `assertNameIsFree` (R66)                       |
| `application/use-cases/*.ts`                                                                                                | application    | Un cas d'usage par fichier (list, get, create, update, delete)               |
| `infrastructure/prisma-company.repository.ts`                                                                               | infrastructure | Adaptateur Prisma du port : seul fichier qui parle à la base                 |
| `interface/http/companies.routes.ts`                                                                                        | interface      | Liste des URL                                                                |
| `interface/http/companies.controller.ts`                                                                                    | interface      | HTTP : passe la requête brute au cas d'usage, envoie le succès               |
| `interface/http/companies.presenter.ts`                                                                                     | interface      | Entité → JSON, champ par champ (R82)                                         |
| `interface/http/companies.response-schemas.ts`                                                                              | interface      | La forme des réponses                                                        |
| `companies.module.ts`                                                                                                       | composition    | Donne les vrais adaptateurs aux cas d'usage, renvoie les routes              |
| `companies.test.ts`                                                                                                         | test           | Intégration (vraie base), nommés d'après les règles de `SPEC.md`             |
| `domain/company.test.ts`, `application/use-cases/companies.use-cases.test.ts`, `interface/http/companies.presenter.test.ts` | test           | Unitaires, sans base (R180-R183, R188, R82)                                  |

## Routes (sous `/api/v1`, toutes protégées : `Authorization: Bearer <accessToken>`, sinon 401)

| Méthode  | URL              | Réponse                                       |
| -------- | ---------------- | --------------------------------------------- |
| `GET`    | `/companies`     | 200, liste paginée (`?page=&limit=&city=&q=`) |
| `GET`    | `/companies/:id` | 200, ou 404 `COMPANY_NOT_FOUND`               |
| `POST`   | `/companies`     | 201, ou 400 / 409 `COMPANY_NAME_TAKEN`        |
| `PATCH`  | `/companies/:id` | 200, ou 400 / 404 / 409                       |
| `DELETE` | `/companies/:id` | 200 `{ data: { deleted: true } }`, ou 404     |

Succès : `{ "data", "meta" }`. Erreurs : `{ "code", "message", "fields"?, "details"? }` (SPEC
section 5). Sans jeton : 401 `INVALID_ACCESS_TOKEN`. Un nom déjà pris : 409 `COMPANY_NAME_TAKEN` avec
`details: { name }`.

**Événements** (SPEC R171) : création, modification et suppression réussies publient `company.created`,
`company.updated`, `company.deleted` (`{ userId, companyId, name }`), envoyés au flux en direct du
module `realtime`. Aucun mail.

## Contacts (SPEC R210–R213)

Une personne dans une entreprise (`domain/contact.ts`). Mêmes permissions que les entreprises.

| Méthode  | URL                       | Réponse                                                  |
| -------- | ------------------------- | -------------------------------------------------------- |
| `GET`    | `/companies/:id/contacts` | 200, liste paginée, triée par nom puis prénom            |
| `POST`   | `/companies/:id/contacts` | 201, ou 400 / 404 `COMPANY_NOT_FOUND`                    |
| `GET`    | `/contacts/:id`           | 200, ou 404 `CONTACT_NOT_FOUND`                          |
| `PATCH`  | `/contacts/:id`           | 200 (ne change jamais d'entreprise)                      |
| `DELETE` | `/contacts/:id`           | 200, ou 409 `CONTACT_IN_USE` (nommé sur une candidature) |

Supprimer une entreprise qui a des offres ou des candidatures : 409 `COMPANY_IN_USE`. Sinon ses
contacts partent avec elle. Le module expose des `lookups` (`companyExists`, `companyOfContact`) pour
`offers` et `applications`.
