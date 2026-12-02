"use client";

// Подготовка фото перед анализом (Задачи 2 и 4, плюс замер кожи для Задачи 1):
// найти лицо → проверить, что оно целиком в кадре → кроп 4:5 по лицу →
// замер цвета кожи по пикселям щёк и лба → проверка света.

import { detectLandmarks, type Landmark } from "./face";
import {
  boxFromLandmarks,
  computeFaceCrop,
  fallbackCrop,
  frameLayout,
  isFaceCut,
  type CropRect,
  type FaceBox
} from "./faceGeometry";
import type { LightCheck, SkinSample } from "./types";

const MAX_SIDE = 1024;

// Точки MediaPipe Face Mesh: щёки и середина лба
const SKIN_POINTS = [50, 280, 151];

export type PreparedPhoto = {
  dataUrl: string;
  /** Лицо в долях от итогового фото; null, если детектор недоступен */
  face: FaceBox | null;
  skin: SkinSample | null;
  light: LightCheck | null;
};

export type PrepareResult =
  | { ok: true; photo: PreparedPhoto }
  | { ok: false; reason: "no-face" | "face-cut" | "load" };

export const FACE_NOT_VISIBLE_MSG = "Лицо не видно полностью, загрузите другое фото";

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("не удалось загрузить изображение"));
    img.src = src;
  });
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export async function preparePhoto(src: string): Promise<PrepareResult> {
  let img: HTMLImageElement;
  try {
    img = await loadImage(src);
  } catch {
    return { ok: false, reason: "load" };
  }
  const W = img.naturalWidth;
  const H = img.naturalHeight;

  let lm: Landmark[] | null = null;
  let detectorAvailable = true;
  try {
    lm = await detectLandmarks(img);
  } catch {
    // Модель не загрузилась (нет сети до CDN и т.п.) — не блокируем пользователя,
    // просто работаем без центрирования.
    detectorAvailable = false;
  }

  if (detectorAvailable && !lm) return { ok: false, reason: "no-face" };

  if (!lm) {
    const { canvas } = drawFramed(img, { sx: 0, sy: 0, sw: W, sh: H }, false);
    return {
      ok: true,
      photo: { dataUrl: canvas.toDataURL("image/jpeg", 0.88), face: null, skin: null, light: checkLight(canvas, null) }
    };
  }

  const box = boxFromLandmarks(lm);
  if (isFaceCut(box)) return { ok: false, reason: "face-cut" };

  const crop = computeFaceCrop(W, H, box) ?? fallbackCrop(W, H, box);
  const { canvas, map } = drawFramed(img, crop, true);

  // Точки лица в координатах итогового холста
  const toCanvas = (p: Landmark) => map(p.x * W, p.y * H);
  const tl = map(box.x * W, box.y * H);
  const br = map((box.x + box.w) * W, (box.y + box.h) * H);
  const face: FaceBox = {
    x: tl.x / canvas.width,
    y: tl.y / canvas.height,
    w: (br.x - tl.x) / canvas.width,
    h: (br.y - tl.y) / canvas.height
  };
  const skin = sampleSkin(canvas, SKIN_POINTS.map((i) => toCanvas(lm![i])), face.w * canvas.width);
  const light = checkLight(canvas, face);

  return {
    ok: true,
    photo: { dataUrl: canvas.toDataURL("image/jpeg", 0.88), face, skin, light }
  };
}

/**
 * Рисует кроп на холст. При frame=true холст всегда 4:5: если кроп другой формы,
 * фото вписывается целиком с полями (уменьшаем масштаб, а не режем лицо).
 */
