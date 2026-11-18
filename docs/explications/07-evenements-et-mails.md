# 7. Événements et mails

Quand tu t'inscris, te connectes ou changes ton nom, l'API t'envoie un mail. Ce document explique
**comment** : avec un **bus d'événements**, et pourquoi c'est mieux que d'appeler l'envoi de mail
directement. Les règles exactes sont dans `SPEC.md`, section 13 (R170 à R179).

## Le problème

La façon naïve d'envoyer un mail de bienvenue, c'est de l'écrire dans le service d'inscription :

```ts
// ❌ ce qu'on n'a PAS fait
export async function register(rawBody: unknown) {
  // ... créer le compte ...
  await sendWelcomeMail(user); // identity dépend maintenant des mails
  return session;
}
```

Trois problèmes :

1. `identity` doit **connaître** les mails. Le jour où on ajoute le récap quotidien, les relances, un
   message Discord… on modifie à chaque fois le module des comptes, qui n'a rien à voir avec ça.
2. L'inscription **attend** le serveur mail. S'il est lent, l'inscription est lente.
3. Si le serveur mail est en panne, l'`await` lance une erreur : **l'inscription échoue**, alors que le
   compte, lui, a bien été créé.

## La solution : annoncer, et laisser réagir

Le service d'inscription **annonce** seulement ce qui vient de se passer. Il ne sait pas qui écoute :

```
identity.service ──publish('user.registered')──▶ bus ──▶ notifications.service ──▶ SMTP ──▶ Mailpit
       │                                                (plus tard : relances, stats, Discord…)
       └── renvoie tout de suite la réponse 201
```

C'est le principe d'une radio : celui qui parle ne sait pas qui l'écoute, et il n'attend pas que les
auditeurs aient fini de réagir. On peut ajouter un auditeur sans rien changer à l'émetteur.

## Le bus : `shared/events/`

### Le catalogue des événements : `events.ts`

`events.ts:11-18` : un **type** qui associe chaque nom d'événement à ce qu'il transporte (son
**payload**, « la charge utile ») :

```ts
export type AppEvents = {
  'user.registered': { userId: string; email: string; name: string };
  'user.logged_in': { userId: string; email: string; name: string; at: Date };
  'user.updated': { userId: string; email: string; name: string };
};
```

Le payload ne contient **jamais** de mot de passe, d'empreinte ou de jeton (R171) : un écouteur n'en a
pas besoin, et moins un secret circule, moins il risque de fuiter (dans un log, par exemple).

`events.ts:20` : `keyof AppEvents` veut dire « une des clés de ce type », donc
`'user.registered' | 'user.logged_in' | 'user.updated'`.

### `publish` et `subscribe` : `bus.ts`

Le bus est construit sur **`EventEmitter`**, l'outil d'événements **intégré à Node** (`node:events`) : pas
de bibliothèque à installer. Il fonctionne ainsi :

```js
const emitter = new EventEmitter();
emitter.on('coucou', (texte) => console.log(texte)); // écouter
emitter.emit('coucou', 'bonjour'); // annoncer → affiche "bonjour"
```

Notre bus enveloppe cet outil dans deux fonctions :

- `bus.ts:14` : **un seul** `emitter` pour tout le programme, créé au premier import du fichier.
- `bus.ts:21-23` : `publish(name, payload)` annonce un événement.
- `bus.ts:35-51` : `subscribe(name, handler, onError)` écoute un événement. Il renvoie une fonction qui
  arrête d'écouter (`:48-50`).

**Le typage** (R170). Regarde la signature de `publish` :

```ts
export function publish<Name extends EventName>(name: Name, payload: AppEvents[Name]): void;
```

`<Name extends EventName>` est un **générique** : un type « variable », que TypeScript devine à chaque
appel. Avec `publish('user.logged_in', …)`, `Name` vaut `'user.logged_in'`, donc le payload doit avoir le
type `AppEvents['user.logged_in']`, avec la date `at`. Résultat :

```ts
publish('user.deleted', …);                    // ❌ ne compile pas : événement inconnu
publish('user.logged_in', { userId, email, name }); // ❌ ne compile pas : il manque `at`
```

Une faute de frappe dans un nom d'événement est donc trouvée par `pnpm typecheck`, pas par un mail qui
ne part jamais sans que personne ne s'en rende compte. Ces deux cas sont dans `bus.test.ts`, avec
`// @ts-expect-error` : ce commentaire dit à TypeScript « la ligne suivante DOIT être une erreur ». Si un
jour elle compilait, c'est `@ts-expect-error` qui deviendrait une erreur.

**Ne pas attendre, ne pas casser** (R172). C'est le cœur du fichier, `bus.ts:40-46` :

```ts
const listener = (payload) => {
  Promise.resolve()
    .then(() => handler(payload))
    .catch(onError);
};
```

- `Promise.resolve().then(...)` fait démarrer le `handler` **un instant plus tard**, après que `publish`
  a rendu la main. Le service continue donc tout de suite, et la réponse HTTP part sans attendre le mail.
