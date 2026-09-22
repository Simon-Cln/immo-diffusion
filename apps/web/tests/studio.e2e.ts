import { expect, test } from "@playwright/test";
import { resolve } from "node:path";
import { e2eApiUrl } from "../playwright.config";

test("offline demo offers an honest local fallback and reaches a distinct comparison", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Utiliser la photographie de démonstration" }).click();
  await expect(page.getByRole("heading", { name: "L’API locale est indisponible" })).toBeVisible({ timeout: 6_000 });
  await page.getByRole("button", { name: "Continuer avec un aperçu simulé local" }).click();
  await expect(page.getByRole("heading", { name: "Définir la transformation." })).toBeVisible();
  await expect(page.getByText("Canvas local · non persisté · aucune IA exécutée")).toBeVisible();
  await page.getByRole("button", { name: "Créer l’aperçu simulé local" }).click();
  await expect(page.getByRole("heading", { name: "Le navigateur compose un dérivé." })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Comparer avant d’utiliser." })).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole("button", { name: "Télécharger avec mention" })).toBeVisible();
  await expect(page.getByText("Aperçu simulé local — non persisté et sans génération IA.").first()).toBeVisible();
  const sources = await page.locator("figure img").evaluateAll((images) => images.map((image) => image.getAttribute("src")));
  expect(new Set(sources).size).toBe(2);
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Télécharger avec mention" }).click();
  expect((await downloadPromise).suggestedFilename()).toBe("projection-perspective.jpg");
  expect(await page.evaluate(() => localStorage.getItem("perspective-history"))).toBeNull();
});

test("connected studio propagates settings and records provider provenance without scores", async ({ page }) => {
  const cors = {
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "*",
    "access-control-allow-headers": "*",
  };
  await page.route(`${e2eApiUrl}/**`, async (route) => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (pathname === "/api/v1/health") return route.fulfill({ json: { status: "ok", mode: "mock" }, headers: cors });
    if (pathname === "/api/v1/projects") return route.fulfill({ status: 201, json: { id: "project-e2e" }, headers: cors });
    if (pathname === "/api/v1/assets") return route.fulfill({ status: 201, json: { id: "asset-e2e", url: "/files/originals/source.png" }, headers: cors });
    if (pathname === "/api/v1/analyses") return route.fulfill({ status: 201, json: { data: { room_type: "living_room", provider: "mock", simulated: true, structural_elements: ["walls", "window", "floor"] } }, headers: cors });
    if (pathname === "/api/v1/generations" && request.method() === "POST") {
      const payload = request.postDataJSON();
      expect(payload).toMatchObject({ project_id: "project-e2e", source_asset_id: "asset-e2e", style: "Chaleureux", intent: "Meubler une pièce vide", transformation_strength: 0.35, seed: 1847 });
      return route.fulfill({ status: 202, json: { generation_id: "generation-e2e" }, headers: cors });
    }
    if (pathname === "/api/v1/generations/generation-e2e") return route.fulfill({ json: {
      id: "generation-e2e", status: "completed", progress: 100, workflow: "empty-room", provider: "mock", model: "mock-survey-v2", error: null,
      result: {
        provider: "mock", model: "mock-survey-v2", simulated: true, disclaimer: "Aperçu simulé mock — test.", provenance: { seed: 1847 },
        variants: [{ id: "variant-e2e", url: "/files/outputs/result.png", seed: 1847, source_sha256: "source", output_sha256: "different", provenance: { provider: "mock", model: "mock-survey-v2", seed: 1847 } }],
      },
    }, headers: cors });
    if (pathname === "/files/outputs/result.png") return route.fulfill({ status: 200, path: resolve("public/demo/salon-projection.png"), headers: cors });
    return route.fulfill({ status: 404, json: { detail: "Not found" }, headers: cors });
  });

  await page.goto("/studio");
  await page.getByRole("button", { name: "Utiliser la photographie de démonstration" }).click();
  await expect(page.getByRole("heading", { name: "Définir la transformation." })).toBeVisible({ timeout: 6_000 });
  await page.getByRole("button", { name: "Lancer la génération" }).click();
  await expect(page.getByRole("heading", { name: "Comparer avant d’utiliser." })).toBeVisible({ timeout: 6_000 });
  await expect(page.getByText("generation-e2e")).toBeVisible();
  await expect(page.getByText("mock-survey-v2")).toBeVisible();
  const history = await page.evaluate(() => JSON.parse(localStorage.getItem("perspective-history") || "[]"));
  expect(history[0]).toMatchObject({ id: "generation-e2e", provider: "mock", model: "mock-survey-v2", seed: 1847 });
  expect(history[0]).not.toHaveProperty("score");
});

