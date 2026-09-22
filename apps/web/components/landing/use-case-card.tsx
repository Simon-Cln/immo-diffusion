import Image from "next/image";
import { ArrowUpRight, Check, Layers3, Palette } from "lucide-react";

type Kind = "project" | "furnish" | "renovate" | "present";
type Props = { number: string; title: string; text: string; kind: Kind };

export function UseCaseCard({ number, title, text, kind }: Props) {
  return (
    <article className="group grid min-h-[460px] overflow-hidden rounded-[30px] border border-blue-deep/10 bg-white transition duration-700 hover:-translate-y-1 hover:shadow-[0_24px_60px_rgba(18,59,82,.1)]">
      <div className="relative min-h-[270px] overflow-hidden bg-surface-blue">{visuals[kind]}</div>
      <div className="flex items-end justify-between gap-5 p-6 md:p-7">
        <div><p className="eyebrow text-blue-medium">{number}</p><h3 className="mt-3 text-2xl font-medium">{title}</h3><p className="mt-3 max-w-md text-xs leading-5 text-stone">{text}</p></div>
        <span className="grid size-10 shrink-0 place-items-center rounded-full border border-blue-deep/10 text-blue-deep transition duration-500 group-hover:rotate-45 group-hover:bg-blue-deep group-hover:text-white"><ArrowUpRight className="size-4" /></span>
      </div>
    </article>
  );
}

const visuals: Record<Kind, React.ReactNode> = {
  project: (
    <div className="absolute inset-4 overflow-hidden rounded-[22px] bg-white shadow-lg">
      <Image src="/demo/salon-original.png" alt="Comparaison d'une pièce" fill className="object-cover" sizes="50vw" />
      <div className="absolute inset-y-0 right-0 w-1/2 overflow-hidden border-l border-white"><Image src="/demo/salon-projection.png" alt="Projection de la même pièce" fill className="object-cover object-right" sizes="25vw" /></div>
      <span className="absolute left-1/2 top-1/2 grid size-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white shadow"><i className="block h-3 w-px bg-blue-deep" /></span>
    </div>
  ),
  furnish: (
    <div className="absolute inset-x-7 bottom-0 top-7 overflow-hidden rounded-t-[26px] bg-white shadow-lg"><Image src="/demo/salon-projection.png" alt="Salon virtuellement aménagé" fill className="object-cover" sizes="50vw" /><div className="absolute bottom-4 left-4 right-4 flex gap-2 rounded-2xl bg-white/90 p-2.5 backdrop-blur">{["Chaleureux", "Naturel", "Minimal"].map((label, index) => <span key={label} className={`rounded-full px-2.5 py-1.5 text-[8px] ${index === 0 ? "bg-blue-deep text-white" : "border border-blue-deep/10"}`}>{label}</span>)}</div></div>
  ),
  renovate: (
    <div className="absolute inset-6 rounded-[24px] border border-blue-deep/10 bg-white p-5 shadow-lg"><div className="flex h-full flex-col"><div className="flex items-center gap-2"><Palette className="size-4 text-blue-medium" /><span className="text-[10px] font-semibold">Palette de rénovation</span></div><div className="mt-5 grid flex-1 grid-cols-2 gap-3">{[["Murs", "#E7F2F7"], ["Bois", "#B88762"], ["Textile", "#758271"], ["Pierre", "#D8D1C6"]].map(([label, color]) => <div key={label} className="relative overflow-hidden rounded-2xl border border-blue-deep/10" style={{ background: color }}><span className="absolute bottom-2 left-2 rounded-full bg-white/85 px-2 py-1 text-[8px] font-semibold">{label}</span></div>)}</div></div></div>
  ),
  present: (
    <div className="absolute inset-5 grid grid-cols-[.7fr_1.3fr] gap-3"><div className="rounded-[20px] bg-blue-deep p-4 text-white"><Layers3 className="size-4 text-blue-soft" /><p className="mt-7 text-[9px] text-white/55">Appartement Voltaire</p><p className="mt-1 text-sm font-semibold">4 pièces</p><div className="mt-5 space-y-2">{["Salon", "Chambre", "Bureau"].map((room, index) => <div key={room} className={`rounded-lg px-2 py-2 text-[8px] ${index === 0 ? "bg-white text-blue-deep" : "bg-white/5 text-white/65"}`}>{room}</div>)}</div></div><div className="grid grid-rows-2 gap-3">{["/demo/salon-projection.png", "/demo/salon-original.png"].map((source, index) => <div key={source} className="relative overflow-hidden rounded-[20px]"><Image src={source} alt={index === 0 ? "Projection pour annonce" : "Photo originale"} fill className="object-cover" sizes="30vw" /><span className="absolute bottom-2 left-2 rounded-full bg-white/85 px-2 py-1 text-[7px]">{index === 0 ? <><Check className="mr-1 inline size-2" />Projection</> : "Original"}</span></div>)}</div></div>
  ),
};
