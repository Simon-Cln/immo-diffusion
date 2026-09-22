- source_spec: none
  summary: Reconcevoir la sandbox comme un atelier guidé, intuitif et fiable pour exécuter le pipeline étape par étape.
  evidence: Ce livrable interne est indépendant de la refonte publique de la landing et nécessite son propre travail d’architecture d’information, d’états et de validation backend.
- source_spec: `_bmad-output/implementation-artifacts/spec-studio-client-ready-generation-distincte.md`
  summary: Valider et consommer réellement `room_id` et `edit_plan_id` dans la génération.
  evidence: Les champs sont exposés par le contrat API préexistant mais ne sont ni vérifiés par projet ni transmis au provider ; ce raccordement appartient au futur pipeline scène/plan.
- source_spec: `_bmad-output/implementation-artifacts/spec-studio-client-ready-generation-distincte.md`
  summary: Implémenter la suppression complète et sûre des données d’un projet.
  evidence: `DELETE /projects` ne cascade pas vers assets, documents, générations, événements et fichiers, et le stockage content-addressed ne compte pas encore les références partagées.
- source_spec: `_bmad-output/implementation-artifacts/spec-studio-client-ready-generation-distincte.md`
  summary: Aligner les options de l’API d’export sur les transformations réellement exécutées.
  evidence: `resolution`, `include_logo` et `include_disclaimer` sont acceptés et enregistrés alors que le renderer d’export ne les applique pas tous.
- source_spec: `_bmad-output/implementation-artifacts/spec-studio-client-ready-generation-distincte.md`
  summary: Brancher la route de réparation sur une tâche et un cycle de statut réels.
  evidence: La route crée actuellement un document `queued` sans planifier de worker ni produire de variante réparée.
- source_spec: `_bmad-output/implementation-artifacts/spec-studio-client-ready-generation-distincte.md`
  summary: Clarifier la sélection des providers d’analyse par requête.
  evidence: `AnalysisCreate.provider` est accepté mais l’analyse utilise toujours les providers globaux de configuration.
- source_spec: `_bmad-output/implementation-artifacts/spec-studio-client-ready-generation-distincte.md`
  summary: Ajouter timeouts, interruption coopérative et dead-letter handling aux providers longs.
  evidence: Un adaptateur réel qui ne retourne jamais peut maintenir une génération active indéfiniment ; cette résilience doit accompagner le dispatcher worker/Celery futur.