function drawFramed(
  img: HTMLImageElement,
  crop: CropRect,
  frame: boolean
): { canvas: HTMLCanvasElement; map: (x: number, y: number) => { x: number; y: number } } {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  if (!frame) {
    const k = Math.min(1, MAX_SIDE / Math.max(crop.sw, crop.sh));
    canvas.width = Math.round(crop.sw * k);
    canvas.height = Math.round(crop.sh * k);
    ctx.drawImage(img, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, canvas.width, canvas.height);
    return { canvas, map: (x, y) => ({ x: (x - crop.sx) * k, y: (y - crop.sy) * k }) };
  }
  const L = frameLayout(crop, MAX_SIDE);
  canvas.width = L.width;
  canvas.height = L.height;
  ctx.fillStyle = "#f5f1ea";
  ctx.fillRect(0, 0, L.width, L.height);
  ctx.drawImage(
    img,
    crop.sx,
    crop.sy,
    crop.sw,
    crop.sh,
    L.offX,
    L.offY,
    crop.sw * L.scale,
    crop.sh * L.scale
  );
  return {
    canvas,
    map: (x, y) => ({ x: (x - crop.sx) * L.scale + L.offX, y: (y - crop.sy) * L.scale + L.offY })
  };
}

function sampleSkin(
  canvas: HTMLCanvasElement,
  points: { x: number; y: number }[],
  faceWidthPx: number
): SkinSample | null {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  const r = Math.max(2, Math.round(faceWidthPx * 0.03));
  let R = 0;
  let G = 0;
  let B = 0;
  let n = 0;
  for (const p of points) {
    const x0 = Math.max(0, Math.round(p.x - r));
    const y0 = Math.max(0, Math.round(p.y - r));
    const w = Math.min(canvas.width - x0, r * 2);
    const h = Math.min(canvas.height - y0, r * 2);
    if (w <= 0 || h <= 0) continue;
    const data = ctx.getImageData(x0, y0, w, h).data;
    for (let i = 0; i < data.length; i += 4) {
      R += data[i];
      G += data[i + 1];
      B += data[i + 2];
      n++;
    }
  }
  if (!n) return null;
  return skinFromRgb(R / n, G / n, B / n);
}

function checkLight(canvas: HTMLCanvasElement, face: FaceBox | null): LightCheck | null {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  const area = face ?? { x: 0.2, y: 0.15, w: 0.6, h: 0.6 };
  const x0 = Math.max(0, Math.round(area.x * canvas.width));
  const y0 = Math.max(0, Math.round(area.y * canvas.height));
  const w = Math.max(1, Math.min(canvas.width - x0, Math.round(area.w * canvas.width)));
  const h = Math.max(1, Math.min(canvas.height - y0, Math.round(area.h * canvas.height)));
  const data = ctx.getImageData(x0, y0, w, h).data;
  let R = 0;
  let G = 0;
  let B = 0;
  let n = 0;
  // Шаг 4 пикселя — достаточно для средней оценки
  for (let i = 0; i < data.length; i += 16) {
    R += data[i];
    G += data[i + 1];
    B += data[i + 2];
    n++;
  }
  R /= n;
  G /= n;
  B /= n;
  const luma = 0.2126 * R + 0.7152 * G + 0.0722 * B;
  return {
    luma: Math.round(luma),
    tooDark: luma < 70,
    // Кожа сама по себе теплее (R > B), поэтому порог щадящий: срабатывает на лампы накаливания
    tooYellow: B / Math.max(R, 1) < 0.5
  };
}

/** RGB (0..255) → hex + CIE L*a*b* (D65) — числа, которые уходят модели. */
export function skinFromRgb(r: number, g: number, b: number): SkinSample {
  const hex =
    "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const R = lin(r);
  const G = lin(g);
  const B = lin(b);
  const X = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  const Y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  const Z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const L = 116 * f(Y) - 16;
  const a = 500 * (f(X) - f(Y));
  const bb = 200 * (f(Y) - f(Z));
  return {
    hex,
    lab: [round1(L), round1(a), round1(bb)],
    // Угол оттенка: больше — желтее (теплее), меньше — розовее (холоднее)
    hueAngle: round1((Math.atan2(bb, a) * 180) / Math.PI)
  };
}

function round1(v: number) {
  return Math.round(v * 10) / 10;
}
