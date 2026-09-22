export type ProviderMode = "mock" | "local" | "cloud";

export type StudioSettings = {
  style: string;
  intent: string;
  strength: number;
  seed: number;
  mask?: string | null;
};

export type Analysis = {
  room_type?: string;
  structural_elements?: string[];
  modifiable_elements?: string[];
  provider?: string;
  simulated?: boolean;
  disclosure?: string;
};

export type PreparedUpload = {
  projectId: string;
  assetId: string;
  sourceUrl: string;
  analysis: Analysis;
  mode: ProviderMode;
};

export type GenerationSnapshot = {
  id: string;
  status: string;
  progress: number;
  workflow: string;
  provider: string;
  model: string;
  result: {
    variants: Array<{
      id: string;
      url: string;
      seed: number;
      source_sha256: string;
      output_sha256: string;
      provenance: Record<string, unknown>;
    }>;
    provider: string;
    model: string;
    simulated: boolean;
    provenance: Record<string, unknown>;
    disclaimer: string;
  } | null;
  error: string | null;
};

export type Projection = {
  generationId: string;
  variantId: string;
  outputUrl: string;
  provider: ProviderMode | "browser";
  model: string;
  workflow: string;
  seed: number;
  simulated: boolean;
  persisted: boolean;
  disclaimer: string;
  provenance: Record<string, unknown>;
};

export class StudioPipelineError extends Error {
  constructor(message: string, public readonly status?: number) {
    super(message);
    this.name = "StudioPipelineError";
  }
}

export const DEFAULT_API_URL = "http://127.0.0.1:8000";

/** Seule façon de dériver une base de requêtes : le studio et la sandbox
 *  doivent normaliser `NEXT_PUBLIC_API_URL` exactement de la même manière. */
export function resolveApiBase(configured?: string) {
  const origin = (configured || DEFAULT_API_URL).replace(/\/api\/v1\/?$/, "").replace(/\/$/, "");
  return { origin, base: `${origin}/api/v1` };
}

export const { origin: apiOrigin, base: apiBase } = resolveApiBase(process.env.NEXT_PUBLIC_API_URL);

function absoluteFileUrl(path: string) {
  return /^https?:\/\//.test(path) ? path : `${apiOrigin}${path.startsWith("/") ? path : `/${path}`}`;
}

async function apiRequest<T>(path: string, init: RequestInit = {}, timeoutMs = 8_000): Promise<T> {
  if (init.signal?.aborted) throw new DOMException("Opération annulée", "AbortError");
  const controller = new AbortController();
  const sourceSignal = init.signal;
  const abortFromSource = () => controller.abort(sourceSignal?.reason);
  if (sourceSignal?.aborted) abortFromSource();
  else sourceSignal?.addEventListener("abort", abortFromSource, { once: true });
  const timeout = window.setTimeout(() => controller.abort(new DOMException("Délai dépassé", "TimeoutError")), timeoutMs);
  try {
    const response = await fetch(`${apiBase}${path}`, { ...init, signal: controller.signal });
    if (!response.ok) {
      const payload = await response.json().catch(() => null) as { detail?: string } | null;
      throw new StudioPipelineError(payload?.detail || `L’API a répondu ${response.status}.`, response.status);
    }
    return response.status === 204 ? undefined as T : await response.json() as T;
  } catch (error) {
    if (error instanceof StudioPipelineError) throw error;
    if (controller.signal.aborted && sourceSignal?.aborted) throw new DOMException("Opération annulée", "AbortError");
    throw new StudioPipelineError("L’API locale ne répond pas. Vos réglages et votre image sont conservés.");
  } finally {
    window.clearTimeout(timeout);
    sourceSignal?.removeEventListener("abort", abortFromSource);
  }
}

export type ApiHealth = { online: boolean; mode: ProviderMode | null };

export async function checkApiHealth(signal?: AbortSignal): Promise<ApiHealth> {
  try {
    const health = await apiRequest<{ status: string; mode: ProviderMode }>("/health", { signal }, 2_500);
    return { online: health.status === "ok", mode: health.mode };
  } catch {
    return { online: false, mode: null };
  }
}

export async function validateImageFile(file: File): Promise<{ width: number; height: number }> {
  if (!new Set(["image/jpeg", "image/png", "image/webp"]).has(file.type)) {
    throw new StudioPipelineError("Choisissez une image JPEG, PNG ou WebP.", 415);
  }
  if (file.size > 25 * 1024 * 1024) {
    throw new StudioPipelineError("La taille maximale est de 25 Mo.", 413);
  }
  const localUrl = URL.createObjectURL(file);
  try {
    const image = await loadImage(localUrl);
    if (image.naturalWidth < 320 || image.naturalHeight < 320) {
      throw new StudioPipelineError("La photo doit mesurer au moins 320 × 320 px.", 422);
    }
    return { width: image.naturalWidth, height: image.naturalHeight };
  } finally {
    URL.revokeObjectURL(localUrl);
  }
}

