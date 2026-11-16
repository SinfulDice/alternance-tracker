# offers

**Responsabilité** : les offres d'alternance repérées, qu'on y ait candidaté ou non. Une offre appartient
toujours à une entreprise.

**État** : CRUD des offres terminé (règles R110 à R129 de `SPEC.md`, section 12).

**Entité** : `JobOffer`, table `job_offers` (titre, entreprise, URL de l'annonce, description, type de
contrat, lieu, date de publication, source).

## Fichiers

Même découpage que `companies` (le module de référence).

| Fichier                    | Rôle                                                                     |
| -------------------------- | ------------------------------------------------------------------------ |
| `offers.routes.ts`         | Liste des URL, branche la validation et le controller                    |
| `offers.controller.ts`     | HTTP uniquement : lit la requête, appelle le service, choisit le statut  |
| `offers.service.ts`        | Règles métier (404, entreprise existante, URL unique)                    |
| `offers.presenter.ts`      | Transforme une offre en réponse JSON (`publishedAt` en `AAAA-MM-JJ`)     |
| `offers.repository.ts`     | Seul fichier qui parle à la base (et convertit `AAAA-MM-JJ` en date SQL) |
| `offers.schemas.ts`        | Schémas Zod (entrées, sorties) et types dérivés                          |
| `offers.test.ts`           | Tests d'intégration, nommés d'après les règles de `SPEC.md`              |
| `offers.presenter.test.ts` | Tests unitaires du presenter                                             |

## Routes (sous `/api/v1`)

| Méthode  | URL           | Réponse                                                          |
| -------- | ------------- | ---------------------------------------------------------------- |
| `GET`    | `/offers`     | 200, liste paginée (`?page=&limit=&companyId=&q=`)               |
| `GET`    | `/offers/:id` | 200, ou 404                                                      |
| `POST`   | `/offers`     | 201, ou 400 (dont entreprise inconnue) / 409 (URL déjà utilisée) |
| `PATCH`  | `/offers/:id` | 200, ou 400 / 404 / 409                                          |
| `DELETE` | `/offers/:id` | 204, ou 404                                                      |

## Dépendances

- **Le service de `companies`** (`companyExists`) pour vérifier l'entreprise d'une offre (R112). Jamais son
  repository (R13).
- Dans l'autre sens, `companies` ne connaît pas `offers` : c'est la clé étrangère `ON DELETE RESTRICT` qui
  empêche de supprimer une entreprise qui a des offres (R83), et `companies` traduit ce refus en 409.

## Plus tard

- `POST /offers/import` (extension Chrome + extraction par un LLM local, voir `docs/roadmap.md`).
