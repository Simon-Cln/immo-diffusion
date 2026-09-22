import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { NextConfig } from "next";

// Next ne lit que apps/web/.env*. Le dépôt garde sa configuration à la racine,
// on l'expose donc explicitement pour que le studio vise la bonne API.
export function rootEnv(file = join(process.cwd(), "..", "..", ".env")): Record<string, string> {
  if (!existsSync(file)) return {};
  const values: Record<string, string> = {};
  for (const raw of readFileSync(file, "utf8").split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const at = line.indexOf("=");
    if (at === -1) continue;
    values[line.slice(0, at).trim()] = line
      .slice(at + 1)
      .trim()
      .replace(/^["']|["']$/g, "");
  }
  return values;
}

export const fromRoot = rootEnv();

const nextConfig: NextConfig = {
  // Plusieurs serveurs Next peuvent tourner côte à côte (développement et
  // suites e2e) : sans dossier de build distinct, ils corrompent le même
  // `.next` et se mettent mutuellement en erreur 500.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  images: {
    formats: ["image/avif", "image/webp"],
  },
  env: {
    NEXT_PUBLIC_API_URL:
      process.env.NEXT_PUBLIC_API_URL || fromRoot.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000",
  },
};

export default nextConfig;
