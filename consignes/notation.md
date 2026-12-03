# Grille de notation — B3 Backend (« Notation de séances »)

Retranscription fidèle de `Feuille_de_notation.png` (donnée par le prof). Total : **20 points**.

| Critère                                           | Pts | Description                                                                                                             |
| ------------------------------------------------- | --- | ----------------------------------------------------------------------------------------------------------------------- |
| **Architecture N-tiers (ou Clean Archi)** — max 3 | 0   | Tout est mélangé (controllers font la logique, service appelle la bdd)                                                  |
|                                                   | 1   | Séparation partielle (controllers/service), mais dépendances confuses                                                   |
|                                                   | 2   | Archi claire : controller > service > repo, DTO / presenters, responsabilités propres                                   |
|                                                   | 3   | Très propre Clean Archi : couches strictes (infra / domaine), compréhension des contexts / core, interfaces et adapters |
| **Qualité de code** — max 3                       | 0   | Code fragile : duplication, noms flous, logique au feeling, dette technique                                             |
|                                                   | 1   | Code correct : conventions globales, typage, quelques incohérences/duplications                                         |
|                                                   | 2   | Code clair : fonctions courtes, noms clairs, types soignés, structure stable                                            |
|                                                   | 3   | Code excellent : patterns cohérents, logs utiles, doc/readme/swagger                                                    |
| **Authentification** — max 3                      | 0   | Pas d'auth, ou factice / non fonctionnelle                                                                              |
|                                                   | 1   | Auth basique fonctionnelle (login/register), mais failles ou manque de protections                                      |
|                                                   | 2   | Auth solide : hash mdp, guards, tokens/cookies propres, routes protégées correctement                                   |
|                                                   | 3   | Très solide : refresh/expiration gérés, protections additionnelles (blocage du refresh), route /getme ou getSession     |
| **Gestion des erreurs** — max 2                   | 0   | Réponses incohérentes, pas de codes HTTP corrects, erreurs non gérées                                                   |
|                                                   | 1   | Socle ok : try/catch ou filtre global, erreurs principales gérées, messages compréhensibles                             |
|                                                   | 2   | Standard propre : format d'erreur stable (code/message/fields), validation claire, succès normalisés                    |
| **Utilisation des events** — max 3                | 0   | Aucun event ou event inutile (console.log)                                                                              |
|                                                   | 2   | Events émis mais peu exploités, handlers incomplets, non séparation entre le core et les contexts                       |
|                                                   | 3   | Events utiles : handlers clairs, découplage correct, cas principaux couverts                                            |
| **Système de gestion de rôle** — max 3            | 0   | Rôles codés en dur (if/else), pas de bitmask                                                                            |
|                                                   | 2   | Bitmask présent mais mal utilisé (valeurs confuses, checks incomplets, risque de bugs)                                  |
|                                                   | 3   | Bitmask clean : valeurs cohérentes, opérateurs bien utilisés (`&`, `\|`, `~`), checks centralisés, lisible              |
| **Véritable vision produit** — max 3              | 0   | Aucun extra, strict minimum                                                                                             |
|                                                   | 1   | 1 amélioration pertinente (feature utile : seeder, endpoint mieux pensé et réellement utile)                            |
|                                                   | 2   | 3-4 features utiles en plus, priorisées, ajouts de package, l'implémentation reste propre                               |
|                                                   | 3   | Le produit pourrait être utilisé en l'état ou vendu, l'ensemble des fonctionnalités marchent comme en réel              |

Remarques :

- Pas de niveau 1 pour « events » ni pour « rôles » (on passe de 0 à 2).
- « Gestion des erreurs » est sur 2 ; les six autres critères sur 3.
