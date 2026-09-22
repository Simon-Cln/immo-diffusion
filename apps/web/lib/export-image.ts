export async function exportProjection(source: string, filename = "projection-perspective.jpg") {
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.src = source;
  await image.decode();

  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  const measuringContext = canvas.getContext("2d");
  if (!measuringContext) throw new Error("Canvas indisponible");
  const padding = Math.max(8, Math.min(20, Math.round(image.width * 0.025)));
  const notice = "Projection visuelle — les volumes et éléments structurels sont conservés.";
  const { lines, fontSize } = fitNotice(measuringContext, notice, Math.max(1, image.width - padding * 2), Math.max(10, Math.min(18, Math.round(image.width / 18))));
  const lineHeight = fontSize + 5;
  const bannerHeight = Math.max(44, padding * 2 + lineHeight * lines.length);
  canvas.height = image.height + bannerHeight;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas indisponible");

  context.drawImage(image, 0, 0);
  context.fillStyle = "#23231f";
  context.fillRect(0, image.height, image.width, bannerHeight);
  context.fillStyle = "#ffffff";
  context.font = `600 ${fontSize}px Arial, sans-serif`;
  context.textBaseline = "top";
  lines.forEach((line, index) => context.fillText(line, padding, image.height + padding + index * lineHeight));

  const link = document.createElement("a");
  link.download = filename;
  link.href = canvas.toDataURL("image/jpeg", 0.94);
  link.click();
}

function fitNotice(context: CanvasRenderingContext2D, text: string, maxWidth: number, initialSize: number) {
  for (let fontSize = initialSize; fontSize >= 6; fontSize -= 1) {
    context.font = `600 ${fontSize}px Arial, sans-serif`;
    const lines: string[] = [];
    let current = "";
    for (const word of text.split(" ")) {
      const candidate = `${current} ${word}`.trim();
      if (current && context.measureText(candidate).width > maxWidth) {
        lines.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);
    if (lines.every((line) => context.measureText(line).width <= maxWidth) || fontSize === 6) {
      return { lines, fontSize };
    }
  }
  return { lines: [text], fontSize: 6 };
}
