# applications

**État** : pas de code. Dossier réservé.

**Responsabilité** : les candidatures et leur avancement. C'est le cœur du produit.

**Entités** : `Application` (entreprise, offre éventuelle, statut, date d'envoi, canal, notes) et
`StatusHistory` (chaque changement de statut : ancien, nouveau, date, commentaire).

**Futures routes**

- `GET /applications` (pagination, filtre par statut), `GET /applications/:id`
- `POST /applications`, `PATCH /applications/:id`, `DELETE /applications/:id`
- `POST /applications/:id/status` : change le statut en respectant la machine à états
- `GET /applications/:id/history`

**À retenir** : le statut ne se modifie jamais par un simple `PATCH`. Il passe par la machine à états
décrite dans `docs/domain.md`, et chaque changement écrit une ligne dans `StatusHistory`.

**Dépendances** : `companies` et `offers`, par des ports déclarés ici et branchés dans `app.ts` (R13).
