# Règles front

(Elles valent pour le **vrai** front. La console de test actuelle, SPEC section 10, n'a volontairement
aucun design : ne pas lui en ajouter un, le remplacer le moment venu.)

Je veux éviter le design « générique fait par une IA ».

- Sans référence visuelle, ne jamais inventer le design. Je fournirai des captures
  ou des exemples (sources : jiro.build, navbar.gallery, footer.design, cta.gallery,
  styles.refero.design qui fournit des fichiers DESIGN.md). Ces références sont prioritaires
  sur tout choix par défaut.
- Interdits par défaut : dégradés violets, cartes arrondies partout, Inter comme police
  par défaut, ombres douces génériques, emojis en guise d'icônes, mises en page « hero +
  3 cartes ».
- Méthode obligatoire :
  1. Définir une direction visuelle (style, palette, typographie, espacements) à partir
     de mes références, avec le skill UI UX Pro Max, et la consigner dans
     `apps/web/DESIGN.md` → me la faire valider AVANT de coder.
  2. Construire les composants en respectant strictement DESIGN.md (tokens CSS / thème
     centralisé, pas de valeurs en dur).
  3. Vérifier avec Playwright CLI (captures desktop + mobile, clics sur tous les éléments
     interactifs, recherche de bugs), corriger avec le skill Impeccable, puis refaire des
     captures.
- Superpowers (idée → plan → tests → code) uniquement pour les grosses fonctionnalités.