- `.catch(onError)` attrape l'erreur du handler, **qu'il plante tout de suite** (`throw`) **ou plus
  tard** (une promesse rejetée, comme un serveur mail qui ne répond pas). L'erreur va à `onError`, jamais
  au service qui a publié : l'inscription réussit quand même.

Pourquoi pas simplement `emitter.on(name, handler)` ? Parce qu'`EventEmitter` appelle les écouteurs
**tout de suite**, pendant `emit`. Un écouteur qui plante ferait alors planter `publish`, donc
l'inscription. Et une promesse rejetée sans `.catch` fait **arrêter Node** (« unhandled rejection »).

`bus.ts:18` : `setMaxListeners(100)`. Par défaut, Node affiche un avertissement au-delà de 10 écouteurs
pour un même événement (souvent le signe d'un oubli de désabonnement). Les tests construisent beaucoup
d'applications, chacune avec ses écouteurs : on relève la limite pour éviter ce faux avertissement.

## L'envoi : `shared/mail/mailer.ts`

- `mailer.ts:5` : un `Mail`, c'est `from`, `to`, `subject`, `text` (texte brut, R174).
- `mailer.ts:12` : un `Mailer`, c'est **n'importe quoi** qui a une fonction `send(mail)`. Le reste du
  code ne connaît que ce type, jamais nodemailer.
- `mailer.ts:21-32` : `createSmtpMailer()`, le vrai, avec **nodemailer** (la bibliothèque d'envoi de
  mails la plus utilisée en Node). Il parle **SMTP**, le protocole d'envoi des mails, au serveur de la
  config (`SMTP_HOST`, `SMTP_PORT`, R177). `createTransport` ne se connecte pas encore : il se connecte à
  chaque envoi.
- `mailer.ts:35` : `silentMailer`, qui n'envoie rien. C'est celui des tests par défaut.

### Mailpit : un faux serveur mail

En développement, `docker compose up -d` démarre aussi **Mailpit** (`docker-compose.yml`, R178). C'est un
serveur mail **piège** : il accepte tous les mails (SMTP sur le port 1025), mais ne les envoie nulle part.
Tu les lis dans ton navigateur sur **http://localhost:8025**. Tu peux t'inscrire avec
`nimporte-quoi@example.com` : aucun vrai mail ne part sur Internet.

Le jour où l'outil servira pour de vrai, il suffira de changer `SMTP_HOST` et `SMTP_PORT` vers un vrai
fournisseur (il faudra aussi activer le chiffrement TLS, `mailer.ts:25`) : le code ne bouge pas.

## Le module `notifications`

C'est un module comme les autres, mais **sans route** : il ne répond pas à des requêtes HTTP, il
répond à des **événements**.

| Fichier                      | Rôle                                             | Équivalent dans `companies` |
| ---------------------------- | ------------------------------------------------ | --------------------------- |
| `notifications.listeners.ts` | relie chaque événement à une fonction du service | `companies.routes.ts`       |
| `notifications.service.ts`   | écrit le mail (sujet, texte) et l'envoie         | `companies.service.ts`      |
| `notifications.test.ts`      | les tests de la section 13                       | `companies.test.ts`         |

### `notifications.listeners.ts`

`registerNotifications(app, mailer)` (`:12-39`) :

- `:14-15` : `logFailure(event)` fabrique la fonction `onError` : elle écrit l'erreur dans les logs, au
  niveau `error`, avec le nom de l'événement (R172). C'est une **fonction qui renvoie une fonction** :
  `logFailure('user.registered')` renvoie `(error) => app.log.error(…)`.
- `:17-33` : un `subscribe` par événement. Exemple : `user.registered` → `sendWelcome(mailer, user)`.
- `:36-38` : quand l'application se ferme (`app.close()`), elle se désabonne. Sinon, une application
  fermée continuerait d'envoyer des mails à chaque événement (c'est surtout utile dans les tests, qui
  construisent et ferment beaucoup d'applications).

### `notifications.service.ts`

Une fonction par mail : `sendWelcome` (`:14-31`), `sendLoginAlert` (`:33-49`), `sendProfileUpdated`
(`:51-65`). Chacune reçoit le `mailer` **en paramètre**, comme `checkHealth` reçoit le test de la base
(document 4) : un test peut donc lui passer un faux.

Les textes sont des tableaux de lignes réunies par `.join('\n')` : plus lisible qu'une longue chaîne
pleine de `\n`.

`:74-82` : la date du mail de connexion. **`Intl.DateTimeFormat`** est intégré à JavaScript : il connaît
les noms des mois en français et le fuseau `Europe/Paris`, heure d'été comprise, **quel que soit le fuseau
du serveur**. `13:05` en temps universel (UTC) devient « mercredi 18 novembre 2026 à 14:05 » en hiver,
et `12:00` UTC devient « 14:00 » en été (testé dans `notifications.test.ts`).

### Qui a le droit d'importer `notifications` ? (R173)

**Personne, sauf `app.ts`.** ESLint le vérifie (`eslint.config.mjs`, motif `noNotifications`, voir
document 5). Si un jour quelqu'un écrit `import … from '../notifications/…'` dans `identity`, `pnpm lint`
échoue avec « Only app.ts imports the notifications module (SPEC R173). Publish an event instead. ». Sans
cette règle, rien n'empêcherait de revenir, par paresse, à l'appel direct du début.

## Où sont publiés les événements : `identity.service.ts`

Toujours **à la fin**, une fois l'action complètement réussie (R171) :

- inscription, `identity.service.ts:55` : après la création du compte **et** de la session ;
- connexion, `:73-78` : après la vérification du mot de passe, avec `at: new Date()` ;
- modification du nom, `:136` : avec le nom **après** modification.

Une action refusée (400, 401, 409) lance son erreur **avant** d'arriver au `publish` : rien n'est
annoncé, donc aucun mail. `refresh` et `logout` ne publient rien (R171) : renouveler un jeton n'est pas
« se connecter ».

## Le branchement : `app.ts`

```ts
registerNotifications(app, options.mailer ?? defaultMailer());
```

(`app.ts:34`). Comme `pingDatabase`, le mailer est une **option** de `buildApp` (`app.ts:19`) : les tests
passent un faux mailer qui garde les mails dans un tableau. Sans option, `defaultMailer()` (`:59-61`)
choisit le vrai mailer SMTP, sauf pendant les tests où il prend `silentMailer`, pour qu'un test qui ne
s'intéresse pas aux mails n'en envoie jamais un vrai.

## Les tests

- `shared/events/bus.test.ts` : le bus seul, sans application ni base. Un abonné reçoit son événement,
  pas les autres, plus rien après désabonnement. `publish` rend la main **avant** que le handler démarre.
  Un handler qui plante (tout de suite ou plus tard) va à `onError` et n'empêche pas les autres de tourner.
- `modules/notifications/notifications.test.ts` : la vraie application avec un faux mailer
  (`recordingMailer()`, `test/helpers.ts:66-76`), qui garde les mails dans `sent`.
  - Qui reçoit quoi, avec quel sujet (R174). L'inscription n'envoie **que** le mail de bienvenue (R175).
  - Les actions refusées, `refresh` et `logout` n'envoient rien (R171).
  - Les payloads ne contiennent ni mot de passe, ni empreinte, ni jeton (R171).
  - Un mailer qui ne répond **jamais** : l'inscription répond quand même. Si la requête attendait le mail,
    le test resterait bloqué jusqu'à son délai maximal et échouerait.
  - Un mailer qui plante : 201, l'erreur est dans les logs (niveau 50 = `error` pour pino), jamais dans la
    réponse (R172).

Comme le mail part **après** la réponse, un test ne peut pas vérifier `sent` juste après la requête. Il
utilise `vi.waitFor(() => expect(sent).toHaveLength(1))`, qui réessaie jusqu'à ce que ce soit vrai (ou
abandonne au bout d'une seconde). Pour vérifier qu'il ne s'est **rien** passé, il attend un court instant
avec `settle()` (`test/helpers.ts:79-81`), puis vérifie.

**Vérifié que les tests servent à quelque chose** : en publiant volontairement `user.logged_in` avant la
vérification du mot de passe, 3 tests échouent (R171, R174).

## Essayer pour de vrai

```bash
docker compose up -d     # PostgreSQL + Mailpit
pnpm dev                 # l'API
# inscris-toi, connecte-toi, change ton nom (curl ou Bruno/Postman), puis ouvre :
#   http://localhost:8025
```

Essaie aussi `docker compose stop mailpit`, puis inscris-toi : l'API répond 201 quand même, et le
terminal de `pnpm dev` affiche `ERROR … Notification mail failed`.

## Les limites (voulues, pour l'instant)

- **Pas de nouvel essai** (R172) : un mail qui échoue est perdu, seule la trace dans les logs reste.
  Pour l'améliorer plus tard : enregistrer les mails à envoyer dans une table et les envoyer avec une
  tâche planifiée (`src/jobs/`), qui réessaie. On appelle ça une **file d'attente** (« outbox »).
- **Un seul processus** : `EventEmitter` ne marche qu'à l'intérieur d'un même programme Node. Si un jour
  l'API tourne sur plusieurs serveurs, il faudra un vrai système de messages (Redis, RabbitMQ…). Le code
  des modules ne changera pas : seuls `publish` et `subscribe` seront réécrits, c'est l'avantage de les
  avoir enveloppés.
- **Un mail à chaque connexion** : c'est le comportement d'une alerte de sécurité, mais il est bavard.

## À retenir pour l'oral

- « Un module **annonce** ce qui s'est passé sur un bus d'événements, sans savoir qui écoute. Le module
  `notifications` écoute et envoie les mails. `identity` ne connaît pas les mails, et ESLint l'interdit
  (R173). »
- « Le mail part **après** la réponse : une panne du serveur mail ne casse pas l'inscription, elle est
  juste écrite dans les logs. »
- « Le bus est typé : un nom d'événement mal écrit ou un champ oublié ne compile pas. »
- « En développement, Mailpit attrape tous les mails : rien ne part sur Internet. »
