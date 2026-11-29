# offers

**État** : codé (SPEC R200–R205, R220–R225). Explication : `docs/explications/11-coeur-metier.md`.

**Responsabilité** : les offres d'alternance repérées, qu'on y ait candidaté ou non.

**Entité** : `Offer` (`domain/offer.ts`) : titre, entreprise, URL, lieu, type de contrat, télétravail,
source, date de publication (un jour `YYYY-MM-DD`), description, `closed`.

## Routes (sous `/api/v1`, protégées ; `OFFER_READ` / `OFFER_WRITE`)

| Méthode  | URL           | Réponse                                                               |
| -------- | ------------- | --------------------------------------------------------------------- |
| `GET`    | `/offers`     | 200, liste paginée (`?page=&limit=&companyId=&q=&closed=`)            |
| `GET`    | `/offers/:id` | 200, ou 404 `OFFER_NOT_FOUND`                                         |
| `POST`   | `/offers`     | 201, ou 400 / 404 `COMPANY_NOT_FOUND`                                 |
| `PATCH`  | `/offers/:id` | 200, ou 400 (dont `companyId` : une offre ne change pas d'entreprise) |
| `DELETE` | `/offers/:id` | 200 `{ deleted: true }`, 404, ou 409 `OFFER_IN_USE` (candidature)     |

**Dépendances** : `companies`, par le port `CompanyLookup` (`application/company-lookup.ts`), branché
dans `app.ts`. Expose `lookups.companyOfOffer` pour `applications`.

## Plus tard

- `POST /offers/import` (extension Chrome + extraction par un LLM local, voir `docs/roadmap.md`).
