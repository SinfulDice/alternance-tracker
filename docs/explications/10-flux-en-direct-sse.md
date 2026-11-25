# 10. Le flux en direct (Server-Sent Events)

Le module `apps/api/src/modules/realtime/` et la section « Événements en direct » de la console. Les
règles exactes sont dans `SPEC.md`, section 17 (R320 à R328). Ça s'appuie sur le bus d'événements du
document 7.

## Le problème

Une API classique ne parle que quand on lui demande : le navigateur envoie une requête, il reçoit une
réponse, c'est fini. Pour savoir qu'une entreprise a été créée dans un autre onglet, il faudrait
redemander toutes les 5 secondes (_polling_) : beaucoup de requêtes pour rien.

## La solution du cours : SSE

**Server-Sent Events** (« événements envoyés par le serveur ») : le navigateur ouvre **une** requête, et
le serveur ne la termine pas. Il garde la connexion ouverte et écrit un message chaque fois qu'il se passe
quelque chose. C'est du texte simple, dans un format fixé par le standard :

```
event: company.created
data: {"companyId":"…","name":"Acme"}

: ping

```

- `event:` donne le nom du message, `data:` son contenu (ici du JSON) ;
- une **ligne vide** termine un message ;
- une ligne qui commence par `:` est un commentaire, que les clients ignorent. On s'en sert comme
  « battement de cœur » (R325).

SSE ne va que **dans un sens** (serveur → navigateur). Pour l'autre sens, le navigateur fait des requêtes
normales. Si on avait besoin des deux sens en même temps (un chat, un jeu), on prendrait des WebSockets.

## Ce que fait la route

`GET /api/v1/events`, protégée comme les autres (R320) : sans jeton 401, compte suspendu 403.

1. Réponse `200` avec l'en-tête `content-type: text/event-stream`, et la connexion reste ouverte.
2. Premier message : `event: ready` (R321). Le client sait que l'écoute a commencé.
3. Ensuite, **seulement les événements de l'utilisateur connecté** (R322) :

   | Événement                | `data` envoyé         |
   | ------------------------ | --------------------- |
   | `company.created`        | `{ companyId, name }` |
   | `company.updated`        | `{ companyId, name }` |
   | `company.deleted`        | `{ companyId, name }` |
   | `user.updated`           | `{ name }`            |
   | `user.role_changed`      | `{ role }`            |
   | `session.reuse_detected` | `{ at }` (date ISO)   |

   L'inscription et la connexion ne sont pas transmises, et l'email jamais.

4. `: ping` toutes les 25 secondes (R325) : certains proxys coupent une connexion silencieuse.
5. Si le compte est suspendu, le flux envoie `user.role_changed` (`{ role: "suspended" }`) puis se ferme
   (R324).

Essayer avec `curl` (`-N` affiche au fur et à mesure, sans attendre la fin) :

```bash
curl -N http://localhost:3000/api/v1/events -H "authorization: Bearer <accessToken>"
```

puis créer une entreprise dans un autre terminal : le message arrive tout de suite.

## Le code, couche par couche

```
realtime/
├── application/
│   ├── live-events.ts               quels événements partent, avec quels champs (fonctions pures)
│   └── use-cases/watch-events.ts    s'abonner au bus pour UN acteur, filtrer, envoyer
├── interface/http/
│   ├── sse.ts                       le format texte SSE
│   └── realtime.routes.ts           la route : garder la réponse ouverte, écrire, nettoyer
└── realtime.module.ts               la composition
```

### `application/live-events.ts` : le tri

