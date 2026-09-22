"use client";

import Link from "next/link";
import { ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import { resolveApiBase } from "@/lib/studio-pipeline";
import { ArrowLeft, ArrowRight, Check, Circle, Code2, FileImage, FlaskConical, LoaderCircle, Play, RotateCcw, Server, Upload } from "lucide-react";

const { base: apiBase } = resolveApiBase(process.env.NEXT_PUBLIC_API_URL);

type JsonRecord = Record<string, unknown>;
type Asset = JsonRecord & { id: string; url: string };
type Document = JsonRecord & { id: string; data: JsonRecord };
type Generation = JsonRecord & { id: string; status: string; progress: number; result?: { variants?: Array<{ url?: string; path?: string; quality_report?: JsonRecord }> } };
type PipelineState = {
  project?: JsonRecord;
  asset?: Asset;
  analysis?: Document;
  sceneGraph?: Document;
  editPlan?: Document;
  generation?: Generation;
};

const steps = [
  { id: "upload", label: "Normaliser", detail: "Projet, fichier original et métadonnées" },
  { id: "analyse", label: "Comprendre", detail: "Vision multimodale et segmentation" },
  { id: "scene", label: "Structurer", detail: "Graphe spatial et zones verrouillées" },
  { id: "plan", label: "Planifier", detail: "Intention, contraintes et workflow" },
  { id: "generate", label: "Générer", detail: "Édition, contrôle qualité et résultat" },
] as const;

type StepId = (typeof steps)[number]["id"];

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${apiBase}${path}`, init);
  if (!response.ok) {
    const payload = await response.text();
    throw new Error(`${response.status} ${payload || response.statusText}`);
  }
  return response.json() as Promise<T>;
}

function sleep(duration: number) {
  return new Promise((resolve) => window.setTimeout(resolve, duration));
}

function JsonView({ value }: { value: unknown }) {
  return <pre className="max-h-[360px] overflow-auto rounded-xl bg-[#0b2633] p-4 text-[11px] leading-5 text-[#cce7f1]">{JSON.stringify(value, null, 2)}</pre>;
}

export function PipelineSandbox() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState("/demo/salon-original.png");
  const [pipeline, setPipeline] = useState<PipelineState>({});
  const [active, setActive] = useState<StepId>("upload");
  const [busy, setBusy] = useState<StepId>();
  const [health, setHealth] = useState<JsonRecord>();
  const [capabilities, setCapabilities] = useState<JsonRecord>();
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([api<JsonRecord>("/api/v1/health"), api<JsonRecord>("/api/v1/capabilities")])
      .then(([nextHealth, nextCapabilities]) => { setHealth(nextHealth); setCapabilities(nextCapabilities); })
      .catch(() => setError(`API indisponible sur ${apiBase}. Lancez le backend pour tester le pipeline.`));
  }, []);

  useEffect(() => () => { if (preview.startsWith("blob:")) URL.revokeObjectURL(preview); }, [preview]);

  const completed = useMemo(() => ({
    upload: Boolean(pipeline.asset), analyse: Boolean(pipeline.analysis), scene: Boolean(pipeline.sceneGraph), plan: Boolean(pipeline.editPlan), generate: pipeline.generation?.status === "completed",
  }), [pipeline]);

  const activeOutput = useMemo(() => {
    if (active === "upload") return pipeline.asset;
    if (active === "analyse") return pipeline.analysis;
    if (active === "scene") return pipeline.sceneGraph;
    if (active === "plan") return pipeline.editPlan;
    return pipeline.generation;
  }, [active, pipeline]);

  const resultUrl = pipeline.generation?.result?.variants?.[0]?.url;

  const reset = () => {
    if (preview.startsWith("blob:")) URL.revokeObjectURL(preview);
    setFile(undefined); setPreview("/demo/salon-original.png"); setPipeline({}); setActive("upload"); setError("");
  };

  const chooseFile = (event: ChangeEvent<HTMLInputElement>) => {
    const next = event.target.files?.[0];
    if (!next) return;
    if (preview.startsWith("blob:")) URL.revokeObjectURL(preview);
    setFile(next); setPreview(URL.createObjectURL(next)); setPipeline({}); setActive("upload"); setError("");
  };

  const demoFile = async () => {
    const response = await fetch("/demo/salon-original.png");
    const blob = await response.blob();
    setFile(new File([blob], "salon-original.png", { type: "image/png" }));
    setPreview("/demo/salon-original.png"); setPipeline({}); setActive("upload"); setError("");
  };

  const run = async (step: StepId) => {
    setBusy(step); setError(""); setActive(step);
    try {
      if (step === "upload") {
        const source = file || await (async () => { const response = await fetch("/demo/salon-original.png"); return new File([await response.blob()], "salon-original.png", { type: "image/png" }); })();
        const project = await api<JsonRecord>("/api/v1/projects", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: `Sandbox ${new Date().toLocaleTimeString("fr-FR")}`, description: "Exécution de diagnostic interne" }) });
        const form = new FormData(); form.append("file", source); form.append("project_id", String(project.id));
        const asset = await api<Asset>("/api/v1/assets", { method: "POST", body: form });
        setPipeline({ project, asset });
      }
      if (step === "analyse" && pipeline.asset) {
        const analysis = await api<Document>("/api/v1/analyses", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ asset_id: pipeline.asset.id, provider: "mock" }) });
        setPipeline((current) => ({ ...current, analysis }));
      }
      if (step === "scene" && pipeline.asset && pipeline.project && pipeline.analysis) {
        const data = pipeline.analysis.data;
        const segments = Array.isArray(data.segmentation) ? data.segmentation : [];
        const sceneGraph = await api<Document>("/api/v1/scene-graphs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ project_id: pipeline.project.id, asset_id: pipeline.asset.id, data: { room: { type: data.room_type, source_asset_id: pipeline.asset.id }, objects: segments, relations: ["openings_on_walls", "floor_below_room", "editable_area_inside_floor"], locked: data.structural_elements, perspective_constraints: ["camera_view", "vanishing_lines", "floor_direction"] } }) });
        setPipeline((current) => ({ ...current, sceneGraph }));
      }
      if (step === "plan" && pipeline.asset && pipeline.project && pipeline.sceneGraph) {
        const editPlan = await api<Document>("/api/v1/edit-plans", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ project_id: pipeline.project.id, asset_id: pipeline.asset.id, data: { intent: "furnish_empty_room", style: "warm_contemporary", transformation_strength: 0.35, preserve: ["walls", "windows", "door", "radiator", "floor", "camera_view"], modify: ["empty_floor_area", "lighting"], add: ["sofa", "coffee_table", "rug"], forbidden_changes: ["move_windows", "change_geometry", "change_floor_direction"], workflow: "empty-room" } }) });
        setPipeline((current) => ({ ...current, editPlan }));
      }
      if (step === "generate" && pipeline.asset && pipeline.project && pipeline.editPlan) {
        const queued = await api<{ generation_id: string }>("/api/v1/generations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ project_id: pipeline.project.id, source_asset_id: pipeline.asset.id, edit_plan_id: pipeline.editPlan.id, style: "warm_contemporary", intent: "furnish_empty_room", transformation_strength: 0.35, variants: 1, seed: 1847 }) });
        let generation = await api<Generation>(`/api/v1/generations/${queued.generation_id}`);
        setPipeline((current) => ({ ...current, generation }));
        for (let attempt = 0; attempt < 60 && !["completed", "failed", "cancelled"].includes(generation.status); attempt += 1) {
          await sleep(350);
          generation = await api<Generation>(`/api/v1/generations/${queued.generation_id}`);
          setPipeline((current) => ({ ...current, generation }));
        }
        if (generation.status !== "completed") throw new Error(generation.status === "failed" ? String(generation.error || "La génération a échoué") : "Le pipeline n’a pas terminé dans le délai prévu.");
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Erreur inconnue");
    } finally {
      setBusy(undefined);
    }
  };

  const canRun = (step: StepId) => step === "upload" || (step === "analyse" && completed.upload) || (step === "scene" && completed.analyse) || (step === "plan" && completed.scene) || (step === "generate" && completed.plan);

  return (
    <main className="min-h-screen bg-[#eef3f3] text-[#17303b]">
      <header className="flex min-h-16 items-center justify-between border-b border-black/10 bg-white px-4 md:px-6">
        <div className="flex items-center gap-3"><span className="grid size-9 place-items-center rounded-full bg-[#dceaf0] text-[#123b52]"><FlaskConical className="size-4" /></span><div><p className="text-sm font-semibold">Pipeline Sandbox</p><p className="text-[10px] text-stone">Interne · non indexé · API {apiBase}</p></div></div>
        <div className="flex items-center gap-2"><span className={`hidden items-center gap-2 rounded-full border px-3 py-2 text-[10px] sm:flex ${health ? "border-emerald-700/20 bg-emerald-50 text-emerald-800" : "border-amber-700/20 bg-amber-50 text-amber-800"}`}><span className={`size-1.5 rounded-full ${health ? "bg-emerald-600" : "bg-amber-600"}`} />{health ? "API connectée" : "API hors ligne"}</span><button onClick={reset} className="grid size-9 place-items-center rounded-full border border-black/10 bg-white" aria-label="Réinitialiser"><RotateCcw className="size-4" /></button><Link href="/" className="grid size-9 place-items-center rounded-full border border-black/10 bg-white" aria-label="Retour à l’accueil"><ArrowLeft className="size-4" /></Link></div>
      </header>

      <div className="grid min-h-[calc(100vh-64px)] xl:grid-cols-[310px_minmax(0,1fr)_390px]">
        <aside className="border-b border-black/10 bg-white p-5 xl:border-b-0 xl:border-r">
          <p className="mb-5 text-[10px] font-semibold uppercase tracking-[.16em] text-stone">Exécution pas à pas</p>
          <div className="grid gap-1">
            {steps.map((step, index) => <button key={step.id} onClick={() => setActive(step.id)} className={`flex items-start gap-3 rounded-xl p-3 text-left transition ${active === step.id ? "bg-[#e5f0f4]" : "hover:bg-black/[.03]"}`}><span className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full ${completed[step.id] ? "bg-[#123b52] text-white" : "border border-black/15 text-stone"}`}>{completed[step.id] ? <Check className="size-3" /> : <span className="text-[9px]">{index + 1}</span>}</span><span><b className="block text-xs">{step.label}</b><small className="mt-1 block text-[10px] leading-4 text-stone">{step.detail}</small></span></button>)}
          </div>
          <div className="mt-7 border-t border-black/10 pt-5"><p className="text-[10px] font-semibold uppercase tracking-[.16em] text-stone">Capacités détectées</p><div className="mt-3">{capabilities ? <JsonView value={capabilities} /> : <p className="text-xs text-stone">Démarrez FastAPI sur le port 8000.</p>}</div></div>
        </aside>

        <section className="min-w-0 p-4 md:p-7">
          <div className="mx-auto max-w-5xl">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><p className="text-[10px] font-semibold uppercase tracking-[.16em] text-[#2f85ad]">Étape {steps.findIndex((step) => step.id === active) + 1} / {steps.length}</p><h1 className="mt-2 text-3xl font-medium tracking-[-.04em]">{steps.find((step) => step.id === active)?.label}</h1></div><button disabled={!canRun(active) || Boolean(busy)} onClick={() => run(active)} className="inline-flex min-h-11 items-center gap-3 rounded-full bg-[#123b52] px-5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-35">{busy === active ? <LoaderCircle className="size-4 animate-spin" /> : <Play className="size-4" />}Exécuter cette étape</button></div>

            {error && <div role="alert" className="mb-5 rounded-xl border border-red-700/20 bg-red-50 p-4 text-xs leading-5 text-red-800">{error}</div>}

            <div className="relative aspect-[16/10] overflow-hidden rounded-[18px] border border-black/10 bg-[#d5d9d7]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={resultUrl ? `${apiBase}${resultUrl}` : preview} alt={resultUrl ? "Résultat synthétique du pipeline" : "Image source du pipeline"} className="h-full w-full object-cover" />
              {active === "analyse" && pipeline.analysis && <><span className="absolute left-[6%] top-[18%] rounded-full bg-white/90 px-3 py-2 text-[10px] font-medium shadow">window · 0.92</span><span className="absolute bottom-[12%] left-[35%] rounded-full bg-white/90 px-3 py-2 text-[10px] font-medium shadow">empty area · 0.84</span><div className="absolute inset-x-[12%] bottom-[2%] h-[44%] rounded-[50%] border-2 border-[#6ea6bc] bg-[#6ea6bc]/25 mix-blend-multiply" /></>}
              {active === "scene" && <div className="absolute inset-0 bg-[linear-gradient(147deg,transparent_49.8%,rgba(255,255,255,.8)_50%,transparent_50.2%),linear-gradient(33deg,transparent_49.8%,rgba(255,255,255,.55)_50%,transparent_50.2%)]"><span className="absolute left-4 top-4 rounded-full bg-[#0b2633]/80 px-3 py-2 text-[10px] text-white backdrop-blur">Perspective + plans principaux</span></div>}
              {active === "plan" && <div className="absolute inset-y-0 right-0 w-[38%] bg-[#0b2633]/88 p-5 text-white backdrop-blur"><p className="text-[10px] uppercase tracking-[.15em] text-white/55">Plan d’édition</p><p className="mt-4 text-sm font-medium">Meubler la zone libre</p><ul className="mt-5 grid gap-3 text-[10px] text-white/70"><li>✓ Fenêtres verrouillées</li><li>✓ Volumes verrouillés</li><li>✓ Perspective verrouillée</li><li>+ Canapé, table, tapis</li></ul></div>}
              <span className="absolute bottom-4 left-4 rounded-full bg-black/60 px-3 py-2 text-[10px] font-medium text-white backdrop-blur">{resultUrl ? "Image générée" : "Image source"}</span>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={chooseFile} className="sr-only" />
              <button onClick={() => inputRef.current?.click()} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-black/10 bg-white px-4 text-xs font-medium"><Upload className="size-3.5" />Importer une image</button>
              <button onClick={demoFile} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-black/10 bg-white px-4 text-xs font-medium"><FileImage className="size-3.5" />Charger la démo backend</button>
              {file && <span className="text-[10px] text-stone">{file.name} · {(file.size / 1024 / 1024).toFixed(2)} Mo</span>}
            </div>
          </div>
        </section>

        <aside className="border-t border-black/10 bg-white p-5 xl:border-l xl:border-t-0">
          <div className="flex items-center justify-between"><p className="text-[10px] font-semibold uppercase tracking-[.16em] text-stone">Sortie brute</p><Code2 className="size-4 text-stone" /></div>
          <div className="mt-4">{activeOutput ? <JsonView value={activeOutput} /> : <div className="grid min-h-44 place-items-center rounded-xl border border-dashed border-black/15 p-6 text-center"><div><Circle className="mx-auto size-5 text-stone" /><p className="mt-3 text-xs font-medium">Aucune sortie</p><p className="mt-1 text-[10px] leading-4 text-stone">Exécutez l’étape pour inspecter sa réponse JSON.</p></div></div>}</div>
          {pipeline.generation && <div className="mt-5 rounded-xl border border-black/10 p-4"><div className="flex items-center justify-between text-xs"><span className="flex items-center gap-2"><Server className="size-3.5" />{pipeline.generation.status}</span><b>{pipeline.generation.progress}%</b></div><div className="mt-3 h-1 overflow-hidden rounded-full bg-black/10"><div className="h-full bg-[#2f85ad] transition-all" style={{ width: `${pipeline.generation.progress}%` }} /></div></div>}
          <div className="mt-7 border-t border-black/10 pt-5 text-[10px] leading-5 text-stone"><p>Cette route n’apparaît dans aucune navigation publique. Elle crée de vraies ressources locales dans SQLite et le stockage <code>data/</code>.</p><p className="mt-3 flex items-center gap-2 text-[#17303b]"><ArrowRight className="size-3" />Utilisez « Charger la démo backend » pour obtenir une projection synthétique en mode mock.</p></div>
        </aside>
      </div>
    </main>
  );
}
