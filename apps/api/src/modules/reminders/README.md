# reminders

**État** : pas de code. Dossier réservé.

**Responsabilité** : les relances à faire (« relancer Garonne Digital le 3 décembre »).

**Entités** : `Reminder` (candidature, date prévue, message, fait ou non).

**Futures routes**

- `GET /reminders` (filtres : à faire, en retard), `POST /reminders`
- `PATCH /reminders/:id`, `POST /reminders/:id/done`, `DELETE /reminders/:id`

**Plus tard** : création automatique des relances par une tâche planifiée (`src/jobs/`) qui réagit aux
événements des candidatures (`src/shared/events/`), par exemple « envoyée depuis 10 jours sans réponse ».

**Dépendances** : `applications`, par un port déclaré ici et branché dans `app.ts` (R13).
