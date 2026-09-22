"use client";

import { useState } from "react";
import { useComparator } from "@/lib/use-comparator";

type Props = {
  before: string;
  after: string;
  beforeAlt?: string;
  afterAlt?: string;
  compact?: boolean;
  showDisclaimer?: boolean;
  disclaimer?: string;
};

export function BeforeAfterViewer({
  before,
  after,
  beforeAlt = "Photographie originale",
  afterAlt = "Dérivé de projection",
  compact = false,
  showDisclaimer = true,
  disclaimer = "Projection visuelle — vérifier le résultat avant usage.",
}: Props) {
  const { position, frameRef, frameHandlers, setFromInput } = useComparator(52);
  const [mode, setMode] = useState<"slider" | "split">("slider");

  return (
    <figure className="m-0 w-full">
      <div ref={frameRef} {...frameHandlers} className={`relative w-full overflow-hidden rounded-[18px] bg-ink ${compact ? "aspect-[16/10]" : "aspect-[3/2]"}`}>
        {mode === "split" ? (
          <div className="grid h-full grid-cols-2">
            <Photo source={before} alt={beforeAlt} />
            <Photo source={after} alt={afterAlt} />
          </div>
        ) : (
          <>
            <Photo source={after} alt={afterAlt} />
            <div data-testid="studio-before-reveal" className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}><Photo source={before} alt={beforeAlt} /></div>
            <div data-testid="studio-divider" className="comparison-divider pointer-events-none absolute inset-y-0 z-20" style={{ left: `${position}%` }}><span className="comparison-handle" /></div>
            <input
              aria-label="Position du comparateur avant après"
              aria-valuetext={`${position}% de photographie originale visible`}
              type="range"
              min="0"
              max="100"
              value={position}
              onChange={(event) => setFromInput(Number(event.target.value))}
              className="comparison-range absolute inset-0 z-30 h-full w-full cursor-ew-resize opacity-0 [touch-action:pan-y]"
            />
            <span className="comparison-focus-ring pointer-events-none absolute inset-1 z-20" />
          </>
        )}
        <span className="comparison-label pointer-events-none absolute left-3 top-3 z-40 text-xs font-semibold text-white">Original</span>
        <span className="comparison-label pointer-events-none absolute right-3 top-3 z-40 text-xs font-semibold text-white">Dérivé</span>
        <button onClick={() => setMode((current) => current === "slider" ? "split" : "slider")} className="absolute bottom-3 right-3 z-40 min-h-11 border border-white bg-ink/90 px-3 text-xs text-white" aria-label={mode === "slider" ? "Afficher les images côte à côte" : "Afficher le comparateur à curseur"}>{mode === "slider" ? "Côte à côte" : "Curseur"}</button>
      </div>
      <figcaption className="grid border-x border-b border-ink/20 bg-plaster text-xs leading-5 sm:grid-cols-[1fr_auto]">
        {showDisclaimer && <span className="px-3 py-3 sm:px-4">{disclaimer}</span>}
        <span className="border-t border-ink/20 px-3 py-3 text-mineral sm:border-l sm:border-t-0 sm:px-4">Survolez pour comparer · glissez ou utilisez les flèches pour régler</span>
      </figcaption>
    </figure>
  );
}

function Photo({ source, alt }: { source: string; alt: string }) {
  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={source} alt={alt} draggable={false} className="h-full w-full select-none object-cover" />
    </div>
  );
}
