import Link from "next/link";
import { ArrowUpRight, ImagePlus } from "lucide-react";

export function FinalCTA() {
  return (
    <section id="contact" className="px-4 py-5 md:px-6 md:py-8">
      <div className="content-shell relative overflow-hidden rounded-[36px] bg-blue-deep px-6 py-16 text-white md:px-14 md:py-20">
        <div className="absolute -right-20 -top-24 size-80 rounded-full border border-white/10 bg-white/[.04]" aria-hidden="true" />
        <div className="absolute -bottom-20 right-[26%] size-52 rounded-full border border-blue-soft/20" aria-hidden="true" />
        <div className="relative grid items-end gap-10 lg:grid-cols-[1fr_auto]">
          <div><span className="mb-7 grid size-12 place-items-center rounded-full bg-white/10"><ImagePlus className="size-5 text-blue-soft" /></span><p className="eyebrow mb-5 text-blue-soft">Votre espace, autrement</p><h2 className="display-lg max-w-3xl">Commencez par une photo.</h2><p className="mt-6 max-w-xl text-sm leading-7 text-white/60">Donnez une nouvelle lecture à un espace que vous avez du mal à imaginer.</p></div>
          <div className="lg:text-right"><Link href="/studio" className="button-light">Essayer avec une photo <span className="grid size-7 place-items-center rounded-full bg-blue-deep text-white"><ArrowUpRight className="size-3.5" /></span></Link><p className="mt-4 max-w-sm text-[10px] leading-5 text-white/45">Photo originale toujours conservée.<br />Projection clairement identifiée.</p></div>
        </div>
      </div>
    </section>
  );
}
