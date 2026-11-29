# 8. La console web (`apps/web`)

Une page pour **appeler l'API depuis le navigateur**, à la place de `curl` : pratique pour développer, et
pour la démo à l'oral. Ce n'est **pas** le vrai front : il viendra plus tard, avec un vrai design (voir
« Règles front » dans `CLAUDE.md`). Les règles exactes sont dans `SPEC.md`, section 10 (R100 à R107).

```bash
docker compose up -d   # PostgreSQL + Mailpit
pnpm dev               # l'API, port 3000
pnpm dev:web           # la console : http://localhost:5173
```

## Ce que tu vois

- À gauche, les formulaires : **Santé**, **Compte** (inscription, connexion, profil, refresh, logout),
  **Entreprises** (liste filtrée, création, modification, suppression), **Contacts**, **Offres**,
  **Candidatures** (statut, annulation, historique ; R105, R297), **Événements en direct** (R328,
  document 10), et des liens vers **Swagger** (R331) et **Mailpit**.
- À droite, la **dernière réponse brute** de l'API : méthode, URL, statut, et le JSON exactement comme
  l'API l'a envoyé (R102). Elle reste visible quand tu fais défiler la page.
- En haut, « Connecté en tant que … » ou « Déconnecté ».
- Une erreur s'affiche **à côté du formulaire** concerné : le `code` et le message, et chaque entrée de
  `fields` sous son champ (R106). On voit donc directement le format d'erreur du document 4.

**Aucun design, exprès** (R100) : les styles par défaut du navigateur. `layout.css` ne fait que placer les
choses (colonnes, espacements), sans aucune couleur ni police. Rien ne sera à défaire quand le vrai design
arrivera.

## Pas de CORS : le proxy de Vite (R107)

Un navigateur interdit par défaut à une page de `localhost:5173` de lire les réponses de
`localhost:3000` : c'est une **autre origine** (le port compte). Pour l'autoriser, l'API devrait envoyer
des en-têtes **CORS**, et c'est encore plus délicat avec des cookies.

On évite le problème : la page appelle `/api/v1/...` **sur son propre serveur** (5173), et Vite fait
suivre la requête à l'API (`apps/web/vite.config.ts`, `proxy`). Pour le navigateur, tout vient de la
même origine : pas de CORS, et le cookie de refresh (`path: /api/v1/auth`) part tout seul.

## Les fichiers

```
apps/web/src/
├── main.tsx                   ← démarre React, charge layout.css
├── App.tsx                    ← la page : état (dernière réponse, utilisateur), sections
├── api/
│   ├── statuses.ts            ← le tableau des passages de statut (copie de R241) + son test
│   ├── client.ts              ← LA porte vers l'API (jeton, refresh automatique, listen)
│   ├── client.test.ts         ← ses tests (R102 à R104, R328)
│   ├── sse.ts                 ← parseSse : découpe le texte du flux en messages
│   └── sse.test.ts
├── ui.tsx                     ← petits morceaux partagés (Field, ErrorLine, fieldError…)
├── sections/
│   ├── HealthSection.tsx
│   ├── AccountSection.tsx
│   ├── CompaniesSection.tsx
│   ├── CompanyPicker.tsx      ← menu « entreprise » chargé à la demande (pas d'uuid à taper)
│   ├── ContactsSection.tsx
│   ├── OffersSection.tsx
│   ├── ApplicationsSection.tsx
│   ├── LiveEventsSection.tsx  ← Écouter / Arrêter le flux en direct (document 10)
│   └── LastResponse.tsx
└── layout.css                 ← mise en page seulement
```

## Le cœur : `api/client.ts`

Tous les appels passent par **une seule** fonction, `client.call(method, path, body?)`. C'est elle qui gère
le jeton : aucun composant n'y touche.

### Une « fermeture » pour cacher le jeton

`createApiClient()` (`client.ts:49-163`) crée le client. Le jeton est une **variable locale** de cette
fonction (`:53`) :

