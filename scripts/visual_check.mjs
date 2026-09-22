import { existsSync } from "node:fs";
import { chromium } from "../apps/web/node_modules/@playwright/test/index.mjs";

const macChrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const errors = [];
const layouts = [];

async function launchBrowser() {
  const executables = [process.env.CHROME_PATH, existsSync(macChrome) ? macChrome : undefined].filter(Boolean);

  for (const executablePath of executables) {
    try {
      return await chromium.launch({ executablePath, headless: true });
    } catch {
      // Fall through to the next system browser, then Playwright's bundled browser.
    }
  }

  return chromium.launch({ headless: true });
}

async function capture(browser, name, viewport, path, interact) {
  const page = await browser.newPage({ viewport });
  page.on("console", (message) => {
    // Resource failures are recorded below with their URL; console omits that context.
    if (message.text().startsWith("Failed to load resource:")) return;
    if (message.type() === "error") errors.push(`${name}: console: ${message.text()}`);
  });
  page.on("pageerror", (error) => errors.push(`${name}: pageerror: ${error.message}`));
  page.on("response", (response) => {
    const responseUrl = new URL(response.url());
    if (response.status() === 404 && responseUrl.pathname === "/icon.svg") return;
    if (response.status() >= 400) errors.push(`${name}: response ${response.status()}: ${response.url()}`);
  });
  page.on("requestfailed", (request) => {
    if (name.startsWith("perspective-studio") && request.url().startsWith("http://127.0.0.1:8000/")) return;
    errors.push(`${name}: request failed: ${request.url()} (${request.failure()?.errorText || "unknown"})`);
  });

  try {
    const response = await page.goto(`http://127.0.0.1:3000${path}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
    if (!response?.ok()) errors.push(`${name}: navigation returned ${response?.status() ?? "no response"}`);

    await page.waitForTimeout(1_200);
    if (interact) await interact(page);

    layouts.push(await page.evaluate((captureName) => {
      const heroCta = document.querySelector("[data-testid='hero-cta']");
      const heroCtaBox = heroCta?.getBoundingClientRect();
      const controls = [...document.querySelectorAll("main button, main a[href], main input[type='range'], main input[type='number'], main select")];
      const undersizedControls = controls
        .filter((control) => {
          let current = control;
          while (current instanceof HTMLElement) {
            const style = getComputedStyle(current);
            if (style.display === "none" || style.visibility === "hidden") return false;
            current = current.parentElement;
          }
          const box = control.getBoundingClientRect();
          return box.width < 44 || box.height < 44;
        })
        .map((control) => control.getAttribute("aria-label") || control.textContent?.trim().slice(0, 40) || control.tagName);

      return {
        name: captureName,
        viewport: document.documentElement.clientWidth,
        content: document.documentElement.scrollWidth,
        overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        heroCtaHref: heroCta?.getAttribute("href") ?? null,
        heroCtaWidth: heroCtaBox ? Math.round(heroCtaBox.width) : 0,
        heroCtaHeight: heroCtaBox ? Math.round(heroCtaBox.height) : 0,
        undersizedControls,
      };
    }, name));

    await page.screenshot({ path: `/private/tmp/${name}.png`, fullPage: false });
  } finally {
    await page.close();
  }
}

let browser;
try {
  browser = await launchBrowser();

  await capture(browser, "perspective-home-desktop", { width: 1440, height: 1100 }, "/");
  await capture(browser, "perspective-home-laptop", { width: 1024, height: 900 }, "/");
  await capture(browser, "perspective-home-tablet", { width: 768, height: 900 }, "/");
  await capture(browser, "perspective-home-mobile", { width: 375, height: 812 }, "/");
  await capture(browser, "perspective-home-projection", { width: 1440, height: 1000 }, "/", async (page) => {
    await page.getByRole("slider", { name: /Position du comparateur/ }).fill("74");
    await page.waitForTimeout(250);
  });
  await capture(browser, "perspective-home-process", { width: 1440, height: 1000 }, "/", async (page) => {
    await page.locator("#methode").scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
  });
  await capture(browser, "perspective-home-mobile-process", { width: 375, height: 812 }, "/", async (page) => {
    await page.locator("#methode").scrollIntoViewIfNeeded();
    await page.getByRole("button", { name: /Délimiter ce qui peut évoluer/ }).click();
    await page.waitForTimeout(250);
  });
  await capture(browser, "perspective-home-transparency", { width: 1440, height: 1000 }, "/", async (page) => {
    await page.locator("#transparence").scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
  });
  await capture(browser, "perspective-home-mobile-menu", { width: 375, height: 812 }, "/", async (page) => {
    await page.getByRole("button", { name: "Ouvrir le menu" }).click();
    await page.waitForTimeout(250);
  });

  const openStudioFallback = async (page) => {
    await page.getByRole("button", { name: "Utiliser la photographie de démonstration" }).click();
    await page.getByRole("button", { name: "Continuer avec un aperçu simulé local" }).click({ timeout: 8_000 });
    await page.getByRole("heading", { name: "Définir la transformation." }).waitFor();
  };
  await capture(browser, "perspective-studio-desktop", { width: 1440, height: 1000 }, "/studio", openStudioFallback);
  await capture(browser, "perspective-studio-laptop", { width: 1024, height: 900 }, "/studio", openStudioFallback);
  await capture(browser, "perspective-studio-tablet", { width: 768, height: 900 }, "/studio", openStudioFallback);
  await capture(browser, "perspective-studio-mobile", { width: 375, height: 812 }, "/studio", openStudioFallback);
  await capture(browser, "perspective-studio-result", { width: 1440, height: 1000 }, "/studio", async (page) => {
    await openStudioFallback(page);
    await page.getByRole("button", { name: "Créer l’aperçu simulé local" }).click();
    await page.getByRole("heading", { name: "Comparer avant d’utiliser." }).waitFor({ timeout: 8_000 });
  });

  const failedLayouts = layouts.filter((layout) => (
    layout.overflow
    || layout.undersizedControls.length > 0
    || (layout.name.startsWith("perspective-home") && layout.heroCtaHref !== "/studio")
    || (layout.name.startsWith("perspective-home") && layout.heroCtaWidth < 44)
    || (layout.name.startsWith("perspective-home") && layout.heroCtaHeight < 44)
  ));

  console.log(JSON.stringify({ screenshots: layouts.length, layouts, errors }, null, 2));
  if (errors.length || failedLayouts.length) {
    throw new Error(`Visual checks failed: ${errors.length} runtime error(s), ${failedLayouts.length} layout failure(s).`);
  }
} finally {
  await browser?.close();
}
