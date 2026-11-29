# État

**Rendu : vendredi 4/12 avant 15 h 13** : lien du dépôt + README par mail (voir `consignes/rendu.md`).

## Où on en est

- `main` (local) = lot v1 du cœur métier + Swagger + console complète. Branche de travail `feat/core-domain`, au même point. 340 tests verts.
- Grille de notation lue : Swagger, « core / contextes » et console ajoutés pour viser le maximum.
- Rien n'est poussé.

## Prochaine étape

1. Relire les règles « à relire » du SPEC : section 18 (Swagger), R105 et R297 (console), choix ⚠ de R241.
2. Essayer `http://localhost:3000/api/v1/docs` et la console (`pnpm dev:web`) ; préparer la démo de l'oral.
3. Pousser (sur demande) avant vendredi, puis envoyer le lien + README (`consignes/rendu.md`).
4. S'il reste du temps : entretiens (R250+) et passage automatique à `interview` (R248).

## Problèmes ouverts

- Ajouter soi-même `ADMIN_EMAIL` / `ADMIN_PASSWORD` dans `apps/api/.env.example` et `.env`.
- Choix ⚠ de R241 : `no_response` peut repartir vers `viewed`, `interview` ou `rejected`. À confirmer.
- Préparer pour l'oral : `kind` à la place de `statusCode`, `shared/` = core, pourquoi Fastify ne valide pas avec les schémas Swagger.
- Branche `claude/vigilant-hypatia-g3t4j8` : ancien module `offers`, remplacée ; à supprimer.
