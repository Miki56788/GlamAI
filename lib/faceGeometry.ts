// Чистая геометрия для центрирования фото по лицу (Задача 2).
// Без зависимостей от DOM, чтобы логику можно было проверять тестами.

/** Прямоугольник лица в долях (0..1) от ширины/высоты изображения. */
export type FaceBox = { x: number; y: number; w: number; h: number };

export type Point = { x: number; y: number };

/** Прямоугольник кропа в пикселях исходного изображения. */
export type CropRect = { sx: number; sy: number; sw: number; sh: number };

/** Отступы вокруг лица в долях от его размера (в ТЗ: 30–50%; снизу больше — шея). */
export const FACE_MARGINS = { side: 0.4, top: 0.45, bottom: 0.7 } as const;

/** Минимальный отступ, ниже которого кроп считаем «режущим» лицо. */
const MIN_MARGIN = 0.08;

/** Соотношение сторон итогового фото (ширина / высота) — 4:5, как в интерфейсе. */
export const TARGET_ASPECT = 4 / 5;

export function boxFromLandmarks(lm: Point[]): FaceBox {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of lm) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

/**
 * Лицо обрезано на самом фото: часть точек сетки MediaPipe лежит за краем кадра.
 * Небольшой допуск, потому что точки у самого края шумят.
 */
export function isFaceCut(box: FaceBox, tolerance = 0.005): boolean {
  return (
    box.x < -tolerance ||
    box.y < -tolerance ||
    box.x + box.w > 1 + tolerance ||
    box.y + box.h > 1 + tolerance
  );
}

/**
 * Кроп 4:5 с лицом в центре и отступами вокруг.
 * Правило: лицо никогда не выходит за кадр. Если с полными отступами не помещается —
 * уменьшаем отступы (берём самый большой кроп 4:5, который влезает в фото), а не режем лицо.
 * Возвращает null, если даже так кроп 4:5 без обрезки лица невозможен — тогда фото
 * оставляем целиком и центрируем через object-position.
 */
export function computeFaceCrop(
  imgW: number,
  imgH: number,
  face: FaceBox,
  aspect = TARGET_ASPECT
): CropRect | null {
  const fx = face.x * imgW;
  const fy = face.y * imgH;
  const fw = face.w * imgW;
  const fh = face.h * imgH;

  // Область «лицо + желаемые отступы»
  const left = fx - fw * FACE_MARGINS.side;
  const right = fx + fw * (1 + FACE_MARGINS.side);
  const top = fy - fh * FACE_MARGINS.top;
  const bottom = fy + fh * (1 + FACE_MARGINS.bottom);

  let sw = Math.max(right - left, (bottom - top) * aspect);
  let sh = sw / aspect;

  // Не больше самого фото
  const maxH = Math.min(imgH, imgW / aspect);
  if (sh > maxH) {
    sh = maxH;
    sw = sh * aspect;
  }

  // Лицо с минимальным отступом обязано поместиться
  if (sw < fw * (1 + 2 * MIN_MARGIN) || sh < fh * (1 + 2 * MIN_MARGIN)) return null;

  // Центр по горизонтали — центр лица; по вертикали — центр области с отступами
  const cx = fx + fw / 2;
  const cy = (top + bottom) / 2;
  let sx = cx - sw / 2;
  let sy = cy - sh / 2;

  // Сдвигаем внутрь фото
  sx = clamp(sx, 0, imgW - sw);
  sy = clamp(sy, 0, imgH - sh);

  // Если после сдвига лицо всё-таки вылезло (крайний случай) — сдвигаем так, чтобы лицо было внутри
  if (fy < sy) sy = Math.max(0, fy - fh * MIN_MARGIN);
  if (fy + fh > sy + sh) sy = Math.min(imgH - sh, fy + fh * (1 + MIN_MARGIN) - sh);
  if (fx < sx) sx = Math.max(0, fx - fw * MIN_MARGIN);
  if (fx + fw > sx + sw) sx = Math.min(imgW - sw, fx + fw * (1 + MIN_MARGIN) - sw);

  return { sx: Math.round(sx), sy: Math.round(sy), sw: Math.round(sw), sh: Math.round(sh) };
}

/** Переводит прямоугольник лица в координаты кропа (доли от кропа). */
export function faceInCrop(imgW: number, imgH: number, face: FaceBox, crop: CropRect): FaceBox {
  return {
    x: (face.x * imgW - crop.sx) / crop.sw,
    y: (face.y * imgH - crop.sy) / crop.sh,
    w: (face.w * imgW) / crop.sw,
    h: (face.h * imgH) / crop.sh
  };
}

/** Значение для CSS object-position: центр лица в процентах. */
export function objectPosition(face: FaceBox | null | undefined): string {
  if (!face) return "50% 40%";
  const x = clamp((face.x + face.w / 2) * 100, 0, 100);
  const y = clamp((face.y + face.h / 2) * 100, 0, 100);
  return `${x.toFixed(1)}% ${y.toFixed(1)}%`;
}

/**
 * Где начинать полосу драпировки (доля высоты фото), чтобы она закрывала
 * максимум шею, но не лицо. Подбородок + небольшой зазор.
 * null — под подбородком нет места: тогда полосу рисуем под фото, а не поверх.
 */
export function drapeTop(face: FaceBox | null | undefined): number | null {
  if (!face) return 0.7;
  const top = Math.max(face.y + face.h + 0.03, 0.6);
  return top > 0.9 ? null : top;
}

/**
 * Запасной кроп, когда 4:5 без обрезки лица невозможен (лицо очень крупное):
 * лицо + небольшие отступы, любое соотношение сторон. Дальше фото вписывается
 * в 4:5 с полями — уменьшаем масштаб, а не режем лицо.
 */
export function fallbackCrop(imgW: number, imgH: number, face: FaceBox): CropRect {
  const fx = face.x * imgW;
  const fy = face.y * imgH;
  const fw = face.w * imgW;
  const fh = face.h * imgH;
  const sx = clamp(fx - fw * 0.25, 0, imgW);
  const sy = clamp(fy - fh * 0.3, 0, imgH);
  const ex = clamp(fx + fw * 1.25, 0, imgW);
  const ey = clamp(fy + fh * 1.4, 0, imgH);
  return { sx: Math.round(sx), sy: Math.round(sy), sw: Math.round(ex - sx), sh: Math.round(ey - sy) };
}

/**
 * Как вписать кроп в холст 4:5 (contain): масштаб и смещение.
 * Если кроп уже 4:5 — полей нет.
 */
export function frameLayout(
  crop: CropRect,
  maxSide: number,
  aspect = TARGET_ASPECT
): { width: number; height: number; scale: number; offX: number; offY: number } {
  const cropAspect = crop.sw / crop.sh;
  let fw: number;
  let fh: number;
  if (Math.abs(cropAspect - aspect) < 0.01) {
    fw = crop.sw;
    fh = crop.sh;
  } else if (cropAspect > aspect) {
    fw = crop.sw;
    fh = crop.sw / aspect;
  } else {
    fh = crop.sh;
    fw = crop.sh * aspect;
  }
  const k = Math.min(1, maxSide / Math.max(fw, fh));
  const width = Math.round(fw * k);
  const height = Math.round(fh * k);
  const scale = k;
  const offX = (width - crop.sw * k) / 2;
  const offY = (height - crop.sh * k) / 2;
  return { width, height, scale, offX, offY };
}

function clamp(v: number, lo: number, hi: number): number {
  if (hi < lo) return lo;
  return Math.min(hi, Math.max(lo, v));
}
