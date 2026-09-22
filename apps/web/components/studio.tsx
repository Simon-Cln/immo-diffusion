"use client";

import Link from "next/link";
import { ChangeEvent, DragEvent, useEffect, useRef, useState } from "react";
import { Brandmark } from "@/components/site-header";
import { BeforeAfterViewer } from "@/components/before-after-viewer";
import { MaskEditor } from "@/components/mask-editor";
import { exportProjection } from "@/lib/export-image";
import {
  Analysis,
  PreparedUpload,
  Projection,
  cancelGeneration,
  checkApiHealth,
  createBrowserProjection,
  createGeneration,
  prepareUpload,
  validateImageFile,
  waitForGeneration,
} from "@/lib/studio-pipeline";

export type Phase = "upload" | "analysing" | "configure" | "generating" | "result" | "error";
type Failure = { title: string; text: string; stage: "analysis" | "generation" };

const demoBefore = "/demo/salon-original.png";
const styleOptions = ["Contemporain", "Scandinave", "Chaleureux", "Minimaliste", "Haussmannien", "Naturel"];
const intentOptions = ["Meubler une pièce vide", "Moderniser la décoration", "Améliorer l’ambiance", "Imaginer un bureau", "Rénovation légère"];

export function Studio() {
  const [phase, setPhase] = useState<Phase>("upload");
  const [source, setSource] = useState(demoBefore);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filename, setFilename] = useState("");
  const [prepared, setPrepared] = useState<PreparedUpload | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [browserMode, setBrowserMode] = useState(false);
  const [style, setStyle] = useState("Chaleureux");
  const [intent, setIntent] = useState(intentOptions[0]);
  const [strength, setStrength] = useState(35);
  const [seed, setSeed] = useState(1847);
  const [maskOpen, setMaskOpen] = useState(false);
  const [mask, setMask] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [processMessage, setProcessMessage] = useState("Préparation du relevé");
  const [projection, setProjection] = useState<Projection | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [validationError, setValidationError] = useState("");
  const [exportNotice, setExportNotice] = useState("");
  const [dragging, setDragging] = useState(false);
  const [engine, setEngine] = useState<"checking" | "online" | "offline">("checking");
  const inputRef = useRef<HTMLInputElement>(null);
  const operationRef = useRef<AbortController | null>(null);
  const generationRef = useRef<string | null>(null);
  const pendingCancelRef = useRef(false);
  const runRef = useRef(0);
  const selectionRef = useRef(0);
  const sourceUrlRef = useRef(source);
  const projectionUrlRef = useRef<string | null>(null);

  // L'état du moteur local est lu avant tout import : la panne est lisible
  // dans l'en-tête plutôt que découverte au milieu d'un parcours.
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    void checkApiHealth(controller.signal)
      .then((health) => { if (active) setEngine(health.online ? "online" : "offline"); })
      .catch(() => { if (active) setEngine("offline"); });
    return () => { active = false; controller.abort(); };
  }, []);

  useEffect(() => { sourceUrlRef.current = source; }, [source]);
  useEffect(() => { projectionUrlRef.current = projection?.outputUrl || null; }, [projection?.outputUrl]);
  useEffect(() => { if (prepared) setEngine("online"); }, [prepared]);
  useEffect(() => () => {
    pendingCancelRef.current = true;
    operationRef.current?.abort();
    if (sourceUrlRef.current.startsWith("blob:")) URL.revokeObjectURL(sourceUrlRef.current);
    if (projectionUrlRef.current?.startsWith("blob:")) URL.revokeObjectURL(projectionUrlRef.current);
  }, []);

  const analyseFile = async (file: File) => {
    const currentRun = ++runRef.current;
    operationRef.current?.abort();
    const controller = new AbortController();
    operationRef.current = controller;
    setValidationError("");
    setFailure(null);
    setPrepared(null);
    setAnalysis(null);
    setBrowserMode(false);
    setProjection(null);
    setPhase("analysing");
    try {
      const upload = await prepareUpload(file, controller.signal);
      if (controller.signal.aborted || runRef.current !== currentRun) return;
      setPrepared(upload);
      setAnalysis(upload.analysis);
      setPhase("configure");
    } catch (error) {
      if (controller.signal.aborted || runRef.current !== currentRun) return;
      setEngine("offline");
      setFailure({
        title: "L’API locale est indisponible",
        text: error instanceof Error ? error.message : "La connexion au moteur local a échoué.",
        stage: "analysis",
      });
      setPhase("error");
    }
  };

  const acceptFile = async (file?: File, selection = ++selectionRef.current) => {
    if (!file) return;
    try {
      await validateImageFile(file);
    } catch (error) {
      if (selection === selectionRef.current) setValidationError(error instanceof Error ? error.message : "Ce fichier ne peut pas être utilisé.");
      return;
    }
    if (selection !== selectionRef.current) return;
    if (source.startsWith("blob:")) URL.revokeObjectURL(source);
    const localUrl = URL.createObjectURL(file);
    setSource(localUrl);
    setSelectedFile(file);
    setFilename(file.name);
    setMask(null);
    await analyseFile(file);
  };

  const loadDemo = async () => {
    const selection = ++selectionRef.current;
    setValidationError("");
    try {
      const response = await fetch(demoBefore);
      const blob = await response.blob();
      if (selection !== selectionRef.current) return;
      await acceptFile(new File([blob], "salon-original.png", { type: blob.type || "image/png" }), selection);
    } catch {
      if (selection === selectionRef.current) setValidationError("La photographie de démonstration n’a pas pu être chargée.");
    }
  };

  const useBrowserFallback = () => {
    setBrowserMode(true);
    setPrepared(null);
    setAnalysis(null);
    setFailure(null);
    setPhase("configure");
  };

  const generate = async (seedOverride = seed) => {
    if (!selectedFile) return;
    const currentRun = ++runRef.current;
    operationRef.current?.abort();
    const controller = new AbortController();
    operationRef.current = controller;
    generationRef.current = null;
    pendingCancelRef.current = false;
    setProgress(0);
    setProcessMessage(browserMode ? "Composition Canvas sur cet appareil" : "Envoi du plan au provider");
    setFailure(null);
    setPhase("generating");
    const settings = { style, intent, strength, seed: seedOverride, mask };
    try {
      let result: Projection;
      if (prepared && !browserMode) {
        // Creation deliberately finishes even after a UI cancel so its server id can
        // immediately receive the pending cancellation request.
        const generationId = await createGeneration(prepared, settings);
        generationRef.current = generationId;
        if (pendingCancelRef.current || controller.signal.aborted || runRef.current !== currentRun) {
          await cancelGeneration(generationId);
          generationRef.current = null;
          throw new DOMException("Opération annulée", "AbortError");
        }
        result = await waitForGeneration(generationId, controller.signal, (snapshot) => {
          if (runRef.current !== currentRun) return;
          setProgress(snapshot.progress);
          setProcessMessage(statusLabel(snapshot.status));
        });
      } else {
        result = await createBrowserProjection(source, settings, controller.signal, (value) => {
          if (runRef.current === currentRun) setProgress(value);
        });
      }
      if (controller.signal.aborted || runRef.current !== currentRun) {
        if (result.outputUrl.startsWith("blob:")) URL.revokeObjectURL(result.outputUrl);
        return;
      }
      setProjection(result);
      setPhase("result");
      generationRef.current = null;
      if (result.persisted && prepared) saveHistory({ result, prepared, style, intent, strength, maskApplied: Boolean(mask) });
    } catch (error) {
      if (controller.signal.aborted || runRef.current !== currentRun || (error instanceof DOMException && error.name === "AbortError")) return;
      if (prepared && !browserMode) void checkApiHealth().then((health) => setEngine(health.online ? "online" : "offline"));
      setFailure({
        title: "La projection n’a pas abouti",
        text: error instanceof Error ? error.message : "Le provider a interrompu le traitement.",
        stage: "generation",
      });
      setPhase("error");
    }
  };

  const cancel = () => {
    runRef.current += 1;
    pendingCancelRef.current = true;
    operationRef.current?.abort();
    const generationId = generationRef.current;
    generationRef.current = null;
    if (generationId) void cancelGeneration(generationId);
    setProgress(0);
    setPhase("configure");
  };

  const reset = () => {
    runRef.current += 1;
    selectionRef.current += 1;
    pendingCancelRef.current = true;
    operationRef.current?.abort();
    const generationId = generationRef.current;
    generationRef.current = null;
    if (generationId) void cancelGeneration(generationId);
    if (source.startsWith("blob:")) URL.revokeObjectURL(source);
    if (projection?.outputUrl.startsWith("blob:")) URL.revokeObjectURL(projection.outputUrl);
    setSource(demoBefore);
    setSelectedFile(null);
    setFilename("");
    setPrepared(null);
    setAnalysis(null);
    setProjection(null);
    setMask(null);
    setBrowserMode(false);
    setFailure(null);
    setValidationError("");
    setPhase("upload");
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    void acceptFile(event.dataTransfer.files[0]);
  };

  const modeLabel = browserMode ? "browser · simulé local" : prepared ? `${prepared.mode} · API locale` : "connexion locale";

  return (
    <main className="studio-shell min-h-screen bg-plaster text-ink">
      <StudioHeader mode={modeLabel} phase={phase} progress={progress} engine={engine} />

      {phase === "upload" && (
        <UploadView inputRef={inputRef} dragging={dragging} setDragging={setDragging} onDrop={onDrop} acceptFile={(file) => void acceptFile(file)} useDemo={() => void loadDemo()} error={validationError} />
      )}
      {phase === "analysing" && <ProcessingLayout source={source} filename={filename} title="La photo entre au relevé." message="Création du projet, copie immuable et analyse par l’API locale." progress={24} />}
      {phase === "error" && failure && <ErrorView source={source} filename={filename} failure={failure} retry={() => selectedFile && void (failure.stage === "generation" ? generate() : analyseFile(selectedFile))} fallback={useBrowserFallback} back={failure.stage === "generation" ? () => setPhase("configure") : reset} />}
      {phase === "configure" && (
        <ConfigureView source={source} filename={filename} mode={modeLabel} analysis={analysis} style={style} setStyle={setStyle} intent={intent} setIntent={setIntent} strength={strength} setStrength={setStrength} seed={seed} setSeed={setSeed} maskSaved={Boolean(mask)} openMask={() => setMaskOpen(true)} reset={reset} generate={() => void generate()} browserMode={browserMode} />
      )}
      {phase === "generating" && <GeneratingView source={source} progress={progress} message={processMessage} cancel={cancel} browserMode={browserMode} />}
      {phase === "result" && projection && (
        <ResultView source={source} projection={projection} style={style} intent={intent} strength={strength} onBack={() => setPhase("configure")} onVariant={() => { const nextSeed = projection.seed + 1; setSeed(nextSeed); void generate(nextSeed); }} onEdit={() => setMaskOpen(true)} onExport={async () => {
          await exportProjection(projection.outputUrl);
          setExportNotice("Export préparé avec la mention de projection.");
        }} />
      )}

      <MaskEditor image={source} open={maskOpen} initialMask={mask} onClose={() => setMaskOpen(false)} onSave={(serialized) => { setMask(serialized); setMaskOpen(false); }} />
      {exportNotice && <div role="status" className="fixed bottom-4 left-4 right-4 z-[80] border border-ink bg-plaster px-4 py-3 text-sm sm:left-auto sm:max-w-md">{exportNotice}<button className="ml-4 min-h-11 underline" onClick={() => setExportNotice("")}>Fermer</button></div>}
    </main>
  );
}

