# documents

**État** : pas de code. Dossier réservé.

**Responsabilité** : les CV et lettres de motivation, et quelle version a été envoyée à qui.

**Entités** : `Document` (type : CV / lettre / autre, nom, fichier, version).

**Futures routes**

- `GET /documents`, `POST /documents` (envoi de fichier), `GET /documents/:id/download`, `DELETE /documents/:id`
- `POST /applications/:id/documents` : attacher un document à une candidature

**À décider le moment venu** : où stocker les fichiers (disque, stockage objet).
