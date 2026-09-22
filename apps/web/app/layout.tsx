import type { Metadata } from "next";
import "@fontsource-variable/figtree";
import "./globals.css";

export const metadata: Metadata = {
  title: "Perspective — Voir le potentiel, garder le réel",
  description:
    "Projetez un aménagement ou une rénovation tout en conservant les volumes et les éléments structurels du logement.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
