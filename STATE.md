# État

**Rendu : vendredi 4/12 avant 15 h 13** : lien du dépôt + README par mail (voir `consignes/rendu.md`).

## Où on en est

- Branche `feat/course-pdfs` (partie de `feat/roles`) : tout le contenu des 5 PDF du cours est codé, testé et documenté. 256 tests verts.
- Rien n'est poussé ni fusionné.

## Prochaine étape

1. Relire les nouvelles règles du SPEC (sections 5, 11, 13, 16, 17 ; notamment R137, R315, R323) et tester la section « Événements en direct » dans le navigateur.
2. Fusionner `feat/roles` / `feat/course-pdfs`, puis pousser (sur demande).
3. Faire valider la section 15 du SPEC (cœur métier, `feat/core-domain`), puis le module `offers`.

## Problèmes ouverts

- Ajouter soi-même `ADMIN_EMAIL` / `ADMIN_PASSWORD` dans `apps/api/.env.example` et `.env`.
- Décisions en attente du SPEC section 12 (entreprise supprimée avec candidatures, évolutions de l'auth).
- Préparer pour l'oral la justification de `kind` à la place de `statusCode`.
- Branche `claude/vigilant-hypatia-g3t4j8` : module `offers` écrit avant l'auth, à adapter.