```ts
export function createApiClient(fetchFn = fetch) {
  let accessToken: string | null = null;   // personne d'autre ne peut la lire
  async function send(...) { ... accessToken ... }
  return { call, restoreSession, isLoggedIn, onSessionChange };
}
```

Les fonctions renvoyées « se souviennent » de `accessToken`, même après la fin de `createApiClient` : c'est
une **fermeture** (_closure_). Le reste du code ne peut pas lire ni modifier le jeton, seulement appeler
`call`.

`fetchFn` est le `fetch` du navigateur par défaut. Les tests passent un **faux** `fetch` qui imite l'API :
c'est la même idée que le faux mailer du document 7.

### Où est gardé le jeton ? En mémoire (R103)

**Jamais dans `localStorage`.** Tout script qui tourne dans la page peut lire `localStorage`. Si un jour
une faille laissait passer un script malveillant (une **XSS**), il volerait le jeton et pourrait l'utiliser
depuis n'importe où. En mémoire, il disparaît avec la page.

Et le refresh token ? Il est dans un cookie **httpOnly** (document 6) : JavaScript ne peut pas le lire du
tout, le navigateur l'envoie tout seul vers `/api/v1/auth`. D'où, au chargement de la page,
`restoreSession()` : la console appelle `POST /auth/refresh`, et si le cookie est là, elle récupère un
nouvel access token (`App.tsx:58-67`). Tu restes connecté après un rechargement, sans rien stocker.

Vérifié dans le navigateur : après l'inscription, `localStorage`, `sessionStorage` et `document.cookie`
sont **vides**.

### `send` : une requête (`client.ts:63-77`)

- ajoute `content-type: application/json` seulement s'il y a un corps ;
- ajoute `Authorization: Bearer …` seulement pour une route protégée (`isPublic`, `:168-170`) ;
- lit la réponse avec `readJson` (`:184-192`) : `null` si elle est vide, le texte brut si ce n'est pas du
  JSON (une page d'erreur du proxy quand l'API est éteinte, par exemple) ;
- appelle `rememberToken` (`:80-87`) : login, inscription et refresh réussis **donnent** un jeton ;
  logout et refresh raté le **retirent**.

### `call` : le renouvellement automatique (R104, `client.ts:100-108`)

L'access token vit 15 minutes. Quand il a expiré, une route protégée répond `401 INVALID_ACCESS_TOKEN`.
Plutôt que d'afficher l'erreur, la console :

1. appelle `POST /auth/refresh` **une fois** ;
2. si ça marche, **rejoue** la requête avec le nouveau jeton, et c'est cette réponse qui s'affiche ;
3. sinon, passe en « déconnecté » et affiche le 401 d'origine.

Seul `INVALID_ACCESS_TOKEN` déclenche ce mécanisme : un `ACCOUNT_NOT_FOUND` (compte supprimé) ne se
répare pas avec un refresh. Et on ne réessaie **qu'une fois** : pas de boucle infinie si l'API répond
toujours 401.

**Le piège des refresh en parallèle** (`:92-98`). Si deux requêtes expirent en même temps, elles
voudraient chacune faire un refresh. Or l'API fait **tourner** le refresh token (R131) : le premier refresh
le remplace, et le second, envoyé avec l'ancien, est refusé. Résultat : déconnecté. La parade :

```ts
let refreshing: Promise<ApiCall> | null = null;
function refreshOnce() {
  refreshing ??= send('POST', '/auth/refresh').finally(() => {
    refreshing = null;
  });
  return refreshing;
}
```

Le premier qui arrive lance le refresh et range sa **promesse** dans `refreshing`. Les suivants récupèrent
**la même promesse** et attendent le même résultat. `.finally` vide la variable une fois fini. (`??=` :
« affecte seulement si c'est vide », vu au document 4.)

**Essayé pour de vrai** : avec l'API lancée avec des jetons de 3 secondes (`JWT_ACCESS_TTL=3s`), après 4
secondes d'attente, un clic sur `GET /me` donne dans le réseau : `GET /me → 401`, puis
`POST /auth/refresh → 200`, puis `GET /me → 200`. La page affiche le 200, toujours connectée.

### Prévenir la page : `onSessionChange` (`client.ts:158-161`)

Le client garde une liste d'abonnés (le même principe que le bus d'événements du document 7) et les
prévient à chaque connexion ou déconnexion (`setAccessToken`, `:56-60`). `App.tsx:46-53` s'abonne pour
mettre à jour l'en-tête, y compris quand un refresh raté déconnecte la console.

