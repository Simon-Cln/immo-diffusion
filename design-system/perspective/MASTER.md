# Perspective — direction artistique

## Intention

Perspective adopte le langage d'un relevé architectural vivant : une photographie
immobilière documentaire, une grille suisse précise et des annotations courtes qui
expliquent ce qui est conservé ou transformable. La page doit ressembler à un outil
d'observation édité avec soin, pas à une collection de composants marketing.

## Palette

| Rôle | Valeur | Token |
|---|---:|---|
| Plâtre | `#F3F4F0` | `--plaster` |
| Bleu relevé | `#DCEAF0` | `--survey-blue` |
| Encre | `#0B2C38` | `--ink` |
| Minéral | `#7C969E` | `--mineral` |
| Masque | `#70B7CE` | `--mask` |
| Blanc | `#FFFFFF` | `--white` |

- L'encre porte le texte et les fonds de fermeture.
- Le plâtre est le fond principal ; le bleu relevé différencie les actes.
- La couleur masque n'apparaît que lorsqu'une zone modifiable est expliquée.
- Aucun gradient décoratif ni accent coloré isolé dans un titre.

## Typographie

- Famille unique : Figtree Variable, auto-hébergée.
- Graisses courantes : 350 à 560.
- Titres légers, approches serrées, alignés à gauche.
- Corps entre 16 et 19 px, interlignage généreux, longueur limitée à 72 caractères.
- Les annotations utilisent la casse phrase. Pas de labels systématiquement en capitales.

## Composition

- Grille éditoriale de douze colonnes, marges fluides et règles fines.
- Quatre actes visuellement distincts : comparer, comprendre, vérifier, continuer.
- La photographie porte la composition ; les textes décrivent une opération concrète.
- Les arrondis sont réservés aux cadres photographiques.
- Les actions prennent la forme de liens soulignés ou de contrôles linéaires.
- Un seul appel à l'action principal sur la landing.

## Signature pixellisée

Une trame de cellules de 6 à 8 px matérialise exclusivement une zone éditable :
masque photographique, bord du comparateur ou repère du mot-symbole. Elle n'est
jamais utilisée comme fond, texture ou décoration ambiante.

## Interaction et accessibilité

- Cibles tactiles d'au moins 44 × 44 px.
- Focus visible avec un contour encre/masque.
- Le comparateur accepte pointeur, toucher et clavier, conserve deux libellés
  persistants et borne sa valeur.
- Les changements d'état peuvent être fondus brièvement, sans déplacement gratuit.
- Sous `prefers-reduced-motion`, supprimer tout déplacement et rendre les états
  immédiatement accessibles.
- Vérifier sans débordement à 375, 768, 1024 et 1440 px.

## Interdits

- Pas de cartes marketing répétées, badges, témoignages, logos clients ou statistiques.
- Pas de boutons capsules, pictogrammes décoratifs, ombres flottantes ou verre dépoli.
- Pas d'accordéon générique décoré d'icônes.
- Pas de réutilisation d'une photographie entre deux actes.
- Pas de promesse inventée ni de confusion entre le bien réel et la projection.
- Ne pas charger SuisseIntl sans licence.

## Contrôle avant livraison

- Le studio, les routes et les données existantes restent intacts.
- Une seule action principale est mise en avant.
- Les quatre actes ont des compositions et des photographies propres.
- Navigation mobile, comparateur et accordéon sont utilisables au clavier et au toucher.
- Contraste, focus, réduction de mouvement et absence de débordement sont vérifiés.