// L'index de la réglule suit ici l'avancement réel du relevé, et sa légende
// nomme l'étape. La même pièce mesure la lecture sur la landing.
const phaseMeasure: Record<Phase, number> = {
  upload: 0,
  analysing: 0.24,
  configure: 0.45,
  generating: 0.45,
  result: 1,
  error: 0.45,
};

/** Le segment « projection » occupe la fin de la course de l'index. */
export function studioMeasure(phase: Phase, progress: number) {
  if (phase !== "generating") return phaseMeasure[phase];
  const bounded = Number.isFinite(progress) ? Math.min(100, Math.max(0, progress)) : 0;
  return phaseMeasure.generating + (bounded / 100) * (1 - phaseMeasure.generating);
}

export const phaseLegend: Record<Phase, string> = {
  upload: "Étape 1 sur 3 · importer",
  analysing: "Analyse en cours",
  configure: "Étape 2 sur 3 · régler",
  generating: "Projection en cours",
  result: "Étape 3 sur 3 · comparer",
  error: "Traitement interrompu",
};

function StudioHeader({ mode, phase, progress, engine }: { mode: string; phase: Phase; progress: number; engine: "checking" | "online" | "offline" }) {
  const measure = studioMeasure(phase, progress);
  const engineLabel = engine === "offline" ? "Moteur local hors ligne" : engine === "checking" ? "Recherche du moteur local" : `Mode ${mode}`;
  return (
    <header className="studio-bar sticky top-0 z-50 bg-plaster">
      <div className="flex min-h-[68px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-5">
          <Brandmark />
          <span className="hidden border-l border-ink/25 pl-5 text-sm sm:block">Studio de relevé</span>
        </div>
        <nav aria-label="Navigation du studio" className="flex items-center gap-3 sm:gap-6">
          <span className="hidden text-xs text-mineral lg:inline" data-testid="studio-step">
            {phaseLegend[phase]}
          </span>
          {/* Hors ligne, l'état reste visible à toutes les largeurs : c'est
              l'information qui évite un parcours perdu. */}
          <span
            data-testid="engine-state"
            data-engine={engine}
            className={`text-xs ${engine === "offline" ? "inline text-ink" : "hidden text-mineral md:inline"}`}
          >
            {engine === "offline" && <span aria-hidden className="mr-2 inline-block h-2 w-2 bg-ink align-middle" />}
            {engineLabel}
          </span>
          <Link href="/history" className="flex min-h-11 items-center border-b border-ink text-sm">Historique</Link>
          <Link href="/" className="flex min-h-11 items-center border-b border-transparent text-sm hover:border-ink">Quitter</Link>
        </nav>
      </div>
      {/* Barre de progression : une grandeur mesurée, pas un ornement. */}
      <div
        className="studio-progress"
        data-testid="studio-progress"
        style={{ ["--measure" as string]: measure }}
        role="progressbar"
        aria-label={phaseLegend[phase]}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(measure * 100)}
      />
    </header>
  );
}

