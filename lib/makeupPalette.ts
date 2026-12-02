// Логика палитр макияжа (Задача 3): цветотип выбирает оттенок, категория задаёт,
// какие цвета вообще допустимы. TS-версия прототипа makeup_palette.py
// (recommend / filter_catalog). Таблица правил — в lib/makeupRules.ts.

import type { Depth, Swatch, Undertone } from "./types";
import {
  BASICS,
  DEPTH_SHIFT,
  MAKEUP_RULES,
  type Corridor,
  type MakeupCategory
} from "./makeupRules";

export type { MakeupCategory } from "./makeupRules";

export const MAKEUP_CATEGORIES: MakeupCategory[] = ["lips", "cheeks", "eyes"];

/** Насыщенность (HSL), ниже которой цвет считаем ахроматическим (серый, тауп, серебро). */
const NEUTRAL_SATURATION = 22;

/** Глубина кожи: из ответа модели, иначе — из названия сезона. */
export function resolveDepth(season: string, depth?: Depth | null): Depth {
  if (depth === "light" || depth === "medium" || depth === "deep") return depth;
  if (/^Light /.test(season)) return "light";
  if (/^Deep /.test(season)) return "deep";
  return "medium";
}

/** Подтон из ответа модели; неожиданное значение («Neutral», пусто) → neutral, чтобы не падать. */
export function resolveUndertone(u: unknown): Undertone {
  const v = typeof u === "string" ? u.trim().toLowerCase() : "";
  return v === "warm" || v === "cool" ? v : "neutral";
}

/** Рекомендованные оттенки для каждой категории (губы, щёки, веки). */
export function recommend(
  undertoneRaw: Undertone,
  depth: Depth
): Record<MakeupCategory, Swatch[]> {
  const undertone = resolveUndertone(undertoneRaw);
  const shift = DEPTH_SHIFT[depth] ?? DEPTH_SHIFT.medium;
  const out = {} as Record<MakeupCategory, Swatch[]>;
  for (const cat of MAKEUP_CATEGORIES) {
    const corridor = MAKEUP_RULES[cat][undertone];
    out[cat] = corridor.shades.map((s) => {
      // ±1 — запас на округление при переводе в hex
      const l = clamp(s.l + shift.l, corridor.lightness[0] + 1, corridor.lightness[1] - 1);
      // Ахроматические оттенки (тауп, серебро) остаются ахроматическими,
      // хроматические не «выцветают» в серый при сдвиге на светлую кожу
      const sat =
        s.s < NEUTRAL_SATURATION
          ? s.s
          : clamp(s.s + shift.s, NEUTRAL_SATURATION + 3, 100);
      return { name: s.name, hex: hslToHex(s.h, sat, l) };
    });
  }
  return out;
}

/** Попадает ли цвет в коридор категории для данного подтона. */
export function inCorridor(hex: string, category: MakeupCategory, undertone: Undertone): boolean {
  return fitsCorridor(hex, MAKEUP_RULES[category][resolveUndertone(undertone)]);
}

/**
 * Фильтр каталога бренда (идея с QR-кодом на стенде): сверху — оттенки,
 * которые попадают в коридор человека, остальные можно примерить по желанию.
 */
export function filterCatalog<T extends Swatch>(
  catalog: T[],
  category: MakeupCategory,
  undertone: Undertone
): { recommended: T[]; others: T[] } {
  const recommended: T[] = [];
  const others: T[] = [];
  for (const item of catalog) {
    (inCorridor(item.hex, category, undertone) ? recommended : others).push(item);
  }
  return { recommended, others };
}

/** Базовые нейтральные цвета гардероба под подтон. */
export function basicsFor(undertone: Undertone): Swatch[] {
  return BASICS[resolveUndertone(undertone)];
}

/** Короткий текст про макияж из таблицы (используется, когда модель не пишет его сама). */
export function makeupText(undertone: Undertone, depth: Depth): { day: string; evening: string } {
  const r = recommend(undertone, depth);
  const n = (c: MakeupCategory, i: number) => r[c][Math.min(i, r[c].length - 1)].name;
  return {
    day: `Румяна: ${n("cheeks", 0)}. Губы: ${n("lips", 2)} или ${n("lips", 0)}. Веки: лёгкий ${n("eyes", 0)}.`,
    evening: `Губы: ${n("lips", 1)} или ${n("lips", 3)}. Веки: ${n("eyes", 1)} с акцентом ${n("eyes", 2)}. Румяна: ${n("cheeks", 1)}.`
  };
}

// ── цветовые утилиты ────────────────────────────────────────────────

function fitsCorridor(hex: string, c: Corridor): boolean {
  const { h, s, l } = hexToHsl(hex);
  if (l < c.lightness[0] || l > c.lightness[1]) return false;
  if (s < NEUTRAL_SATURATION) return !!c.allowNeutrals;
  return c.hues.some(([a, b]) => (a <= b ? h >= a && h <= b : h >= a || h <= b));
}

export function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const v = hex.replace("#", "");
  const r = parseInt(v.slice(0, 2), 16) / 255;
  const g = parseInt(v.slice(2, 4), 16) / 255;
  const b = parseInt(v.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) h = ((b - r) / d + 2) * 60;
    else h = ((r - g) / d + 4) * 60;
  }
  return { h, s: s * 100, l: l * 100 };
}

export function hslToHex(h: number, s: number, l: number): string {
  const S = s / 100;
  const L = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = S * Math.min(L, 1 - L);
  const f = (n: number) => L - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return (
    "#" +
    [f(0), f(8), f(4)]
      .map((x) => Math.round(x * 255).toString(16).padStart(2, "0"))
      .join("")
  );
}

function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v));
}
