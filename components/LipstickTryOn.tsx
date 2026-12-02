"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { detectLandmarks, type Landmark } from "@/lib/face";
import { paintMakeup } from "@/lib/makeup";
import { filterCatalog } from "@/lib/makeupPalette";
import { measureSkin } from "@/lib/analysis/skinScience";
import { LIP_CATALOG, publicName, type LipShade } from "@/lib/lipCatalog";
import { objectPosition } from "@/lib/faceGeometry";
import type { PreparedPhoto } from "@/lib/photo";
import type { Swatch, Undertone } from "@/lib/types";

const TONE_RU: Record<Undertone, string> = {
  warm: "тёплый",
  cool: "холодный",
  neutral: "нейтральный"
};

export default function LipstickTryOn({
  photo,
  testMode,
  onRetake
}: {
  photo: PreparedPhoto;
  testMode: boolean;
  onRetake: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const srcRef = useRef<HTMLImageElement | null>(null);
  const [landmarks, setLandmarks] = useState<Landmark[] | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "no-face">("loading");
  const [active, setActive] = useState<LipShade | null>(null);

  // Подтон по замеру кожи → какие оттенки «ваши»
  const undertone: Undertone = measureSkin(photo.skin)?.undertoneHint ?? "neutral";

  const named = useMemo(
    () => LIP_CATALOG.map((s, i) => ({ ...s, name: publicName(s, i) })),
    []
  );
  const { recommended, others } = useMemo(
    () => filterCatalog<Swatch & LipShade & { name: string }>(named, "lips", undertone),
    [named, undertone]
  );

  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.onload = async () => {
      try {
        const lm = await detectLandmarks(img);
        if (cancelled) return;
        if (!lm) return setStatus("no-face");
        srcRef.current = img;
        const c = canvasRef.current;
        if (c) {
          c.width = img.naturalWidth;
          c.height = img.naturalHeight;
        }
        setLandmarks(lm);
        setStatus("ready");
      } catch {
        if (!cancelled) setStatus("no-face");
      }
    };
    img.src = photo.dataUrl;
    return () => {
      cancelled = true;
    };
  }, [photo.dataUrl]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !landmarks) return;
    paintMakeup(c, srcRef.current, landmarks, {
      lips: active?.hex ?? null,
      eyes: null,
      cheeks: null
    });
  }, [active, landmarks]);

  return (
    <div className="grid grid-cols-12 gap-x-6 py-10">
      <div className="col-span-12 md:col-span-5 mb-8 md:mb-0">
        <div className="md:sticky md:top-6 relative w-full max-w-[340px] mx-auto md:mx-0">
          <img
            src={photo.dataUrl}
            alt="портрет"
            className="w-full block rounded-md ring-1 ring-ink-100"
            style={{ objectPosition: objectPosition(photo.face) }}
          />
          <canvas
            ref={canvasRef}
            className="absolute inset-0 w-full h-full pointer-events-none rounded-md"
          />
          {status !== "ready" && (
            <div className="absolute inset-0 flex items-center justify-center bg-cream-50/80 rounded-md p-4 text-center">
              <p className="text-sm text-ink-700">
                {status === "loading" ? "Ищу губы…" : "Не нашёл лицо — попробуйте другое фото"}
              </p>
            </div>
          )}
        </div>
        <div className="max-w-[340px] mx-auto md:mx-0 mt-4 min-h-[56px]">
          {active ? (
            <>
              <p className="text-base text-ink-900">{active.ref.shade}</p>
              <p className="text-sm text-ink-500 mt-0.5">
                {active.ref.brand} · {active.ref.line}
                {testMode && <span className="tabular"> · {active.hex}</span>}
              </p>
            </>
          ) : (
            <p className="text-sm text-ink-500">Тапни оттенок — он появится на губах.</p>
          )}
          <button onClick={onRetake} className="text-sm text-ink-500 hover:text-accent mt-3">
            ← Другое фото
          </button>
        </div>
      </div>

      <div className="col-span-12 md:col-span-7">
        {LIP_CATALOG.length === 0 ? (
          <p className="text-ink-600">Каталог оттенков пока пуст.</p>
        ) : (
          <>
            <ShadeGrid
              title="Ваши оттенки"
              hint={`подходят под ${TONE_RU[undertone]} подтон кожи`}
              items={recommended}
              active={active}
              onPick={setActive}
              testMode={testMode}
              disabled={status !== "ready"}
            />
            {others.length > 0 && (
              <div className="hairline pt-6 mt-10">
                <ShadeGrid
                  title="Остальные"
                  hint="можно примерить — вдруг понравится"
                  items={others}
                  active={active}
                  onPick={setActive}
                  testMode={testMode}
                  disabled={status !== "ready"}
                />
              </div>
            )}
            <p className="mt-10 text-xs text-ink-400 max-w-md leading-relaxed">
              Цвет на экране приблизительный: финиш и плотность помады зависят от экрана и
              освещения. Перед покупкой проверьте оттенок вживую.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

function ShadeGrid({
  title,
  hint,
  items,
  active,
  onPick,
  testMode,
  disabled
}: {
  title: string;
  hint: string;
  items: (LipShade & { name: string })[];
  active: LipShade | null;
  onPick: (s: LipShade | null) => void;
  testMode: boolean;
  disabled: boolean;
}) {
  return (
    <div>
      <div className="flex flex-wrap items-baseline gap-x-3 mb-5">
        <p className="label !text-ink-900">{title}</p>
        <p className="text-sm text-ink-500">{hint}</p>
      </div>
      <div className="grid grid-cols-4 sm:grid-cols-6 gap-x-3 gap-y-4">
        {items.map((s) => {
          const on = active?.id === s.id;
          return (
            <button
              key={s.id}
              onClick={() => onPick(on ? null : s)}
              disabled={disabled}
              className="text-left disabled:opacity-40"
              title={`${s.ref.brand} · ${s.ref.shade}`}
            >
              <span
                className={`block aspect-square rounded-full transition ${
                  on ? "ring-2 ring-accent ring-offset-2 ring-offset-cream-100" : "ring-1 ring-ink-100"
                }`}
                style={{ background: s.hex }}
              />
              <span className="block mt-1.5 text-[11px] leading-tight text-ink-600">
                {s.ref.shade}
                {testMode && <span className="block text-ink-400 tabular">{s.hex}</span>}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