function UploadView({ inputRef, dragging, setDragging, onDrop, acceptFile, useDemo, error }: { inputRef: React.RefObject<HTMLInputElement | null>; dragging: boolean; setDragging: (value: boolean) => void; onDrop: (event: DragEvent<HTMLDivElement>) => void; acceptFile: (file?: File) => void; useDemo: () => void; error: string }) {
  return (
    <div className="mx-auto grid min-h-[calc(100vh-72px)] max-w-[1500px] lg:grid-cols-12">
      <section className="flex flex-col justify-between border-b border-ink/20 px-5 py-10 lg:col-span-5 lg:border-b-0 lg:border-r lg:px-10 lg:py-14">
        <div><p className="studio-index">Relevé 01 / Source</p><h1 className="mt-8 max-w-lg text-[clamp(3rem,6vw,6.5rem)] leading-[.88] tracking-[-.065em]">Partir de la pièce réelle.</h1><p className="mt-8 max-w-md text-base leading-7 text-mineral">La photographie reste immuable. Le studio crée ensuite un dérivé clairement identifié, jamais une copie présentée comme résultat.</p></div>
        <ol className="mt-12 grid grid-cols-3 border-y border-ink/20 text-sm">{["Importer", "Régler", "Comparer"].map((label, index) => <li key={label} className="border-r border-ink/20 px-2 py-4 last:border-r-0"><span className="block text-xs text-mineral">0{index + 1}</span>{label}</li>)}</ol>
      </section>
      <section className="flex items-center bg-survey px-4 py-8 sm:px-8 lg:col-span-7 lg:px-12">
        <div onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={onDrop} className={`w-full border p-5 transition-colors sm:p-10 ${dragging ? "border-ink bg-white/45" : "border-ink/35 bg-white/20"}`}>
          <div className="flex min-h-[360px] flex-col justify-end border border-dashed border-ink/35 p-5 sm:min-h-[500px] sm:p-8">
            <p className="max-w-md text-3xl leading-tight sm:text-5xl">Déposez une photographie de la pièce.</p>
            <p className="mt-4 max-w-md text-sm leading-6 text-mineral">JPEG, PNG ou WebP · 25 Mo maximum · au moins 320 × 320 px</p>
            <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(event: ChangeEvent<HTMLInputElement>) => acceptFile(event.target.files?.[0])} />
            {error && <p role="alert" className="mt-5 border-l-2 border-ink pl-3 text-sm font-medium">{error}</p>}
            <div className="mt-8 flex flex-col items-start gap-3 sm:flex-row sm:items-center"><button onClick={() => inputRef.current?.click()} className="studio-primary">Choisir une photo</button><button onClick={useDemo} className="studio-text-action">Utiliser la photographie de démonstration</button></div>
          </div>
        </div>
      </section>
    </div>
  );
}