test("invalid upload keeps the upload phase and announces the expected correction", async ({ page }) => {
  await page.goto("/studio");
  await page.locator('input[type="file"]').setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("not an image") });
  await expect(page.locator('p[role="alert"]')).toHaveText("Choisissez une image JPEG, PNG ou WebP.");
  await expect(page.getByRole("heading", { name: "Partir de la pièce réelle." })).toBeVisible();

  const onePixelPng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nL8AAAAASUVORK5CYII=", "base64");
  await page.locator('input[type="file"]').setInputFiles({ name: "small.png", mimeType: "image/png", buffer: onePixelPng });
  await expect(page.locator('p[role="alert"]')).toHaveText("La photo doit mesurer au moins 320 × 320 px.");
  await expect(page.getByRole("heading", { name: "Partir de la pièce réelle." })).toBeVisible();
});

test("cancelling local processing prevents every late result", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Utiliser la photographie de démonstration" }).click();
  await expect(page.getByRole("button", { name: "Continuer avec un aperçu simulé local" })).toBeVisible({ timeout: 6_000 });
  await page.getByRole("button", { name: "Continuer avec un aperçu simulé local" }).click();
  await page.getByRole("button", { name: "Créer l’aperçu simulé local" }).click();
  await page.getByRole("button", { name: "Annuler le traitement" }).click();
  await expect(page.getByRole("heading", { name: "Définir la transformation." })).toBeVisible();
  await page.waitForTimeout(1_200);
  await expect(page.getByRole("heading", { name: "Comparer avant d’utiliser." })).toHaveCount(0);
  await expect(page.getByRole("spinbutton", { name: "Seed reproductible" })).toHaveValue("1847");
});

test("mask dialog restores focus and comparison stays keyboard and touch friendly", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/studio");
  await page.getByRole("button", { name: "Utiliser la photographie de démonstration" }).click();
  await expect(page.getByRole("button", { name: "Continuer avec un aperçu simulé local" })).toBeVisible({ timeout: 6_000 });
  await page.getByRole("button", { name: "Continuer avec un aperçu simulé local" }).click();

  const maskButton = page.getByRole("button", { name: "Peindre" }).first();
  await maskButton.click();
  await expect(page.getByRole("dialog", { name: "Zones modifiables" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Zones modifiables" })).toBeHidden();
  await expect(maskButton).toBeFocused();

  await maskButton.click();
  await page.getByRole("button", { name: "Sélectionner la zone basse" }).click();
  await page.getByRole("button", { name: "Appliquer le masque" }).click();
  await expect(page.getByText("Masque manuel sérialisé et prêt à être transmis.")).toBeVisible();

  await page.getByRole("button", { name: "Créer l’aperçu simulé local" }).click();
  await expect(page.getByRole("heading", { name: "Comparer avant d’utiliser." })).toBeVisible({ timeout: 10_000 });
  const pixels = await page.locator("figure img").evaluateAll(async (images) => {
    const read = (image: HTMLImageElement, x: number, y: number) => {
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext("2d")!;
      context.drawImage(image, 0, 0);
      return Array.from(context.getImageData(Math.floor(x * canvas.width), Math.floor(y * canvas.height), 1, 1).data);
    };
    const [before, after] = images as HTMLImageElement[];
    return {
      outside: [read(before, 0.05, 0.05), read(after, 0.05, 0.05)],
      inside: [read(before, 0.5, 0.75), read(after, 0.5, 0.75)],
    };
  });
  expect(pixels.outside[1]).toEqual(pixels.outside[0]);
  expect(pixels.inside[1]).not.toEqual(pixels.inside[0]);
  const slider = page.getByRole("slider", { name: "Position du comparateur avant après" });
  await expect(slider).toHaveCSS("touch-action", "pan-y");
  await expect(page.getByText("Original", { exact: true })).toBeVisible();
  await expect(page.getByText("Dérivé", { exact: true })).toBeVisible();
  await slider.focus();
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowRight");
  await expect(slider).toHaveValue("1");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
});

test("studio configuration has no overflow and keeps primary controls touch sized", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto("/studio");
  await page.getByRole("button", { name: "Utiliser la photographie de démonstration" }).click();
  await expect(page.getByRole("button", { name: "Continuer avec un aperçu simulé local" })).toBeVisible({ timeout: 6_000 });
  await page.getByRole("button", { name: "Continuer avec un aperçu simulé local" }).click();

  for (const width of [375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForFunction((expected) => document.documentElement.clientWidth === expected, width);
    const dimensions = await page.evaluate(() => ({ client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }));
    expect(dimensions.scroll, `${width}px viewport`).toBe(dimensions.client);
  }
  const undersized = await page.locator("main button:visible, main select:visible, main input[type=number]:visible, main input[type=range]:visible").evaluateAll((elements) => elements.filter((element) => element.getBoundingClientRect().height < 44).map((element) => ({ tag: element.tagName, text: element.textContent, height: element.getBoundingClientRect().height })));
  expect(undersized).toEqual([]);
});

test("history ignores malformed local storage without crashing", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("perspective-history", "{not-json"));
  await page.goto("/history");
  await expect(page.getByRole("heading", { name: "Historique des projections" })).toBeVisible();
  await expect(page.getByText("Persisté par l’API")).toHaveCount(0);
});

