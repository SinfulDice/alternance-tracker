# 14. Le front (`apps/front`)

Le vrai front, à côté de la console de test. Règles : SPEC section 19 (R400–R415). Direction visuelle :
`apps/front/DESIGN.md`. Chemins relatifs à `apps/front/src/`.

## L'idée générale

Une seule page React, sans routeur ni bibliothèque d'interface. Trois états, décidés dans `App.tsx:13` :

- on ne sait pas encore si l'utilisateur est connecté (`undefined`) ;
- déconnecté (`null`) → l'écran de connexion ;
- connecté (un `Me`) → l'accueil : bande « à venir » + kanban, et par-dessus la fiche ou le formulaire.

Au chargement, `App.tsx:19` appelle `client.restoreSession()` : le cookie httpOnly du refresh token
(s'il existe) donne un nouvel access token, gardé **en mémoire** seulement (R403, même raison que la
console : un script injecté ne peut pas le voler dans `localStorage`). `App.tsx:24` écoute le client :
s'il perd la session (refresh refusé, déconnexion), on revient à l'écran de connexion.

## Les couches du front

Même idée que l'API, en plus léger : la logique qui ne dépend ni de React ni du réseau est à part, et
testée seule.

| Dossier    | Rôle                                              | Exemple                                    |
| ---------- | ------------------------------------------------- | ------------------------------------------ |
| `domain/`  | fonctions pures : rien à simuler pour les tester  | `groupByColumn` (`domain/board.ts:37`)     |
| `api/`     | parler à l'API, traduire ses erreurs              | `api.changeStatus` (`api/endpoints.ts:63`) |
| `ui/`      | petits composants réutilisés, sans logique métier | `Field` (`ui/Field.tsx:9`)                 |
| `screens/` | les écrans : assemblent les trois autres          | `Home` (`screens/Home.tsx:31`)             |

### `api/` : un client, des appels typés, des erreurs en français

- `api/client.ts` est une **copie** du client de la console (R403) : jeton en mémoire, un seul refresh
  partagé si plusieurs requêtes expirent en même temps (`refreshOnce`), rejeu de la requête. Copie
  plutôt que paquet partagé : les deux apps restent indépendantes, et la console ne bouge pas.
- `api/endpoints.ts:63` : un objet `api` avec une fonction par route utilisée. Chacune renvoie le `data`
  d'un succès ou **lance** une `ApiError` (`api/endpoints.ts:14`). Les écrans écrivent donc
  `try { await api.undo(id) } catch (e) { … }`, sans jamais regarder un statut HTTP.
- `api/errors.ts:40` : `toFrench` traduit le `code` de l'API (`INVALID_CREDENTIALS` → « E-mail ou mot
  de passe incorrect. ») et chaque code de `fields` (`too_small` → « Trop court. »), R404. Un seul
  endroit : tous les écrans disent la même chose.

### `domain/` : le kanban sans React

`domain/board.ts:37` `groupByColumn` reçoit des cartes et renvoie une `Map` colonne → cartes, la plus
récemment bougée en premier. Les trois statuts finaux vont dans « terminées » (R406). `sinceLabel`
(`domain/board.ts:50`) donne « aujourd'hui », « hier » ou « 4 j ». Le droit d'écrire est une ligne :
`canWrite` (`domain/session.ts:5`) regarde si `/me` contient `APPLICATION_WRITE` (R412). Le compte de
démo ne l'a pas : les boutons d'écriture ne sont pas affichés. L'API refuserait de toute façon (403),
le front évite seulement de proposer une action impossible.

## L'accueil, la fiche, l'adresse

`screens/Home.tsx:31` charge en parallèle les candidatures, entreprises, offres et entretiens à venir
(`Promise.all`). Les candidatures de l'API ne contiennent que `companyId` et `offerId` : le front fait
la jointure lui-même avec deux `Map` (id → entreprise, id → offre).

Un compteur `version` est incrémenté après chaque changement. Comme l'effet de chargement dépend de
`version`, l'incrémenter recharge tout ; la fiche ouverte reçoit aussi `version` et se recharge.

La fiche ouverte vient de l'**adresse** (`screens/Home.tsx:58`) : `#/applications/<id>`. Avantages :
le bouton « retour » du navigateur la ferme, on peut copier le lien, et une carte du kanban est un
simple lien `<a href="#/applications/…">`, accessible au clavier sans code en plus. `useHash`
(`screens/useHash.ts:7`) suit `window.location.hash`.

## En direct (R411)

`screens/useLive.ts:13` ouvre le flux SSE `/events` (section 17) avec le client, comme la console. Chaque
événement `application.*` ou `interview.*` (`screens/useLive.ts:5`) appelle `reload`. Exemple concret :
ajouter un entretien à une candidature envoyée → l'API publie `interview.scheduled` → le module
`applications` la passe à `interview` et publie `application.status_changed` (R248) → le front reçoit
l'événement et la carte change de colonne. Si le serveur ferme le flux, le hook le rouvre 5 s plus tard.

Piège évité : `onChange` change à chaque rendu. Si l'effet en dépendait, il fermerait et rouvrirait le
flux à chaque rendu. On garde la dernière version dans une `ref` (`latest.current`) et l'effet ne
tourne qu'une fois. Même astuce dans `ui/Panel.tsx:23` pour `Échap`.

## Le style (R401)

Toutes les valeurs (couleurs, tailles, espacements) sont des variables CSS dans `styles/tokens.css`.
`app.css` n'utilise que `var(--…)`. Changer l'ambre, c'est changer **une** ligne. La couleur d'un statut
passe par une variable posée sur l'élément : `statusStyle` (`ui/StatusPill.tsx:5`) écrit
`--status-color: var(--status-offer)`, et le CSS dessine la barre de gauche de la carte avec
`var(--status-color)`.

Seule exception : `@media (max-width: 719px)`. Une variable CSS ne marche pas dans une media query, donc
720 px y est écrit en dur, avec un commentaire.

## Tests

`pnpm --filter front test` : le client (R403, recopiés de la console), le flux SSE, les colonnes et
libellés (R406, R407, R410), les erreurs en français (R404), la lecture seule (R412). Les écrans sont
vérifiés à la main avec Playwright, sur ordinateur et sur mobile (R415).

## À retenir

- Logique pure dans `domain/`, testée sans navigateur ; les écrans ne font qu'assembler.
- Un seul client, un seul endroit pour traduire les erreurs.
- L'adresse porte l'état « quelle fiche est ouverte » : retour, lien et clavier sont gratuits.
- Le flux SSE recharge les données : le front n'a pas à deviner ce que l'API a changé.