- `:20-27` : `TRANSLATIONS`, la table de R322 écrite en code. Pour chaque événement transmis, une petite
  fonction qui **choisit les champs**. `({ companyId, name }) => ({ companyId, name })` prend le payload
  (avec la _déstructuration_ : on sort `companyId` et `name` de l'objet) et renvoie un nouvel objet avec
  seulement ces deux champs. Pourquoi ne pas envoyer tout le payload ? Parce qu'il contient l'email pour
  certains événements, et qu'il pourrait grossir un jour : on ne veut rien laisser fuiter par accident.
- `:18` : le type `{ [Name in EventName]?: … }` veut dire « un objet dont les clés **peuvent** être des
  noms d'événement (le `?`), chacune avec une fonction qui reçoit **le bon payload** ». Si on se trompe de
  champ (`({ email }) => …` pour `company.created`), TypeScript refuse.
- `:30` : `LIVE_EVENT_NAMES`, la liste des noms de la table (`Object.keys`).
- `:33-40` : `toLiveEvent(name, payload)` renvoie `{ userId, event, data }`, ou `null` si l'événement
  n'est pas transmis.
- `:43-45` : `closesStream(live)` dit si ce message doit fermer le flux (suspension, R324).

**Pourquoi dans `application/` et pas dans `domain/` ?** Ce sont des fonctions pures, elles auraient leur
place dans le domaine. Mais elles lisent le catalogue `AppEvents`, qui est un type de `shared/application/`,
et le domaine n'a le droit d'importer que le domaine (R12). D'où R327.

### `application/use-cases/watch-events.ts` : le cas d'usage

`makeWatchEvents({ events })` (`:27`) reçoit le port `EventSubscriber` (pas le bus lui-même : en test, on
lui donne un faux bus en mémoire, `test/fakes/in-memory-bus.ts`).

`watchEvents(actor, stream, onError)` (`:28-48`) :

- `:33-44` : un `subscribe` par événement de la table ;
- `:38` : le **filtre d'isolation** : un message dont le `userId` n'est pas celui de l'acteur est ignoré
  (R150). Tous les flux ouverts écoutent le même bus, c'est ici qu'on trie ;
- `:39-40` : il appelle `stream.send(live)`, puis `stream.close()` si c'est une suspension ;
- `:45-47` : il renvoie la fonction qui **se désabonne de tout** (R326).

`stream` (`LiveStream`) n'est que deux fonctions, `send` et `close`. Le cas d'usage ne sait pas que c'est
du HTTP, ni ce qu'est le format SSE : il pourrait servir tel quel pour des WebSockets.

Pas de `requirePermission` (R323) : n'importe quel compte actif peut écouter **ses** événements, y compris
le compte démo. Un compte suspendu est déjà refusé par le hook d'authentification.

### `interface/http/sse.ts` : le format

`sseMessage(event, data)` fabrique `event: …\ndata: {…}\n\n`, et `SSE_PING` vaut `': ping\n\n'`. Séparés
de la route pour être testés seuls (`sse.test.ts`).

### `interface/http/realtime.routes.ts` : la route

D'habitude, un controller appelle `sendData` et Fastify envoie la réponse, puis la termine. Ici, on ne
veut **jamais** la terminer. D'où :

- `:31` : `reply.hijack()` (« détourner ») dit à Fastify : « je m'occupe de cette réponse, ne touche plus à
  rien ». On écrit alors directement sur la réponse de Node, `reply.raw`.
- `:33-38` : `writeHead` envoie le statut et les en-têtes. Fastify ne les ajoute plus lui-même, donc on
  remet `x-request-id` à la main (R28).
- `:39` : le message `ready`.
- `:42` : `setInterval` écrit le ping régulièrement.
- `:46-53` : `close`, la fonction qui **arrête tout**, une seule fois (`closed`) : arrêter le ping, se
  désabonner du bus, oublier ce flux, terminer la réponse. Elle peut être appelée par trois côtés :
  - `:55` : le navigateur s'en va (onglet fermé, bouton « Arrêter ») : Node émet `close` sur la requête ;
  - le cas d'usage, après une suspension (R324) ;
  - `:26-28` : l'API s'arrête. Le hook `preClose` ferme tous les flux de `openStreams`, sinon `app.close()`
    attendrait pour toujours des connexions qui ne se terminent jamais (R326).
- `:57-61` : on lance le cas d'usage avec l'acteur (`currentActor(request)`, rangé par le hook
  d'authentification) et `send`, qui transforme un message en texte SSE.

**Pourquoi le nettoyage est-il si important ?** Chaque flux ouvert ajoute 6 écouteurs sur le bus. Un flux
fermé qui ne se désabonne pas continuerait d'essayer d'écrire, et les écouteurs s'accumuleraient (une
_fuite de mémoire_). Le test R326 vérifie qu'il ne reste rien.

### La composition : `realtime.module.ts` et `app.ts`

`realtimeModule({ subscriber?, pingIntervalMs? })` (`realtime.module.ts:15-24`) donne le bus au cas
d'usage et le cas d'usage à la route. `app.ts:54` le construit, et `app.ts:73` le monte sous `/events`
**dans le bloc protégé**. Comme `notifications`, aucun module n'importe `realtime` : il ne fait que
réagir aux événements.

`buildApp({ livePingIntervalMs })` (`app.ts:24`) permet aux tests de mettre un ping toutes les 50 ms au lieu
de 25 secondes.

## La console : lire le flux avec `fetch`

Le navigateur a un outil tout fait pour SSE : `EventSource`, celui du cours. Problème : il **ne sait pas
envoyer l'en-tête `Authorization`**, et notre access token est en mémoire, pas dans un cookie. La console
lit donc le flux avec `fetch`, et découpe les messages elle-même.

- `apps/web/src/api/sse.ts` : `parseSse(buffer)`. Le texte arrive **par morceaux de taille quelconque** :
  un morceau peut s'arrêter au milieu d'un message. La fonction coupe sur les lignes vides (`:17`), garde
  le dernier bout inachevé dans `rest` (`:18`) pour le coller devant le morceau suivant, et ignore les
  commentaires `: ping` (`:25`).
- `apps/web/src/api/client.ts:117-151` : `listen(path, onMessage, signal)`.
  - `:123-130` : ouvre le flux avec le jeton ; sur un 401 `INVALID_ACCESS_TOKEN`, fait **un** refresh puis
    réessaie (comme les autres appels de la console, R104) ;
  - `:136` : `response.body.getReader()` lit le corps **au fur et à mesure**, au lieu d'attendre la fin
    comme `response.json()` ;
  - `TextDecoder` transforme les octets reçus en texte (`{ stream: true }` : un caractère accentué peut
    être coupé entre deux morceaux) ;
  - `:148` : arrêter avec le bouton fait échouer la lecture ; ce n'est pas une erreur.
- `apps/web/src/sections/LiveEventsSection.tsx` : les boutons « Écouter » / « Arrêter » et la liste des
  messages, le plus récent en haut. Un **`AbortController`** (`:17`, rangé dans un `useRef`) sert à couper
  le `fetch` : `controller.abort()` (`:37`). `useEffect` (`:41`) coupe aussi le flux quand la section
  disparaît (déconnexion).

## Les tests

- Unitaires, sans HTTP : `application/use-cases/watch-events.test.ts` (tri des champs, isolation,
  suspension, désabonnement complet) et `interface/http/sse.test.ts`.
- HTTP : `realtime.test.ts`. `app.inject()` attend la fin de la réponse, et un flux ne finit jamais :
  ces tests lancent donc vraiment l'API sur un port libre (`app.listen({ port: 0 })`) et lisent le flux
  avec `fetch`, comme la console. Un test par règle R320 à R326.
- Console : `api/sse.test.ts` (`parseSse`) et `api/client.test.ts` (envoi du jeton, refresh puis nouvel
  essai, refus 403 renvoyé).

## Limites

- Les droits sont vérifiés **à l'ouverture** du flux. Après, seul un passage en `suspended` le ferme
  (R324). Un access token qui expire pendant l'écoute ne coupe pas le flux : c'est voulu (R323).
- Le bus vit dans le processus : avec plusieurs serveurs, un événement publié sur l'un n'arriverait pas
  aux flux ouverts sur l'autre. Il faudrait alors un bus partagé (Redis…). Pas besoin aujourd'hui.