## La page : `App.tsx`

- `App.tsx:18` : **un seul** client pour toute la page.
- `run` (`:36-42`) : la fonction que reçoivent toutes les sections. Elle appelle l'API, range la réponse
  dans `lastCall` (affichée à droite), et retient l'utilisateur si la réponse en contient un (`userIn`,
  `:21-26`).
- **`useState`** garde une valeur entre deux affichages ; la changer redessine la page.
- **`useCallback`** garde **la même** fonction `run` d'un affichage à l'autre (sinon React en recréerait
  une à chaque fois).
- **`useEffect`** lance du code **après** l'affichage : ici, l'abonnement (`:46-53`) et la restauration de
  la session (`:57-66`).
- **`useRef`** (`:57`) : en développement, React lance volontairement chaque `useEffect` **deux fois**
  (`StrictMode`, pour débusquer les bugs). Deux refresh en même temps feraient tourner le cookie deux fois :
  le `ref` garantit que la restauration ne se fait qu'une fois.

- **`key={user?.id ?? 'logged-out'}`** sur `<CompaniesSection>` (et une clé du même genre sur `<LiveEventsSection>`, qui coupe ainsi le flux à
  la déconnexion) : quand la `key` d'un composant change,
  React le **jette et en recrée un neuf**. Après un logout, ou si quelqu'un d'autre se connecte, la section
  repart vide : on ne voit jamais les entreprises du compte précédent. (Défaut trouvé en relisant le code
  avant la PR, et vérifié dans le navigateur : 8 lignes avant le logout, 0 après.)

## Les sections

**Formulaires « non contrôlés ».** Les champs ne sont pas reliés à un `useState` : à l'envoi, on lit tout
le formulaire d'un coup avec `new FormData(form)` et `Object.fromEntries` (`AccountSection.tsx`). Plus
court, et suffisant pour un outil de test.

**Chaque formulaire garde sa dernière réponse** (`const [call, setCall] = useState(...)`) pour afficher
ses erreurs (R106), avec les petits composants de `ui.tsx` :

- `fieldError(call, 'name')` (`ui.tsx:8-12`) : le message de `fields.name`, s'il y en a un ;
- `<Field>` (`:14-30`) : un libellé, le champ, et le message d'erreur dessous ;
- `<ErrorLine>` (`:33-43`) : `COMPANY_NAME_TAKEN : A company named "Acme" already exists`.

**`CompaniesSection.tsx`** :

- `list` (`:31-45`) : construit `?city=Bordeaux&q=…` avec `URLSearchParams`, en laissant de côté les filtres
  vides.
- Le tableau est mis à jour **à partir des réponses** de création, modification et suppression
  (`saved`, `:56-62` ; `remove`, `:47-54`), sans recharger la liste : sinon, la « dernière réponse »
  affichée serait celle de la liste, pas celle de ton action.
  `changeTotal` (`:64-67`) ajuste aussi « N au total » (+1 à la création, −1 à la suppression).
- `CompanyForm` (`:149`) sert à la fois à créer et à modifier. **`key={editing?.id ?? 'new'}`** (`:138`) :
  quand la `key` d'un composant change, React le **jette et en recrée un neuf**. Cliquer « Modifier » donne
  donc un formulaire prérempli, et « Annuler » un formulaire vide.
- À l'envoi (`:162-182`), un champ vide n'est **pas envoyé** à la création, mais vaut **`null`** à la
  modification (`:172`), ce qui l'efface (R65, R105).
- `const formElement = event.currentTarget` (`:165`) est gardé **avant** le `await` : une fois l'événement
  terminé, React vide `event.currentTarget`. Il sert à vider le formulaire après une création réussie.

