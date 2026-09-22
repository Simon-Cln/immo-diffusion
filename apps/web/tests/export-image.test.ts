import { afterEach, describe, expect, it, vi } from "vitest";
import { exportProjection } from "@/lib/export-image";

describe("mandatory export notice", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("executes the exporter and wraps the complete notice on a narrow image", async () => {
    class FakeImage {
      width = 120;
      height = 80;
      crossOrigin = "";
      src = "";
      decode = vi.fn().mockResolvedValue(undefined);
    }
    vi.stubGlobal("Image", FakeImage);

    const lines: string[] = [];
    const context = {
      font: "600 10px Arial",
      fillStyle: "",
      textBaseline: "top",
      drawImage: vi.fn(),
      fillRect: vi.fn(),
      fillText: vi.fn((line: string) => lines.push(line)),
      measureText: vi.fn(function (this: { font: string }, value: string) {
        const size = Number.parseInt(this.font.match(/(\d+)px/)?.[1] || "10", 10);
        return { width: value.length * size * 0.52 };
      }),
    };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/jpeg;base64,exported");
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);

    await exportProjection("blob:projection", "narrow.jpg");

    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join(" ")).toBe("Projection visuelle — les volumes et éléments structurels sont conservés.");
    expect(lines.every((line) => context.measureText(line).width <= 104)).toBe(true);
    expect(click).toHaveBeenCalledOnce();
  });
});
