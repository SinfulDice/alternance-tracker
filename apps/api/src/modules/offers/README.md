# offers

**État** : pas de code. Dossier réservé.

**Responsabilité** : les offres d'alternance repérées, qu'on y ait candidaté ou non.

**Entités** : `JobOffer` (titre, entreprise, URL de l'annonce, description, type de contrat, lieu,
date de publication, source).

**Futures routes**

- `GET /offers` (pagination, filtres par entreprise et par mot-clé), `GET /offers/:id`
- `POST /offers`, `PATCH /offers/:id`, `DELETE /offers/:id`
- Plus tard : `POST /offers/import` (extension Chrome + extraction par un LLM local, voir `docs/roadmap.md`)

**Dépendances** : `companies` (une offre appartient à une entreprise), par un port déclaré ici et branché
dans `app.ts` (R13).
