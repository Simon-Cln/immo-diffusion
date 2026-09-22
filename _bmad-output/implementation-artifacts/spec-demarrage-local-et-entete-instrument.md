---
title: 'Rendre l’application fonctionnelle en local d’une seule commande et doter les pages d’un en-tête instrument de relevé'
type: 'feature'
created: '2026-09-20'
status: 'done'
route: 'full'
route_source: 'pinned'
review: 'thorough'
review_source: 'pinned'
lenses_ran: ['blind-hunter', 'edge-case-hunter', 'verification-gap', 'intent-alignment']
review_loop_iteration: 1
baseline_commit: 'NO_VCS'
context:
  - '{project-root}/design-system/perspective/MASTER.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** `pnpm dev` ne démarre que le front ; l’API n’est pas lancée, `.env` n’existe pas, `NEXT_PUBLIC_API_URL` n’est jamais lu par Next (il est à la racine, pas dans `apps/web`), le CORS de FastAPI n’autorise que le port 3000 alors que Next bascule sur 3001/3002 quand 3000 est pris, et `DATA_DIR=./data` se résout sur le CWD donc `make api` écrit dans `apps/api/data`. Résultat observé dans le navigateur : import d’une photo → « L’API locale est indisponible ». En parallèle, l’en-tête est un simple mot posé sur une ligne et la page n’a aucun moment de mouvement intentionnel.

**Approach:** Un seul point d’entrée `pnpm dev` qui prépare `.env`, démarre l’API et le web ensemble sur des ports déterministes et affiche un état de santé ; correction des trois défauts de câblage (CORS, résolution `DATA_DIR`, propagation de `NEXT_PUBLIC_API_URL`) ; et un en-tête partagé conçu comme un instrument de mesure — une réglule graduée dont le repère indique une grandeur réelle (profondeur de défilement sur la landing, avancement du pipeline dans le studio).

## Boundaries & Constraints

**Always:**
- Respecter `design-system/perspective/MASTER.md` : palette plâtre/encre/bleu relevé/masque, Figtree seule famille, alignement à gauche, casse phrase, cibles ≥ 44 × 44 px, focus visible, `prefers-reduced-motion` supprime tout déplacement.
- La trame pixellisée 8 px ne sert qu’au repère du mot-symbole (usage explicitement autorisé), jamais de fond ni de texture.
- Un seul moment de mouvement non déclenché par l’utilisateur par page ; tout autre mouvement répond à une action ou encode une donnée réelle.
- Le contrat API (`/api/v1/...`), le schéma SQLite, les providers et les fixtures restent inchangés.
- Zéro nouvelle dépendance npm ou pip.

**Never:**
- Pas de verre dépoli, d’ombre flottante, de bouton capsule, de gradient décoratif ni d’entrée fondu-glissé répétée section par section.
- Ne pas brancher de provider IA réel ni refondre la sandbox (déjà en `deferred-work.md`).
- Ne pas supprimer ni réécrire les données de `data/`.
- Ne pas exposer de score qualité ou de métrique non calculée.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Démarrage nu | Dépôt sans `.env`, ports 3000/8000 libres, `pnpm dev` | `.env` créé depuis `.env.example`, API sur 8000, web sur 3000, les deux URLs affichées | Aucune erreur attendue |
| Port occupé | 3000 déjà pris, `pnpm dev` | Le script choisit le port libre suivant, le passe à Next et l’ajoute aux origines CORS autorisées | Message nommant le port retenu |
| venv absent | `.venv` inexistant, `pnpm dev` | Le web démarre, l’API est signalée manquante avec la commande exacte à lancer | Le processus web n’est pas tué |
| API arrêtée | Web actif, API coupée, import d’une photo dans le studio | L’en-tête du studio indique « moteur local hors ligne » et l’écran d’erreur existant reste disponible | Réglages et image conservés |
| Origine inconnue | Requête avec `Origin: https://exemple.test` | Pas d’en-tête `Access-Control-Allow-Origin` | Requête rejetée par le navigateur |
| CWD arbitraire | `make api` depuis `apps/api`, `DATA_DIR=./data` | Les fichiers sont écrits dans `{racine}/data`, pas `apps/api/data` | Aucune erreur attendue |
| Mouvement réduit | `prefers-reduced-motion: reduce` | La réglule et le repère s’affichent à leur état final sans animation | Aucune erreur attendue |

</frozen-after-approval>

## Code Map

