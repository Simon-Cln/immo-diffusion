# Perspective — projection immobilière fidèle au réel

MVP local-first pour analyser une photographie immobilière, préparer un plan d’édition, générer une projection en tâche de fond et comparer le résultat sans perdre l’original de vue.

Le dépôt fournit un studio Next.js utilisable sans GPU, une API FastAPI persistée dans SQLite, des contrats de providers interchangeables et un pipeline mock qui reproduit les états du futur pipeline IA. Les images de démonstration sont des créations originales générées pour ce projet.

## Démarrage rapide — mode mock

Prérequis : Node 20+, pnpm 9+, Python 3.12+.

```bash
python3 -m venv .venv && .venv/bin/pip install -r apps/api/requirements.txt
pnpm install
pnpm dev
```

`pnpm dev` crée le `.env` depuis `.env.example` s’il manque, choisit des ports libres, puis démarre l’API et le studio ensemble en préfixant leurs journaux. Les adresses retenues sont imprimées au démarrage : par défaut <http://localhost:3000> pour le studio et <http://localhost:8000/docs> pour la documentation interactive. Ctrl+C arrête les deux services.

Si l’environnement Python est absent, le studio démarre quand même : l’en-tête indique « Moteur local hors ligne » et la commande d’installation est rappelée dans la console. Après l’import, le studio propose alors un aperçu Canvas distinct, explicitement signalé comme simulation locale et non persisté ; son export reçoit automatiquement la mention obligatoire.

Pour ne lancer qu’un service : `pnpm dev:web` ou `pnpm dev:api`. `make api` reste disponible et écrit, comme `pnpm dev`, la base SQLite et les fichiers dans `data/` à la racine quel que soit le répertoire courant.

## Docker

```bash
cp .env.example .env
docker compose up -d
```

Les services exposés sont `web`, `api`, `worker` et `redis`. Les données restent montées dans `./data`; aucun script ne les supprime implicitement.

## Modes d’exécution

- `mock` : aucune dépendance IA. Analyse, segmentation conceptuelle et progression sont simulées ; le résultat est un composite Pillow déterministe créé à partir de l’upload réel, avec mêmes dimensions, hashes et provenance. Aucun score qualité inventé n’est exposé.
- `local` : sélectionnez des implémentations locales dans `apps/api/app/providers/` et renseignez `LOCAL_MODEL_RUNTIME`, `LOCAL_MODEL_PATH` et `LOCAL_DEVICE`.
- `cloud` : implémentez le même protocole, stockez le secret hors du dépôt, puis renseignez le provider. L’interface doit avertir l’utilisateur avant qu’une image quitte la machine.

## SAM 3.1

SAM 3.1 est volontairement optionnel. Son environnement doit rester isolé du processus web : Python 3.12+, version récente de PyTorch et GPU CUDA compatible selon le dépôt officiel du modèle. Activez-le uniquement après installation de ce runtime :

```env
SEGMENTATION_PROVIDER=sam31
ENABLE_SAM31=true
LOCAL_DEVICE=cuda
```

Ajoutez un adaptateur qui implémente `SegmentationProvider` dans `apps/api/app/providers/base.py`. En cas d’indisponibilité, la chaîne prévue est SAM 3.1 → modèle alternatif → sélection manuelle → démonstration. Le frontend ne dépend jamais directement du modèle.

## Worker et logs

Le MVP exécute les petites tâches mock via `BackgroundTasks` afin de fonctionner sans infrastructure. Le service `worker` documente la frontière Celery/Redis pour les moteurs lourds. En production, branchez le dispatcher dans `GenerationService` et conservez les mêmes statuts et événements SSE.

```bash
make worker
docker compose logs -f api worker
```

## Ajouter un provider

1. Implémenter `ImageEditor`, `VisionProvider` ou `SegmentationProvider` dans `apps/api/app/providers/`.
2. Déclarer ses capacités (`inpainting`, contrôles, multi-références, résolution).
3. L’enregistrer dans la factory de `providers/factory.py`.
4. Ajouter ses variables dans `.env.example` et des tests de contrat.
5. Ne jamais exposer ses détails au frontend : `EditRequest` et `EditResult` sont la frontière stable.

## Ajouter un workflow

Créez une stratégie dans `ai/workflows/` avec ses entrées requises, contraintes, contrôles et critères de qualité. Le routeur choisit aujourd’hui parmi `empty-room`, `furnished-room`, `renovation`, `object-replacement` et `project-series`. Un workflow ne doit pas modifier les zones verrouillées.

## Tester

```bash
pnpm test      # vitest (studio) puis pytest (API)
pnpm e2e       # parcours navigateur
pnpm lint
```

`pnpm e2e` lance trois projets. `desktop` et `mobile` visent une origine d'API délibérément jamais servie, pour que les parcours hors ligne restent hors ligne quelle que soit la machine. Le projet `live` vise l'API locale réelle et vérifie ce que les autres ne peuvent pas : import, génération persistée et absence d'erreur CORS. Il se saute de lui-même si l'API n'écoute pas — lancez `pnpm dev` dans un autre terminal pour l'exécuter.

Pour cibler uniquement l’API avec l’environnement du dépôt : `cd apps/api && ../../.venv/bin/python -m pytest -q`.

Pour une nouvelle image : importez-la dans le studio, corrigez les éléments détectés, définissez les zones modifiables puis lancez une projection. Les tests IA futurs doivent employer un petit dataset fixe, des seeds reproductibles et mesurer au minimum contours, profondeur, fidélité hors masque et collisions.

Pour comparer deux modèles réels, exécutez le même `EditPlan`, les mêmes références et le même seed. Ne publiez un `QualityReport` que lorsque ses métriques sont effectivement calculées ; le provider mock n’en fabrique pas.

## Données et suppression

`originals/` reste immuable; les dérivés vont dans les dossiers `working`, `masks`, `outputs`, `repairs` et `exports`. Pour supprimer explicitement toutes les données locales de travail :

```bash
python scripts/clean_data.py --confirm
```

Les fixtures de démonstration ne sont pas supprimées. Voir [l’architecture](docs/architecture.md), [les workflows](docs/workflows.md) et [les limites](docs/known-limitations.md).
