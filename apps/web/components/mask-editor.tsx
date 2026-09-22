"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { PointerEvent, useEffect, useRef, useState } from "react";

type Props = {
  image: string;
  open: boolean;
  initialMask: string | null;
  onClose: () => void;
  onSave: (serializedMask: string) => void;
};

export function MaskEditor({ image, open, initialMask, onClose, onSave }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);
  const [drawing, setDrawing] = useState(false);
  const [erase, setErase] = useState(false);
  const [brush, setBrush] = useState(44);
  const [painted, setPainted] = useState(false);
  const [sourceSize, setSourceSize] = useState({ width: 3, height: 2 });

  useEffect(() => {
    if (open && !wasOpenRef.current) previousFocusRef.current = document.activeElement as HTMLElement | null;
    if (!open && wasOpenRef.current) {
      window.requestAnimationFrame(() => previousFocusRef.current?.focus());
    }
    wasOpenRef.current = open;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const sourceImage = new Image();
    sourceImage.onload = () => {
      if (!active) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      setSourceSize({ width: sourceImage.naturalWidth, height: sourceImage.naturalHeight });
      canvas.width = sourceImage.naturalWidth;
      canvas.height = sourceImage.naturalHeight;
      canvas.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
      setPainted(false);
      if (!initialMask) return;
      const saved = new Image();
      saved.onload = () => {
        if (!active) return;
        const currentCanvas = canvasRef.current;
        if (!currentCanvas) return;
        currentCanvas.getContext("2d")?.drawImage(saved, 0, 0, currentCanvas.width, currentCanvas.height);
        setPainted(hasVisibleAlpha(currentCanvas));
      };
      saved.src = initialMask;
    };
    sourceImage.src = image;
    return () => {
      active = false;
    };
  }, [image, initialMask, open]);

  const canvasPoint = (event: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  };

  const paint = (event: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const next = canvasPoint(event);
    if (!canvas || !next) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    const scale = canvas.width / canvas.getBoundingClientRect().width;
    context.globalCompositeOperation = erase ? "destination-out" : "source-over";
    context.strokeStyle = "rgba(112, 183, 206, .62)";
    context.fillStyle = "rgba(112, 183, 206, .62)";
    context.lineWidth = brush * scale;
    context.lineCap = "round";
    context.lineJoin = "round";
    const previous = lastPointRef.current || next;
    context.beginPath();
    context.moveTo(previous.x, previous.y);
    context.lineTo(next.x, next.y);
    context.stroke();
    context.beginPath();
    context.arc(next.x, next.y, context.lineWidth / 2, 0, Math.PI * 2);
    context.fill();
    lastPointRef.current = next;
    if (!erase) setPainted(true);
  };

  const finishStroke = () => {
    setDrawing(false);
    lastPointRef.current = null;
    const canvas = canvasRef.current;
    if (canvas) setPainted(hasVisibleAlpha(canvas));
  };

  const clear = () => {
    const canvas = canvasRef.current;
    canvas?.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
    setPainted(false);
  };

  const selectLowerArea = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.globalCompositeOperation = "source-over";
    context.fillStyle = "rgba(112, 183, 206, .62)";
    context.beginPath();
    context.moveTo(canvas.width * 0.14, canvas.height * 0.92);
    context.lineTo(canvas.width * 0.86, canvas.height * 0.92);
    context.lineTo(canvas.width * 0.73, canvas.height * 0.57);
    context.lineTo(canvas.width * 0.27, canvas.height * 0.57);
    context.closePath();
    context.fill();
    setPainted(true);
  };

  const save = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    onSave(canvas.toDataURL("image/png"));
  };

  return (
    <Dialog.Root open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[90] bg-ink/85" />
        <Dialog.Content className="fixed inset-0 z-[100] flex flex-col bg-ink text-white focus:outline-none" aria-describedby="mask-description">
          <header className="flex min-h-[72px] shrink-0 items-center justify-between gap-4 border-b border-white/20 px-4 sm:px-6">
            <div><Dialog.Title className="text-base font-medium">Zones modifiables</Dialog.Title><Dialog.Description id="mask-description" className="mt-1 text-sm text-white/65">Peignez uniquement les surfaces qui peuvent être transformées.</Dialog.Description></div>
            <Dialog.Close asChild><button className="min-h-11 border-b border-white text-sm">Fermer</button></Dialog.Close>
          </header>

          <div className="flex min-h-0 flex-1 flex-col md:flex-row">
            <aside className="order-2 flex shrink-0 items-center gap-2 overflow-x-auto border-t border-white/20 p-3 md:order-1 md:w-64 md:flex-col md:items-stretch md:border-r md:border-t-0 md:p-5">
              <p className="studio-index mb-3 hidden text-white/55 md:block">Outils du masque</p>
              <Tool active={!erase} onClick={() => setErase(false)}>Peindre</Tool>
              <Tool active={erase} onClick={() => setErase(true)}>Gommer</Tool>
              <button onClick={selectLowerArea} className="min-h-11 min-w-fit border-b border-white/30 px-3 text-left text-sm">Sélectionner la zone basse</button>
              <button onClick={clear} className="min-h-11 min-w-fit border-b border-white/30 px-3 text-left text-sm">Réinitialiser</button>
              <div className="hidden border-t border-white/20 pt-6 md:mt-4 md:block">
                <label htmlFor="brush" className="mb-2 flex justify-between text-sm text-white/75"><span>Taille</span><span>{brush}px</span></label>
                <input id="brush" type="range" min="12" max="100" value={brush} onChange={(event) => setBrush(Number(event.target.value))} className="h-11 w-full accent-[#70b7ce]" />
              </div>
              <p className="mt-auto hidden border-l border-mask pl-3 text-sm leading-6 text-white/70 md:block">Tout ce qui n’est pas peint reste verrouillé pendant la génération.</p>
            </aside>

            <div className="order-1 flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#061c24] p-3 md:order-2 md:p-7">
              <div ref={wrapRef} style={{ aspectRatio: `${sourceSize.width} / ${sourceSize.height}` }} className="relative max-h-full w-full max-w-6xl overflow-hidden rounded-[18px] bg-black">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image} alt="Photographie à masquer" className="absolute inset-0 h-full w-full object-contain" />
                <canvas
                  ref={canvasRef}
                  aria-label="Surface de dessin du masque"
                  className="absolute inset-0 h-full w-full touch-none cursor-crosshair"
                  onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); lastPointRef.current = null; setDrawing(true); paint(event); }}
                  onPointerMove={(event) => { if (drawing) paint(event); }}
                  onPointerUp={finishStroke}
                  onPointerCancel={finishStroke}
                />
                {!painted && <p className="pointer-events-none absolute inset-x-4 bottom-4 border-l-2 border-mask bg-ink/80 px-3 py-2 text-sm sm:left-4 sm:right-auto">Peignez une zone à modifier</p>}
              </div>
            </div>
          </div>

          <footer className="flex min-h-[76px] shrink-0 items-center justify-between gap-4 border-t border-white/20 px-4 sm:px-6">
            <p className="hidden text-sm text-white/55 sm:block">Masque bleu · zones éditables</p>
            <div className="ml-auto flex gap-4"><Dialog.Close asChild><button className="min-h-11 border-b border-white/50 text-sm">Annuler</button></Dialog.Close><button onClick={save} disabled={!painted} className="min-h-11 bg-white px-5 text-sm font-semibold text-ink disabled:cursor-not-allowed disabled:opacity-45">Appliquer le masque</button></div>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Tool({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button aria-pressed={active} onClick={onClick} className={`min-h-11 min-w-fit border px-3 text-left text-sm ${active ? "border-white bg-white text-ink" : "border-white/25 text-white"}`}>{children}</button>;
}

function hasVisibleAlpha(canvas: HTMLCanvasElement) {
  const pixels = canvas.getContext("2d")?.getImageData(0, 0, canvas.width, canvas.height).data;
  if (!pixels) return false;
  for (let index = 3; index < pixels.length; index += 4) {
    if (pixels[index] > 0) return true;
  }
  return false;
}