test("landing remains usable on a phone with semantic page regions", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Voir ce qui change/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Choisir une photographie/ }).first()).toBeVisible();
  await expect(page.locator("html")).toHaveJSProperty("scrollWidth", 375);
  await expect(page.locator("main header")).toHaveCount(0);
  await expect(page.locator("main footer")).toHaveCount(0);
  await expect(page.locator("main")).toHaveCSS("overflow-x", "visible");
  await expect(page.getByText("Relevé 04 / Suite")).toHaveCSS("color", "rgb(82, 108, 116)");
  await expect(page.locator(".brand-pixels")).toHaveCount(0);
  await expect(page.locator(".transparency-mask")).toHaveCount(1);

  const landingSources = await page.locator("main img").evaluateAll((images) => images.map((image) => image.getAttribute("src")));
  const uniqueSources = new Set(landingSources);
  expect(uniqueSources.size).toBe(6);
  expect([...uniqueSources].filter((source) => source?.includes("hero-apartment"))).toHaveLength(2);
  expect([...uniqueSources].filter((source) => source?.includes("method-"))).toHaveLength(3);
  expect([...uniqueSources].filter((source) => source?.includes("transparency-survey"))).toHaveLength(1);
});

test("landing navigation transfers focus and resets across the desktop breakpoint", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await page.getByRole("button", { name: "Ouvrir le menu" }).click();
  const navigation = page.getByRole("navigation", { name: "Navigation mobile" });
  const processLink = navigation.getByRole("link", { name: "Comprendre" });
  await expect(processLink).toBeVisible();
  await expect(navigation.getByRole("link", { name: "Comparer" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(navigation).toBeHidden();
  const menuButton = page.getByRole("button", { name: "Ouvrir le menu" });
  await expect(menuButton).toBeFocused();
  await expect(menuButton).toHaveCSS("outline-color", "rgb(11, 44, 56)");
  expect(await menuButton.evaluate((element) => getComputedStyle(element).boxShadow)).toContain("rgb(255, 255, 255)");
  await menuButton.click();
  await navigation.getByRole("link", { name: "Comprendre" }).click();
  await expect(page.locator("#methode")).toBeInViewport();
  await expect(page.locator("#methode")).toBeFocused();
  await expect(page).toHaveURL(/#methode$/);

  await page.getByRole("button", { name: "Ouvrir le menu" }).click();
  await expect(page.getByRole("navigation", { name: "Navigation mobile" })).toBeVisible();
  await page.setViewportSize({ width: 768, height: 900 });
  await expect(page.getByRole("navigation", { name: "Navigation mobile" })).toBeHidden();
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(page.getByRole("button", { name: "Ouvrir le menu" })).toHaveAttribute("aria-expanded", "false");
});

test("landing comparator updates reveal styles with mouse, touch, and keyboard", async ({ page }, testInfo) => {
  const mobile = testInfo.project.name === "mobile";
  await page.setViewportSize(mobile ? { width: 375, height: 812 } : { width: 1440, height: 1000 });
  await page.goto("/");

  const range = page.getByRole("slider", { name: /Position du comparateur/ });
  const reveal = page.getByTestId("hero-reveal");
  const divider = page.getByTestId("hero-divider");
  await expect(page.locator('.hero-frame [class~="bg-ink/40"]')).toHaveCSS("background-color", "rgba(11, 44, 56, 0.4)");
  await expect(page.getByText("Existant", { exact: true })).toBeVisible();
  await expect(page.getByText("Scénario", { exact: true })).toBeVisible();
  await expect(range).toHaveCSS("touch-action", "pan-y");
  // L'amorce se joue une fois puis s'arrête sur la valeur d'équilibre.
  await expect(range).toHaveValue("52");

  const box = await range.boundingBox();
  expect(box).not.toBeNull();
  if (mobile) {
    await page.touchscreen.tap(box!.x + box!.width * 0.7, box!.y + box!.height * 0.3);
  } else {
    await page.mouse.click(box!.x + box!.width * 0.7, box!.y + box!.height * 0.3);
  }
  await expect(range).not.toHaveValue("52");
  await expect(range).toHaveAttribute("aria-valuetext", /% de photographie existante visible/);
  const pointerValue = Number(await range.inputValue());
  await expect(reveal).toHaveAttribute("style", new RegExp(`inset\\(0(?:px)? ${100 - pointerValue}% 0(?:px)? 0(?:px)?\\)`));
  await expect(divider).toHaveAttribute("style", new RegExp(`left: ${pointerValue}%`));

  if (mobile) {
    const session = await page.context().newCDPSession(page);
    const x = box!.x + box!.width * 0.5;
    const startY = Math.min(box!.y + box!.height * 0.55, 650);
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: startY }] });
    for (const y of [startY - 80, startY - 160, startY - 240]) {
      await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y }] });
    }
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  }

  await range.focus();
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowRight");
  await expect(range).toHaveValue("1");
  await expect(reveal).toHaveAttribute("style", /inset\(0(?:px)? 99% 0(?:px)? 0(?:px)?\)/);
  await expect(divider).toHaveAttribute("style", /left: 1%/);

  await expect(page.getByTestId("hero-cta")).toHaveAttribute("href", "/studio");
  // L'en-tête pilule porte l'action principale, le héros la reprend en pied.
  await expect(page.locator("a[href='/studio']")).toHaveCount(2);
  await expect(page.locator("header a[href='/studio']")).toHaveCount(1);
});

