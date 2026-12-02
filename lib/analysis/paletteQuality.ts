// Страховка качества палитры одежды: разные семейства цветов, мало нейтральных,
// без почти одинаковых оттенков. Нейтральные (бежевый, серый, коричневый) уже
// показаны в «Базовых», поэтому в палитре их максимум 2.
// Если модель выдала скучную палитру — добираем цвета из таблицы сезона.

import type { Swatch } from "../types";
import { hexToHsl, hslToHex } from "../makeupPalette";

export const PALETTE_SIZE = 12;
const MAX_NEUTRALS = 2;
/** Минимальная разница между цветами (евклидово расстояние в RGB, 0..441) */
const MIN_DISTANCE = 26;

export type Family =
  | "neutral"
  | "red-pink"
  | "coral-orange"
  | "yellow-gold"
  | "green"
  | "teal"
  | "blue"
  | "purple";

export function familyOf(hex: string): Family {
  const { h, s, l } = hexToHsl(hex);
  // Серые/бежевые/белые/чёрные и приглушённые коричневые — нейтральные
  if (s < 15 || l < 12 || l > 93) return "neutral";
  if (h >= 15 && h < 50 && s < 45 && l < 85) return "neutral"; // беж, кэмел, тауп, шоколад, песочный
  if (h >= 345 || h < 15) return "red-pink";
  if (h < 40) return "coral-orange";
  if (h < 70) return "yellow-gold";
  if (h < 165) return "green";
  if (h < 200) return "teal";
  if (h < 255) return "blue";
  if (h < 300) return "purple";
  return "red-pink"; // 300–345: фуксия, малина
}

function rgb(hex: string): [number, number, number] {
  const v = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16)) as [number, number, number];
}

export function distance(a: string, b: string): number {
  const [r1, g1, b1] = rgb(a);
  const [r2, g2, b2] = rgb(b);
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}

function validHex(hex: unknown): hex is string {
  return typeof hex === "string" && /^#?[0-9a-fA-F]{6}$/.test(hex.trim());
}

/**
 * Собирает палитру из 12 цветов: сначала цвета модели (порядок «лучшие первыми»
 * сохраняется), отбрасывая лишние нейтральные и дубли; затем добирает из таблицы,
 * отдавая приоритет семействам, которых ещё нет.
 */
export function diversify(modelPalette: unknown, fallback: Swatch[]): Swatch[] {
  const out: Swatch[] = [];
  let neutrals = 0;

  const tryAdd = (s: Swatch, minDist = MIN_DISTANCE, neutralCap = MAX_NEUTRALS): boolean => {
    if (out.length >= PALETTE_SIZE) return false;
    if (out.some((o) => distance(o.hex, s.hex) < minDist)) return false;
    if (out.some((o) => o.name.toLowerCase() === s.name.toLowerCase())) return false;
    const fam = familyOf(s.hex);
    if (fam === "neutral") {
      if (neutrals >= neutralCap) return false;
      neutrals++;
    }
    out.push(s);
    return true;
  };

  const fromModel: Swatch[] = Array.isArray(modelPalette)
    ? modelPalette
        .filter((s): s is Swatch => !!s && validHex((s as Swatch).hex))
        .map((s) => ({
          hex: "#" + s.hex.trim().replace("#", "").toUpperCase(),
          name: typeof s.name === "string" && s.name.trim() ? s.name.trim() : s.hex
        }))
    : [];
  fromModel.forEach((s) => tryAdd(s));

  // Добор: сначала новые семейства, потом остальное
  const have = () => new Set(out.map((s) => familyOf(s.hex)));
  fallback.filter((s) => !have().has(familyOf(s.hex))).forEach((s) => tryAdd(s));
  fallback.forEach((s) => tryAdd(s));

  // Если всё ещё меньше 12 — мягче: разрешаем ещё один нейтральный и более близкие оттенки
  const pool = [...fromModel, ...fallback];
  pool.forEach((s) => tryAdd(s, 14, MAX_NEUTRALS + 1));
  pool.forEach((s) => tryAdd(s, 6, PALETTE_SIZE));

  return out;
}

/** Сколько разных цветовых семейств (без нейтральных) — для тестов и логов. */
export function familyCount(palette: Swatch[]): number {
  return new Set(palette.map((s) => familyOf(s.hex)).filter((f) => f !== "neutral")).size;
}

// ── Носибельность: яркие цвета остаются чистыми, но их немного ──────────────

/** Яркий цвет: насыщенный и средней светлоты (фуксия, ярко-зелёный, кобальт…). */
export function isBright(hex: string): boolean {
  if (familyOf(hex) === "neutral") return false;
  const { s, l } = hexToHsl(hex);
  return s >= 65 && l >= 30 && l <= 72;
}

/** Сколько ярких цветов допустимо в 12 по типу сезона. */
export function brightLimit(season: string): number {
  if (/^Bright /.test(season)) return 5;
  if (/^Soft /.test(season)) return 2;
  return 3; // Warm / Cool / Deep / Light
}

/**
 * Яркие цвета не приглушаем (иначе они становятся грязными) — ограничиваем их
 * количество. Лишние яркие заменяем спокойными цветами из таблицы сезона,
 * сохраняя порядок. Только «неон» (S≈100) чуть успокаиваем, оставляя чистым.
 */
export function tame(palette: Swatch[], season: string, fallback: Swatch[] = []): Swatch[] {
  const limit = brightLimit(season);
  let bright = 0;
  const out: Swatch[] = [];
  const used = new Set<string>();
  // Замены — спокойные, но цветные (нейтральные уже есть в «Базовых»)
  const calm = fallback.filter((f) => !isBright(f.hex) && familyOf(f.hex) !== "neutral");
  const all = palette.map((p) => p.name.toLowerCase());
  const take = () => {
    while (calm.length) {
      const c = calm.shift()!;
      if (used.has(c.hex) || all.includes(c.name.toLowerCase())) continue;
      if (out.some((o) => distance(o.hex, c.hex) < 26 || o.name === c.name)) continue;
      return c;
    }
    return null;
  };

  for (const sw of palette) {
    let item = sw;
    const { h, s, l } = hexToHsl(sw.hex);
    // Неон → чистый, но не кислотный: снижаем насыщенность чуть-чуть, светлоту не трогаем
    if (s > 92 && l > 40 && l < 62) item = { hex: hslToHex(h, 82, l).toUpperCase(), name: sw.name };
    if (isBright(item.hex)) {
      if (bright >= limit) {
        const repl = take();
        if (repl) item = repl;
      } else bright++;
    }
    used.add(item.hex);
    out.push(item);
  }
  return out;
}
