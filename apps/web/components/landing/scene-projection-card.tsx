import Image from "next/image";
import { Check, Lock, ScanLine } from "lucide-react";
import { BeforeAfterViewer } from "@/components/before-after-viewer";

export type SceneMode = "import" | "understand" | "explore" | "compare";

export function SceneProjectionCard({ mode }: { mode: SceneMode }) {
  if (mode === "compare") {
    return <div className="card-floating p-2.5"><BeforeAfterViewer before="/demo/salon-original.png" after="/demo/salon-projection.png" compact /></div>;
  }

  const projected = mode === "explore";
  return (
    <div className="card-floating overflow-hidden p-2.5">
      <div className="relative aspect-[16/9] overflow-hidden rounded-[26px] bg-surface-blue">
        <Image src={projected ? "/demo/salon-projection.png" : "/demo/salon-original.png"} alt={projected ? "Projection meublée du salon" : "Photo originale du salon"} fill className="object-cover" sizes="(max-width: 768px) 100vw, 70vw" />
        <span className="absolute left-4 top-4 rounded-full bg-blue-deep/80 px-3 py-2 text-[9px] font-bold uppercase tracking-[.14em] text-white backdrop-blur">{projected ? "Projection" : "Photo originale"}</span>
        {mode === "understand" && (
          <>
            <div className="absolute inset-x-[4%] bottom-[2%] h-[43%] rounded-[45%] border-2 border-white/80 bg-blue-medium/30 mix-blend-multiply" />
            <div className="absolute left-[7%] top-[25%] rounded-full border border-white/70 bg-white/90 px-3 py-2 text-[9px] font-semibold text-blue-deep shadow-md"><Lock className="mr-1.5 inline size-3" />Fenêtre protégée</div>
            <div className="absolute bottom-[12%] right-[8%] rounded-full border border-white/70 bg-white/90 px-3 py-2 text-[9px] font-semibold text-blue-deep shadow-md"><ScanLine className="mr-1.5 inline size-3" />Zone disponible</div>
          </>
        )}
        {mode === "explore" && (
          <div className="absolute inset-x-4 bottom-4 flex flex-wrap gap-2 rounded-2xl bg-white/90 p-2.5 shadow-lg backdrop-blur">
            {["Chaleureux", "Naturel", "Minimaliste"].map((style, index) => <span key={style} className={`rounded-full px-3 py-2 text-[9px] font-semibold ${index === 0 ? "bg-blue-deep text-white" : "border border-blue-deep/10 bg-white text-ink"}`}>{index === 0 && <Check className="mr-1 inline size-3" />}{style}</span>)}
          </div>
        )}
      </div>
    </div>
  );
}
