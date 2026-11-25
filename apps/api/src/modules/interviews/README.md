# interviews

**État** : pas de code. Dossier réservé.

**Responsabilité** : les entretiens liés à une candidature.

**Entités** : `Interview` (candidature, date et heure, type : téléphone / visio / sur place, interlocuteur,
lieu ou lien, notes de préparation, compte rendu).

**Futures routes**

- `GET /applications/:id/interviews`, `POST /applications/:id/interviews`
- `GET /interviews` (à venir, triés par date), `PATCH /interviews/:id`, `DELETE /interviews/:id`
- Plus tard : `GET /interviews.ics` (export calendrier)

**Dépendances** : `applications`, par un port déclaré ici et branché dans `app.ts` (R13).