function ProcessingLayout({ source, filename, title, message, progress }: { source: string; filename: string; title: string; message: string; progress: number }) {
  return <StudioGrid><PhotoStage source={source} alt="Photographie en cours d’analyse" filename={filename} /><aside className="flex min-h-[420px] flex-col justify-between p-6 sm:p-8 lg:p-10" aria-live="polite"><div><p className="studio-index">Relevé 02 / Analyse</p><h1 className="mt-8 text-4xl leading-none sm:text-5xl">{title}</h1><p className="mt-6 text-base leading-7 text-mineral">{message}</p></div><div><div className="h-px bg-ink/20"><div className="h-px bg-ink transition-[width]" style={{ width: `${progress}%` }} /></div><p className="mt-3 text-sm text-mineral">Traitement en cours · {progress}%</p></div></aside></StudioGrid>;
}

function ErrorView({ source, filename, failure, retry, fallback, back }: { source: string; filename: string; failure: Failure; retry: () => void; fallback: () => void; back: () => void }) {
  return (
    <StudioGrid>
      <PhotoStage source={source} alt="Photographie conservée après l’erreur" filename={filename} />
      <aside className="flex min-h-[480px] flex-col justify-between p-6 sm:p-8 lg:p-10">
        <div role="alert"><p className="studio-index">Interruption / Image conservée</p><h1 className="mt-8 text-4xl leading-none sm:text-5xl">{failure.title}</h1><p className="mt-6 text-base leading-7 text-mineral">{failure.text}</p><p className="mt-5 border-l border-ink pl-4 text-sm leading-6">Aucun résultat n’a été enregistré. Le fichier, le style, l’intention, l’intensité et le seed restent disponibles.</p></div>
        <div className="border-t border-ink/20 pt-6"><button onClick={fallback} className="studio-primary w-full">Continuer avec un aperçu simulé local</button><div className="mt-3 flex flex-wrap justify-between gap-3"><button onClick={retry} className="studio-text-action">Réessayer l’API</button><button onClick={back} className="studio-text-action">{failure.stage === "generation" ? "Revenir aux réglages" : "Choisir une autre photo"}</button></div></div>
      </aside>
    </StudioGrid>
  );
}

