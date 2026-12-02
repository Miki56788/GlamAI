import type { Landmark } from "./face";

// Виртуальный макияж по точкам MediaPipe Face Mesh (478 точек).
// Каждая зона: маска по контуру → растушёвка (размытие) → цветной слой →
// смешивание с реальной кожей на фото (multiply / color), а не заливка поверх.

// Губы: внешний и внутренний контур
const LIPS_OUTER = [
  61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185
];
const LIPS_INNER = [
  78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191
];

// Верхнее веко (от внешнего угла к внутреннему) и пары «веко → нижний край брови»
const EYES = [
  {
    lid: [33, 246, 161, 160, 159, 158, 157, 173, 133],
    // [точка века, точка брови] — от внутреннего угла к внешнему
    toBrow: [
      [133, 55],
      [157, 65],
      [159, 52],
      [161, 53],
      [33, 46]
    ]
  },
  {
    lid: [263, 466, 388, 387, 386, 385, 384, 398, 362],
    toBrow: [
      [362, 285],
      [384, 295],
      [386, 282],
      [388, 283],
      [263, 276]
    ]
  }
];

// Скулы: центр щеки и край лица (ухо) с той же стороны
const CHEEKS = [
  { cheek: 50, edge: 234 },
  { cheek: 280, edge: 454 }
];

type P = { x: number; y: number };

export type ZoneColors = {
  lips: string | null;
  eyes: string | null;
  cheeks: string | null;
};

export function paintMakeup(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement | null,
  lm: Landmark[],
  zones: ZoneColors
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  // Фото рисуем в тот же холст — иначе режимы смешивания не видят кожу
  if (image) ctx.drawImage(image, 0, 0, w, h);
  if (!zones.lips && !zones.eyes && !zones.cheeks) return;

  const pt = (i: number): P => ({ x: lm[i].x * w, y: lm[i].y * h });
  const faceW = dist(pt(234), pt(454));

  if (zones.cheeks) {
    const mask = makeLayer(w, h, (m) => {
      for (const { cheek, edge } of CHEEKS) {
        const c = pt(cheek);
        const e = pt(edge);
        // Яблочко щеки → вверх к виску: несколько перекрывающихся пятен дают вытянутый мазок
        for (const [t, rx, ry, a] of [
          [0.05, 0.085, 0.06, 1],
          [0.3, 0.09, 0.055, 0.85],
          [0.55, 0.07, 0.045, 0.6]
        ] as const) {
          const cx = c.x + (e.x - c.x) * t;
          const cy = c.y + (e.y - c.y) * t - faceW * (0.01 + t * 0.07);
          m.globalAlpha = a;
          m.beginPath();
          m.ellipse(cx, cy, faceW * rx, faceW * ry, Math.atan2(e.y - c.y, e.x - c.x) - 0.3 * Math.sign(e.x - c.x), 0, Math.PI * 2);
          m.fill();
        }
        m.globalAlpha = 1;
      }
    });
    blend(ctx, tint(soften(mask, faceW * 0.07), zones.cheeks), [
      // "color" переносит оттенок румян на кожу (как у губ), multiply даёт лёгкую плотность
      ["color", 0.4],
      ["multiply", 0.35]
    ]);
  }

  if (zones.eyes) {
    const mask = makeLayer(w, h, (m) => {
      for (const eye of EYES) {
        const lid = eye.lid.map(pt);
        // Обратный путь — между веком и бровью (до складки), у внешнего угла чуть шире
        const crease = eye.toBrow.map(([a, b], i) => {
          const t = 0.5 + (i / (eye.toBrow.length - 1)) * 0.12;
          return lerp(pt(a), pt(b), t);
        });
        m.beginPath();
        m.moveTo(lid[0].x, lid[0].y);
        for (const p of lid.slice(1)) m.lineTo(p.x, p.y);
        for (const p of crease) m.lineTo(p.x, p.y);
        m.closePath();
        m.fill();
      }
    });
    // Градиент: плотнее у линии ресниц, к складке сходит на нет
    const lidY = (pt(159).y + pt(386).y) / 2;
    const browY = (pt(52).y + pt(282).y) / 2;
    const shaped = fadeVertical(mask, lidY, browY);
    blend(ctx, tint(soften(shaped, faceW * 0.022), zones.eyes), [
      ["multiply", 0.45],
      ["soft-light", 0.25]
    ]);
  }

  if (zones.lips) {
    const mask = makeLayer(w, h, (m) => {
      m.beginPath();
      polygon(m, LIPS_OUTER.map(pt));
      polygon(m, LIPS_INNER.map(pt));
      m.fill("evenodd");
    });
    const soft = soften(mask, faceW * 0.006);
    // "color" меняет оттенок, сохраняя текстуру губ; multiply добавляет плотности
    blend(ctx, tint(soft, zones.lips), [
      ["color", 0.55],
      ["multiply", 0.3]
    ]);
  }
}

// ── слои ───────────────────────────────────────────────────────────────

function makeLayer(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#000";
  draw(ctx);
  return c;
}

/**
 * Растушёвка маски: свой размытие (3 прохода box blur ≈ гаусс) по альфа-каналу.
 * Не зависит от ctx.filter, которого нет в Safari на iPhone. Для скорости
 * работаем в уменьшенной копии только той области, где есть маска.
 */