export async function prepareUpload(file: File, signal: AbortSignal): Promise<PreparedUpload> {
  let projectId: string | null = null;
  let assetId: string | null = null;
  try {
    const health = await apiRequest<{ mode: ProviderMode }>("/health", { signal }, 2_500);
    const project = await apiRequest<{ id: string }>("/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: file.name.replace(/\.[^.]+$/, "") || "Nouveau relevé" }),
      signal,
    });
    projectId = project.id;
    const form = new FormData();
    form.append("project_id", project.id);
    form.append("file", file);
    const asset = await apiRequest<{ id: string; url: string }>("/assets", { method: "POST", body: form, signal }, 20_000);
    assetId = asset.id;
    const analysisDocument = await apiRequest<{ data: Analysis }>("/analyses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ asset_id: asset.id, provider: health.mode }),
      signal,
    }, 20_000);
    return {
      projectId: project.id,
      assetId: asset.id,
      sourceUrl: absoluteFileUrl(asset.url),
      analysis: analysisDocument.data,
      mode: health.mode,
    };
  } catch (error) {
    if (assetId) await apiRequest(`/assets/${assetId}`, { method: "DELETE" }).catch(() => undefined);
    if (projectId) await apiRequest(`/projects/${projectId}`, { method: "DELETE" }).catch(() => undefined);
    throw error;
  }
}

export async function createGeneration(
  prepared: PreparedUpload,
  settings: StudioSettings,
  signal?: AbortSignal,
): Promise<string> {
  const response = await apiRequest<{ generation_id: string }>("/generations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      project_id: prepared.projectId,
      source_asset_id: prepared.assetId,
      style: settings.style,
      intent: settings.intent,
      transformation_strength: settings.strength / 100,
      variants: 1,
      seed: settings.seed,
      parameters: {
        manual_mask: settings.mask || null,
        preserve_original: true,
      },
    }),
    signal,
  });
  return response.generation_id;
}

export async function waitForGeneration(
  generationId: string,
  signal: AbortSignal,
  onProgress: (snapshot: GenerationSnapshot) => void,
  deadlineMs = 120_000,
): Promise<Projection> {
  const deadline = Date.now() + deadlineMs;
  while (!signal.aborted) {
    if (Date.now() >= deadline) throw new StudioPipelineError("La génération a dépassé le délai maximal.");
    const snapshot = await apiRequest<GenerationSnapshot>(`/generations/${generationId}`, { signal });
    onProgress(snapshot);
    if (snapshot.status === "failed") {
      throw new StudioPipelineError(snapshot.error || "La génération a échoué.");
    }
    if (snapshot.status === "cancelled") throw new DOMException("Opération annulée", "AbortError");
    if (snapshot.status === "completed") {
      const variant = snapshot.result?.variants[0];
      if (!variant || !snapshot.result || variant.source_sha256 === variant.output_sha256) {
        throw new StudioPipelineError("Le provider n’a pas produit de dérivé distinct.");
      }
      return {
        generationId,
        variantId: variant.id,
        outputUrl: absoluteFileUrl(variant.url),
        provider: snapshot.result.provider as ProviderMode,
        model: snapshot.result.model,
        workflow: snapshot.workflow,
        seed: variant.seed,
        simulated: snapshot.result.simulated,
        persisted: true,
        disclaimer: snapshot.result.disclaimer,
        provenance: variant.provenance,
      };
    }
    await abortableDelay(350, signal);
  }
  throw new DOMException("Opération annulée", "AbortError");
}

export async function cancelGeneration(generationId: string) {
  await apiRequest(`/generations/${generationId}/cancel`, { method: "POST" }).catch(() => undefined);
}

