# 7. Événements et mails

Quand tu t'inscris, te connectes ou changes ton nom, l'API t'envoie un mail. Ce document explique
**comment** : avec un **bus d'événements**, et pourquoi c'est mieux que d'appeler l'envoi de mail
directement. Les règles exactes sont dans `SPEC.md`, section 13 (R170 à R179), et R186 pour la clean
architecture (document 2).

## Le problème

La façon naïve d'envoyer un mail de bienvenue, c'est de l'écrire dans le cas d'usage d'inscription :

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

Le cas d'usage d'inscription **annonce** seulement ce qui vient de se passer. Il ne sait pas qui écoute :

```
register (identity) ──publish('user.registered')──▶ bus ──▶ sendWelcome (notifications) ──▶ SMTP ──▶ Mailpit
       │                                                (plus tard : relances, stats, Discord…)
       └── renvoie tout de suite la réponse 201
```

C'est le principe d'une radio : celui qui parle ne sait pas qui l'écoute, et il n'attend pas que les
auditeurs aient fini de réagir. On peut ajouter un auditeur sans rien changer à l'émetteur.

## Le bus : deux ports et un adaptateur

En clean architecture, le bus est coupé en deux :

- **les ports**, dans `shared/application/events.ts` : le catalogue des événements et deux types,
  `EventPublisher` (« je sais annoncer ») et `EventSubscriber` (« je sais écouter ») ;
- **l'adaptateur**, dans `shared/infrastructure/events/bus.ts` : la vraie mécanique, avec `EventEmitter`.

Un cas d'usage de `identity` reçoit un `EventPublisher` dans ses dépendances (`deps.events`). Il ne sait
pas comment l'annonce voyage. En test unitaire, on lui donne un `recordingPublisher` qui note simplement
ce qui a été publié (document 5).

### Le catalogue des événements : `shared/application/events.ts`

`events.ts:12-29` : un **type** qui associe chaque nom d'événement à ce qu'il transporte (son
**payload**, « la charge utile ») :

```ts
export type AppEvents = {
  'user.registered': { userId: string; email: string; name: string };
  'user.logged_in': { userId: string; email: string; name: string; at: Date };
  'user.updated': { userId: string; email: string; name: string };
  'session.reuse_detected': { userId: string; email: string; name: string; at: Date };
  'user.role_changed': { userId: string; role: string };
  'company.created': { userId: string; companyId: string; name: string };
  'company.updated': { userId: string; companyId: string; name: string };
  'company.deleted': { userId: string; companyId: string; name: string };
};
```

Les cinq derniers sont arrivés avec l'alignement sur les PDF du cours : le rejeu d'un refresh token
(document 6), et les événements que le **flux en direct** envoie au navigateur (document 10). Un même
événement peut avoir plusieurs écouteurs : `user.updated` part à la fois en mail (ici) et dans le flux.

Le payload ne contient **jamais** de mot de passe, d'empreinte ou de jeton (R171) : un écouteur n'en a
pas besoin, et moins un secret circule, moins il risque de fuiter (dans un log, par exemple).

`events.ts:31` : `keyof AppEvents` veut dire « une des clés de ce type », donc
`'user.registered' | 'user.logged_in' | …`.

`events.ts:37` et `:45` : les deux ports `EventPublisher` et `EventSubscriber`.

### `publish` et `subscribe` : `shared/infrastructure/events/bus.ts`

Le bus est construit sur **`EventEmitter`**, l'outil d'événements **intégré à Node** (`node:events`) : pas
de bibliothèque à installer. Il fonctionne ainsi :

```js
const emitter = new EventEmitter();
emitter.on('coucou', (texte) => console.log(texte)); // écouter
emitter.emit('coucou', 'bonjour'); // annoncer → affiche "bonjour"
```

Notre bus enveloppe cet outil dans deux fonctions :

- `bus.ts:20` : **un seul** `emitter` pour tout le programme, créé au premier import du fichier.
- `bus.ts:27-29` : `publish(name, payload)` annonce un événement.
- `bus.ts:41-57` : `subscribe(name, handler, onError)` écoute un événement. Il renvoie une fonction qui
  arrête d'écouter (`:54-56`).
