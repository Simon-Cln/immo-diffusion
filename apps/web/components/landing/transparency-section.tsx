import Image from "next/image";

const invariants = [
  ["Ouvertures", "même position"],
  ["Point de vue", "même perspective"],
  ["Structure", "toujours lisible"],
] as const;

export function TransparencySection() {
  return (
    <section id="transparence" tabIndex={-1} className="bg-ink py-20 text-white sm:py-24 lg:py-36">
      <div className="landing-shell">
        <div className="grid gap-8 border-t border-white/30 pt-5 md:grid-cols-12">
          <p className="survey-note text-white/60 md:col-span-3">Relevé 03 / Contrôle</p>
          <div className="md:col-span-8 md:col-start-5">
            <h2 className="max-w-[870px] text-[clamp(2.75rem,5.2vw,5.4rem)] font-[400] leading-[0.98] tracking-[-0.055em]">
              La projection ne remplace jamais le lieu.
            </h2>
            <p className="mt-7 max-w-[42rem] text-[1rem] leading-7 text-white/70 sm:text-[1.12rem] sm:leading-8">
              L’original reste la référence. Chaque scénario doit pouvoir être relu face au bien réel.
            </p>
          </div>
        </div>

        <figure className="mt-12 md:mt-16">
          <div className="transparency-photo relative min-h-[660px] overflow-hidden sm:min-h-[760px] lg:min-h-[820px]">
            <Image
              src="/demo/transparency-survey.webp"
              alt="Mur en plâtre et passage existant relevés avant toute projection"
              fill
              className="object-cover object-[68%_center] sm:object-center"
              sizes="(max-width: 768px) 100vw, 94vw"
            />

            <div className="transparency-mask absolute left-[37%] top-[12%] h-[72%] w-[27%]" aria-hidden="true">
              <span>Surface à étudier</span>
            </div>

            <aside className="absolute bottom-5 left-5 right-5 z-10 border border-white/30 bg-ink/90 p-6 sm:bottom-auto sm:left-8 sm:right-auto sm:top-8 sm:w-[410px] sm:p-8 lg:left-12 lg:top-12">
              <p className="survey-note mb-10 text-mask">Contrôle de conservation</p>
              <h3 className="max-w-sm text-[clamp(1.8rem,3vw,2.7rem)] font-[420] leading-[1.04] tracking-[-0.045em]">
                Ce qui existe garde toujours le dernier mot.
              </h3>
              <p className="mt-5 max-w-sm text-sm leading-6 text-white/70">
                Le masque indique une hypothèse de travail. Il ne gomme ni les contraintes ni l’état observé.
              </p>
              <dl className="mt-9 border-t border-white/25">
                {invariants.map(([term, detail]) => (
                  <div key={term} className="grid grid-cols-2 border-b border-white/20 py-3 text-xs">
                    <dt className="text-white/60">{term}</dt>
                    <dd className="text-right font-[520] text-white">{detail}</dd>
                  </div>
                ))}
              </dl>
            </aside>

            <p className="absolute right-5 top-5 border-t border-white pt-2 text-right text-xs font-[500] text-white sm:bottom-8 sm:right-8 sm:top-auto" aria-hidden="true">
              Passage conservé
            </p>
          </div>
          <figcaption className="mt-4 grid gap-2 border-t border-white/25 pt-3 text-xs leading-5 text-white/60 sm:grid-cols-2">
            <span>Photographie d’origine / état observé</span>
            <span className="sm:text-right">Le relevé indique une possibilité, pas un résultat acquis.</span>
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