type ConfigureProps = { source: string; filename: string; mode: string; analysis: Analysis | null; style: string; setStyle: (value: string) => void; intent: string; setIntent: (value: string) => void; strength: number; setStrength: (value: number) => void; seed: number; setSeed: (value: number) => void; maskSaved: boolean; openMask: () => void; reset: () => void; generate: () => void; browserMode: boolean };

function ConfigureView(props: ConfigureProps) {
  const { source, filename, mode, analysis, style, setStyle, intent, setIntent, strength, setStrength, seed, setSeed, maskSaved, openMask, reset, generate, browserMode } = props;
  return (
    <StudioGrid>
      <section className="flex min-h-[56vh] flex-col border-b border-ink/20 bg-survey lg:border-b-0 lg:border-r"><div className="flex min-h-14 flex-wrap items-center justify-between gap-2 border-b border-ink/20 px-4 py-2 sm:px-6"><p className="max-w-[65vw] truncate text-sm">{filename}</p><button onClick={reset} className="studio-text-action">Changer de photo</button></div><div className="flex flex-1 items-center p-3 sm:p-6 lg:p-8"><PhotoFrame source={source} alt="Photographie source immuable" maskSaved={maskSaved} /></div><div className="grid border-t border-ink/20 text-sm sm:grid-cols-2"><p className="px-4 py-4 sm:px-6">Original immuable</p><p className="border-t border-ink/20 px-4 py-4 text-mineral sm:border-l sm:border-t-0 sm:px-6">Mode {mode}</p></div></section>
      <aside className="flex flex-col bg-plaster">
        <div className="flex-1 p-5 sm:p-7 lg:p-8">
          <p className="studio-index">Relevé 03 / Décisions</p><h1 className="mt-5 text-4xl leading-none">Définir la transformation.</h1>
          <div className="mt-8 border-t border-ink/20">
            <RailField label="Intention"><select value={intent} onChange={(event) => setIntent(event.target.value)} className="studio-control">{intentOptions.map((option) => <option key={option}>{option}</option>)}</select></RailField>
            <fieldset className="border-b border-ink/20 py-5"><legend className="mb-3 text-sm font-medium">Style</legend><div className="grid grid-cols-2 border-l border-t border-ink/20">{styleOptions.map((option) => <label key={option} className="relative flex min-h-11 cursor-pointer items-center border-b border-r border-ink/20 px-3 text-sm"><input type="radio" name="style" value={option} checked={style === option} onChange={() => setStyle(option)} className="mr-2 accent-ink" />{option}</label>)}</div></fieldset>
            <RailField label="Intensité" aside={`${strength}%`}><input aria-label="Niveau de transformation" type="range" min="10" max="70" value={strength} onChange={(event) => setStrength(Number(event.target.value))} className="h-11 w-full accent-[#0b2c38]" /></RailField>
            <RailField label="Seed reproductible"><input aria-label="Seed reproductible" type="number" value={seed} min="0" max="2147483647" onChange={(event) => setSeed(Number(event.target.value) || 0)} className="studio-control" /></RailField>
            <div className="border-b border-ink/20 py-5"><div className="flex items-start justify-between gap-4"><div><p className="text-sm font-medium">Zone modifiable</p><p className="mt-1 text-xs leading-5 text-mineral">{maskSaved ? "Masque manuel sérialisé et prêt à être transmis." : "Optionnelle : tout ce qui n’est pas peint restera protégé."}</p></div><button onClick={openMask} className="studio-text-action shrink-0">{maskSaved ? "Modifier" : "Peindre"}</button></div></div>
            <div className="py-5"><p className="text-sm font-medium">Lecture de la scène</p>{analysis ? <p className="mt-2 text-xs leading-5 text-mineral">Analyse {analysis.simulated ? "simulée" : "provider"} · {(analysis.structural_elements || []).slice(0, 5).join(", ") || "éléments enregistrés"}</p> : <p className="mt-2 text-xs leading-5 text-mineral">Hors ligne : aucune analyse provider n’est prétendue. Le composite sera créé directement dans le navigateur.</p>}</div>
          </div>
        </div>
        <div className="sticky bottom-0 border-t border-ink/20 bg-plaster p-5 sm:p-7 lg:p-8"><button onClick={generate} className="studio-primary w-full">{browserMode ? "Créer l’aperçu simulé local" : "Lancer la génération"}</button><p className="mt-3 text-xs leading-5 text-mineral">{browserMode ? "Canvas local · non persisté · aucune IA exécutée" : `Provider ${mode} · résultat persisté avec provenance`}</p></div>
      </aside>
    </StudioGrid>
  );
}