- `package.json` -- `dev` ne lance que `@perspective/web` ; y router le nouveau script.
- `scripts/dev.mjs` -- à créer ; orchestrateur Node natif (`child_process`, `net`), aucune dépendance.
- `apps/web/next.config.ts` -- n’injecte rien ; y charger le `.env` racine pour exposer `NEXT_PUBLIC_API_URL`.
- `apps/api/app/main.py:26-32` -- `allow_origins` codé en dur sur `localhost:3000` / `127.0.0.1:3000` : cause directe du blocage CORS constaté sur le port 3002.
- `apps/api/app/config.py:11` -- `ROOT_DIR` est déjà la racine ; `data_dir` résout `./data` sur le CWD. Réutiliser `ROOT_DIR` pour les chemins relatifs et charger `.env` avant l’évaluation du `dataclass` (`python-dotenv` est déjà installé dans `.venv`).
- `apps/web/lib/studio-pipeline.ts:88-92` -- `apiOrigin`/`apiBase` ; ajouter un `checkApiHealth()` réutilisant `apiRequest` sans le dupliquer.
- `apps/web/components/brand.tsx` -- mot-symbole à remplacer par le repère gradué ; utilisé par `floating-navbar.tsx` et `studio.tsx`.
- `apps/web/components/landing/floating-navbar.tsx` -- en-tête landing (menu mobile, Escape, `matchMedia` desktop) : conserver ce comportement clavier, remplacer la présentation.
- `apps/web/components/studio.tsx:1-60` -- en-tête studio inline (`Brand`, « Mode connexion locale », Historique, Quitter) et états `phase`/`progress` à brancher sur le repère.
- `apps/web/app/globals.css:249-289` -- `.nav-line-link`, `@keyframes rise`, bloc `prefers-reduced-motion` : étendre, ne pas casser.
- Ne pas toucher : `apps/api/app/api/router.py`, `apps/api/app/providers/`, `apps/api/migrations/`, `apps/web/components/mask-editor.tsx`, `before-after-viewer.tsx`.

## Tasks & Acceptance

**Execution:**
- [ ] `apps/api/app/config.py` -- charger `.env` racine via `dotenv` puis résoudre tout `DATA_DIR` relatif depuis `ROOT_DIR` -- les fichiers atterrissent au même endroit quel que soit le CWD.
- [ ] `apps/api/app/main.py` -- remplacer la liste d’origines figée par une liste lue dans `CORS_ORIGINS` plus un `allow_origin_regex` limité à `localhost`/`127.0.0.1` sur tout port -- débloque le studio quand Next change de port.
- [ ] `scripts/dev.mjs` -- créer l’orchestrateur : copie de `.env.example` si absent, choix des ports libres, démarrage API + web, logs préfixés, arrêt propre sur SIGINT, message explicite si `.venv` manque -- une commande unique fait tourner l’application.
- [ ] `package.json` -- `dev` → `node scripts/dev.mjs` ; ajouter `dev:web` et `dev:api` -- garder un échappatoire par service.
- [ ] `apps/web/next.config.ts` -- lire le `.env` racine et injecter `NEXT_PUBLIC_API_URL` -- le front vise la bonne API en dev comme en build.
- [ ] `apps/web/lib/studio-pipeline.ts` -- exporter `checkApiHealth()` (statut + mode) construit sur `apiRequest` -- l’en-tête peut afficher un état réel.
- [ ] `apps/web/components/brand.tsx` -- remplacer par l’en-tête instrument partagé : mot-symbole à repère pixellisé, réglule graduée, index de mesure piloté par une valeur 0–1 et une légende -- une seule pièce sert la landing et le studio.
- [ ] `apps/web/components/landing/floating-navbar.tsx` -- adopter l’en-tête instrument, l’index mesurant la profondeur de défilement ; conserver menu mobile, Escape et retour de focus -- l’en-tête devient un relevé, pas un décor.
- [ ] `apps/web/components/studio.tsx` -- adopter le même en-tête, index sur l’avancement du pipeline, légende sur l’état du moteur local issu de `checkApiHealth()` -- la panne est lisible avant l’échec.
- [ ] `apps/web/app/globals.css` -- styles de la réglule, du repère et du tracé d’ouverture ; étendre le bloc `prefers-reduced-motion` -- mouvement contenu et réversible.
- [ ] `apps/web/tests/` -- couvrir les cas de la matrice testables en unitaire : résolution de l’URL d’API et rendu de l’index (bornes 0, 1, valeur hors bornes) -- la matrice ne reste pas déclarative.
- [ ] `apps/api/tests/test_api.py` -- ajouter les cas CORS (origine localhost sur port arbitraire acceptée, origine externe refusée) et la résolution de `DATA_DIR` depuis un CWD différent -- verrouille les deux causes racines côté API.
- [ ] `README.md` -- refléter la commande unique et les ports -- la procédure documentée est celle qui fonctionne.

