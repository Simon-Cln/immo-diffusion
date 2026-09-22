"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export type HeaderTone = "ink" | "photo";

export function Brandmark({ tone = "ink" }: { tone?: HeaderTone }) {
  return (
    <Link
      href="/"
      className={`inline-flex min-h-11 items-center gap-[0.55rem] ${tone === "photo" ? "text-white" : "text-ink"}`}
      aria-label="Perspective, accueil"
    >
      <span aria-hidden className="brand-marker" />
      <span className="text-[1.08rem] font-[560] tracking-[-0.035em]">Perspective</span>
    </Link>
  );
}

/**
 * Vrai dès que la page a quitté son point de départ. L'en-tête s'y accroche
 * pour se contracter en pilule : le mouvement répond à une action de lecture,
 * il ne se déclenche pas de lui-même.
 */
export function useScrolled(threshold = 32) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      const next = window.scrollY > threshold;
      setScrolled((current) => (current === next ? current : next));
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(read);
    };
    read();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [threshold]);
  return scrolled;
}
