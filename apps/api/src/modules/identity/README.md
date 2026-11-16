# identity

**État** : pas de code. Dossier réservé.

**Responsabilité** : savoir _qui_ fait la requête. Comptes utilisateurs, connexion, et l'isolation stricte
des données entre utilisateurs.

**Entités** : `User` (email, mot de passe haché, nom).

**Futures routes**

- `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`
- `GET /me`, `PATCH /me`

**À retenir** : quand ce module arrivera, chaque table métier recevra une colonne `userId`, et chaque
repository filtrera dessus. L'unicité du nom d'entreprise (SPEC R66) deviendra « par utilisateur ».
