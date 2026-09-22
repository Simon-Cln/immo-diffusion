import { Check, ImageIcon, ScanLine, Sparkles, SplitSquareHorizontal } from "lucide-react";

const stages = [
  { icon: ImageIcon, title: "Photo originale", text: "Point de référence immuable" },
  { icon: ScanLine, title: "Compréhension", text: "Volumes, ouvertures et objets" },
  { icon: SplitSquareHorizontal, title: "Zones définies", text: "Préserver ou transformer" },
  { icon: Sparkles, title: "Projection", text: "Édition locale et contrôlée" },
  { icon: Check, title: "Validation", text: "Comparer avant d’exporter" },
];

export function PipelineExplanation() {
  return (
    <section className="section-dark section-space overflow-hidden">
      <div className="content-shell reveal">
        <div className="grid gap-8 lg:grid-cols-[.85fr_1.15fr] lg:items-end"><div><p className="eyebrow mb-5 text-blue-soft">Une méthode guidée par le réel</p><h2 className="display-lg max-w-3xl">La technologie travaille dans les limites du lieu.</h2></div><p className="max-w-xl text-sm leading-7 text-white/60 lg:justify-self-end">Elle identifie ce qui existe, protège les structures et concentre la transformation sur les zones choisies. L’utilisateur garde le dernier mot.</p></div>
        <div className="relative mt-14 grid gap-3 md:grid-cols-5">
          <div className="absolute left-[9%] right-[9%] top-7 hidden h-px bg-white/15 md:block" aria-hidden="true" />
          {stages.map(({ icon: Icon, title, text }, index) => (
            <article key={title} className="relative rounded-[22px] border border-white/10 bg-white/[.055] p-5 backdrop-blur">
              <div className="flex items-center justify-between"><span className="grid size-9 place-items-center rounded-full bg-white text-blue-deep"><Icon className="size-4" /></span><span className="text-[9px] font-bold tracking-[.16em] text-white/35">0{index + 1}</span></div>
              <h3 className="mt-10 text-base font-semibold tracking-[-.03em]">{title}</h3><p className="mt-2 text-[10px] leading-5 text-white/50">{text}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
