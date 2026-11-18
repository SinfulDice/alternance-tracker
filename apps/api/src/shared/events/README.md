# shared/events

Le **bus d'événements interne** (SPEC section 13, R170 à R173). Un module annonce « il s'est passé
quelque chose » avec `publish`, sans savoir qui écoute ; un autre réagit avec `subscribe`.

| Fichier       | Rôle                                                             |
| ------------- | ---------------------------------------------------------------- |
| `events.ts`   | Le catalogue : chaque nom d'événement et la forme de son payload |
| `bus.ts`      | `publish` et `subscribe`, sur `EventEmitter` de Node             |
| `bus.test.ts` | Tests du bus seul (R170, R172)                                   |

**Ajouter un événement** : une ligne dans `events.ts`, puis `publish(...)` dans le service où l'action
réussit. Le payload ne contient jamais de secret (R171).

Le handler d'un abonné tourne **après** `publish`, en arrière-plan : la réponse HTTP ne l'attend pas, et
son erreur va dans les logs, jamais vers le module qui a publié (R172).

Événements actuels : `user.registered`, `user.logged_in`, `user.updated` (publiés par `identity`, écoutés
par `notifications`). Plus tard : `application.status_changed` (historique, relances, stats).

Explication détaillée : `docs/explications/07-evenements-et-mails.md`.
