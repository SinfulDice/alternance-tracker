# 12. La documentation de l'API : OpenAPI et Swagger

Les règles exactes sont dans `SPEC.md`, section 18 (R330 à R334). Chemins relatifs à `apps/api/src/`.

## Ce que c'est

- **OpenAPI** : un format standard (un gros JSON) qui décrit une API : ses routes, ce qu'elles attendent,
  ce qu'elles répondent. Ici : `GET /api/v1/docs/json`.
- **Swagger UI** : une page web qui lit ce JSON et l'affiche, avec un bouton « Try it out » pour appeler
  chaque route. Ici : http://localhost:3000/api/v1/docs (ou le lien de la console).

Pour appeler une route protégée depuis Swagger : `POST /auth/login`, copier l'`accessToken`, bouton
**Authorize** en haut, le coller.

## Une seule source : les schémas Zod

On aurait pu écrire la doc à la main. Elle aurait fini par mentir : un champ ajouté dans le code et oublié
dans la doc. Ici, la doc est **calculée** à partir des schémas qui servent déjà :

- les schémas d'**entrée** des cas d'usage (`createApplicationSchema`…), qui valident vraiment les requêtes ;
- les schémas de **réponse** (`applicationResponseSchema`…), avec lesquels les tests vérifient les réponses.

Zod 4 sait se traduire en JSON Schema : `z.toJSONSchema(schema)` (`shared/interface/http/openapi.ts:17`).
`io: 'input'` décrit ce que le client **envoie** (avant les `transform` et les valeurs par défaut) ;
`unrepresentable: 'any'` évite une erreur sur ce que JSON Schema ne sait pas dire (une `transform`).

## Décrire une route : `describeRoute`

`describeRoute` (`openapi.ts:71`) prend une description courte et renvoie le `{ schema }` que Fastify
attend en deuxième argument d'une route :

```ts
app.post(
  '/:id/status',
  describeRoute({
    tag, // le module : les routes sont groupées par module dans Swagger UI
    summary: 'Move to another status, following the state machine (R241)',
    params: applicationIdParamsSchema, // les MÊMES schémas que le cas d'usage
    body: changeStatusSchema,
    success: { data: applicationResponseSchema },
    errors: [400, 403, 404, 409],
  }),
  controller.changeStatus,
);
```

(`modules/applications/interface/http/applications.routes.ts:80`). La fonction ajoute toute seule :

- l'enveloppe `{ data, meta }` autour de la réponse (R36), en tableau si `list: true` ;
- le format d'erreur `{ code, message, fields?, details? }` pour chaque statut d'erreur (R27) ;
- le 401 et le cadenas `bearer` pour toute route qui n'est pas `public` (`:88`).

La description est **à côté de la route**, dans `interface/http/` (R334) : le domaine et les cas d'usage ne
savent pas qu'OpenAPI existe. Le flux SSE, qui ne répond pas du JSON, a sa variante `describeStream`
(`:108`).

## Le branchement : `registerApiDocs` (`app.ts:102`)

- `@fastify/swagger` écoute l'ajout de chaque route et construit le document. Il est donc enregistré
  **avant** les routes (`app.ts:50`).
- `transform` (`:124`) enlève le `/` final : un module monté sous `/offers` déclare `/`, ce qui donnerait
  `/api/v1/offers/`.
- `@fastify/swagger-ui` sert la page sous `/api/v1/docs` (`:129`).

### Le piège évité (R333)

Quand une route a un `schema`, Fastify s'en sert **aussi** pour valider l'entrée (avec Ajv) et pour
filtrer la sortie. Ça aurait changé l'API sans qu'on le voie :

- une erreur de validation aurait eu le format de Fastify, pas `{ code: 'VALIDATION_ERROR', fields }` ;
- la validation aurait été faite deux fois, à deux endroits, avec deux résultats possibles.

D'où les deux lignes `app.ts:106-107` : le « validateur » accepte tout et le « sérialiseur » fait un simple
`JSON.stringify`. Les schémas **documentent seulement** ; la validation reste dans les cas d'usage (R38).
Un test le vérifie (`shared/interface/http/openapi.test.ts`, R333) : même requête invalide, même réponse
qu'avant.

## Les tests (`shared/interface/http/openapi.test.ts`)

Le plus utile : la liste des routes vient de **Fastify lui-même** (le hook `onRoute`), pas d'une liste
écrite à la main. Si quelqu'un ajoute une route sans `describeRoute`, le test R330 échoue en la nommant.

## Questions fréquentes

- _Pourquoi pas une doc écrite à la main ?_ Elle se désynchronise. Ici, changer un schéma Zod change la doc.
- _Pourquoi ne pas laisser Fastify valider avec ces schémas ?_ Une seule validation, dans les cas d'usage,
  avec nos codes d'erreur ; et le domaine ne dépend pas de Fastify.
