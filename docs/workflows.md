# Workflows d’édition

Le routeur choisit une stratégie, il ne demande jamais une régénération globale par défaut.

| Cas | Masques | Contrôles | Stratégie |
|---|---|---|---|
| Pièce vide | zone libre + conservation | profondeur, perspective | ajout local de mobilier |
| Pièce meublée | objets à retirer/conserver | profondeur, contours | suppression puis inpainting |
| Rénovation | murs, sols, surfaces | plans, matériaux, contours | édition faible hors surface |
| Objet remplacé | instance ciblée | ombre, profondeur, référence | inpainting local |
| Série | masques par pièce | mémoire de projet | paramètres et références partagés |

## Pipeline

1. Normaliser une copie de travail et conserver l’original.
2. Produire une analyse multimodale corrigeable.
3. Segmenter par concept puis fusionner les entrées manuelles.
4. Estimer profondeur, contours, plans et perspective.
5. Construire le graphe de scène.
6. Produire et exposer le plan d’édition.
7. Router vers le workflow adapté.
8. Générer sous contrôle des masques et de la géométrie.
9. Mesurer fidélité, conformité et réalisme.
10. Réparer localement si nécessaire, au maximum deux fois.
11. Classer les variantes en exposant les détails du score.

## Cache

La clé d’analyse dépend du hash de l’original et de la version du provider. La géométrie dépend du même hash. Le graphe dépend de la géométrie et des contraintes. Les embeddings de référence dépendent du hash du fichier et du modèle d’encodage.
