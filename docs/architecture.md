# Architecture

## Principe

Un moteur commun alimente tous les usages. Le frontend ne connaît ni SAM 3.1, ni un moteur d’image particulier. Il manipule des projets, assets, analyses, masques, plans, générations, variantes et exports.

```text
Next.js studio
  ├─ mode autonome mock
  └─ API /api/v1
       ├─ SQLite + stockage local
       ├─ services de domaine
       ├─ interfaces de providers
       └─ dispatcher asynchrone
            ├─ analyse / segmentation
            ├─ géométrie / graphe de scène
            ├─ génération
            └─ qualité / réparation locale
```

Le MVP utilise `BackgroundTasks` pour rester simple à lancer. La frontière worker est explicite dans `workers/`; Celery/Redis pourra remplacer le dispatcher sans modifier les contrats HTTP.

## Invariants

- `data/originals` est immuable après l’import.
- Les transformations écrivent dans un dossier dérivé.
- Le masque de conservation prévaut sur le prompt.
- Une réparation est locale et limitée en nombre.
- Les paramètres, seed, provider, modèle et workflow sont conservés.
- Un export public porte toujours la mention de projection.
- Un score qualité reste indicatif et son détail est visible.

## Données

Le schéma exécutable minimal stocke `projects`, `assets`, `documents`, `generations` et `events`. Le type de document discrimine analyses, masques, géométries, graphes, plans, réparations et exports. Lors de la migration PostgreSQL, ces documents deviennent les tables dédiées décrites dans le cahier des charges.

## Sécurité

Les noms de fichiers sont neutralisés, les types et tailles contrôlés, le contenu image vérifié par Pillow et les chemins résolus sous `DATA_DIR`. Les futures routes multi-tenant devront filtrer chaque requête par organisation et rôle avant activation professionnelle.