test("landing method accordion hides collapsed content from assistive technology", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/#methode");

  const secondStep = page.getByRole("button", { name: /Délimiter ce qui peut évoluer/ });
  const firstPanel = page.locator("#process-panel-0");
  const secondPanel = page.locator("#process-panel-1");
  const box = await secondStep.boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(44);
  await secondStep.click();
  await expect(secondStep).toHaveAttribute("aria-expanded", "true");
  await expect(firstPanel).toHaveAttribute("aria-hidden", "true");
  await expect(firstPanel).toHaveAttribute("inert", "");
  await expect(secondPanel).toHaveAttribute("aria-hidden", "false");
  await expect(secondPanel).not.toHaveAttribute("inert", "");
  await expect(page.getByAltText(/Mur libre d’un appartement/).last()).toBeVisible();

  const sources = await page.locator("#methode img").evaluateAll((images) => images.map((image) => image.getAttribute("src")));
  expect(new Set(sources).size).toBe(3);
  expect(sources.some((source) => source?.includes("hero-apartment"))).toBe(false);
});

test("landing method switches the visible desktop survey media", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/#methode", { waitUntil: "domcontentloaded" });

  const visibleImage = () => page.locator("#methode img:visible");
  await expect(visibleImage()).toHaveCount(1);
  await expect(visibleImage()).toHaveAttribute("src", /method-survey/);
  await page.getByRole("button", { name: /Délimiter ce qui peut évoluer/ }).click();
  await expect(visibleImage()).toHaveAttribute("src", /method-mask/);
  await page.getByRole("button", { name: /Contrôler le scénario obtenu/ }).click();
  await expect(visibleImage()).toHaveAttribute("src", /method-result/);
});

test("landing has no horizontal overflow at reviewed desktop breakpoints", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 900 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  for (const width of [768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForFunction((expectedWidth) => document.documentElement.clientWidth === expectedWidth, width);
    const dimensions = await page.evaluate(() => ({
      client: document.documentElement.clientWidth,
      scroll: document.documentElement.scrollWidth,
    }));
    expect(dimensions.scroll, `${width}px viewport`).toBe(dimensions.client);
  }
});

