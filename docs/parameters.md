# Paramètres

| Variable | Défaut | Rôle |
|---|---:|---|
| `IMAGE_PROVIDER` | `mock` | moteur actif |
| `IMAGE_MODEL` | `mock-fidelity-v1` | modèle journalisé |
| `IMAGE_WORKFLOW` | `local-edit` | workflow forcé si nécessaire |
| `IMAGE_DEVICE` | `auto` | CPU, CUDA ou MPS |
| `IMAGE_OUTPUT_RESOLUTION` | `1536` | côté long cible |
| `IMAGE_ENABLE_MULTI_REFERENCE` | `true` | références multiples |
| `IMAGE_ENABLE_CONTROL` | `true` | profondeur et contours |
| `SEGMENTATION_PROVIDER` | `mock` | segmentation active |
| `VISION_PROVIDER` | `mock` | compréhension de scène |
| `ENABLE_SAM31` | `false` | activation explicite de SAM 3.1 |
| `ENABLE_DEPTH` | `true` | calcul/réutilisation de profondeur |
| `ENABLE_QUALITY_CHECK` | `true` | rapport qualité |
| `ENABLE_AUTO_REPAIR` | `false` | réparation locale automatique |
| `MAX_REPAIR_ATTEMPTS` | `2` | borne anti-boucle |

La force de transformation applicative reste entre 0 et 1. Pour une annonce, une valeur de départ de 0,35 est recommandée dans le MVP afin de favoriser la fidélité hors masque.
