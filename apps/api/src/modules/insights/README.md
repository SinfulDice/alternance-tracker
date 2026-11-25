# insights

**État** : pas de code. Dossier réservé.

**Responsabilité** : les statistiques. **Lecture seule** : ce module ne crée et ne modifie jamais rien.

**Entités** : aucune. Il calcule à partir des données des autres modules.

**Futures routes**

- `GET /insights/summary` : nombre de candidatures par statut, taux de réponse, délai moyen de réponse
- `GET /insights/timeline` : candidatures envoyées par semaine
- `GET /insights/today` : ce qu'il y a à faire aujourd'hui (relances, entretiens)

**Dépendances** : `applications`, `interviews` et `reminders`, par des ports déclarés ici et branchés dans
`app.ts` (R13).