**Acceptance Criteria:**
- Étant donné un dépôt fraîchement cloné sans `.env`, quand l’utilisateur lance `pnpm dev`, alors l’API et le web démarrent ensemble et les deux URLs sont imprimées.
- Étant donné le studio ouvert et l’API en marche, quand l’utilisateur importe la photographie de démonstration puis lance une projection, alors une variante persistée s’affiche dans le comparateur avec sa mention obligatoire, sans passer par l’aperçu navigateur.
- Étant donné l’API arrêtée, quand l’utilisateur ouvre le studio, alors l’en-tête indique que le moteur local est hors ligne avant toute tentative d’import.
- Étant donné la landing au repos, quand l’utilisateur ne fait rien, alors le seul mouvement non déclenché est le tracé initial de la réglule, joué une fois.
- Étant donné un affichage à 375, 768, 1024 et 1440 px, quand l’en-tête est rendu, alors aucun débordement horizontal n’apparaît et la navigation reste utilisable au clavier.

## Implementation Notes

- Dépôt sans contrôle de version : `baseline_commit: NO_VCS`, revue conduite sur une reproduction intégrale des fichiers touchés.
- Diagnostic mené dans un vrai Chrome avant toute modification. Le symptôme rapporté venait de quatre causes cumulées, toutes confirmées à l'exécution.
- `pickPort` sondait `127.0.0.1` alors que Next écoute sur le joker : le port 3000 paraissait libre et Next mourait en `EADDRINUSE`. La sonde vérifie désormais les deux liaisons, et traite `EAFNOSUPPORT`/`EADDRNOTAVAIL` comme « libre » plutôt que « occupé ».
- Propager `NEXT_PUBLIC_API_URL` a cassé 10 tests e2e qui interceptaient en dur `127.0.0.1:8000` et supposaient l'API éteinte. Deux serveurs Playwright séparés règlent le problème : un sur une origine d'API jamais servie (parcours hors ligne et interceptés), un sur l'API réelle (projet `live`, qui se saute si l'API est éteinte).
- `resolveApiBase` était exporté et testé mais n'était pas le code exécuté : la base réelle était construite par une expression dupliquée. Les deux sites — studio et sandbox — dérivent maintenant du même normalisateur, et `/sandbox` cesse de diverger sur son défaut (`localhost` contre `127.0.0.1`).
- Le joker CORS de boucle locale est conditionné à `APP_ENV` local : combiné à `allow_credentials`, il n'a rien à faire hors poste de développement. La boucle IPv6 `[::1]` est admise.
- La lecture affichée dans l'en-tête ne contredit plus la position de l'index : `studioMeasure()` est la seule source, et l'avancement de la projection reste nommé dans la légende.
- L'état du moteur reste visible à toutes les largeurs quand il est hors ligne, et repasse hors ligne si une génération échoue.
- Deux régressions introduites puis corrigées pendant la revue, toutes deux reproduites avant correctif :
  - un `ResizeObserver` posé sur `documentElement` pour suivre les changements de hauteur bouclait (le rendu déclenché modifie la hauteur observée) et bloquait `load` : deux parcours mobiles passaient de 3 s à un dépassement de 45 s. Remplacé par une relecture au chargement et une mesure quantifiée au millième.
  - trois serveurs Next partageaient `apps/web/.next` et le corrompaient mutuellement (erreurs 500, `routes-manifest.json` absent). `distDir` est désormais piloté par `NEXT_DIST_DIR`, avec un dossier par serveur.

### Hors périmètre, à décider

- `app.mount("/files", StaticFiles(directory=settings.data_dir))` sert tout `data/`, y compris `app.db`. Défaut préexistant, non introduit ici, mais `GET /files/app.db` télécharge la base. À traiter séparément (servir les seuls sous-dossiers publics, ou déplacer la base hors de `data_dir`).
- `Settings` lit l'environnement à la définition de la classe, `capabilities()` à l'appel : incohérent sous reconfiguration. Préexistant.

## Spec Change Log

## Review Triage Log

Passe 1 — `thorough`, 4 lentilles. Verdicts : 18 retenues (patchées), 1 réfutée, 2 différées.

