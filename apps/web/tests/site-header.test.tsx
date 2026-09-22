import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Brandmark } from "@/components/site-header";
import { FloatingNavbar } from "@/components/landing/floating-navbar";
import { phaseLegend, studioMeasure } from "@/components/studio";

afterEach(cleanup);

describe("Brandmark", () => {
  it("mène à l'accueil et porte un nom accessible", () => {
    render(<Brandmark />);
    const link = screen.getByRole("link", { name: "Perspective, accueil" });
    expect(link).toHaveAttribute("href", "/");
  });

  it("passe en blanc au-dessus d'une photographie", () => {
    const { container } = render(<Brandmark tone="photo" />);
    expect(container.querySelector("a")?.className).toContain("text-white");
  });
});

describe("en-tête flottant", () => {
  // Au premier rendu la page n'a pas défilé : l'en-tête affleure, pleine largeur.
  it("démarre affleurant et au-dessus de la photographie", () => {
    const { container } = render(<FloatingNavbar />);
    const header = container.querySelector(".pill-header");
    expect(header).toHaveAttribute("data-state", "flush");
    expect(header).toHaveAttribute("data-tone", "photo");
  });

  it("expose la navigation principale et l'action unique", () => {
    render(<FloatingNavbar />);
    expect(screen.getByRole("navigation", { name: "Navigation principale" })).toBeInTheDocument();
    for (const label of ["Comparer", "Comprendre", "Vérifier"]) {
      expect(screen.getByRole("link", { name: label })).toBeInTheDocument();
    }
    expect(screen.getByRole("link", { name: "Ouvrir le studio" })).toHaveAttribute("href", "/studio");
  });

  it("annonce l'état du menu mobile", () => {
    render(<FloatingNavbar />);
    const toggle = screen.getByRole("button", { name: "Ouvrir le menu" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("aria-controls", "mobile-navigation");
  });
});

describe("avancement du studio", () => {
  it("fait avancer la mesure à chaque étape du relevé", () => {
    expect(studioMeasure("upload", 0)).toBe(0);
    expect(studioMeasure("analysing", 0)).toBeGreaterThan(studioMeasure("upload", 0));
    expect(studioMeasure("configure", 0)).toBeGreaterThan(studioMeasure("analysing", 0));
    expect(studioMeasure("result", 0)).toBe(1);
  });

  it("place la projection sur le dernier segment de la course", () => {
    const start = studioMeasure("generating", 0);
    expect(start).toBe(studioMeasure("configure", 0));
    expect(studioMeasure("generating", 50)).toBeGreaterThan(start);
    expect(studioMeasure("generating", 100)).toBe(1);
  });

  // Un provider qui renvoie une progression aberrante ne doit pas déborder
  // la barre ni afficher « NaN % ».
  it("borne une progression hors plage", () => {
    expect(studioMeasure("generating", -20)).toBe(studioMeasure("generating", 0));
    expect(studioMeasure("generating", 420)).toBe(1);
    expect(studioMeasure("generating", Number.NaN)).toBe(studioMeasure("generating", 0));
  });

  it("nomme chaque phase", () => {
    const phases = ["upload", "analysing", "configure", "generating", "result", "error"] as const;
    for (const phase of phases) {
      expect(phaseLegend[phase]).toBeTruthy();
    }
  });
});
