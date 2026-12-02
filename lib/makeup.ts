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
        // Центр румян — на скуле, ближе к виску
        const cx = c.x + (e.x - c.x) * 0.25;
        const cy = c.y + (e.y - c.y) * 0.25 - faceW * 0.015;
        // Вытянуто вдоль скулы и чуть вверх к виску
        const angle = Math.atan2(e.y - c.y, e.x - c.x) + (e.x > c.x ? -0.35 : 0.35);
        m.beginPath();
        m.ellipse(cx, cy, faceW * 0.13, faceW * 0.075, angle, 0, Math.PI * 2);
        m.fill();
      }
    });
    blend(ctx, tint(soften(mask, faceW * 0.06), zones.cheeks), [
      ["multiply", 0.32],
      ["soft-light", 0.25]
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
    blend(ctx, tint(soften(mask, faceW * 0.018), zones.eyes), [
      ["multiply", 0.5],
      ["soft-light", 0.2]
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

/** Растушёвка маски. ctx.filter есть не везде (старый Safari) — тогда размываем через уменьшение. */
function soften(mask: HTMLCanvasElement, radius: number): HTMLCanvasElement {
  const r = Math.max(1, radius);
  const out = document.createElement("canvas");
  out.width = mask.width;
  out.height = mask.height;
  const ctx = out.getContext("2d")!;
  if (supportsFilter(ctx)) {
    ctx.filter = `blur(${r.toFixed(1)}px)`;
    ctx.drawImage(mask, 0, 0);
    ctx.filter = "none";
    return out;
  }
  // Запасной вариант: два шага уменьшения и увеличение со сглаживанием
  const k = Math.max(1, r / 2);
  const small = document.createElement("canvas");
  small.width = Math.max(1, Math.round(mask.width / k));
  small.height = Math.max(1, Math.round(mask.height / k));
  const s = small.getContext("2d")!;
  s.imageSmoothingQuality = "high";
  s.drawImage(mask, 0, 0, small.width, small.height);
  const tiny = document.createElement("canvas");
  tiny.width = Math.max(1, Math.round(small.width / 2));
  tiny.height = Math.max(1, Math.round(small.height / 2));
  const t = tiny.getContext("2d")!;
  t.imageSmoothingQuality = "high";
  t.drawImage(small, 0, 0, tiny.width, tiny.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(tiny, 0, 0, out.width, out.height);
  return out;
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

let filterSupport: boolean | null = null;
function supportsFilter(ctx: CanvasRenderingContext2D): boolean {
  if (filterSupport === null) {
    try {
      ctx.filter = "blur(1px)";
      filterSupport = ctx.filter === "blur(1px)";
      ctx.filter = "none";
    } catch {
      filterSupport = false;
    }
  }
  return filterSupport;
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
