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

// ── Носибельность: палитра для гардероба, а не для неоновой вывески ─────────

/** Предел насыщенности (HSL S) для основных цветов по типу сезона. */
function saturationCap(season: string): number {
  if (/^Bright /.test(season)) return 70;
  if (/^Soft /.test(season)) return 40;
  if (/^Light /.test(season)) return 50;
  return 55; // Warm / Cool / Deep
}

/** Сколько ярких акцентов можно оставить чуть ярче предела. */
const MAX_ACCENTS = 2;
const ACCENT_EXTRA = 15;

/** Название под приглушённый цвет: убираем «яркость» и переименовываем самые кричащие. */
function calmName(name: string, zone: "lime" | "sky" | "pink" | null): string {
  const n = name.toLowerCase();
  if (zone === "lime" && /(салат|лайм|кислот|неон|яблок)/.test(n)) return "мох";
  if (zone === "sky" && /(ярк|небесн|голуб|бирюз|неон)/.test(n)) return "серо-голубой";
  if (zone === "pink" && /(ярк|неон|фукси|барби|кислот)/.test(n)) return "пыльная роза";
  // В JS \b не работает с кириллицей — границы слов задаём пробелами/началом строки
  return name
    .replace(/(^|\s)(ярко|кислотно|неоново)-/gi, "$1")
    .replace(/(^|\s)(ярк(ий|ая|ое)|неонов(ый|ая|ое)|кислотн(ый|ая|ое))(?=\s|$)/gi, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Приглушает слишком яркие цвета: основная часть палитры — спокойные сложные
 * оттенки, максимум 2 акцента. Отдельно укрощаются самые «кричащие» зоны:
 * салатовый/лаймовый, ярко-голубой, неоново-розовый.
 */
export function tame(palette: Swatch[], season: string): Swatch[] {
  const cap = saturationCap(season);
  let accents = 0;
  return palette.map((sw) => {
    const { h, s, l } = hexToHsl(sw.hex);
    if (familyOf(sw.hex) === "neutral") return sw;

    let capS = cap;
    let hue = h;
    let hi = 82;
    const lo = 18;
    let zone: "lime" | "sky" | "pink" | null = null;
    // Салатовый, лайм, кислотно-жёлто-зелёный → мох / олива
    if (h >= 65 && h < 115) {
      zone = "lime";
      capS = Math.min(capS, 30);
      hi = 42;
      hue = Math.max(70, h - 15);
    }
    // Ярко-голубой, небесный → серо-голубой, джинсовый
    if (h >= 185 && h < 215) {
      zone = "sky";
      capS = Math.min(capS, 35);
      hi = 62;
    }
    // Неоново-розовый, фуксия → пыльная роза, малина
    if (h >= 310 && h < 345) {
      zone = "pink";
      capS = Math.min(capS, 48);
    }

    // Акцент можно оставить чуть ярче — но не из «кричащих» зон
    const isAccent = !zone && s > capS && accents < MAX_ACCENTS;
    if (isAccent) {
      accents++;
      capS = Math.min(100, capS + ACCENT_EXTRA);
    }

    const ns = Math.min(s, capS);
    const nl = Math.min(hi, Math.max(lo, l));
    if (Math.abs(ns - s) < 1 && Math.abs(nl - l) < 1 && hue === h) return sw;
    const changedALot = s - ns > 20 || hue !== h;
    return {
      hex: hslToHex(hue, ns, nl).toUpperCase(),
      name: calmName(sw.name, changedALot ? zone : null) || sw.name
    };
  });
}
