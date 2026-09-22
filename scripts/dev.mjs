#!/usr/bin/env node
// Lance l'API FastAPI et le studio Next ensemble, sur des ports libres,
// avec un .env prêt à l'emploi. Aucune dépendance hors Node.
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { copyFileSync, existsSync, readFileSync } from "node:fs";
import { realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const envFile = join(root, ".env");
const venvPython = join(root, ".venv", "bin", "python");

const palette = { api: "[36m", web: "[35m", dev: "[32m", warn: "[33m" };
const plain = !process.stdout.isTTY || process.env.NO_COLOR;
const label = (name) => (plain ? `${name} │ ` : `${palette[name] || ""}${name} │ [0m`);
const say = (name, line) => process.stdout.write(`${label(name)}${line}\n`);

export function prepareEnv(target = envFile, example = join(root, ".env.example")) {
  if (!existsSync(target)) {
    if (!existsSync(example)) {
      say("warn", "Ni .env ni .env.example : l'API utilisera ses valeurs par défaut.");
      return {};
    }
    copyFileSync(example, target);
    say("dev", ".env créé depuis .env.example.");
  }
  const values = {};
  for (const raw of readFileSync(target, "utf8").split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const at = line.indexOf("=");
    if (at === -1) continue;
    values[line.slice(0, at).trim()] = line.slice(at + 1).trim().replace(/^["']|["']$/g, "");
  }
  return values;
}

// Next écoute sur toutes les interfaces : sonder la seule boucle locale
// laisserait passer un port déjà pris en IPv6 et le démarrage échouerait.
function bindable(port, host) {
  return new Promise((resolve) => {
    const probe = createServer();
    probe.once("error", (error) => {
      // IPv6 indisponible : le port n'est pas pour autant occupé.
      resolve(error.code === "EAFNOSUPPORT" || error.code === "EADDRNOTAVAIL");
    });
    probe.once("listening", () => probe.close(() => resolve(true)));
    if (host) probe.listen(port, host);
    else probe.listen(port);
  });
}

export async function portFree(port) {
  return (await bindable(port, undefined)) && (await bindable(port, "127.0.0.1"));
}

export async function pickPort(preferred, attempts = 12) {
  for (let port = preferred; port < preferred + attempts; port += 1) {
    if (await portFree(port)) return port;
  }
  throw new Error(`Aucun port libre entre ${preferred} et ${preferred + attempts - 1}.`);
}

const children = [];
let shuttingDown = false;
let failed = false;

function run(name, command, args, options) {
  const child = spawn(command, args, { ...options, stdio: ["ignore", "pipe", "pipe"] });
  children.push(child);
  for (const stream of [child.stdout, child.stderr]) {
    createInterface({ input: stream }).on("line", (line) => {
      if (line.trim()) say(name, line);
    });
  }
  child.on("error", (error) => {
    failed = true;
    say("warn", `${name} n'a pas pu démarrer : ${error.message}`);
    if (name === "web") say("warn", "Vérifiez que pnpm est installé et accessible dans le PATH.");
  });
  child.on("exit", (code) => {
    if (shuttingDown) return;
    if (code) failed = true;
    say("warn", `${name} s'est arrêté (code ${code ?? 0}).`);
    // Un service qui tombe ne doit pas emporter l'autre : le studio reste
    // consultable même sans moteur local, et l'en-tête le signale.
  });
  return child;
}

function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  say("dev", "Arrêt des services.");
  for (const child of children) {
    if (child.exitCode === null && !child.killed) child.kill(signal === "SIGINT" ? "SIGINT" : "SIGTERM");
  }
  setTimeout(() => {
    for (const child of children) if (child.exitCode === null) child.kill("SIGKILL");
    process.exit(failed ? 1 : 0);
  }, 4000).unref();
}

export async function main() {
  // Enregistrés ici et non au chargement du module : importer ce fichier pour
  // tester ses helpers ne doit pas détourner les signaux du processus hôte.
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));

  const args = process.argv.slice(2);
  const unknown = args.filter((arg) => arg !== "--api" && arg !== "--web");
  if (unknown.length) throw new Error(`Option inconnue : ${unknown[0]}. Options acceptées : --api, --web.`);
  const only = new Set(args);
  const wantsApi = only.size === 0 || only.has("--api");
  const wantsWeb = only.size === 0 || only.has("--web");

  const fileEnv = prepareEnv();
  const apiPort = wantsApi ? await pickPort(Number(process.env.API_PORT) || 8000) : Number(process.env.API_PORT) || 8000;
  const webPort = wantsWeb ? await pickPort(Number(process.env.WEB_PORT) || 3000) : Number(process.env.WEB_PORT) || 3000;
  const apiUrl = `http://127.0.0.1:${apiPort}`;
  const webUrl = `http://localhost:${webPort}`;

  const shared = {
    ...fileEnv,
    ...process.env,
    API_URL: apiUrl,
    WEB_URL: webUrl,
    NEXT_PUBLIC_API_URL: apiUrl,
    CORS_ORIGINS: [`http://localhost:${webPort}`, `http://127.0.0.1:${webPort}`].join(","),
  };

  let apiStarted = false;

  if (wantsApi) {
    if (existsSync(venvPython)) {
      apiStarted = true;
      run("api", venvPython, ["-m", "uvicorn", "app.main:app", "--reload", "--port", String(apiPort)], {
        cwd: join(root, "apps", "api"),
        env: shared,
      });
    } else {
      say("warn", "Environnement Python absent : le studio démarre sans moteur local.");
      say("warn", "Pour l'activer : python3 -m venv .venv && .venv/bin/pip install -r apps/api/requirements.txt");
    }
  }

  if (wantsWeb) {
    const pnpm = process.env.npm_execpath?.includes("pnpm") ? process.execPath : "pnpm";
    const args = pnpm === process.execPath
      ? [process.env.npm_execpath, "exec", "next", "dev", "-p", String(webPort)]
      : ["exec", "next", "dev", "-p", String(webPort)];
    run("web", pnpm, args, { cwd: join(root, "apps", "web"), env: shared });
  }

  if (wantsWeb) say("dev", `Studio  ${webUrl}`);
  if (apiStarted) say("dev", `API     ${apiUrl}/docs`);
  say("dev", "Ctrl+C pour tout arrêter.");

}

function isEntryPoint() {
  // Un argv[1] disparu ne doit pas faire échouer l'import du module par les tests.
  try {
    return Boolean(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isEntryPoint()) {
  try {
    await main();
  } catch (error) {
    say("warn", error instanceof Error ? error.message : String(error));
    shutdown("SIGTERM");
    process.exitCode = 1;
  }
}
