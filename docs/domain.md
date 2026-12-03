# Le domaine

Ce document décrit **ce que le produit manipule** : les entités, leurs liens, et les règles d'avancement
d'une candidature. C'est de la documentation : les entités marquées « oui » existent dans le code (lot v1 du 2026-11-29).

## Les entités

| Entité          | Module         | En une phrase                                              | Existe ?  |
| --------------- | -------------- | ---------------------------------------------------------- | --------- |
| `User`          | `identity`     | La personne qui cherche une alternance                     | **oui**   |
| `Company`       | `companies`    | Une entreprise ciblée                                      | **oui**   |
| `Contact`       | `companies`    | Une personne dans une entreprise (RH, tuteur, développeur) | **oui**   |
| `JobOffer`      | `offers`       | Une annonce d'alternance repérée (`Offer` dans le code)    | **oui**   |
| `Application`   | `applications` | Une candidature envoyée (ou en préparation)                | **oui**   |
| `StatusHistory` | `applications` | Une ligne par changement de statut (`StatusChange`)        | **oui**   |
| `Interview`     | `interviews`   | Un entretien pour une candidature                          | **oui**   |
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

## La machine à états des candidatures (codée : `applications/domain/application.ts`, SPEC R240–R246)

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
    no_response --> viewed
    no_response --> rejected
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

Règles (SPEC R242–R247) :

- Le statut ne change que par `POST /applications/:id/status`, jamais par un `PATCH` (400 `unknown_field`).
- Chaque changement ajoute une ligne d'historique (`fromStatus`, `toStatus`, `comment`, `source`, `at`).
- Un passage interdit, ou vers le même statut, renvoie 409 `INVALID_STATUS_TRANSITION`.
- `POST /applications/:id/status/undo` annule le dernier changement pas encore annulé (409 `NOTHING_TO_UNDO`).
- Chaque changement publie `application.status_changed`, transmis au flux en direct.
- Automatique (source `automatic`) : passage à `interview` quand un entretien est ajouté à une candidature
  `sent`, `viewed` ou `no_response` (R248) ; `no_response` quand une candidature `sent` ou `viewed` n'a
  pas changé depuis 21 jours (R249, tâche planifiée toutes les heures).

Explication : `docs/explications/11-coeur-metier.md`.
