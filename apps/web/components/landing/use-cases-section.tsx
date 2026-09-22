import { UseCaseCard } from "./use-case-card";

const cases = [
  { number: "01", title: "Se projeter", text: "Mieux comprendre un logement avant une visite ou une décision.", kind: "project" as const },
  { number: "02", title: "Aménager", text: "Tester une disposition, une ambiance ou une nouvelle manière d’habiter.", kind: "furnish" as const },
  { number: "03", title: "Rénover", text: "Explorer des matériaux, des couleurs et des transformations localisées.", kind: "renovate" as const },
  { number: "04", title: "Présenter", text: "Créer une série de visuels cohérents et clairement identifiés pour une annonce.", kind: "present" as const },
];

export function UseCasesSection() {
  return (
    <section id="usages" className="section-space bg-white">
      <div className="content-shell reveal">
        <div className="grid gap-7 md:grid-cols-[.75fr_1.25fr] md:items-end"><p className="eyebrow text-blue-medium">Un socle, plusieurs usages</p><h2 className="display-lg">Du premier regard à une décision plus éclairée.</h2></div>
        <div className="mt-12 grid gap-5 md:grid-cols-2">{cases.map((item) => <UseCaseCard key={item.number} {...item} />)}</div>
      </div>
    </section>
  );
}
