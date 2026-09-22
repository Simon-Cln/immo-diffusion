import Image from "next/image";
import { Check, Download, FolderOpen, ImageIcon, MoreHorizontal } from "lucide-react";

export function ProfessionalWorkspacePreview() {
  return (
    <div className="overflow-hidden rounded-[32px] border border-blue-deep/10 bg-[#f5f7f6] shadow-[0_28px_80px_rgba(18,59,82,.12)]">
      <div className="flex h-12 items-center justify-between border-b border-blue-deep/10 bg-white px-4">
        <div className="flex items-center gap-2"><span className="size-2 rounded-full bg-blue-medium" /><span className="text-[10px] font-semibold">Projet · Appartement Voltaire</span></div>
        <MoreHorizontal className="size-4 text-stone" />
      </div>
      <div className="grid min-h-[430px] grid-cols-[116px_1fr] sm:grid-cols-[155px_1fr]">
        <aside className="border-r border-blue-deep/10 bg-white p-3 sm:p-4">
          <p className="eyebrow mb-4 text-stone">Pièces</p>
          {["Salon", "Chambre", "Bureau"].map((room, index) => <div key={room} className={`mb-2 flex items-center gap-2 rounded-xl px-2 py-2.5 text-[9px] font-semibold ${index === 0 ? "bg-surface-blue text-blue-deep" : "text-stone"}`}><FolderOpen className="size-3.5" />{room}</div>)}
          <div className="mt-7 border-t border-blue-deep/10 pt-4"><p className="text-[9px] leading-4 text-stone">Palette projet</p><div className="mt-2 flex gap-1.5">{["#E8E0D5", "#71806B", "#B47760", "#DFC9AF"].map((color) => <span key={color} className="size-4 rounded-full border border-black/5" style={{ background: color }} />)}</div></div>
        </aside>
        <div className="p-3 sm:p-5">
          <div className="flex items-end justify-between gap-3"><div><p className="eyebrow text-blue-medium">Salon</p><p className="mt-1 text-base font-semibold">Variantes cohérentes</p></div><button className="hidden items-center gap-1.5 rounded-full bg-blue-deep px-3 py-2 text-[9px] font-semibold text-white sm:flex"><Download className="size-3" />Exporter</button></div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {["/demo/salon-projection.png", "/demo/salon-original.png"].map((source, index) => (
              <div key={source} className={`relative aspect-[4/3] overflow-hidden rounded-2xl border ${index === 0 ? "border-blue-medium" : "border-transparent"}`}>
                <Image src={source} alt={index === 0 ? "Projection sélectionnée" : "Photographie originale"} fill className="object-cover" sizes="(max-width: 640px) 100vw, 35vw" />
                <span className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-1 text-[8px] font-bold text-blue-deep backdrop-blur">{index === 0 ? <><Check className="mr-1 inline size-2.5" />Sélectionnée</> : "Original"}</span>
              </div>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {[0, 1, 2].map((item) => <div key={item} className="relative aspect-[4/3] overflow-hidden rounded-xl bg-surface-blue"><Image src="/demo/salon-projection.png" alt="Variante de projection" fill className={`object-cover ${item === 1 ? "object-left" : item === 2 ? "object-right" : ""}`} sizes="18vw" /><span className="absolute bottom-1.5 left-1.5 rounded-full bg-blue-deep/70 px-1.5 py-1 text-[7px] text-white">V{item + 1}</span></div>)}
          </div>
          <div className="mt-4 flex items-center justify-between rounded-xl border border-blue-deep/10 bg-white px-3 py-3 text-[9px]"><span className="flex items-center gap-2"><ImageIcon className="size-3.5 text-blue-medium" />Mention de projection incluse</span><span className="font-semibold text-blue-medium">Prêt à exporter</span></div>
        </div>
      </div>
    </div>
  );
}
