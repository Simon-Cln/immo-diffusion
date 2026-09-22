"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, Clock3, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { Brand } from "@/components/brand";

type Item = {
  id: string;
  date: string;
  source: string;
  result: string;
  provider: string;
  model: string;
  workflow: string;
  seed: number;
  disclaimer: string;
  provenance: Record<string, unknown>;
  settings: { style: string; intent: string; strength: number; seed: number; maskApplied: boolean };
};

export function HistoryView() {
  const [items, setItems] = useState<Item[]>([]);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("perspective-history") || "[]") as unknown;
      if (Array.isArray(saved)) {
        setItems(saved.filter((item): item is Item => Boolean(
          item && typeof item === "object" &&
          typeof (item as Item).id === "string" &&
          typeof (item as Item).result === "string" &&
          typeof (item as Item).settings?.style === "string",
        )));
      }
    } catch {
      setItems([]);
    }
  }, []);

  return (
    <main className="min-h-screen bg-paper">
      <header className="flex h-[68px] items-center justify-between border-b hairline px-5 md:px-8">
        <div className="flex items-center gap-5"><Brand /><span className="hidden h-5 w-px bg-black/15 sm:block" /><span className="hidden text-xs text-stone sm:block">Historique</span></div>
        <Link href="/studio" className="button-primary !min-h-10"><Plus className="size-3.5" /> Nouveau projet</Link>
      </header>
      <div className="page-shell px-5 py-12 md:px-10 lg:px-16 lg:py-16">
        <Link href="/studio" className="mb-8 inline-flex items-center gap-2 text-xs text-stone hover:text-ink"><ArrowLeft className="size-3.5" /> Retour au studio</Link>
        <div className="flex flex-col gap-5 border-b hairline pb-8 sm:flex-row sm:items-end sm:justify-between">
          <div><p className="eyebrow mb-4 text-terra">Vos projets</p><h1 className="text-5xl md:text-6xl">Historique des projections</h1></div>
          <p className="max-w-sm text-xs leading-5 text-stone">Chaque entrée locale affiche les réglages et la provenance effectivement renvoyés lors de la génération.</p>
        </div>
        <div className="mt-9 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {items.map((item, index) => (
            <article key={item.id} className="group overflow-hidden rounded-[20px] border hairline bg-white/55 transition hover:-translate-y-1 hover:shadow-card">
              <div className="relative aspect-[3/2] overflow-hidden bg-cream">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.result} alt={`Projection ${item.settings.style}`} className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.02]" />
                <span className="absolute left-3 top-3 border border-white bg-ink/80 px-2.5 py-1.5 text-[9px] font-semibold uppercase tracking-wider text-white">{index === 0 ? "Dernière version" : "Projection"}</span>
              </div>
              <div className="p-5">
                <div><p className="font-display text-2xl">{item.settings.style}</p><p className="mt-1 text-[11px] text-stone">{item.settings.intent} · intensité {item.settings.strength}%{item.settings.maskApplied ? " · masque manuel" : ""}</p><p className="mt-3 text-[10px] text-stone">{item.provider} · {item.model} · {item.workflow} · seed {item.seed}</p></div>
                <div className="mt-5 flex items-center justify-between border-t hairline pt-4 text-[10px] text-stone"><span className="flex items-center gap-1.5"><Clock3 className="size-3" /> {new Date(item.date).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}</span><span>Référence locale</span></div>
              </div>
            </article>
          ))}
          <Link href="/studio" className="flex min-h-[300px] flex-col items-center justify-center rounded-[20px] border border-dashed border-black/20 p-7 text-center transition hover:border-terra hover:bg-terra/5"><span className="mb-4 grid size-12 place-items-center rounded-full bg-cream text-terra"><Plus className="size-5" /></span><p className="font-display text-2xl">Nouvelle projection</p><p className="mt-2 max-w-xs text-[11px] leading-5 text-stone">Importez une photographie ou reprenez la scène de démonstration.</p><span className="mt-5 flex items-center gap-1 text-xs font-semibold">Commencer <ArrowRight className="size-3.5" /></span></Link>
        </div>
      </div>
    </main>
  );
}
