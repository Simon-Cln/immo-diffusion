import { defineConfig, devices } from "@playwright/test";
import { existsSync } from "node:fs";

const macChrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const executablePath = process.env.PLAYWRIGHT_CHROME_PATH || (existsSync(macChrome) ? macChrome : undefined);
// Port dédié : `pnpm dev` occupe 3000, et réutiliser ce serveur ferait
// silencieusement tomber l'override NEXT_PUBLIC_API_URL ci-dessous.
const port = Number(process.env.PLAYWRIGHT_PORT || 3100);
const baseURL = `http://127.0.0.1:${port}`;
// Origine d'API dédiée aux tests : elle n'est jamais servie, donc les parcours
// hors ligne restent hors ligne et les parcours interceptés restent prévisibles,
// que l'API de développement tourne ou non.
export const e2eApiUrl = "http://127.0.0.1:8799";

// Second serveur, branché sur l'API locale réelle : c'est la seule surface où
// le symptôme d'origine (« L'API locale est indisponible ») peut être prouvé
// absent. Les tests correspondants se sautent d'eux-mêmes si l'API est éteinte.
export const liveApiUrl = process.env.LIVE_API_URL || "http://127.0.0.1:8000";
const livePort = port + 1;
export const liveBaseURL = `http://127.0.0.1:${livePort}`;

export default defineConfig({
  testDir: "./tests",
  testMatch: ["*.e2e.ts", "*.live.ts"],
  // `next dev` compile à la demande et trois serveurs se partagent la machine :
  // les délais par défaut de Playwright visent un build de production.
  timeout: 60_000,
  expect: { timeout: 10_000 },
  // `next dev` compile à la demande : la toute première navigation d'une suite
  // peut dépasser le délai sur une machine chargée. Une reprise suffit.
  retries: 1,
  forbidOnly: Boolean(process.env.CI),
  use: {
    baseURL,
    trace: "on-first-retry",
    navigationTimeout: 45_000,
    launchOptions: executablePath ? { executablePath } : undefined,
  },
  webServer: [
    {
      command: `pnpm exec next dev -p ${port}`,
      url: baseURL,
      reuseExistingServer: Boolean(process.env.CI),
      env: { NEXT_PUBLIC_API_URL: e2eApiUrl, NEXT_DIST_DIR: ".next-e2e" },
    },
    {
      command: `pnpm exec next dev -p ${livePort}`,
      url: liveBaseURL,
      reuseExistingServer: Boolean(process.env.CI),
      env: { NEXT_PUBLIC_API_URL: liveApiUrl, NEXT_DIST_DIR: ".next-live" },
    },
  ],
  projects: [
    { name: "desktop", testMatch: "*.e2e.ts", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", testMatch: "*.e2e.ts", use: { ...devices["iPhone 13"], browserName: "chromium" } },
    {
      name: "live",
      testMatch: "*.live.ts",
      // Ce projet touche un second serveur Next à froid pendant que les deux
      // autres compilent : la première navigation doit pouvoir attendre.
      timeout: 120_000,
      use: { ...devices["Desktop Chrome"], baseURL: liveBaseURL, navigationTimeout: 90_000, actionTimeout: 30_000 },
    },
  ],
});
