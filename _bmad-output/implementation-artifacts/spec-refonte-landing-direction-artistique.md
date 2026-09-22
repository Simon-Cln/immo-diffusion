---
title: 'Refondre la landing autour d’une direction artistique de relevé architectural vivant'
type: 'refactor'
created: '2026-09-20'
status: 'done'
route: 'full'
route_source: 'auto'
baseline_commit: 'NO_VCS'
review: 'thorough'
review_source: 'auto'
lenses_ran: ['blind-hunter', 'edge-case-hunter', 'verification-gap', 'intent-alignment']
review_loop_iteration: 0
context:
  - '{project-root}/design-system/perspective/MASTER.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** La landing est plus propre qu’avant, mais reste identifiable comme une composition générée : header en capsules, pictogrammes décoratifs, CTA répétés, accordéon générique, mêmes appartements réutilisés et absence de langage graphique propre au produit.

**Approach:** Construire une direction « relevé architectural vivant » : photographie immobilière documentaire, typographie suisse légère, composition éditoriale, annotations de conservation et trame pixellisée uniquement pour matérialiser les zones transformables. Réduire la page à quatre actes distincts — comparer, comprendre, vérifier, continuer — sans répéter le studio sous plusieurs formes.

## Boundaries & Constraints

**Always:** Conserver les routes, le studio et les données existantes ; garder le français ; rendre le comparateur hero utilisable au clavier et au toucher ; réserver les arrondis aux cadres photographiques ; utiliser la pixellisation comme information sur les masques, jamais comme décoration ambiante ; employer des photographies différentes entre les actes ; respecter `prefers-reduced-motion`, les contrastes et les largeurs 375/768/1024/1440 px.

**Never:** Ajouter des statistiques, logos, témoignages ou promesses inventés ; multiplier les cartes, badges, gradients, icônes et boutons-capsules ; reproduire Numa ou LinusBio à l’identique ; charger SuisseIntl sans licence ; modifier la sandbox dans cette itération ; remplacer une interaction fonctionnelle par une maquette.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Comparaison | Curseur, clavier ou toucher | La séparation révèle continuellement l’existant et le scénario avec deux libellés persistants | Valeur bornée, images toujours superposées sans saut |
| Navigation mobile | Menu fermé/ouvert | Panneau lisible, focus visible, liens actionnables et fermeture explicite | Le contenu reste accessible sans animation |
| Réduction de mouvement | `prefers-reduced-motion` | Aucun déplacement décoratif ; changements d’état immédiats ou fondus courts | Fonctionnalité identique |

</frozen-after-approval>

## Code Map

- `apps/web/app/page.tsx` — assemblage public actuel : hero, méthode, footer ; ajouter un seul acte de transparence.
- `apps/web/components/landing/floating-navbar.tsx` — remplacer le trio menu/logo/CTA en capsules par une ligne éditoriale desktop et un panneau mobile sobre.
- `apps/web/components/landing/hero-section.tsx` — remplacer les boutons Original/Projection par un comparateur continu et un seul appel à l’action textuel.
- `apps/web/components/landing/process-timeline.tsx` — conserver la mécanique d’accordéon, réécrire la hiérarchie, les médias et les annotations sans badges ni pictogrammes.
- `apps/web/components/brand.tsx` — simplifier le signe en mot-symbole avec repère pixellisé réutilisable dans le produit.
- `apps/web/components/landing/footer.tsx` — supprimer le résumé/navigation redondants au profit d’une fermeture éditoriale minimale.
- `apps/web/app/globals.css` et `apps/web/tailwind.config.ts` — centraliser les nouveaux tokens, la trame de masque et les états interactifs.
- `apps/web/public/demo/` — fournir des médias spécifiques aux différentes séquences, optimisés et sans réutilisation du hero.
- `apps/web/tests/studio.e2e.ts` et `scripts/visual_check.mjs` — adapter les assertions et couvrir comparaison, navigation et responsive.
- Ne pas modifier `apps/web/components/studio.tsx`, les routes API ou la sandbox.

