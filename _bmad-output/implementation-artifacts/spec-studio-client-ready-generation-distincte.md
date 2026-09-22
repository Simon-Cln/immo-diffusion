---
title: 'Refondre le studio et garantir une projection distincte pour chaque image'
type: 'feature'
created: '2026-09-20'
status: 'done'
route: 'full'
route_source: 'auto'
baseline_commit: 'NO_VCS'
review: 'thorough'
review_source: 'auto'
lenses_ran:
  - 'blind-hunter'
  - 'edge-case-hunter'
  - 'verification-gap'
  - 'intent-alignment'
review_loop_iteration: 0
context:
  - '{project-root}/design-system/perspective/MASTER.md'
  - '{project-root}/docs/architecture.md'
  - '{project-root}/docs/known-limitations.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Le studio ressemble à un dashboard IA générique et simule tout dans le navigateur. Pour un upload, frontend et provider mock recopient l’original comme résultat tout en affichant des scores inventés.

**Approach:** Créer une table de relevé client-ready centrée sur la photo et un rail de décisions. Brancher l’API locale et garantir que tout upload produit en mock un dérivé déterministe, distinct et identifié comme simulation ; conserver un fallback navigateur honnête hors ligne.

## Boundaries & Constraints

**Always:** Garder l’original immuable et les providers interchangeables ; propager fichier, style, intention, intensité, seed et provenance ; afficher analyse, génération, erreur, annulation et reprise ; annoncer `mock`, `local` ou `cloud` ; suivre la DA « relevé architectural vivant » ; préserver clavier, toucher, focus, mouvement réduit et 375/768/1024/1440 px.

**Never:** Présenter le mock comme photoréaliste ; afficher score ou recommandation non calculé ; recopier l’original ou substituer une fixture ; ajouter verre, scan, capsules, cartes ou icônes décoratives ; implémenter auth, multi-tenant, GPU ou cloud.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|---|---|---|---|
| Upload connecté | Image valide, API disponible | Projet, asset, analyse et génération persistés ; sortie distincte et traçable | Erreur contextualisée, réglages conservés, reprise possible |
| Upload hors ligne | Image valide, API indisponible | Composite Canvas distinct marqué « aperçu simulé local » | Pas de persistance prétendue ; relance API proposée |
| Génération mock | Image arbitraire, mêmes paramètres/seed | Dimensions conservées, rendu déterministe, hashes différents | Refuser `completed` si identique |
| Annulation | Traitement actif | Polling/timers stoppés, aucune transition tardive vers résultat | Retour à la configuration sans perdre l’image |
| Fichier invalide | Type/taille/résolution refusés | Aucun changement de phase | `role=alert` avec correction attendue |

</frozen-after-approval>

## Code Map

- `apps/web/components/studio.tsx` — remplacer la simulation locale par `upload → analysing → configure → generating → result/error` ; garder validation, export et historique.
- `apps/web/lib/studio-pipeline.ts` — client typé : health, projet, asset, analyse, génération, polling/annulation, URLs et fallback Canvas.
- `apps/web/components/before-after-viewer.tsx` — reprendre le comparateur landing : labels persistants, clavier, toucher vertical, mention mobile.
- `apps/web/components/mask-editor.tsx` — conserver le canvas, sérialiser le masque et corriger dialog, focus, Escape et cibles tactiles.
- `apps/api/app/providers/mock.py` — renderer Pillow déterministe sur la vraie source, mêmes dimensions, mention de simulation.
- `apps/api/app/services/generation.py`, `domain/models.py`, `api/router.py` — valider l’asset du projet, journaliser provider/modèle/hashes/provenance, supprimer les faux scores.
- `apps/api/tests/`, `apps/web/tests/studio.e2e.ts` — différence, déterminisme, mauvais projet, fallback, annulation, masque, comparateur et responsive.
- `docs/known-limitations.md`, `README.md` — limites du mock et voie local/cloud.

## Tasks & Acceptance

