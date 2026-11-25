# shared/infrastructure/events

L'**adaptateur** du bus d'événements interne (SPEC section 13, R170 à R173). Un module annonce « il s'est passé
quelque chose » avec `publish`, sans savoir qui écoute ; un autre réagit avec `subscribe`.

| Fichier                        | Rôle                                                                                      |
| ------------------------------ | ----------------------------------------------------------------------------------------- |
| `shared/application/events.ts` | Les ports : le catalogue `AppEvents`, `EventPublisher`, `EventSubscriber`                 |
| `bus.ts` (ici)                 | `eventBus = { publish, subscribe }`, sur `EventEmitter` de Node (`satisfies` les 2 ports) |
| `bus.test.ts` (ici)            | Tests du bus seul (R170, R172)                                                            |

**Ajouter un événement** : une ligne dans `shared/application/events.ts`, puis `deps.events.publish(...)`
dans le cas d'usage où l'action réussit. Le payload ne contient jamais de secret (R171).

Le handler d'un abonné tourne **après** `publish`, en arrière-plan : la réponse HTTP ne l'attend pas, et
son erreur va dans les logs, jamais vers le module qui a publié (R172).

Événements actuels : `user.registered`, `user.logged_in`, `user.updated` (publiés par `identity`, écoutés
par `notifications`). Plus tard : `application.status_changed` (historique, relances, stats).

Explication détaillée : `docs/explications/07-evenements-et-mails.md`.
