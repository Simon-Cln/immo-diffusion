import { Brandmark } from "@/components/site-header";

export function Brand({ inverse = false }: { inverse?: boolean }) {
  return <Brandmark tone={inverse ? "photo" : "ink"} />;
}
