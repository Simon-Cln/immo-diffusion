"use client";

import Link from "next/link";
import { ArrowUpRight, Check } from "lucide-react";
import { useState } from "react";
import { BeforeAfterViewer } from "@/components/before-after-viewer";

const styles = ["Contemporain", "Chaleureux", "Minimaliste", "Naturel", "Location"];

export function AudienceSection() {
  const [style, setStyle] = useState("Chaleureux");

  return (
    <section id="particuliers" className="section-blue section-space overflow-hidden">
      <div className="content-shell reveal">
        <div className="grid items-end gap-8 lg:grid-cols-[1fr_.85fr]">
          <div><p className="eyebrow mb-5 text-blue-medium">Pour les particuliers</p><h2 className="display-lg max-w-3xl">Voir ce qu’un appartement peut devenir.</h2></div>
          <p className="body-large max-w-xl lg:justify-self-end">Une pièce vide ou datée ne raconte pas toujours tout son potentiel. Explorez différentes manières de l’habiter avant de décider.</p>
        </div>

        <div className="mt-12 grid items-center gap-6 lg:grid-cols-[1.28fr_.72fr]">
          <div className="card-floating p-2.5"><BeforeAfterViewer before="/demo/salon-original.png" after="/demo/salon-projection.png" /></div>
          <div className="rounded-[32px] bg-white p-6 shadow-[0_18px_55px_rgba(18,59,82,.08)] md:p-8">
            <p className="text-xs font-semibold">Choisissez une lecture du lieu</p>
            <p className="mt-2 text-xs leading-5 text-stone">Le style guide le mobilier et l’ambiance. Les éléments structurels restent verrouillés.</p>
            <div className="mt-6 flex flex-wrap gap-2">
              {styles.map((item) => <button key={item} onClick={() => setStyle(item)} className={`rounded-full border px-3 py-2 text-[10px] font-semibold transition duration-500 ${style === item ? "border-blue-deep bg-blue-deep text-white" : "border-blue-deep/10 bg-paper text-ink hover:border-blue-medium"}`} aria-pressed={style === item}>{style === item && <Check className="mr-1 inline size-3" />}{item}</button>)}
            </div>
            <div className="mt-8 border-y border-blue-deep/10 py-5">
              <p className="eyebrow text-stone">Projection active</p>
              <p className="mt-2 text-xl font-medium tracking-[-.035em]">Salon · {style}</p>
              <p className="mt-2 text-[11px] leading-5 text-stone">Mobilier ajouté dans la zone libre. Fenêtre, cheminée et parquet conservés.</p>
            </div>
            <Link href="/studio" className="button-primary mt-7 w-full">Tester une photo <ArrowUpRight className="size-4" /></Link>
          </div>
        </div>
      </div>
    </section>
  );
}
