"use client";

import Image from "next/image";
import { useState } from "react";

const items = [
  {
    number: "01",
    title: "Lire le lieu avant de l’interpréter",
    body: "Volumes, ouvertures et lignes de fuite sont relevés comme des contraintes. La photographie reste la référence de chaque décision.",
    image: "/demo/method-survey.webp",
    alt: "Appartement haussmannien vide observé avant transformation",
    note: "Ouvertures et perspective conservées",
    mode: "survey",
  },
  {
    number: "02",
    title: "Délimiter ce qui peut évoluer",
    body: "Le masque isole les surfaces disponibles. Tout ce qui reste hors de cette zone doit demeurer intact dans le scénario.",
    image: "/demo/method-mask.webp",
    alt: "Mur libre d’un appartement contemporain identifié comme zone modifiable",
    note: "Surface modifiable",
    mode: "mask",
  },
  {
    number: "03",
    title: "Contrôler le scénario obtenu",
    body: "L’aménagement est relu face au relevé : proportions, circulation et éléments fixes doivent rester cohérents avec le bien photographié.",
    image: "/demo/method-result.webp",
    alt: "Salon aménagé de manière réaliste après contrôle du scénario",
    note: "Scénario vérifié sur le relevé",
    mode: "result",
  },
] as const;

type ProcessItem = (typeof items)[number];

function ProcessImage({ item }: { item: ProcessItem }) {
  return (
    <figure className="process-photo relative aspect-[4/5] overflow-hidden md:aspect-[5/6]">
      <Image src={item.image} alt={item.alt} fill className="object-cover" sizes="(max-width: 768px) 100vw, 46vw" />

      {item.mode === "survey" && (
        <div className="survey-annotation left-[8%] top-[21%]" aria-hidden="true">
          <span />
          <p>Baie existante</p>
        </div>
      )}

      {item.mode === "mask" && (
        <div className="mask-zone absolute left-[16%] right-[13%] top-[20%] h-[45%]" aria-hidden="true">
          <span>{item.note}</span>
        </div>
      )}

      {item.mode === "result" && (
        <div className="survey-annotation bottom-[13%] right-[7%] items-end text-right" aria-hidden="true">
          <span />
          <p>Échelle cohérente</p>
        </div>
      )}

      <figcaption className="absolute inset-x-0 bottom-0 bg-ink/80 px-4 py-3 text-xs text-white">
        {item.note}
      </figcaption>
    </figure>
  );
}

export function ProcessTimeline() {
  const [active, setActive] = useState(0);

  return (
    <section id="methode" tabIndex={-1} className="bg-plaster py-20 sm:py-24 lg:py-36">
      <div className="landing-shell">
        <div className="grid gap-8 border-t border-ink/25 pt-5 md:grid-cols-12 md:gap-y-16">
          <p className="survey-note text-mineral md:col-span-3">Relevé 02 / Lecture</p>
          <h2 className="max-w-[940px] text-[clamp(2.75rem,5.4vw,5.6rem)] font-[410] leading-[0.98] tracking-[-0.055em] md:col-span-9">
            Transformer commence par observer.
          </h2>

          <div className="hidden md:col-span-6 md:block lg:col-span-5">
            <ProcessImage item={items[active]} />
          </div>

          <div className="md:col-span-6 md:col-start-7 lg:col-span-6 lg:col-start-7">
            {items.map((item, index) => {
              const expanded = active === index;
              const panelId = `process-panel-${index}`;

              return (
                <article key={item.number} className="border-b border-ink/20 first:border-t">
                  <button
                    type="button"
                    onClick={() => setActive(index)}
                    className="grid min-h-[88px] w-full grid-cols-[2rem_1fr_auto] items-center gap-3 py-5 text-left sm:grid-cols-[3rem_1fr_auto] sm:gap-5"
                    aria-expanded={expanded}
                    aria-controls={panelId}
                  >
                    <span className="text-xs font-[520] text-mineral">{item.number}</span>
                    <span className={`text-[1.25rem] leading-tight tracking-[-0.025em] sm:text-[1.5rem] ${expanded ? "font-[520]" : "font-[390] text-ink/60"}`}>
                      {item.title}
                    </span>
                    <span className="accordion-mark" aria-hidden="true"><i className={expanded ? "scale-y-0" : "scale-y-100"} /></span>
                  </button>
                  <div
                    id={panelId}
                    aria-hidden={!expanded}
                    inert={expanded ? undefined : true}
                    className={`grid transition-[grid-template-rows,opacity] duration-300 ${expanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
                  >
                    <div className="overflow-hidden">
                      <p className="max-w-[37rem] pb-7 pl-[2.75rem] text-[0.96rem] leading-7 text-ink/70 sm:pl-[4.25rem]">
                        {item.body}
                      </p>
                      <div className="pb-7 md:hidden"><ProcessImage item={item} /></div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
