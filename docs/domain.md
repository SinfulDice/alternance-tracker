# Le domaine

Ce document décrit **ce que le produit manipule** : les entités, leurs liens, et les règles d'avancement
d'une candidature. C'est de la documentation : seules les entités `User` et `Company` existent dans le code aujourd'hui.

## Les entités

| Entité          | Module         | En une phrase                                              | Existe ?  |
| --------------- | -------------- | ---------------------------------------------------------- | --------- |
| `User`          | `identity`     | La personne qui cherche une alternance                     | **oui**   |
| `Company`       | `companies`    | Une entreprise ciblée                                      | **oui**   |
| `Contact`       | `companies`    | Une personne dans une entreprise (RH, tuteur, développeur) | plus tard |
| `JobOffer`      | `offers`       | Une annonce d'alternance repérée                           | plus tard |
| `Application`   | `applications` | Une candidature envoyée (ou en préparation)                | plus tard |
| `StatusHistory` | `applications` | Une ligne par changement de statut d'une candidature       | plus tard |
| `Interview`     | `interviews`   | Un entretien pour une candidature                          | plus tard |
| `Reminder`      | `reminders`    | Une relance à faire à une date donnée                      | plus tard |
| `Document`      | `documents`    | Un CV ou une lettre, avec sa version                       | plus tard |

## Les relations

```mermaid
erDiagram
    User ||--o{ Company : "possède"
    User ||--o{ Document : "possède"
    Company ||--o{ Contact : "emploie"
    Company ||--o{ JobOffer : "publie"
    Company ||--o{ Application : "reçoit"
    JobOffer |o--o{ Application : "concerne"
    Contact |o--o{ Application : "interlocuteur"
    Application ||--o{ StatusHistory : "trace"
    Application ||--o{ Interview : "donne lieu à"
    Application ||--o{ Reminder : "déclenche"
    Application }o--o{ Document : "joint"
```

En mots :

- Un **utilisateur** possède toutes ses données. Personne d'autre ne peut les voir (isolation stricte, plus tard).
- Une **entreprise** a plusieurs contacts, plusieurs offres et plusieurs candidatures.
- Une **candidature** vise toujours une entreprise. Elle peut répondre à une offre précise, ou être
  spontanée (pas d'offre).
- Une candidature a un **historique** (ses changements de statut), des **entretiens**, des **relances**
  et des **documents** joints.
- Un même **document** (un CV) peut être joint à plusieurs candidatures.

## La machine à états des candidatures (future)

Une « machine à états » est une liste fermée de statuts, plus la liste des passages autorisés de l'un à
l'autre. Tout passage qui n'est pas dans la liste est refusé.

```mermaid
stateDiagram-v2
    [*] --> draft
    draft --> sent
    sent --> viewed
    sent --> interview
    viewed --> interview
    interview --> offer
    offer --> accepted
    offer --> declined
    sent --> rejected
    viewed --> rejected
    interview --> rejected
    sent --> no_response
    viewed --> no_response
    no_response --> interview
    accepted --> [*]
    declined --> [*]
    rejected --> [*]
```

| Statut        | Signification                                                      | Final ? |
| ------------- | ------------------------------------------------------------------ | ------- |
| `draft`       | En préparation, pas encore envoyée                                 | non     |
| `sent`        | Envoyée                                                            | non     |
| `viewed`      | L'entreprise a ouvert ou accusé réception                          | non     |
| `interview`   | Au moins un entretien prévu ou passé                               | non     |
| `offer`       | L'entreprise propose le poste                                      | non     |
| `accepted`    | J'ai accepté la proposition                                        | oui     |
| `declined`    | J'ai refusé la proposition                                         | oui     |
| `rejected`    | L'entreprise a refusé                                              | oui     |
| `no_response` | Aucune réponse après un délai (une réponse tardive reste possible) | non     |

Le chemin heureux est `draft → sent → viewed → interview → offer → accepted`.

Règles prévues :

- Le statut ne change que par une action dédiée (`POST /applications/:id/status`), jamais par un `PATCH`.
- Chaque changement ajoute une ligne `StatusHistory` (ancien statut, nouveau, date, commentaire).
- Un passage interdit renvoie une erreur 409 avec son propre `errCode` (à ajouter au tableau R31 du SPEC le moment venu).
- Chaque changement publie un événement interne (port `EventPublisher`, `shared/application/events.ts`) : c'est ce qui permettra de brancher
  les relances automatiques et les statistiques sans toucher au module `applications`.

**Points à trancher au moment de coder** (à écrire dans `SPEC.md` à ce moment-là) : la liste exacte des
passages ci-dessus est une proposition ; le délai avant `no_response` ; peut-on revenir en arrière en cas
d'erreur de saisie.