test("landing reduced motion removes effective transitions and hover transforms", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto("/", { waitUntil: "domcontentloaded" });

  await expect(page.locator("html")).toHaveCSS("scroll-behavior", "auto");
  await page.getByRole("slider", { name: /Position du comparateur/ }).fill("76");
  await expect(page.getByRole("slider", { name: /Position du comparateur/ })).toHaveValue("76");

  const panelDurations = await page.locator("#process-panel-0").evaluate((element) => (
    getComputedStyle(element).transitionDuration.split(",").map((value) => Number.parseFloat(value))
  ));
  expect(panelDurations.every((duration) => duration <= 0.001)).toBe(true);

  const compareLink = page.getByRole("navigation", { name: "Navigation principale" }).getByRole("link", { name: "Comparer" });
  await compareLink.hover();
  const underlineTransform = await compareLink.evaluate((element) => getComputedStyle(element, "::after").transform);
  expect(underlineTransform).toBe("none");
});

test("header contracts into a pill on the first scroll and returns", async ({ page }) => {
  await page.goto("/");
  const header = page.locator(".pill-header");

  // Au repos il affleure la photographie et n'a pas de fond propre.
  await expect(header).toHaveAttribute("data-state", "flush");
  await expect(header).toHaveAttribute("data-tone", "photo");
  const flushWidth = (await header.boundingBox())!.width;

  await page.evaluate(() => window.scrollTo(0, 400));
  await expect(header).toHaveAttribute("data-state", "docked");
  await expect(header).toHaveAttribute("data-tone", "ink");
  await page.waitForTimeout(600);
  const dockedWidth = (await header.boundingBox())!.width;
  expect(dockedWidth).toBeLessThan(flushWidth);
  await expect(header).toHaveCSS("border-radius", /999px|9999px/);

  // Le mouvement est réversible : revenir en haut rend l'en-tête affleurant.
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(header).toHaveAttribute("data-state", "flush");
});

test("studio progress bar reports the survey step it is on", async ({ page }) => {
  await page.goto("/studio");
  const progress = page.getByTestId("studio-progress");
  await expect(progress).toHaveAttribute("aria-valuenow", "0");
  await expect(progress).toHaveAttribute("aria-label", /Étape 1 sur 3/);

  await page.getByRole("button", { name: "Utiliser la photographie de démonstration" }).click();
  await page.getByRole("button", { name: "Continuer avec un aperçu simulé local" }).click();
  await expect(page.getByRole("heading", { name: "Définir la transformation." })).toBeVisible();
  await expect(progress).toHaveAttribute("aria-valuenow", "45");
  await expect(progress).toHaveAttribute("aria-label", /Étape 2 sur 3/);

  await page.getByRole("button", { name: "Créer l’aperçu simulé local" }).click();
  await expect(page.getByRole("heading", { name: "Comparer avant d’utiliser." })).toBeVisible({ timeout: 10_000 });
  await expect(progress).toHaveAttribute("aria-valuenow", "100");
  await expect(progress).toHaveAttribute("aria-label", /Étape 3 sur 3/);
});

test("studio announces an unreachable engine before any import", async ({ page }) => {
  await page.goto("/studio");
  const state = page.getByTestId("engine-state");
  await expect(state).toHaveAttribute("data-engine", "offline", { timeout: 8_000 });
  await expect(state).toContainText("Moteur local hors ligne");
  // Visible aussi sur téléphone : c'est l'information qui évite un parcours perdu.
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(state).toBeVisible();
});

test("comparator intro plays once and never loops", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const range = page.getByRole("slider", { name: /Position du comparateur/ });
  // Sous mouvement réduit, aucune amorce : la valeur d'équilibre d'emblée.
  await expect(range).toHaveValue("52");

  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.reload();
  // L'amorce dure moins d'une seconde ; on la laisse se terminer avant de juger.
  await page.waitForTimeout(1500);
  const settled = await range.inputValue();
  expect(settled).toBe("52");
  // Une fois posée, la ligne ne bouge plus d'elle-même.
  await page.waitForTimeout(1500);
  expect(await range.inputValue()).toBe(settled);
});

test("header motion is neutralised when reduced motion is requested", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const durations = await page.locator(".pill-header").evaluate((element) =>
    getComputedStyle(element).transitionDuration.split(",").map((value) => Number.parseFloat(value)),
  );
  expect(durations.every((duration) => duration <= 0.001)).toBe(true);
});
