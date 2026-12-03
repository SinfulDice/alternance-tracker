# État

**Rendu : vendredi 4/12 avant 15 h 13** : lien du dépôt + README par mail (voir `consignes/rendu.md`).

## Où on en est

- `main` (local) = lot v1 du cœur métier + Swagger + console complète. Branche `feat/core-domain` : en plus, lot v2 (2026-12-03, non commité au départ) : module `interviews`, R248 (événement entre contextes), R249 + planificateur R290. 381 tests verts.
- Grille de notation retranscrite : `consignes/notation.md`. Pas d'oral : le README (« Points techniques ») porte chaque critère.
- Branche `feat/front` (depuis `feat/core-domain`) : le vrai front `apps/front` (SPEC section 19, R400–R415, direction « Nuit »), vérifié avec Playwright (ordinateur, mobile, direct). 409 tests verts. Rien n’est poussé.

## Prochaine étape

1. Relire les règles « à relire » du SPEC : section 18 (Swagger), R105 et R297 (console), choix ⚠ de R241.
2. Front testé dans Chrome le 2026-12-03 (OK). Reste : `http://localhost:3000/api/v1/docs`, la console (`pnpm dev:web`) et le parcours qu'un correcteur suivrait depuis le README.
3. Fusionner `feat/front` si le front entre dans le rendu ; pousser (sur demande) avant vendredi, puis envoyer le lien + README (`consignes/rendu.md`).
4. Console web : pas encore de section Entretiens (non demandé par R297 pour le lot v2).

## Problèmes ouverts

- « à venir » (R408) affiche les entretiens des candidatures refusées : filtrer les terminées ? (nouvelle règle à décider)

- Ajouter soi-même `ADMIN_EMAIL` / `ADMIN_PASSWORD` dans `apps/api/.env.example` et `.env`.
- Choix ⚠ de R241 : `no_response` peut repartir vers `viewed`, `interview` ou `rejected`. À confirmer.
- Rendu sans oral : le README (section « Points techniques ») doit montrer chaque critère de `consignes/notation.md`.
- Branche `claude/vigilant-hypatia-g3t4j8` : ancien module `offers`, remplacée ; à supprimer.