## Tasks & Acceptance

**Execution:**
- [x] `design-system/perspective/MASTER.md` — remplacer la recommandation automatique générique par les décisions de DA spécifiques et leurs interdits.
- [x] `apps/web/app/globals.css`, `tailwind.config.ts`, `brand.tsx` — établir les fondations visuelles partagées sans casser les écrans métier.
- [x] `floating-navbar.tsx` et `hero-section.tsx` — reconstruire l’entrée de page et le comparateur accessible.
- [x] `process-timeline.tsx` et nouveau bloc de transparence — donner à chaque acte une fonction, une image et une composition propres.
- [x] `footer.tsx` et `page.tsx` — terminer la narration sans répéter les mêmes liens ni le même discours.
- [x] Tests et contrôle navigateur — valider interactions, focus, réduction de mouvement et quatre largeurs.

**Acceptance Criteria:**
- Given la landing à 1440 px, when elle s’affiche, then le header, le hero, la méthode et la transparence ont quatre compositions distinctes et un seul CTA principal.
- Given la comparaison du hero, when elle est manipulée à la souris, au doigt ou au clavier, then les deux états restent identifiables sans icône décorative.
- Given les sections publiques, when leurs médias sont inventoriés, then aucune image du hero n’est réutilisée dans la méthode ou la section suivante.
- Given une largeur de 375 px, when le menu et l’accordéon sont utilisés, then aucun débordement ni contrôle inférieur à 44 px n’apparaît.
- Given la fin de l’implémentation, when lint, typecheck, build, tests et captures Playwright sont lancés, then ils réussissent sans erreur console.

## Implementation Notes

- Direction automatique « glassmorphism immobilier » rejetée au profit du système spécifique documenté dans `design-system/perspective/MASTER.md`.
- Comparateur hero remplacé par un curseur natif pleine surface avec repères persistants, focus visible et bord pixellisé sémantique.
- Navigation reconstruite sans capsules ni pictogrammes ; le menu mobile gère focus initial, fermeture Échap et restitution du focus.
- Trois médias de méthode et un média de contrôle distincts ont été générés en WebP puis intégrés sans réutiliser les images du hero.
- La section de contrôle utilise un panneau de relevé opaque ancré dans la photographie et un masque placé uniquement sur le mur modifiable.
- Matrice d’états couverte par Playwright : pointeur/toucher/clavier réel, ouverture/fermeture du menu, changement de breakpoint, focus, réduction de mouvement et quatre largeurs. Les 16 cas passent.
- Revue approfondie clôturée : opacités Tailwind réparées, contraste des annotations renforcé, CTA dupliqué supprimé, landmarks corrigés, contenus repliés masqués aux technologies d’assistance et contrôleur visuel durci.
- Le dépôt ne fournit pas de contrôle de version exploitable à sa racine (`baseline_commit: NO_VCS`) ; la revue s’appuie donc sur la lecture exhaustive des fichiers concernés et les captures navigateur.

## Spec Change Log

## Review Triage Log

