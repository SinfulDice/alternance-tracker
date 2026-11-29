# État

**Rendu : vendredi 4/12 avant 15 h 13** : lien du dépôt + README par mail (voir `consignes/rendu.md`).

## Où on en est

- `main` (local) contient tout le contenu des 5 PDF du cours (auth, rôles, mails, SSE).
- Branche `feat/core-domain` : lot v1 du cœur métier (contacts, offres, candidatures avec machine à états). 331 tests verts. Pas encore fusionnée.
- Rien n'est poussé.

## Prochaine étape

1. Relire `docs/explications/11-coeur-metier.md` et tester les nouvelles routes dans la console (`pnpm dev:web`).
2. Fusionner `feat/core-domain` dans `main`, puis pousser (sur demande).
3. Ajouter les sections offres / candidatures à la console de test (`apps/web`).
4. Selon le temps avant le rendu : entretiens (R250+) et passage automatique à `interview` (R248).

## Problèmes ouverts

- Ajouter soi-même `ADMIN_EMAIL` / `ADMIN_PASSWORD` dans `apps/api/.env.example` et `.env`.
- Choix marqué ⚠ dans R241 : `no_response` peut repartir vers `viewed`, `interview` ou `rejected` (réponse tardive). À confirmer.
- Préparer pour l'oral la justification de `kind` à la place de `statusCode`.
- Branche `claude/vigilant-hypatia-g3t4j8` : ancien module `offers`, remplacé par `feat/core-domain` ; à supprimer.
