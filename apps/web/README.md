# web

**Console de test de l'API** (SPEC section 10) : une page pour appeler l'API depuis le navigateur, à la
place de `curl`. Ce n'est **pas** le vrai front.

**Aucun design, exprès** (R100) : styles par défaut du navigateur, `src/layout.css` ne fait que la mise en
page. Le vrai front suivra la méthode des « Règles front » du `CLAUDE.md` à la racine (références visuelles,
puis `apps/web/DESIGN.md` validé avant de coder).

```bash
pnpm dev               # l'API (port 3000), à lancer d'abord
pnpm dev:web           # la console : http://localhost:5173
pnpm --filter web test # tests du client (R102 à R104)
```

| Fichier             | Rôle                                                                          |
| ------------------- | ----------------------------------------------------------------------------- |
| `src/api/client.ts` | La seule porte vers l'API : jeton en mémoire, refresh automatique (R102-R104) |
| `src/App.tsx`       | La page : dernière réponse, utilisateur connecté, sections                    |
| `src/sections/`     | Santé, Compte, Entreprises, Dernière réponse                                  |
| `src/ui.tsx`        | Champ avec son erreur, ligne d'erreur, petits utilitaires                     |
| `src/layout.css`    | Mise en page seulement (colonnes, espacements)                                |

Les appels à `/api/...` sont redirigés vers l'API (`http://localhost:3000`) par le proxy de
`vite.config.ts` : même origine pour le navigateur, donc pas de CORS (R107).

Explication détaillée : `docs/explications/08-console-web.md`.
