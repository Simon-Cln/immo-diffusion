"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Brandmark, useScrolled } from "@/components/site-header";

const links = [
  ["Comparer", "#comparer"],
  ["Comprendre", "#methode"],
  ["Vérifier", "#transparence"],
] as const;

/**
 * En-tête flottant. Au repos il affleure la photographie, pleine largeur ;
 * au premier défilement il se contracte en pilule posée sur le plâtre. Une
 * seule transition, déclenchée par la lecture, réversible, neutralisée sous
 * `prefers-reduced-motion`.
 */
export function FloatingNavbar() {
  const [open, setOpen] = useState(false);
  const scrolled = useScrolled();
  const menuButton = useRef<HTMLButtonElement>(null);
  const firstLink = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (!open) return;
    firstLink.current?.focus();

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        menuButton.current?.focus();
      }
    };

    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 768px)");
    const closeAtDesktop = (event: MediaQueryListEvent) => {
      if (event.matches) setOpen(false);
    };

    desktop.addEventListener("change", closeAtDesktop);
    return () => desktop.removeEventListener("change", closeAtDesktop);
  }, []);

  // Menu ouvert, la pilule s'efface : le panneau prend toute la page et le
  // texte repasse en encre sur plâtre.
  const state = open ? "open" : scrolled ? "docked" : "flush";
  const tone = state === "flush" ? "photo" : "ink";

  const focusDestination = (href: string) => {
    setOpen(false);
    window.setTimeout(() => document.querySelector<HTMLElement>(href)?.focus(), 0);
  };

  return (
    <div className="pill-dock" data-state={state}>
      <header className="pill-header" data-state={state} data-tone={tone}>
        <Brandmark tone={tone} />

        <nav
          className="hidden items-center gap-7 text-[0.78rem] font-[450] md:flex lg:gap-9"
          aria-label="Navigation principale"
        >
          {links.map(([label, href]) => (
            <a key={href} href={href} className="nav-line-link min-h-11 py-3">
              {label}
            </a>
          ))}
        </nav>

        <Link href="/studio" className="pill-action hidden md:inline-flex">
          Ouvrir le studio
        </Link>

        <button
          ref={menuButton}
          type="button"
          onClick={() => setOpen((value) => !value)}
          className="nav-line-link min-h-11 min-w-11 py-3 text-[0.78rem] font-[560] md:hidden"
          aria-expanded={open}
          aria-controls="mobile-navigation"
          aria-label={open ? "Fermer le menu" : "Ouvrir le menu"}
        >
          {open ? "Fermer" : "Menu"}
        </button>
      </header>

      {open && (
        <div id="mobile-navigation" className="pill-panel md:hidden">
          <nav className="grid" aria-label="Navigation mobile">
            {links.map(([label, href], index) => (
              <a
                key={href}
                ref={index === 0 ? firstLink : undefined}
                href={href}
                onClick={() => focusDestination(href)}
                className="flex min-h-14 items-center justify-between border-b border-ink/20 text-[1.4rem] font-[420] tracking-[-0.035em]"
              >
                {label}
                <span className="text-xs font-[450] text-mineral" aria-hidden="true">0{index + 1}</span>
              </a>
            ))}
          </nav>
          <Link href="/studio" className="pill-action mt-8 inline-flex w-full justify-center" onClick={() => setOpen(false)}>
            Ouvrir le studio
          </Link>
        </div>
      )}
    </div>
  );
}
