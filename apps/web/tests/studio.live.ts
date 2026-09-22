import { expect, test } from "@playwright/test";
import { liveApiUrl } from "../playwright.config";

/**
 * Parcours contre l'API locale réellement démarrée. C'est la seule surface où
 * le symptôme d'origine — « L'API locale est indisponible » à l'import d'une
 * photo — peut être prouvé absent plutôt que simulé.
 *
 * La suite se saute d'elle-même si l'API n'écoute pas : elle constate, elle
 * n'invente pas un succès.
 */
test.beforeEach(async ({ request }) => {
  let reachable = false;
  try {
    const response = await request.get(`${liveApiUrl}/api/v1/health`, { timeout: 4_000 });
    reachable = response.ok() && (await response.json()).status === "ok";
  } catch {
    reachable = false;
  }
  test.skip(!reachable, `API locale injoignable sur ${liveApiUrl} — lancez \`pnpm dev\`.`);
});

test("importing a photo against the running API never reports the engine as unavailable", async ({ page }) => {
  const corsFailures: string[] = [];
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    consoleErrors.push(message.text());
    if (/CORS|Access-Control-Allow-Origin/i.test(message.text())) corsFailures.push(message.text());
  });

  await page.goto("/studio");

  const engine = page.getByTestId("engine-state");
  await expect(engine).toHaveAttribute("data-engine", "online", { timeout: 10_000 });

  await page.getByRole("button", { name: "Utiliser la photographie de démonstration" }).click();

  await expect(page.getByRole("heading", { name: "Définir la transformation." })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("heading", { name: "L’API locale est indisponible" })).toHaveCount(0);
  expect(corsFailures, `Erreurs CORS observées : ${corsFailures.join(" | ")}`).toEqual([]);
});

test("a projection is produced, persisted by the API and carries its mandatory notice", async ({ page }) => {
  await page.goto("/studio");
  await expect(page.getByTestId("engine-state")).toHaveAttribute("data-engine", "online", { timeout: 10_000 });
  await page.getByRole("button", { name: "Utiliser la photographie de démonstration" }).click();
  await expect(page.getByRole("heading", { name: "Définir la transformation." })).toBeVisible({ timeout: 20_000 });

  const progress = page.getByTestId("studio-progress");
  await expect(progress).toHaveAttribute("aria-valuenow", "45");

  await page.getByRole("button", { name: "Lancer la génération" }).click();
  await expect(page.getByRole("heading", { name: "Comparer avant d’utiliser." })).toBeVisible({ timeout: 60_000 });

  // La barre atteint la fin de course : le relevé est bien à l'étape 3.
  await expect(progress).toHaveAttribute("aria-valuenow", "100");
  await expect(progress).toHaveAttribute("aria-label", /Étape 3 sur 3/);

  // Le résultat vient de l'API, pas de l'aperçu navigateur : la fiche de
  // provenance annonce une persistance serveur.
  await expect(page.locator("dd", { hasText: /^API locale$/ })).toBeVisible();
  await expect(page.locator("dd", { hasText: /^mock$/ }).first()).toBeVisible();
  await expect(page.getByText(/Aperçu simulé/).first()).toBeVisible();

  // Le dérivé est servi par l'API et diffère de l'original.
  const sources = await page
    .locator("figure img")
    .evaluateAll((images) => images.map((image) => image.getAttribute("src") || ""));
  expect(new Set(sources).size).toBe(2);
  expect(sources.some((source) => source.includes("/files/outputs/"))).toBe(true);
});

test("the API writes its derivatives inside the repository data directory", async ({ request }) => {
  const project = await request.post(`${liveApiUrl}/api/v1/projects`, { data: { name: "e2e-live" } });
  expect(project.ok()).toBe(true);
  const { id } = await project.json();

  const assets = await request.post(`${liveApiUrl}/api/v1/assets`, {
    multipart: {
      project_id: id,
      file: { name: "salon.png", mimeType: "image/png", buffer: await pngBuffer(request) },
    },
  });
  expect(assets.ok()).toBe(true);
  const asset = await assets.json();

  // Le chemin absolu retourné par l'API doit rester sous data/ à la racine,
  // jamais sous apps/api/data/ — c'est la régression de résolution du CWD.
  expect(asset.path).toMatch(/\/data\/originals\//);
  expect(asset.path).not.toMatch(/apps\/api\/data\//);
  expect(asset.url).toBe(`/files/originals/${asset.path.split("/").pop()}`);

  await request.delete(`${liveApiUrl}/api/v1/projects/${id}`);
});

async function pngBuffer(request: { get: (url: string) => Promise<{ body: () => Promise<Buffer> }> }) {
  const response = await request.get("http://127.0.0.1:3101/demo/salon-original.png");
  return response.body();
}