**Contacts, offres, candidatures** (ajoutés le 2026-11-29) reprennent la même recette, avec deux aides de
`ui.tsx` : `bodyFrom` (`ui.tsx:63`), la règle « vide = absent à la création, `null` à la modification »
écrite une seule fois, et `<Choices>` (`:78`), un menu pour les listes fermées (`contractType`, `channel`…).

- `CompanyPicker.tsx` : un `<select name="companyId">` rempli par `GET /companies?limit=100` quand on clique
  « Charger les entreprises » (`:27`). Il prévient la section (`onLoaded`, `:32`) : les tableaux affichent
  alors le **nom** de l'entreprise au lieu de son id.
- `ApplicationsSection.tsx` :
  - `ApplicationForm` (`:292`) : choisir l'entreprise charge **ses** offres ouvertes et **ses** contacts
    (`companyChosen`, `:305`). On ne peut donc pas choisir l'offre d'une autre entreprise (l'API la
    refuserait de toute façon, R231).
  - `SelectedApplication` (`:168`) : le menu « Nouveau statut » ne propose que les passages permis
    (`nextStatuses`, `:186`, depuis `api/statuses.ts`). La `key={application.status}` (`:226`) recrée le
    formulaire après chaque changement, donc le menu se met à jour. Changer et annuler renvoient tous deux
    la candidature à jour : `afterMove` (`:194`) la remet dans le tableau et recharge l'historique s'il est
    ouvert.
  - `changed` (`:70`) remonte la candidature modifiée en tête du tableau, comme l'API la trie (R234).
- **Le tableau des statuts est recopié** dans `api/statuses.ts` : c'est une duplication assumée. La console
  s'en sert seulement pour proposer les bons choix ; l'API reste juge (un passage refusé répond toujours
  409, affiché tel quel). Si R241 change, il faut changer les deux.

## Les tests

`client.test.ts` teste le client **seul**, avec un faux `fetch` qui répond comme l'API et note chaque
requête. 12 tests :

- **R102** : le statut et le JSON reviennent tels quels, et `content-type` n'est envoyé qu'avec un corps.
- **R103** : le jeton du login part en `Bearer` vers les routes protégées, jamais vers `/auth`, et rien n'est
  écrit dans `localStorage`. Ce dernier point est vérifié avec `vi.stubGlobal`, qui remplace
  `localStorage` par un espion. `restoreSession` récupère un jeton, et le logout l'oublie.
- **R104** : le refresh puis la requête rejouée, le refresh raté, un seul essai, pas de refresh pour un
  autre 401, et **un seul refresh** pour deux requêtes expirées en même temps.

`statuses.test.ts` vérifie le menu des statuts (R105, R240, R241).

Le reste (l'affichage, les formulaires) est vérifié à la main dans un vrai navigateur, avec Playwright :
un parcours de 17 étapes, plus des captures en ordinateur et en mobile (pas de défilement horizontal).
Ce parcours a trouvé deux défauts, corrigés : le formulaire de création ne se vidait pas, et la colonne de
droite disparaissait au défilement.

## À retenir pour l'oral

- « La console passe par le proxy de Vite : même origine, donc pas de CORS, et le cookie de refresh
  fonctionne tel quel. »
- « L'access token est en mémoire, jamais dans `localStorage`, à cause des XSS. Après un rechargement, la
  console le récupère grâce au cookie httpOnly. »
- « Quand le jeton expire, le client fait un refresh puis rejoue la requête. Un seul refresh à la fois, sinon
  la rotation du refresh token déconnecterait l'utilisateur. »

Le 2026-11-29, un second parcours Playwright a testé les nouvelles sections : inscription, entreprise,
contact, offre (date du jour de publication), candidature liée à l'offre et au contact, `draft → sent`
avec commentaire, historique, annulation, seconde annulation (409 `NOTHING_TO_UNDO`), suppression d'une
offre utilisée (409 `OFFER_IN_USE`), clôture d'une offre.