| Lens | Finding | Verdict | Route | Evidence |
|---|---|---|---|---|
| blind-hunter | Custom color opacity utilities are not emitted | medium | patch | The compiled CSS contains no `bg-ink/40`, `border-ink/20` or `text-ink/65`; the Tailwind colors use raw `var(...)` values without an alpha placeholder. |
| blind-hunter | Nonstandard white opacity suffixes are not emitted | low | patch | `/72`, `/78`, `/68` and `/58` are not present in the built stylesheet, so the intended hierarchy is lost. |
| blind-hunter | Collapsed process panels remain exposed to assistive technology | medium | patch | Inactive bodies only receive zero grid rows and opacity; neither `aria-hidden` nor `inert` follows `aria-expanded`. |
| blind-hunter | The full-hero range can capture vertical touch gestures | medium | patch | The invisible input covers the full hero and has no `touch-action` rule preserving vertical page panning. |
| blind-hunter | Mobile menu state survives a switch to the desktop breakpoint | low | patch | `open` is only changed by click/Escape/link activation, so rotation can leave the desktop header in the open color state. |
| blind-hunter | Mobile hash navigation unmounts the focused link without a destination focus | medium | patch | `closeMenu` removes the menu immediately and no target section receives focus. |
| blind-hunter | Mineral annotations miss text contrast | medium | patch | `#7C969E` on `#F3F4F0` is about 2.83:1 and is used for small text. |
| blind-hunter | The global mask-only focus outline misses non-text contrast | medium | patch | `#70B7CE` is below 3:1 on the light surfaces and has no second contrasting edge over photography. |
| blind-hunter | Header and footer are nested inside main | medium | patch | `page.tsx` has a single `main` wrapping `FloatingNavbar` and `Footer`, suppressing their top-level landmark roles. |
| blind-hunter | The fourth act lacks a photograph/action | false | reject | The approved code map explicitly defines the footer as a minimal editorial closure; acceptance treats header, hero, method and transparency as the four distinct compositions and requires one CTA, not another footer action. |
| blind-hunter | Two simultaneous studio actions contradict the single-CTA rule | medium | patch | Header and hero both expose equally weighted links to `/studio`, reproducing the repetition called out in the frozen problem statement. |
| blind-hunter | The comparator test forces desktop dimensions in the mobile project | medium | patch | The test calls `setViewportSize({ width: 1440 ... })` before branching on the mobile project, so touch is exercised on desktop geometry. |
| blind-hunter | Page-level clipping can hide horizontal overflow from the test | medium | patch | `main` uses `overflow-hidden` while the assertion only compares document widths. |
| blind-hunter | The visual checker is macOS-specific and undiscoverable | medium | patch | It passes a hard-coded Chrome path unconditionally and no package script exposes the checker. |
| verification-gap | Comparator tests do not observe reveal/divider movement | medium | patch | Current assertions only inspect the range value and ARIA text; removing both visual bindings would still pass. |
| verification-gap | Desktop process-media switching is unverified | medium | patch | Existing coverage forces 375px and only observes the mobile media embedded in the expanded body. |
| verification-gap | The primary landing CTA destination is unverified | medium | patch | The homepage test checks visibility while the studio journey starts with a direct `/studio` navigation. |
| verification-gap | Four-width layout checks are outside normal E2E verification | medium | patch | Only the standalone screenshot script checks 768/1024/1440; normal Playwright overflow coverage is 375px only. |
| verification-gap | Reduced-motion transition suppression is unobserved | low | patch | The test checks scroll behavior and functionality but not computed transition duration or hover transforms. |
| verification-gap | Collapsed process panels remain in the accessibility tree | medium | patch | Pre-verified duplicate: inactive panel content has no semantic hiding state. |
| edge-case-hunter | Breakpoint transition can leave stale mobile-open state | low | patch | Verified duplicate: there is no media-query reset for `open`. |
| edge-case-hunter | Inactive accordion content is announced | medium | patch | Verified duplicate: visual collapse is not synchronized to the accessibility tree. |
| edge-case-hunter | Reduced-motion users still receive hover transforms | low | patch | The media query shortens transition time but does not remove translate/rotate transforms. |
| edge-case-hunter | Visual checker fails when macOS Chrome is absent | medium | patch | `chromium.launch` always receives the default macOS executable path. |
| edge-case-hunter | Uncaught page exceptions are missed | medium | patch | The checker listens for console errors only, not Playwright `pageerror`. |
| edge-case-hunter | Visual checker does not fail when its CTA target is missing | medium | patch | `navCtaWidth` is collected but omitted from `failedLayouts`; the target will be updated to the sole hero CTA. |
| edge-case-hunter | Visible zero-area controls evade target-size checks | low | patch | The filter requires both dimensions to be greater than zero before testing minimum size. |
| edge-case-hunter | Capture failures can leak page/browser resources | low | patch | Page and browser closing occur only on the success path, with no `finally`. |
| edge-case-hunter | Renderable HTTP error pages can pass visual checks | medium | patch | The response returned by `page.goto` is not checked. |
| intent-alignment | ProcessTimeline remains structurally an accordion | false | reject | The approved code map explicitly says to preserve the accordion mechanics; the rendered treatment uses editorial rules and synchronized documentary media rather than generic cards/icons. |
| intent-alignment | Pixel cells decorate the wordmark and control panel | medium | patch | `brand-pixels` appears in the brand and transparency panel even though the frozen intent reserves the grid for transformable zones. |
| intent-alignment | Studio links are duplicated between header and hero | medium | patch | Verified duplicate: both links are visible together and have similar emphasis. |
| intent-alignment | The fourth act has no independent action | false | reject | The approved footer requirement is a minimal closure and the single action is intentionally carried by the hero. |
| intent-alignment | Figtree is declared but not loaded | false | reject | `app/layout.tsx` imports `@fontsource-variable/figtree`, and the built stylesheet contains its `@font-face` declarations. |
| intent-alignment | Documentary image quality is not machine-scored | false | reject | The acceptance plan requires manual visual inspection for crop, documentary credibility and repetition; automated aesthetic scoring is neither reliable nor requested. |
| intent-alignment | Cross-act image uniqueness is not fully asserted | low | patch | The method test checks its own sources and excludes hero names, but does not inventory the transparency source; a small source-inventory assertion closes this gap. |
| intent-alignment | Pixel-grid exclusivity is not tested | low | patch | With decorative uses removed, a focused DOM assertion can keep the signature limited to comparator/mask surfaces. |
| intent-alignment | Single-primary-CTA semantics are not tested | low | patch | Existing tests only check the hero link is visible and do not count simultaneous `/studio` entries. |
| intent-alignment | Font loading is not tested | false | reject | The font package import and emitted `@font-face` are build-time facts already exercised by the successful Next build; a browser assertion would add little protection. |
| intent-alignment | Absence of a generic accordion is not machine-tested | false | reject | “Generic” is a perceptual judgment covered by the manual review; the behavioral accordion is intentionally retained by the code map. |
| intent-alignment | The footer act is not exercised by E2E tests | low | reject | The footer has no interaction, and its static editorial closure is covered by build plus manual screenshots; adding a behavior test would not protect an everyday failure. |

