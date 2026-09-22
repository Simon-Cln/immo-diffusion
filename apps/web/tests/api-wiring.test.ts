import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { rootEnv } from "../next.config";
import { DEFAULT_API_URL, apiBase, apiOrigin, resolveApiBase } from "@/lib/studio-pipeline";

describe("resolveApiBase", () => {
  it("keeps a bare origin and appends the versioned prefix", () => {
    expect(resolveApiBase("http://127.0.0.1:8000")).toEqual({
      origin: "http://127.0.0.1:8000",
      base: "http://127.0.0.1:8000/api/v1",
    });
  });

  it("accepts a port other than 8000 so a relocated API still resolves", () => {
    expect(resolveApiBase("http://127.0.0.1:8123").base).toBe("http://127.0.0.1:8123/api/v1");
  });

  it("strips a trailing slash and an already-present /api/v1 suffix", () => {
    expect(resolveApiBase("http://localhost:8000/").base).toBe("http://localhost:8000/api/v1");
    expect(resolveApiBase("http://localhost:8000/api/v1").base).toBe("http://localhost:8000/api/v1");
    expect(resolveApiBase("http://localhost:8000/api/v1/").base).toBe("http://localhost:8000/api/v1");
  });

  it("falls back to the local API when nothing is configured", () => {
    expect(resolveApiBase(undefined).base).toBe(`${DEFAULT_API_URL}/api/v1`);
    expect(resolveApiBase("").base).toBe(`${DEFAULT_API_URL}/api/v1`);
  });
});

// La base réellement utilisée par les requêtes doit suivre la même règle que
// l'assistant testé ci-dessus : sinon une régression passe au vert.
describe("base de requêtes du module", () => {
  it("dérive origine et base du même normalisateur", () => {
    const expected = resolveApiBase(process.env.NEXT_PUBLIC_API_URL);
    expect(apiOrigin).toBe(expected.origin);
    expect(apiBase).toBe(expected.base);
    expect(apiBase.endsWith("/api/v1")).toBe(true);
    expect(apiBase).not.toContain("//api/v1");
  });
});

describe("rootEnv", () => {
  it("lit le .env de la racine du dépôt", () => {
    const dir = mkdtempSync(join(tmpdir(), "perspective-next-env-"));
    const file = join(dir, ".env");
    writeFileSync(file, "# commentaire\nNEXT_PUBLIC_API_URL=http://127.0.0.1:8123\nAPP_ENV='local'\n");

    const values = rootEnv(file);

    expect(values.NEXT_PUBLIC_API_URL).toBe("http://127.0.0.1:8123");
    expect(values.APP_ENV).toBe("local");
  });

  it("retourne un objet vide plutôt que d'échouer quand le fichier manque", () => {
    const dir = mkdtempSync(join(tmpdir(), "perspective-next-env-"));
    expect(rootEnv(join(dir, "absent.env"))).toEqual({});
  });

  // Le défaut codé en dur est identique à la valeur habituelle du .env : sans
  // cette assertion, un chemin cassé serait invisible.
  it("distingue une valeur lue du défaut intégré", () => {
    const dir = mkdtempSync(join(tmpdir(), "perspective-next-env-"));
    const file = join(dir, ".env");
    writeFileSync(file, "NEXT_PUBLIC_API_URL=http://127.0.0.1:9999\n");
    expect(rootEnv(file).NEXT_PUBLIC_API_URL).not.toBe(DEFAULT_API_URL);
  });
});