**Execution:**
- [x] Backend mock et validation — produire un dérivé synthétique distinct, traçable et honnête pour tout upload.
- [x] Client pipeline — connecter le studio à FastAPI avec fallback local, annulation, erreurs et historique reproductible.
- [x] Refonte UI — reconstruire tous les états du studio et l’éditeur de masque comme une table de relevé cohérente avec la landing.
- [x] Comparaison/export — garantir deux sources distinctes, mention toujours visible et export conservé.
- [x] Tests/docs — verrouiller les cas de la matrice et les limites du mode simulé.

**Acceptance Criteria:**
- Given une image utilisateur quelconque, when une projection mock se termine, then l’avant et l’après diffèrent, partagent les mêmes dimensions et exposent provenance, seed et identifiant de génération.
- Given chaque breakpoint, when le parcours est utilisé, then une action principale guide l’étape, les contrôles font au moins 44 px et rien ne déborde.
- Given un backend absent ou en erreur, when l’utilisateur poursuit, then un fallback simulé distinct est proposé sans perte de réglages ni confusion avec une vraie IA.
- Given une annulation, when le temps initial s’écoule, then aucun résultat tardif n’est enregistré ou affiché.

## Implementation Notes

- Le Studio suit désormais une composition de « table de relevé » : photographie dominante, rail de décisions, règles fines et une action principale par phase, sans cartes décoratives ni scores simulés.
- Le chemin nominal utilise FastAPI pour créer projet, asset, analyse et génération. Le fallback Canvas n'est déclenché qu'en cas d'indisponibilité et s'annonce explicitement comme aperçu local simulé, non persisté et sans IA.
- Le provider mock travaille sur le fichier réellement envoyé, applique une transformation Pillow déterministe, respecte le masque manuel, conserve les dimensions et publie seed, modèle, workflow, hashes et provenance.
- Le service refuse une sortie indécodable, redimensionnée, identique pixel à pixel, modifiée hors masque ou ayant altéré la source. Il nettoie les sorties invalides et finalise atomiquement vis-à-vis d'une annulation.
- Le comparateur est clavier/tactile, l'éditeur de masque respecte le ratio source et l'export navigateur comme l'export API composent une mention lisible, y compris sur une image étroite.
- Les adaptateurs `local` et `cloud` restent volontairement non configurés : la livraison couvre un mock backend réel et un fallback navigateur honnête, sans prétendre exécuter un modèle génératif.

## Spec Change Log

## Review Triage Log

