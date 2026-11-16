# web

Squelette Vite + React + TypeScript. Il démarre, et c'est tout : **aucun design n'a été fait exprès**.

Avant d'ajouter le moindre composant, lire la section « Règles front » du `CLAUDE.md` à la racine :
la direction visuelle doit d'abord être écrite dans `apps/web/DESIGN.md` et validée.

```bash
pnpm dev:web   # http://localhost:5173
```

Les appels à `/api/...` sont redirigés vers l'API (`http://localhost:3000`) par le proxy de `vite.config.ts`.
