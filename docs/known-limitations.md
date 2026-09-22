# Limites connues du MVP

- Le mode mock transforme la photo utilisateur avec un composite Pillow déterministe et distinct. Ce relevé synthétique sert à valider le parcours et la provenance ; il ne simule pas un rendu photoréaliste.
- Lorsque l’API locale est absente, le studio peut produire un composite Canvas distinct. Cet aperçu navigateur est explicitement marqué « simulé local » et n’est pas persisté dans l’historique.
- La segmentation mock retourne des concepts déterministes, sans masque bitmap réel côté API. L’éditeur manuel fonctionne dans le navigateur.
- La profondeur, les contours et le graphe de scène sont contractuels mais pas calculés par un modèle dans ce dépôt.
- `BackgroundTasks` convient au prototype, pas aux longues tâches GPU. Brancher Redis/Celery avant une charge multi-utilisateur.
- Le stockage ne met pas encore en œuvre l’isolation par organisation. Ne pas exposer l’API sur Internet sans authentification et autorisation.
- HEIC est accepté dans le contrat, mais dépend du codec Pillow installé sur la machine.
- Les URLs `blob:` de photos locales ne survivent pas au redémarrage du navigateur ; l’API est nécessaire pour un historique persistant de ces fichiers.
- Aucun score qualité ni recommandation n’est produit en mode mock : une validation géométrique réelle nécessitera un provider mesurant effectivement ces propriétés.