export async function createBrowserProjection(
  source: string,
  settings: StudioSettings,
  signal: AbortSignal,
  onProgress: (progress: number) => void,
): Promise<Projection> {
  if (signal.aborted) throw new DOMException("Opération annulée", "AbortError");
  onProgress(18);
  const image = await loadImage(source);
  if (signal.aborted) throw new DOMException("Opération annulée", "AbortError");
  onProgress(42);
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d");
  if (!context) throw new StudioPipelineError("Le navigateur ne peut pas créer l’aperçu local.");
  context.drawImage(image, 0, 0);

  const edited = document.createElement("canvas");
  edited.width = canvas.width;
  edited.height = canvas.height;
  const editContext = edited.getContext("2d");
  if (!editContext) throw new StudioPipelineError("Le navigateur ne peut pas créer l’aperçu local.");
  editContext.drawImage(image, 0, 0);

  const strength = Math.max(0, Math.min(1, settings.strength / 100));
  const random = mulberry32(hashString(`${settings.seed}:${settings.style}:${settings.intent}`));
  const { width, height } = canvas;
  const horizon = height * (0.52 + random() * 0.05);
  const inset = Math.max(12, Math.round(Math.min(width, height) * 0.035));
  editContext.save();
  editContext.fillStyle = `rgba(112, 183, 206, ${0.05 + strength * 0.08})`;
  editContext.fillRect(0, 0, width, height);
  editContext.fillStyle = `rgba(112, 183, 206, ${0.2 + strength * 0.28})`;
  editContext.strokeStyle = "rgba(11, 44, 56, .9)";
  editContext.lineWidth = Math.max(2, Math.round(Math.min(width, height) * 0.004));
  editContext.beginPath();
  editContext.moveTo(inset, height - inset);
  editContext.lineTo(width - inset, height - inset);
  editContext.lineTo(width * 0.84, horizon);
  editContext.lineTo(width * 0.18, horizon);
  editContext.closePath();
  editContext.fill();
  editContext.stroke();
  for (let index = 0; index < 4; index += 1) {
    const blockWidth = width * (0.12 + random() * 0.09);
    const blockHeight = height * (0.06 + random() * 0.06);
    const x = inset * 2 + random() * Math.max(1, width - blockWidth - inset * 4);
    const y = horizon + random() * Math.max(1, height - horizon - blockHeight - inset * 2);
    editContext.fillStyle = `rgba(11, 44, 56, ${0.18 + strength * 0.18})`;
    editContext.fillRect(x, y, blockWidth, blockHeight);
    editContext.strokeRect(x, y, blockWidth, blockHeight);
  }
  const labelHeight = Math.max(34, Math.round(height * 0.075));
  editContext.fillStyle = "rgba(11, 44, 56, .94)";
  editContext.fillRect(0, height - labelHeight, width, labelHeight);
  editContext.fillStyle = "white";
  editContext.font = `600 ${Math.max(12, Math.round(labelHeight * 0.3))}px Figtree, Arial, sans-serif`;
  editContext.textBaseline = "middle";
  editContext.fillText(`APERÇU SIMULÉ LOCAL / SEED ${settings.seed}`, Math.max(12, width / 45), height - labelHeight / 2);
  editContext.restore();
  if (settings.mask) {
    const mask = await loadImage(settings.mask);
    if (signal.aborted) throw new DOMException("Opération annulée", "AbortError");
    editContext.globalCompositeOperation = "destination-in";
    editContext.drawImage(mask, 0, 0, width, height);
    editContext.globalCompositeOperation = "source-over";
  }
  context.drawImage(edited, 0, 0);
  onProgress(78);
  await abortableDelay(650, signal);
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new StudioPipelineError("L’aperçu local n’a pas pu être encodé.")), "image/png"));
  if (signal.aborted) throw new DOMException("Opération annulée", "AbortError");
  onProgress(100);
  return {
    generationId: `browser-${settings.seed}-${Date.now()}`,
    variantId: `browser-${settings.seed}`,
    outputUrl: URL.createObjectURL(blob),
    provider: "browser",
    model: "canvas-survey-composite-v1",
    workflow: "browser-composite",
    seed: settings.seed,
    simulated: true,
    persisted: false,
    disclaimer: "Aperçu simulé local — non persisté et sans génération IA.",
    provenance: {
      provider: "browser",
      model: "canvas-survey-composite-v1",
      style: settings.style,
      intent: settings.intent,
      transformation_strength: strength,
      seed: settings.seed,
    },
  };
}

function loadImage(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = source.startsWith("blob:") ? "" : "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new StudioPipelineError("Le fichier image ne peut pas être lu."));
    image.src = source;
  });
}

function abortableDelay(duration: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(new DOMException("Opération annulée", "AbortError"));
    const timeout = window.setTimeout(resolve, duration);
    signal.addEventListener("abort", () => {
      window.clearTimeout(timeout);
      reject(new DOMException("Opération annulée", "AbortError"));
    }, { once: true });
  });
}

function hashString(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed: number) {
  return () => {
    let value = seed += 0x6d2b79f5;
    value = Math.imul(value ^ value >>> 15, value | 1);
    value ^= value + Math.imul(value ^ value >>> 7, value | 61);
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
}
