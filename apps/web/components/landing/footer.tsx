import { Brand } from "@/components/brand";

export function Footer() {
  return (
    <footer className="bg-survey text-ink">
      <div className="landing-shell grid gap-12 py-12 sm:py-16 md:grid-cols-12 md:items-end">
        <div className="md:col-span-7">
          <p className="survey-note mb-8 text-mineral">Relevé 04 / Suite</p>
          <p className="max-w-[720px] text-[clamp(2.2rem,4.5vw,4.8rem)] font-[400] leading-[1] tracking-[-0.052em]">
            Imaginer un espace sans perdre de vue ce qui existe.
          </p>
        </div>
        <div className="border-t border-ink/25 pt-5 md:col-span-4 md:col-start-9">
          <Brand />
          <p className="mt-5 max-w-sm text-sm leading-6 text-ink/70">
            Une projection aide à lire le potentiel d’un lieu. Elle ne remplace jamais l’observation du bien réel.
          </p>
          <p className="mt-9 text-xs text-ink/50">© Perspective</p>
        </div>
      </div>
    </footer>
  );
}
