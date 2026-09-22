"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

const INTRO_MS = 900;
const FOLLOW_EASING = 0.16;

const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * Logique commune aux deux comparateurs.
 *
 * Un balayage d'amorce joué **une seule fois** à la première apparition, puis
 * plus aucun mouvement autonome : une ligne qui oscille en boucle empêche de
 * lire l'une ou l'autre image. Ensuite la ligne rejoint l'abscisse du pointeur
 * avec une légère inertie, et toute saisie explicite la fige.
 *
 * Le `<input type="range">` natif reste la source de vérité : clavier, tactile
 * et technologies d'assistance passent par lui, jamais par le suivi.
 */
export function useComparator(initial = 52) {
  // L'état de départ est la valeur d'équilibre : rendu serveur, rendu sans
  // JavaScript et mouvement réduit montrent tous une image lisible.
  const [position, setPosition] = useState(initial);
  const frameRef = useRef<HTMLDivElement>(null);

  // Miroir de la position : les boucles d'animation lisent ici plutôt que de
  // planifier des images depuis un updater React, que le mode strict invoque
  // deux fois — ce qui démultiplierait les boucles.
  const positionRef = useRef(initial);
  const introRaf = useRef(0);
  const followRaf = useRef(0);
  const targetRef = useRef<number | null>(null);
  const settled = useRef(false);
  const pinned = useRef(false);

  const apply = useCallback((value: number) => {
    positionRef.current = value;
    setPosition(value);
  }, []);

  const stopIntro = useCallback(() => {
    if (introRaf.current) cancelAnimationFrame(introRaf.current);
    introRaf.current = 0;
    settled.current = true;
  }, []);

  const stopFollowing = useCallback(() => {
    targetRef.current = null;
    if (followRaf.current) cancelAnimationFrame(followRaf.current);
    followRaf.current = 0;
  }, []);

  // Si le cadre est déjà à l'écran, on remet la ligne à zéro **avant la
  // peinture** : sans cela l'amorce se verrait comme un saut de 52 à 0.
  useLayoutEffect(() => {
    const frame = frameRef.current;
    if (!frame || settled.current || prefersReducedMotion()) return;
    const bounds = frame.getBoundingClientRect();
    if (bounds.top < window.innerHeight && bounds.bottom > 0) apply(0);
  }, [apply]);

  // Amorce : 0 → valeur d'équilibre, une seule fois, à la première apparition.
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    if (prefersReducedMotion()) {
      settled.current = true;
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting) || settled.current) return;
        observer.disconnect();
        apply(0);
        const started = performance.now();
        const step = (now: number) => {
          introRaf.current = 0;
          const ratio = Math.min(1, (now - started) / INTRO_MS);
          apply(Math.round((1 - Math.pow(1 - ratio, 3)) * initial));
          if (ratio < 1) introRaf.current = requestAnimationFrame(step);
          else settled.current = true;
        };
        introRaf.current = requestAnimationFrame(step);
      },
      { threshold: 0.35 },
    );
    observer.observe(frame);
    return () => {
      observer.disconnect();
      if (introRaf.current) cancelAnimationFrame(introRaf.current);
      introRaf.current = 0;
    };
  }, [apply, initial]);

  const follow = useCallback(() => {
    if (followRaf.current) return;
    const tick = () => {
      followRaf.current = 0;
      const target = targetRef.current;
      if (target === null) return;
      const next = positionRef.current + (target - positionRef.current) * FOLLOW_EASING;
      // Sous un dixième de point, on est arrivé : inutile de continuer.
      if (Math.abs(target - next) < 0.1) {
        apply(target);
        return;
      }
      apply(Math.round(next * 10) / 10);
      followRaf.current = requestAnimationFrame(tick);
    };
    followRaf.current = requestAnimationFrame(tick);
  }, [apply]);

  const onPointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      // Le suivi est une commodité de souris : au doigt on glisse, au clavier
      // on utilise les flèches. Sous mouvement réduit, rien ne suit.
      if (event.pointerType !== "mouse" || pinned.current || !settled.current || prefersReducedMotion()) return;
      const frame = frameRef.current;
      if (!frame) return;
      const bounds = frame.getBoundingClientRect();
      if (bounds.width === 0) return;
      const ratio = ((event.clientX - bounds.left) / bounds.width) * 100;
      targetRef.current = Math.min(100, Math.max(0, ratio));
      follow();
    },
    [follow],
  );

  // Sortir du cadre relâche : au survol suivant, la ligne suit de nouveau.
  // Pas de bascule au clic, donc aucun état dont on ne saurait sortir.
  const onPointerLeave = useCallback(() => {
    stopFollowing();
    pinned.current = false;
  }, [stopFollowing]);

  useEffect(
    () => () => {
      if (introRaf.current) cancelAnimationFrame(introRaf.current);
      if (followRaf.current) cancelAnimationFrame(followRaf.current);
    },
    [],
  );

  /**
   * Toute saisie explicite — clavier, glisser, tactile — fige la ligne et
   * interrompt l'amorce. La main de l'utilisateur prime toujours.
   */
  const setFromInput = useCallback(
    (value: number) => {
      stopIntro();
      stopFollowing();
      pinned.current = true;
      apply(value);
    },
    [apply, stopFollowing, stopIntro],
  );

  return { position, frameRef, setFromInput, frameHandlers: { onPointerMove, onPointerLeave } };
}