| ID | Verdict | Route | Evidence |
|---|---|---|---|
| B01 | high | patch | `manual_mask` est envoyé comme texte mais aucun renderer ne le lit ; la promesse de zones verrouillées est donc fausse. |
| B02 | medium | patch | Le canvas 3:2 et l’image `object-cover` recadrent les formats non 3:2 ; les coordonnées du masque ne correspondent pas aux pixels source. |
| B03 | medium | patch | Le canvas et `painted` ne sont pas réinitialisés à chaque couple image/masque ; un dessin précédent peut survivre à une nouvelle source ou à une annulation. |
| B04 | medium | patch | Le schéma accepte 1–4 variantes mais `GenerationService` n’appelle le provider qu’une fois. |
| B05 | medium | patch | « Produire une autre variante » réutilise le même seed avec deux renderers déterministes, donc reproduit les mêmes pixels. |
| B06 | medium | patch | `choose_workflow` cherche `renov` dans un libellé français accentué et route « Rénovation légère » vers `empty-room`. |
| B07 | medium | defer | `room_id` et `edit_plan_id` sont des champs API préexistants non validés/non consommés ; leur raccordement dépasse la correction Studio/mock. |
| B08 | medium | patch | Avant réception du `generation_id`, l’abort client peut perdre l’identifiant d’une tâche déjà créée côté serveur. |
| B09 | low | patch | Le bouton de reprise d’une erreur de génération relance actuellement tout l’upload/analyse au lieu de relancer avec les réglages conservés. |
| B10 | medium | patch | Une analyse échouée après création du projet/asset laisse des ressources orphelines ; le nouveau client doit effectuer un nettoyage best-effort. |
| B11 | medium | defer | `DELETE /projects` ne cascade pas vers les données/fichiers ; défaut backend préexistant hors de la refonte Studio ciblée. |
| B12 | medium | defer | Deux assets peuvent partager le même chemin content-addressed et la suppression de l’un casse l’autre ; défaut de stockage préexistant. |
| B13 | medium | defer | Les options d’export API (`resolution`, logo, disclaimer) sont acceptées sans toutes être appliquées ; contrat préexistant hors flux Studio actuel. |
| B14 | high | patch | Les deux exporters dessinent une phrase non mesurée sur une seule ligne ; la mention obligatoire est tronquée sur les images étroites. |
| B15 | medium | defer | La route repair crée un document `queued` sans worker ; fonctionnalité préexistante non utilisée par ce Studio. |
| B16 | low | defer | `AnalysisCreate.provider` est ignoré au profit de la configuration globale ; dette de contrat provider préexistante. |
| B17 | medium | patch | L’historique affirme conserver workflow et paramètres mais l’index local ne les stocke pas et le texte « Persisté par l’API » est ambigu. |
| B18 | medium | patch | Un JSON localStorage corrompu fait échouer l’effet de la page historique ; un parse défensif est nécessaire. |
| B19 | medium | patch | Le renderer mock n’applique pas `ImageOps.exif_transpose`, ce qui peut produire une dérivée tournée pour les photos mobiles. |
| B20 | low | patch | Le README documente `remote` alors que la factory accepte `cloud`. |
| V01 | high | patch | Gap vérifié de B01 : les tests de masque ne contrôlent actuellement que le message UI, jamais les pixels protégés. |
| V02 | high | patch | Le test d’export n’appelle pas `exportProjection` et l’E2E ne clique pas le téléchargement ; l’invariant de mention n’est pas exercé. |
| V03 | medium | patch | Le test d’annulation coupe durant le premier délai et n’atteint pas la garde post-provider. |
| V04 | medium | patch | `make test` lance `pytest` depuis la racine API sans environnement d’import fiable ; le chemin documenté ne collecte pas les tests dans l’environnement vérifié. |
| V05 | medium | patch | Confirmation indépendante de B04 : aucune vérification ne demande plusieurs variantes. |
| V06 | medium | patch | Confirmation indépendante de B06 : aucun test ne sélectionne l’intention française de rénovation. |
| E01 | medium | defer | Confirmation de B11 : suppression projet sans cascade. |
| E02 | medium | defer | Confirmation de B12 : suppression d’un fichier partagé par deux assets. |
| E03 | medium | patch | La route d’annulation accepte un statut terminal et prétend avoir demandé l’annulation ; une réponse 409 est plus exacte. |
| E04 | medium | patch | La route retry accepte une génération active/terminée avec succès et peut lancer des doublons ; limiter aux statuts `failed/cancelled`. |
| E05 | medium | defer | Confirmation de B15 : repair reste éternellement en file. |
| E06 | medium | defer | Confirmation de B13 : métadonnées d’export en contradiction avec les options non exécutées. |
| E07 | medium | patch | Confirmation de B06 : le libellé français choisit le mauvais workflow. |
| E08 | medium | defer | Un provider réel sans timeout peut bloquer le prototype ; résilience provider à traiter avec le worker/Celery futur. |
| E09 | high | patch | Aucun contrôle n’ouvre/valide la sortie provider ni ne vérifie ses dimensions avant `completed`. |
| E10 | high | patch | Un simple réencodage à pixels identiques passe la comparaison SHA-256 ; le garde-fou doit comparer les pixels normalisés. |
| E11 | high | patch | Le hash original n’est pas capturé avant l’appel provider ; un provider mutateur pourrait corrompre la source immuable sans détection. |
| E12 | medium | patch | Confirmation de B04 : le nombre de variantes accepté est ignoré. |
| E13 | medium | patch | Une exception après création de la sortie peut laisser un fichier orphelin dans `outputs/`. |
| E14 | medium | patch | Confirmation de B03 : un masque d’une autre image peut survivre à la réouverture. |
| E15 | medium | patch | La gomme peut vider tout le canvas sans remettre `painted=false`, autorisant un masque vide annoncé actif. |
| E16 | medium | patch | Deux validations d’images concurrentes peuvent terminer dans l’ordre inverse et remplacer le dernier choix. |
| E17 | medium | patch | `apiRequest` n’aborte pas immédiatement lorsque le signal source est déjà annulé avant l’ajout du listener. |
| E18 | medium | patch | Confirmation de B10 : échec/abort après création d’asset laisse projet, ligne et fichier. |
| E19 | medium | patch | Le polling n’a pas de deadline globale et peut tourner indéfiniment sur un statut non terminal. |
| E20 | medium | patch | Confirmation de B18 : historique corrompu fait casser la page. |
| E21 | high | patch | La vérification d’annulation puis l’écriture `completed` ne sont pas atomiques ; une annulation peut intervenir dans l’intervalle. |
| E22 | high | patch | Confirmation de B01 : le fallback Canvas ignore également `settings.mask`. |
| E23 | medium | patch | Confirmation de B17 : l’index historique n’est pas suffisant pour reproduire la génération. |
| E24 | high | patch | Confirmation de B14 : la mention obligatoire peut être coupée dans l’export navigateur. |
| I01 | low | reject | Le manque d’un E2E navigateur→API vivant est réel, mais les contrats frontend, API et provider sont exercés séparément et un nouveau harness serait disproportionné pour ce défaut faible. |
| I02 | low | patch | Les formats valides PNG/WebP ne sont pas inclus dans la preuve de génération ; un test provider paramétré est une correction directe. |
| I03 | false | reject | La déterminisme appartient au provider ; l’orchestrateur persiste et réinjecte seed/paramètres sans autre source d’entropie. |
| I04 | false | reject | Les hashes réels sont vérifiés dans le test API/provider ; l’E2E mocké vérifie le contrat d’affichage et non le moteur. |
| I05 | false | reject | La qualité visuelle a été contrôlée manuellement sur les captures 375/768/1024/1440 en complément des gardes mécaniques. |
| I06 | false | reject | Le reviewer confirme lui-même que l’honnêteté du fallback est directement alignée et testée. |
| I07 | false | reject | L’intention exige le déterminisme du provider mock, pas l’identité temporelle complète de l’enregistrement fallback non persisté. |
| R01 | low | patch | Le port Playwright figé à 3000 pouvait réutiliser un serveur de développement étranger au test ; le port est désormais configurable et le parcours complet a été rejoué sur 3100. |

