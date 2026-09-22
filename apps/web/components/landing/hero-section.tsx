"use client";

import Image from "next/image";
import Link from "next/link";
import { useComparator } from "@/lib/use-comparator";

export function HeroSection() {
  const { position, frameRef, frameHandlers, setFromInput } = useComparator(52);

  return (
    <section id="comparer" tabIndex={-1} className="bg-survey p-2 sm:p-3">
      <div ref={frameRef} {...frameHandlers} className="hero-frame relative mx-auto min-h-[720px] max-w-[1720px] overflow-hidden md:min-h-[780px] lg:h-[calc(100svh-24px)] lg:max-h-[1040px]">
        <Image
          src="/demo/hero-apartment-projection-v2.png"
          alt="Scénario d’aménagement superposé à la photographie de l’appartement vide"
          fill
          priority
          className="object-cover object-[58%_center]"
          sizes="100vw"
        />
        <div
          data-testid="hero-reveal"
          className="absolute inset-0 z-[1] overflow-hidden"
          style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
          aria-hidden="true"
        >
          <Image
            src="/demo/hero-apartment-v2.png"
            alt=""
            fill
            priority
            className="object-cover object-[58%_center]"
            sizes="100vw"
          />
        </div>

        <div className="pointer-events-none absolute inset-0 z-[2] bg-ink/40" />

        <div className="pointer-events-none absolute inset-x-0 top-[104px] z-20 flex justify-between px-5 text-xs font-[520] text-white sm:px-8 md:top-[118px] lg:px-12">
          <span className="comparison-label">Existant</span>
          <span className="comparison-label">Scénario</span>
        </div>

        <div
          data-testid="hero-divider"
          className="comparison-divider pointer-events-none absolute inset-y-0 z-20"
          style={{ left: `${position}%` }}
          aria-hidden="true"
        >
          <span className="comparison-handle" />
        </div>

        <input
          type="range"
          min="0"
          max="100"
          step="1"
          value={position}
          onChange={(event) => setFromInput(Number(event.target.value))}
          style={{ caretColor: "transparent" }}
          className="comparison-range absolute inset-0 z-10 h-full w-full touch-pan-y cursor-ew-resize opacity-0"
          aria-label="Position du comparateur entre l’existant et le scénario"
          aria-valuetext={`${position} % de photographie existante visible`}
        />
        <span className="comparison-focus-ring pointer-events-none absolute inset-2 z-30" aria-hidden="true" />

        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20">
          <div className="landing-shell pb-7 sm:pb-9 lg:pb-11">
            <div className="grid gap-6 border-t border-white/30 pt-6 text-white md:grid-cols-12 md:items-end lg:pt-8">
              <div className="md:col-span-9 lg:col-span-8">
                <p className="survey-note mb-5 text-white/70">Relevé 01 / Comparaison</p>
                <h1 className="max-w-[920px] text-[clamp(2.75rem,6.5vw,6.9rem)] font-[430] leading-[0.9] tracking-[-0.065em]">
                  Voir ce qui change. Garder ce qui compte.
                </h1>
              </div>
              <div className="md:col-span-3 lg:col-span-3 lg:col-start-10">
                <p className="max-w-sm text-[0.92rem] leading-6 text-white/80">
                  Faites glisser le relevé pour distinguer la photographie et une possibilité d’aménagement.
                </p>
                <Link data-testid="hero-cta" href="/studio" className="text-link pointer-events-auto mt-6 min-h-11 text-[0.95rem] font-[560] text-white">
                  Choisir une photographie
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