function GeneratingView({ source, progress, message, cancel, browserMode }: { source: string; progress: number; message: string; cancel: () => void; browserMode: boolean }) {
  return <StudioGrid><section className="flex min-h-[55vh] items-center border-b border-ink/20 bg-survey p-3 lg:border-b-0 lg:border-r lg:p-8"><div className="relative w-full"><PhotoFrame source={source} alt="Photographie pendant le traitement" subdued /><div className="studio-sweep" aria-hidden="true" /></div></section><aside className="flex min-h-[460px] flex-col justify-between p-6 sm:p-8 lg:p-10" aria-live="polite"><div><p className="studio-index">Relevé 04 / Traitement</p><h1 className="mt-8 text-4xl leading-none sm:text-5xl">{browserMode ? "Le navigateur compose un dérivé." : "Le provider produit un dérivé traçable."}</h1><p className="mt-6 text-base leading-7 text-mineral">{message}</p></div><div><p className="mb-3 text-5xl font-light tabular-nums">{progress}<span className="text-xl">%</span></p><div className="h-px bg-ink/20"><div className="h-px bg-ink transition-[width]" style={{ width: `${progress}%` }} /></div><button onClick={cancel} className="studio-text-action mt-7">Annuler le traitement</button></div></aside></StudioGrid>;
}