## Design Notes

Palette : plâtre `#F3F4F0`, bleu relevé `#DCEAF0`, encre `#0B2C38`, minéral accessible `#526C74`, masque `#70B7CE`, blanc `#FFFFFF`. Figtree Variable reste auto-hébergée, travaillée en graisses 350–560 et sans emphase colorée au milieu des titres.

Signature : une grille de pixels de 6–8 px apparaît seulement sur une zone éditable ou le bord du comparateur, jamais dans le mot-symbole. Les textes ressemblent à des notes de relevé : précis, courts, alignés sur une grille de douze colonnes. Les actions sont des liens soulignés ou des contrôles linéaires ; les cadres média peuvent rester arrondis.

## Verification

**Commands:**
- `pnpm lint && pnpm typecheck && pnpm test` depuis `apps/web` — aucun échec.
- `pnpm build` depuis `apps/web` — toutes les routes statiques compilent.
- `pnpm e2e` depuis `apps/web` — 16 parcours desktop et mobile réussis.
- `pnpm visual-check` — 9 captures sans overflow, cible sous 44 px ni erreur runtime aux quatre largeurs.

**Manual checks:**
- Vérifier la cohérence du recadrage des photographies, la lisibilité sur zones claires et sombres, le focus clavier, le menu mobile et l’absence de répétition visuelle.
