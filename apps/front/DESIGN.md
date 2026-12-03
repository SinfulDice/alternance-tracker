# Direction visuelle : « Nuit »

Choisie le 2026-12-03 parmi trois propositions (Carnet, Atelier, Nuit). Elle part des couleurs de la
favicon du projet. Tout le front s'y tient : les valeurs vivent **uniquement** dans
`src/styles/tokens.css`, jamais en dur dans un composant.

## Intention

Un outil de travail calme, qu'on ouvre le soir pour faire le point. Sombre, contrasté, sans décor :
l'information (statut, date, entreprise) porte tout. L'ambre est rare : il signale ce qu'on peut faire,
ou ce qui demande de l'attention (un entretien qui arrive).

## Couleurs

| Jeton              | Valeur    | Usage                                                    |
| ------------------ | --------- | -------------------------------------------------------- |
| `--bg`             | `#16202E` | fond de page                                             |
| `--surface`        | `#1E2A3A` | panneaux (fiche, formulaires), survol d'une ligne        |
| `--surface-raised` | `#253447` | champ de saisie, élément sélectionné                     |
| `--line`           | `#2E3B4E` | filets de 1 px : séparation des colonnes, des lignes     |
| `--text`           | `#F4F1EA` | texte principal (contraste 14,5:1 sur `--bg`)            |
| `--text-muted`     | `#A9B1BC` | dates, compteurs, libellés (7,6:1 sur `--bg`)            |
| `--accent`         | `#E8A33D` | action principale, focus, « à venir » (7,6:1 sur `--bg`) |
| `--on-accent`      | `#16202E` | texte posé sur l'ambre                                   |
| `--danger`         | `#E5736A` | erreurs, suppression (5,5:1 sur `--bg`)                  |
| `--success`        | `#7FC8A9` | statuts « offre » et « acceptée » (8,4:1 sur `--bg`)     |

Pas de dégradé, pas d'ombre : la profondeur vient seulement des trois fonds (`--bg` < `--surface` <
`--surface-raised`) et des filets.

## Typographie

Polices hébergées dans l'app (paquets `@fontsource`), jamais de CDN.

| Jeton         | Valeur                   | Usage                                           |
| ------------- | ------------------------ | ----------------------------------------------- |
| `--font-sans` | Space Grotesk, system-ui | tout le texte                                   |
| `--font-mono` | Space Mono, ui-monospace | dates, heures, compteurs (chiffres alignés)     |
| `--text-xs`   | 12px                     | libellés en capitales (`letter-spacing: .08em`) |
| `--text-sm`   | 14px                     | métadonnées                                     |
| `--text-md`   | 16px                     | texte courant (jamais moins pour un champ)      |
| `--text-lg`   | 20px                     | titre d'une fiche                               |
| `--text-xl`   | 28px                     | titre de page                                   |

Poids : 400 (texte), 500 (noms d'entreprise), 600 (titres). Interligne 1,5 ; 1,2 pour les titres. Les
titres de page sont en minuscules (`candidatures`), les en-têtes de colonne en capitales (`ENVOYÉE · 3`).

## Espacements et formes

- Échelle de 4 px : `--space-1` 4, `--space-2` 8, `--space-3` 12, `--space-4` 16, `--space-6` 24,
  `--space-8` 32, `--space-12` 48.
- Angles : `--radius` 2px partout. Pas de « carte arrondie » : une candidature est une ligne séparée par
  un filet, avec une barre verticale de 2 px à gauche (couleur du statut) au survol et au focus.
- Largeur de contenu : pleine largeur pour le kanban, 720px pour les formulaires et la fiche.
- Cible tactile : 44px de haut minimum pour tout bouton ou ligne cliquable.

## Composants

- **Bouton principal** : fond `--accent`, texte `--on-accent`, 600, en minuscules entre crochets visuels
  (`[ + nouvelle ]` devient simplement `+ nouvelle`, sans crochets dans le DOM).
- **Bouton secondaire** : transparent, filet `--line`, texte `--text` ; survol `--surface`.
- **Champ** : fond `--surface-raised`, filet `--line`, focus = contour 2px `--accent`. Le libellé est
  toujours visible au-dessus (jamais seulement un placeholder) ; l'erreur s'écrit dessous, en `--danger`.
- **Pastille de statut** : texte `--text-xs` en capitales, filet 1px de la couleur du statut, pas de fond.
- **Icônes** : SVG en trait de 1,5px (style Lucide), `currentColor`, toujours avec un libellé ou un
  `aria-label`.

## Mouvement

150ms `ease-out` pour le survol et l'ouverture d'un panneau ; rien d'autre. Tout est coupé si
`prefers-reduced-motion: reduce`.

## Interdits (rappel de `docs/front-rules.md`)

Dégradés, ombres douces, cartes arrondies, Inter, emojis comme icônes, « hero + 3 cartes ».
