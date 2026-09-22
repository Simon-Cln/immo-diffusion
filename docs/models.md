# Modèles et providers

## Contrats

- `VisionProvider.analyse` retourne une scène structurée et modifiable.
- `SegmentationProvider.segment` retourne les instances avec masque, boîte, confiance et action.
- `ImageEditor.generate` reçoit un `EditRequest` neutre et retourne un `EditResult` reproductible.
- `StorageProvider` isole le stockage local d’un futur stockage S3.

## SAM 3.1

Le dépôt ne télécharge aucun poids. L’adaptateur SAM 3.1 doit vivre dans un runtime isolé compatible avec ses exigences officielles. Il ne devient disponible que si `ENABLE_SAM31=true` et si le health check du runtime réussit. Sinon, l’API annonce la sélection manuelle ou le mode mock.

## Génération

Les implémentations cibles sont :

- `MockImageEditor` pour le développement déterministe ;
- `LocalImageEditor` pour un modèle open-weight ;
- `CloudImageEditor` pour une capacité distante explicite.

Toutes doivent déclarer résolution, inpainting, multi-références, contrôles de profondeur/contours et gestion du seed. Une absence de capacité doit être visible dans `/api/v1/capabilities`.
