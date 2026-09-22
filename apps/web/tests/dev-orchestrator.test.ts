import { createServer } from "node:net";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { pickPort, portFree, prepareEnv } from "../../../scripts/dev.mjs";

const servers: Array<{ close: (cb: () => void) => void }> = [];

function occupy(port: number, host?: string) {
  return new Promise<void>((resolve, reject) => {
    const server = createServer();
    servers.push(server);
    server.once("error", reject);
    server.once("listening", () => resolve());
    if (host) server.listen(port, host);
    else server.listen(port);
  });
}

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => new Promise<void>((done) => server.close(() => done()))));
});

describe("préparation du .env", () => {
  it("crée le fichier depuis l'exemple quand il manque et en relit les valeurs", () => {
    const dir = mkdtempSync(join(tmpdir(), "perspective-env-"));
    const example = join(dir, ".env.example");
    const target = join(dir, ".env");
    writeFileSync(example, "# commentaire\nNEXT_PUBLIC_API_URL=http://127.0.0.1:8000\nIMAGE_PROVIDER=mock\n");

    const values = prepareEnv(target, example);

    expect(readFileSync(target, "utf8")).toContain("IMAGE_PROVIDER=mock");
    expect(values.NEXT_PUBLIC_API_URL).toBe("http://127.0.0.1:8000");
    expect(values.IMAGE_PROVIDER).toBe("mock");
  });

  it("respecte un .env existant sans l'écraser", () => {
    const dir = mkdtempSync(join(tmpdir(), "perspective-env-"));
    const example = join(dir, ".env.example");
    const target = join(dir, ".env");
    writeFileSync(example, "IMAGE_PROVIDER=mock\n");
    writeFileSync(target, 'IMAGE_PROVIDER="local"\n');

    expect(prepareEnv(target, example).IMAGE_PROVIDER).toBe("local");
    expect(readFileSync(target, "utf8")).toBe('IMAGE_PROVIDER="local"\n');
  });

  it("n'échoue pas quand ni .env ni .env.example n'existent", () => {
    const dir = mkdtempSync(join(tmpdir(), "perspective-env-"));
    expect(prepareEnv(join(dir, ".env"), join(dir, ".env.example"))).toEqual({});
  });
});

describe("choix du port", () => {
  // Les ports sont demandés au système : coder un numéro en dur rendrait le
  // test dépendant de ce qui tourne par ailleurs sur la machine.
  async function freePort() {
    return new Promise<number>((resolve, reject) => {
      const probe = createServer();
      probe.once("error", reject);
      probe.listen(0, () => {
        const address = probe.address();
        const port = typeof address === "object" && address ? address.port : 0;
        probe.close(() => resolve(port));
      });
    });
  }

  it("garde le port demandé quand il est libre", async () => {
    const wanted = await freePort();
    expect(await pickPort(wanted)).toBe(wanted);
  });

  // Next écoute sur toutes les interfaces : une sonde limitée à 127.0.0.1
  // déclarerait le port libre et le démarrage échouerait en EADDRINUSE.
  it("considère occupé un port pris sur toutes les interfaces et passe au suivant", async () => {
    const taken = await freePort();
    await occupy(taken);
    expect(await portFree(taken)).toBe(false);
    expect(await pickPort(taken)).toBeGreaterThan(taken);
  });

  it("considère occupé un port pris sur la seule boucle locale", async () => {
    const taken = await freePort();
    await occupy(taken, "127.0.0.1");
    expect(await portFree(taken)).toBe(false);
  });

  it("échoue clairement quand la plage entière est prise", async () => {
    const first = await freePort();
    await occupy(first);
    await occupy(first + 1);
    await expect(pickPort(first, 2)).rejects.toThrow(/Aucun port libre/);
  });
});