function ResultView({ source, projection, style, intent, strength, onBack, onVariant, onEdit, onExport }: { source: string; projection: Projection; style: string; intent: string; strength: number; onBack: () => void; onVariant: () => void; onEdit: () => void; onExport: () => void }) {
  return (
    <StudioGrid result>
      <section className="flex min-h-[60vh] flex-col border-b border-ink/20 bg-survey p-3 sm:p-5 lg:border-b-0 lg:border-r lg:p-7"><div className="mb-4 flex min-h-11 flex-wrap items-center justify-between gap-3"><button onClick={onBack} className="studio-text-action">Ajuster les décisions</button><p className="text-xs text-mineral">Original / dérivé distinct</p></div><div className="flex flex-1 items-center"><BeforeAfterViewer before={source} after={projection.outputUrl} disclaimer={projection.disclaimer} /></div></section>
      <aside className="flex flex-col bg-plaster"><div className="flex-1 p-5 sm:p-7 lg:p-8"><p className="studio-index">Relevé 05 / Résultat</p><h1 className="mt-5 text-4xl leading-none">Comparer avant d’utiliser.</h1><p className="mt-5 border-l-2 border-mask pl-4 text-sm leading-6">{projection.disclaimer}</p><dl className="mt-8 border-t border-ink/20 text-sm"><Meta label="Provider" value={projection.provider} /><Meta label="Modèle" value={projection.model} /><Meta label="Génération" value={projection.generationId} /><Meta label="Seed" value={String(projection.seed)} /><Meta label="Persistance" value={projection.persisted ? "API locale" : "Aucune"} /><Meta label="Intention" value={intent} /><Meta label="Style" value={style} /><Meta label="Intensité" value={`${strength}%`} /></dl><div className="mt-6 flex flex-col items-start gap-2"><button onClick={onVariant} className="studio-text-action">Produire une autre variante</button><button onClick={onEdit} className="studio-text-action">Corriger la zone modifiable</button></div></div><div className="sticky bottom-0 border-t border-ink/20 bg-plaster p-5 sm:p-7 lg:p-8"><button onClick={onExport} className="studio-primary w-full">Télécharger avec mention</button><p className="mt-3 text-xs leading-5 text-mineral">La mention de projection reste intégrée à l’export.</p></div></aside>
    </StudioGrid>
  );
}