## Design Notes

Concept « table de relevé » : photo dominante sur plan de travail encre, rail droit typographique séparé par des règles et journal de traitement sans cartes. Sur mobile, séquence verticale avec action courante accessible. La couleur masque encode seulement l’édition ; les statuts reposent sur texte, position et contraste.

## Verification

**Commands:**
- `cd apps/api && ../../.venv/bin/python -m pytest -q` — 16 tests passés ; provider et routes API couvrent notamment hashes distincts, déterminisme, masques, variantes et annulation.
- `cd apps/api && ../../.venv/bin/ruff check app tests` — aucun défaut.
- `cd apps/web && pnpm lint && pnpm typecheck && pnpm test && pnpm build` — lint et typage verts, 1 test unitaire passé, build Next.js réussi.
- `cd apps/web && PLAYWRIGHT_PORT=3100 pnpm e2e` — 28 tests passés sur desktop et mobile : connecté simulé, fallback hors ligne, annulation, masque, export et comparateur.
- `cd apps/web && pnpm visual-check` — 14 captures, aucun overflow, contrôle inférieur à 44 px ou erreur runtime aux largeurs 375, 768, 1024 et 1440 px.

**Manual checks:**
- Interface contrôlée sur les captures Studio desktop, résultat, tablette et mobile : la photographie reste dominante, la provenance est lisible et le statut « simulation » est impossible à manquer.
