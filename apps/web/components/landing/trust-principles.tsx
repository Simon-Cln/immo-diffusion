import { Layers3, ScanLine, ShieldCheck } from "lucide-react";

const principles = [
  { icon: Layers3, title: "Volumes préservés", text: "La structure générale reste fidèle à la photographie d’origine." },
  { icon: ScanLine, title: "Modifications contrôlées", text: "Vous choisissez ce qui peut évoluer et ce qui doit rester intact." },
  { icon: ShieldCheck, title: "Projection identifiée", text: "Le résultat reste une visualisation, jamais une photographie présentée comme réelle." },
];

export function TrustPrinciples() {
  return (
    <section aria-label="Principes de confiance" className="bg-white">
      <div className="content-shell grid border-b border-blue-deep/10 md:grid-cols-3">
        {principles.map(({ icon: Icon, title, text }, index) => (
          <article key={title} className={`flex gap-4 py-8 md:px-7 md:py-10 ${index > 0 ? "border-t border-blue-deep/10 md:border-l md:border-t-0" : ""}`}>
            <span className="grid size-9 shrink-0 place-items-center rounded-full border border-blue-deep/10 text-blue-medium"><Icon className="size-4" /></span>
            <div><h2 className="text-sm font-semibold tracking-[-.02em]">{title}</h2><p className="mt-2 max-w-[290px] text-xs leading-5 text-stone">{text}</p></div>
          </article>
        ))}
      </div>
    </section>
  );
}