function StudioGrid({ children, result = false }: { children: React.ReactNode; result?: boolean }) { return <div className={`grid min-h-[calc(100vh-72px)] ${result ? "lg:grid-cols-[minmax(0,1fr)_360px]" : "lg:grid-cols-[minmax(0,1fr)_400px]"}`}>{children}</div>; }
function PhotoStage({ source, alt, filename }: { source: string; alt: string; filename: string }) { return <section className="flex min-h-[50vh] flex-col border-b border-ink/20 bg-survey lg:border-b-0 lg:border-r"><div className="flex min-h-14 items-center border-b border-ink/20 px-4 text-sm sm:px-6">{filename}</div><div className="flex flex-1 items-center p-3 sm:p-6 lg:p-8"><PhotoFrame source={source} alt={alt} /></div></section>; }
function PhotoFrame({ source, alt, maskSaved = false, subdued = false }: { source: string; alt: string; maskSaved?: boolean; subdued?: boolean }) {
  return (
    <div className="relative mx-auto aspect-[3/2] w-full max-w-6xl overflow-hidden rounded-[18px] bg-ink">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={source} alt={alt} className={`h-full w-full object-cover ${subdued ? "opacity-65" : ""}`} />
      {maskSaved && <div className="mask-zone pointer-events-none absolute inset-x-[17%] bottom-[8%] h-[42%]"><span>Zone modifiable</span></div>}
    </div>
  );
}
function RailField({ label, aside, children }: { label: string; aside?: string; children: React.ReactNode }) { return <div className="border-b border-ink/20 py-5"><div className="mb-3 flex items-center justify-between"><label className="text-sm font-medium">{label}</label>{aside && <span className="text-sm tabular-nums text-mineral">{aside}</span>}</div>{children}</div>; }
function Meta({ label, value }: { label: string; value: string }) { return <div className="grid grid-cols-[95px_1fr] gap-3 border-b border-ink/20 py-3"><dt className="text-mineral">{label}</dt><dd className="break-all text-right">{value}</dd></div>; }

function statusLabel(status: string) {
  const labels: Record<string, string> = { queued: "Génération en file locale", preprocessing: "Normalisation de l’image", analysing: "Compréhension de la scène", segmenting: "Délimitation conceptuelle", building_scene_graph: "Construction du relevé spatial", planning_edit: "Planification de l’édition", generating: "Composition du dérivé", checking_quality: "Vérification des fichiers et de la provenance" };
  return labels[status] || status;
}

function saveHistory({ result, prepared, style, intent, strength, maskApplied }: { result: Projection; prepared: PreparedUpload; style: string; intent: string; strength: number; maskApplied: boolean }) {
  const entry = {
    id: result.generationId,
    date: new Date().toISOString(),
    source: prepared.sourceUrl,
    result: result.outputUrl,
    provider: result.provider,
    model: result.model,
    workflow: result.workflow,
    seed: result.seed,
    disclaimer: result.disclaimer,
    provenance: result.provenance,
    settings: { style, intent, strength, seed: result.seed, maskApplied },
  };
  try {
    const previous = JSON.parse(localStorage.getItem("perspective-history") || "[]") as unknown[];
    localStorage.setItem("perspective-history", JSON.stringify([entry, ...previous].slice(0, 12)));
  } catch {
    // History is a convenience; a storage quota failure must not hide the result.
  }
}