- `bus.ts:63` : `export const eventBus = { publish, subscribe } satisfies EventPublisher & EventSubscriber`.
  `satisfies` vérifie que l'objet respecte **les deux** ports (R19). Le `&` veut dire « les deux à la
  fois ».

**Le typage** (R170). Regarde la signature de `publish` :

```ts
function publish<Name extends EventName>(name: Name, payload: AppEvents[Name]): void;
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

**Ne pas attendre, ne pas casser** (R172). C'est le cœur du fichier, `bus.ts:46-52` :

```ts
const listener = (payload) => {
  Promise.resolve()
    .then(() => handler(payload))
    .catch(onError);
};
```

- `Promise.resolve().then(...)` fait démarrer le `handler` **un instant plus tard**, après que `publish`
  a rendu la main. Le cas d'usage continue donc tout de suite, et la réponse HTTP part sans attendre le mail.
- `.catch(onError)` attrape l'erreur du handler, **qu'il plante tout de suite** (`throw`) **ou plus
  tard** (une promesse rejetée, comme un serveur mail qui ne répond pas). L'erreur va à `onError`, jamais
  au cas d'usage qui a publié : l'inscription réussit quand même.

Pourquoi pas simplement `emitter.on(name, handler)` ? Parce qu'`EventEmitter` appelle les écouteurs
**tout de suite**, pendant `emit`. Un écouteur qui plante ferait alors planter `publish`, donc
l'inscription. Et une promesse rejetée sans `.catch` fait **arrêter Node** (« unhandled rejection »).

`bus.ts:24` : `setMaxListeners(100)`. Par défaut, Node affiche un avertissement au-delà de 10 écouteurs
pour un même événement (souvent le signe d'un oubli de désabonnement). Les tests construisent beaucoup
d'applications, chacune avec ses écouteurs : on relève la limite pour éviter ce faux avertissement.

## L'envoi : un port et son adaptateur, dans `notifications`

Envoyer des mails ne sert qu'à `notifications` : le mailer est donc rangé **dans ce module**, pas dans
`shared/`.

- `application/mailer.ts:9` : un `Mail`, c'est `from`, `to`, `subject`, `text` (texte brut, R174).
- `application/mailer.ts:11` : le **port** `Mailer`, c'est **n'importe quoi** qui a une fonction
  `send(mail)`. Les cas d'usage ne connaissent que ce type, jamais nodemailer.
- `infrastructure/smtp-mailer.ts:11-22` : `createSmtpMailer({ host, port })`, l'**adaptateur**, avec
  **nodemailer** (la bibliothèque d'envoi de mails la plus utilisée en Node). Il parle **SMTP**, le
  protocole d'envoi des mails, au serveur qu'on lui donne (`SMTP_HOST`, `SMTP_PORT`, R177).
  `createTransport` ne se connecte pas encore : il se connecte à chaque envoi.
- `infrastructure/smtp-mailer.ts:25` : `silentMailer`, qui n'envoie rien. C'est celui des tests par défaut.

### Mailpit : un faux serveur mail

En développement, `docker compose up -d` démarre aussi **Mailpit** (`docker-compose.yml`, R178). C'est un
serveur mail **piège** : il accepte tous les mails (SMTP sur le port 1025), mais ne les envoie nulle part.
Tu les lis dans ton navigateur sur **http://localhost:8025**. Tu peux t'inscrire avec
`nimporte-quoi@example.com` : aucun vrai mail ne part sur Internet.

Le jour où l'outil servira pour de vrai, il suffira de changer `SMTP_HOST` et `SMTP_PORT` vers un vrai
fournisseur (il faudra aussi activer le chiffrement TLS, `smtp-mailer.ts:15`) : le code ne bouge pas.

## Le module `notifications`

C'est un module comme les autres, mais **sans route** : il ne répond pas à des requêtes HTTP, il
répond à des **événements**. Chemins depuis `modules/notifications/` :

| Fichier                                       | Rôle                                              | Équivalent dans `companies`                   |
| --------------------------------------------- | ------------------------------------------------- | --------------------------------------------- |
| `interface/events/notifications.listeners.ts` | relie chaque événement à un cas d'usage           | `interface/http/companies.routes.ts`          |
| `application/use-cases/send-*.ts`             | écrit le mail (sujet, texte) et le confie au port | `application/use-cases/*.ts`                  |
| `application/mailer.ts`                       | le port `Mailer`                                  | `application/company.repository.ts`           |
| `infrastructure/smtp-mailer.ts`               | l'adaptateur nodemailer                           | `infrastructure/prisma-company.repository.ts` |
| `notifications.module.ts`                     | la composition                                    | `companies.module.ts`                         |

Un écouteur d'événements, c'est **une autre porte d'entrée** dans l'application, comme une route HTTP :
c'est pour ça qu'il est dans `interface/` (dans `events/` au lieu de `http/`).

### `interface/events/notifications.listeners.ts`

`registerNotificationListeners(app, subscriber, useCases)` (`:11-35`) :

- `:17-18` : `logFailure(event)` fabrique la fonction `onError` : elle écrit l'erreur dans les logs, au
  niveau `error`, avec le nom de l'événement (R172). C'est une **fonction qui renvoie une fonction** :
  `logFailure('user.registered')` renvoie `(error) => app.log.error(…)`.
- `:20-29` : un `subscribe` par événement. Exemple : `user.registered` → `useCases.sendWelcome`, et
  `session.reuse_detected` → `useCases.sendReuseAlert`.
- `:32-34` : quand l'application se ferme (`app.close()`), elle se désabonne. Sinon, une application
  fermée continuerait d'envoyer des mails à chaque événement (c'est surtout utile dans les tests, qui
  construisent et ferment beaucoup d'applications).

### Les cas d'usage : `application/use-cases/send-*.ts`

Une factory par mail : `makeSendWelcome` (`send-welcome.ts:5`), `makeSendLoginAlert`
(`send-login-alert.ts:6`), `makeSendProfileUpdated` (`send-profile-updated.ts:5`), et `makeSendReuseAlert`
(`send-reuse-alert.ts:10`) : le mail « Alerte : une session a été fermée », envoyé quand un ancien
refresh token a été réutilisé (R136, R174). Chacune reçoit
`{ mailer, mailFrom }` (`application/notifications.deps.ts:4`) : un test peut donc lui passer un faux
mailer, et l'adresse d'expédition vient de la config sans que le cas d'usage la lise lui-même.

Les textes sont des tableaux de lignes réunies par `.join('\n')` : plus lisible qu'une longue chaîne
pleine de `\n`.

`application/paris-date.ts:6-14` : la date du mail de connexion. **`Intl.DateTimeFormat`** est intégré à
JavaScript : il connaît les noms des mois en français et le fuseau `Europe/Paris`, heure d'été comprise,
**quel que soit le fuseau du serveur**. `13:05` en temps universel (UTC) devient « mercredi 18 novembre
2026 à 14:05 » en hiver, et `12:00` UTC devient « 14:00 » en été (testé dans `notifications.test.ts`).

### La composition : `notifications.module.ts`

`registerNotifications(app, { mailer?, subscriber? })` (`:18-27`) fabrique les cas d'usage avec le mailer
choisi et `config.MAIL_FROM`, puis branche les écouteurs sur le bus. Sans mailer donné, `defaultMailer()`
(`:30-34`) choisit le vrai mailer SMTP, sauf pendant les tests où il prend `silentMailer`.

### Qui a le droit d'importer `notifications` ? (R173)

**Personne, sauf `app.ts`.** ESLint le vérifie (`eslint.config.mjs`, motif `noNotifications`, voir
document 5). Si un jour quelqu'un écrit `import … from '../notifications/…'` dans `identity`, `pnpm lint`
échoue avec « Only app.ts imports the notifications module (SPEC R173). Publish an event instead. ». Sans
cette règle, rien n'empêcherait de revenir, par paresse, à l'appel direct du début.

## Où sont publiés les événements

Toujours **à la fin**, une fois l'action complètement réussie (R171). Chemins depuis
`modules/identity/application/use-cases/` :

- inscription, `register.ts:28` : après la création du compte **et** de la session ;
- connexion, `login.ts:25-30` : après la vérification du mot de passe, avec `at: deps.clock.now()` (l'heure
  vient du port `Clock`) ;
- modification du nom, `update-me.ts:23` : avec le nom **après** modification ;
- rejeu d'un refresh token, `refresh-session.ts:65` : la famille vient d'être fermée (document 6) ;
- changement de rôle par un admin, `change-user-role.ts:38` : **aucun mail** (R315), seulement le flux en
  direct.

Et dans `modules/companies/application/use-cases/` : `create-company.ts:36`, `update-company.ts:40`,
`delete-company.ts:28` (pour le flux en direct ; aucun mail). Pour la suppression, le cas d'usage relit
d'abord l'entreprise, pour pouvoir annoncer son nom.

Et dans `modules/applications/application/use-cases/` : `change-status.ts:41` et `undo-status.ts:28`
publient `application.status_changed` (R298) par une petite fonction commune, `publish-move.ts:6`, après
l'enregistrement. Seul `realtime` l'écoute pour l'instant ; les relances et les statistiques (plus tard)
l'écouteront sans qu'on touche à `applications`.

**Core et contextes.** Le catalogue des événements et le bus sont dans `shared/` (le core) ; les
contextes qui publient (`identity`, `companies`, `applications`) et ceux qui écoutent (`notifications`,
`realtime`) ne s'importent jamais (R13). Voir `docs/architecture.md`, « Core et contextes ».

Une action refusée (400, 401, 403, 409) lance son erreur **avant** d'arriver au `publish` : rien n'est
annoncé. Un refresh normal et `logout` ne publient rien (R171) : renouveler un jeton n'est pas
« se connecter ». Les tests unitaires le vérifient avec le `recordingPublisher`.

## Le branchement : `app.ts`

```ts
registerNotifications(app, { mailer: options.mailer });
```

(`app.ts:54`). Comme `pingDatabase`, le mailer est une **option** de `buildApp` : les tests passent un faux
mailer qui garde les mails dans un tableau. Sans option, la composition choisit (voir plus haut), pour
qu'un test qui ne s'intéresse pas aux mails n'en envoie jamais un vrai.

## Les tests

- `shared/infrastructure/events/bus.test.ts` : le bus seul, sans application ni base. Un abonné reçoit son événement,
  pas les autres, plus rien après désabonnement. `publish` rend la main **avant** que le handler démarre.
  Un handler qui plante (tout de suite ou plus tard) va à `onError` et n'empêche pas les autres de tourner.
- `modules/notifications/notifications.test.ts` : la vraie application avec un faux mailer
  (`recordingMailer()`, `test/helpers.ts:66`), qui garde les mails dans `sent`.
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
avec `settle()` (`test/helpers.ts:79`), puis vérifie.

- `modules/notifications/application/use-cases/notifications.use-cases.test.ts` : les 3 cas d'usage seuls,
  avec un faux mailer, sans application ni bus (R186, R188) : expéditeur, destinataire, sujet, texte.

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
  des modules ne changera pas : on écrira un nouvel adaptateur des ports `EventPublisher` et
  `EventSubscriber`, et on le branchera dans les fichiers de composition. C'est exactement l'intérêt d'un port.
- **Un mail à chaque connexion** : c'est le comportement d'une alerte de sécurité, mais il est bavard.

## À retenir pour l'oral

- « Un module **annonce** ce qui s'est passé sur un bus d'événements, sans savoir qui écoute. Le module
  `notifications` écoute et envoie les mails. `identity` ne connaît pas les mails, et ESLint l'interdit
  (R173). »
- « Le mail part **après** la réponse : une panne du serveur mail ne casse pas l'inscription, elle est
  juste écrite dans les logs. »
- « Le bus est typé : un nom d'événement mal écrit ou un champ oublié ne compile pas. »
- « En développement, Mailpit attrape tous les mails : rien ne part sur Internet. »