| Verdict | Constat | Suite donnée |
|---|---|---|
| Réfutée | « Le bloc `prefers-reduced-motion` est avalé par `.studio-index` » | Faux : le bloc est intact à `globals.css:476`. La lentille lisait la reproduction concaténée, pas le fichier. Vérifié aussi à l'exécution (`animationName: none`, `transition: 0s`). |
| Haute | `resolveApiBase` testé mais jamais appelé en production | `studio-pipeline.ts` dérive `apiOrigin`/`apiBase` du normalisateur ; test sur la base réellement exportée. |
| Haute | `/sandbox` construit sa base à part, avec un autre défaut | Utilise `resolveApiBase`. |
| Haute | Joker CORS actif en toute `APP_ENV` avec `allow_credentials` | `cors_origin_regex()` conditionné à l'environnement local ; test des deux modes. |
| Haute | `_load_root_env` non testé, fixtures rendant son absence indétectable | Parseur extrait, testé (export, commentaire en ligne, clé vide, fichier binaire, précédence de l'environnement). |
| Haute | `rootEnv` de `next.config.ts` non testé, échec masqué par un défaut identique | Exporté et testé, dont un cas distinguant valeur lue et défaut. |
| Haute | Cartographie phase → mesure du studio non observée | `studioMeasure()` extrait et testé ; e2e vérifie la progression réelle de l'index. |
| Haute | `reuseExistingServer: true` annule l'override `NEXT_PUBLIC_API_URL` | Port dédié 3100 et réutilisation limitée à la CI. |
| Haute | Lecture affichée contredisant l'index pendant la génération | Source unique `studioMeasure()` ; lecture par défaut cohérente. |
| Haute | L'état « hors ligne » ne repassait jamais hors ligne | Re-sondé à l'échec de génération ; `.catch` sur la sonde initiale. |
| Moyenne | État du moteur invisible sous 768 px | Affiché à toutes les largeurs quand hors ligne ; couvert en e2e. |
| Moyenne | Tests Python hors de `pnpm test` | `test:api`, `test:web`, `test` exécute les deux. |
| Moyenne | `make api` lançait un `uvicorn` système | Utilise l'interpréteur du `.venv`. |
| Moyenne | Pas de garde d'erreur autour de `main()` | `try/catch`, arrêt propre, code de sortie non nul. |
| Moyenne | `WEB_PORT` ignoré en mode `--api` | Honoré dans les deux branches. |
| Moyenne | Argument inconnu silencieusement ignoré | Rejeté avec la liste des options. |
| Moyenne | `realpathSync` pouvait lever à l'import | Garde `isEntryPoint()`. |
| Moyenne | `MAX_UPLOAD_MB` malformé cassait l'import | `_int_env()` retombe sur le défaut ; testé. |
| Moyenne | Ports codés en dur dans les tests | Ports demandés au système, assertions relatives. |
| Différée | `main()` sans test (composition env/ports non séparable de `spawn`) | Couvert indirectement par le projet `live` ; refactor disproportionné ici. |
| Différée | Trois parseurs `.env` (Node, Next, Python) | Trois runtimes distincts ; mutualisation non triviale. |

## Design Notes

L’en-tête est conçu comme l’instrument du relevé plutôt que comme une barre de navigation : sa ligne basse est une réglule graduée (traits fins tous les 8 px, trait long tous les 64 px) et un index couleur masque s’y déplace pour indiquer une grandeur réellement mesurée. Le mouvement est donc porteur d’information, ce qui évite l’entrée fondu-glissé générique. Un seul moment orchestré : au premier rendu, la réglule se trace de gauche à droite et l’index vient se poser sur sa valeur.

```css
.rule-scale {
  background-image:
    linear-gradient(90deg, rgba(11,44,56,.28) 1px, transparent 1px),
    linear-gradient(90deg, rgba(11,44,56,.55) 1px, transparent 1px);
  background-size: 8px 6px, 64px 11px;
  background-position: 0 bottom;
  background-repeat: repeat-x;
}
.rule-index { transform: translateX(calc(var(--measure) * 100cqw)); }
```

Le même composant sert deux grandeurs : `--measure` vaut la profondeur de défilement sur la landing et l’avancement de la génération dans le studio. La légende textuelle à côté de l’index nomme la grandeur, pour que l’information ne repose pas uniquement sur la position.

## Verification

**Commands:**
- `pnpm test` -- attendu : vitest puis pytest, tous verts (y compris CORS, `DATA_DIR`, chargement `.env`, cartographie du studio).
- `pnpm e2e` -- attendu : projets `desktop`, `mobile` et `live` verts ; `live` se saute si l'API n'écoute pas.
- `pnpm --filter @perspective/web typecheck` -- attendu : aucune erreur TypeScript.
- `pnpm --filter @perspective/web lint` -- attendu : aucune erreur ESLint.
- `pnpm --filter @perspective/web build` -- attendu : build Next réussi.

**Manual checks (if no CLI):**
- `pnpm dev` depuis un dépôt sans `.env` : les deux services démarrent, `curl http://localhost:8000/api/v1/health` répond `ok`.
- Parcours navigateur complet : import de la photographie de démonstration → réglages → projection → comparateur → export, en vérifiant qu’aucune erreur CORS n’apparaît en console.
- Capture d’écran de l’en-tête à 375 et 1440 px, au repos et après défilement, plus une passe avec `prefers-reduced-motion: reduce` active.
