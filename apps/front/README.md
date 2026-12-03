# apps/front : le vrai front

Interface pour suivre ses candidatures au quotidien (SPEC section 19, R400–R415). Direction visuelle :
[`DESIGN.md`](DESIGN.md) (« Nuit »). La console de test (`apps/web`) reste à part pour essayer l'API.

```bash
pnpm dev            # l'API (port 3000)
pnpm dev:front      # http://localhost:5174
```

| Dossier        | Contenu                                                                       |
| -------------- | ----------------------------------------------------------------------------- |
| `src/api/`     | le client (copie de celui de la console), les appels typés, les erreurs FR    |
| `src/domain/`  | logique pure, testée : colonnes du kanban, statuts, droits, dates             |
| `src/screens/` | connexion, accueil (à venir + kanban), fiche, nouvelle candidature, en direct |
| `src/ui/`      | composants partagés : champ, panneau latéral, pastille, icônes                |
| `src/styles/`  | `tokens.css` (toutes les valeurs, R401) et `app.css`                          |

Explication du code : `docs/explications/14-front.md`.
