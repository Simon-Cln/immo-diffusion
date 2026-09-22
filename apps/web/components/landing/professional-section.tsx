import Link from "next/link";
import { ArrowRight, ArrowUpRight, Check } from "lucide-react";
import { ProfessionalWorkspacePreview } from "./professional-workspace-preview";

const benefits = ["Plusieurs biens et pièces", "Scénarios cohérents", "Historique complet", "Exports prêts à partager"];

export function ProfessionalSection() {
  return (
    <section id="professionnels" className="section-space bg-paper">
      <div className="content-shell reveal grid items-center gap-12 lg:grid-cols-[.72fr_1.28fr]">
        <div>
          <p className="eyebrow mb-5 text-blue-medium">Pour les professionnels</p>
          <h2 className="display-lg max-w-xl">Présentez le potentiel, pas seulement l’état actuel.</h2>
          <p className="body-large mt-6 max-w-xl">Donnez une lecture plus claire de chaque bien, tout en conservant une représentation honnête de l’espace.</p>
          <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            {benefits.map((benefit) => <p key={benefit} className="flex items-center gap-2 text-xs"><span className="grid size-5 place-items-center rounded-full bg-surface-blue"><Check className="size-3 text-blue-medium" /></span>{benefit}</p>)}
          </div>
          <div className="mt-8 flex flex-wrap gap-3"><Link href="/studio" className="button-primary">Découvrir l’espace <ArrowUpRight className="size-4" /></Link><a href="#contact" className="button-text">Demander une démonstration <ArrowRight className="size-4" /></a></div>
        </div>
        <ProfessionalWorkspacePreview />
      </div>
    </section>
  );
}
