import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Pipeline Sandbox — Perspective",
  robots: { index: false, follow: false },
};

export default function SandboxLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