function soften(mask: HTMLCanvasElement, radius: number): HTMLCanvasElement {
  const W = mask.width;
  const H = mask.height;
  const out = document.createElement("canvas");
  out.width = W;
  out.height = H;
  const box = alphaBounds(mask);
  if (!box) return out;

  const r = Math.max(1, radius);
  const pad = Math.ceil(r * 2.5);
  const x0 = Math.max(0, box.x0 - pad);
  const y0 = Math.max(0, box.y0 - pad);
  const x1 = Math.min(W, box.x1 + pad);
  const y1 = Math.min(H, box.y1 + pad);
  const scale = Math.max(1, r / 6); // в уменьшенной копии радиус ~6 px
  const sw = Math.max(1, Math.round((x1 - x0) / scale));
  const sh = Math.max(1, Math.round((y1 - y0) / scale));
  const sr = Math.max(1, Math.round(r / scale));

  const small = document.createElement("canvas");
  small.width = sw;
  small.height = sh;
  const sctx = small.getContext("2d", { willReadFrequently: true })!;
  sctx.imageSmoothingQuality = "high";
  sctx.drawImage(mask, x0, y0, x1 - x0, y1 - y0, 0, 0, sw, sh);
  const img = sctx.getImageData(0, 0, sw, sh);
  const a = new Float32Array(sw * sh);
  for (let i = 0; i < a.length; i++) a[i] = img.data[i * 4 + 3];
  for (let pass = 0; pass < 3; pass++) {
    boxBlur(a, sw, sh, sr, true);
    boxBlur(a, sw, sh, sr, false);
  }
  // Возвращаем плотность центра: размытие «съедает» пик, а нам нужен мягкий край, не бледность
  let peak = 0;
  for (let i = 0; i < a.length; i++) if (a[i] > peak) peak = a[i];
  const gain = peak > 0 ? 255 / peak : 1;
  for (let i = 0; i < a.length; i++) {
    a[i] = Math.min(255, a[i] * gain);
    img.data[i * 4] = 0;
    img.data[i * 4 + 1] = 0;
    img.data[i * 4 + 2] = 0;
    img.data[i * 4 + 3] = a[i];
  }
  sctx.putImageData(img, 0, 0);

  const octx = out.getContext("2d")!;
  octx.imageSmoothingQuality = "high";
  octx.drawImage(small, 0, 0, sw, sh, x0, y0, x1 - x0, y1 - y0);
  return out;
}

/** Скользящее среднее по строкам (horizontal) или столбцам. */
function boxBlur(a: Float32Array, w: number, h: number, r: number, horizontal: boolean) {
  const len = horizontal ? w : h;
  const lines = horizontal ? h : w;
  const buf = new Float32Array(len);
  const size = r * 2 + 1;
  for (let line = 0; line < lines; line++) {
    const idx = (i: number) => (horizontal ? line * w + i : i * w + line);
    let sum = 0;
    for (let i = -r; i <= r; i++) sum += a[idx(Math.min(len - 1, Math.max(0, i)))];
    for (let i = 0; i < len; i++) {
      buf[i] = sum / size;
      const add = Math.min(len - 1, i + r + 1);
      const sub = Math.max(0, i - r);
      sum += a[idx(add)] - a[idx(sub)];
    }
    for (let i = 0; i < len; i++) a[idx(i)] = buf[i];
  }
}

function alphaBounds(c: HTMLCanvasElement) {
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  const d = ctx.getImageData(0, 0, c.width, c.height).data;
  let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
  for (let y = 0; y < c.height; y += 2) {
    for (let x = 0; x < c.width; x += 2) {
      if (d[(y * c.width + x) * 4 + 3] > 0) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  return x1 < 0 ? null : { x0, y0, x1: x1 + 2, y1: y1 + 2 };
}

/** Маска × вертикальный градиент: 100% у века, ~15% у брови. */
function fadeVertical(mask: HTMLCanvasElement, fromY: number, toY: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = mask.width;
  c.height = mask.height;
  const ctx = c.getContext("2d")!;
  ctx.drawImage(mask, 0, 0);
  const g = ctx.createLinearGradient(0, fromY, 0, toY);
  g.addColorStop(0, "rgba(0,0,0,1)");
  g.addColorStop(0.6, "rgba(0,0,0,0.55)");
  g.addColorStop(1, "rgba(0,0,0,0.12)");
  ctx.globalCompositeOperation = "destination-in";
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, c.width, c.height);
  return c;
}

/** Цветной слой по форме маски (с её мягкими краями). */
function tint(mask: HTMLCanvasElement, color: string): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = mask.width;
  c.height = mask.height;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.globalCompositeOperation = "destination-in";
  ctx.drawImage(mask, 0, 0);
  return c;
}

function blend(
  ctx: CanvasRenderingContext2D,
  layer: HTMLCanvasElement,
  passes: [GlobalCompositeOperation, number][]
) {
  for (const [mode, alpha] of passes) {
    ctx.save();
    ctx.globalCompositeOperation = mode;
    ctx.globalAlpha = alpha;
    ctx.drawImage(layer, 0, 0);
    ctx.restore();
  }
}

function polygon(ctx: CanvasRenderingContext2D, pts: P[]) {
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
}

function lerp(a: P, b: P, t: number): P {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function dist(a: P, b: P) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
