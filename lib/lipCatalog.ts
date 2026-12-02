// Каталог помад для страницы «Примерь помаду» (/lipstick).
//
// На сайте показываем нейтральные названия (без брендов). Реальная помада
// (ref) видна только в тестовом режиме: /lipstick?test=1 — чтобы сверить
// примерку с настоящей помадой в магазине.
// Цвета — средний цвет свотча с сайта бренда (приблизительно: финиш и
// плотность на экране не передаются).

import { hexToHsl } from "./makeupPalette";

export type Finish = "satin" | "matte" | "gloss";

export type LipShade = {
  id: string;
  hex: string;
  finish: Finish;
  /** Реальный продукт — только для тестового режима */
  ref: { brand: string; line: string; shade: string };
};

const LINE = { brand: "L'Oréal Paris", line: "Colour Riche Satin" };

/** Заполняется из свотчей сайта бренда: [номер и название оттенка, hex] */
const COLOUR_RICHE: [string, string][] = [
  // данные добавляются сюда
];

export const LIP_CATALOG: LipShade[] = COLOUR_RICHE.map(([shade, hex]) => ({
  id: "cr-" + shade.split(" ")[0],
  hex: hex.toUpperCase(),
  finish: "satin",
  ref: { ...LINE, shade }
}));

/** Нейтральное описание оттенка по цвету: «ягодный», «тёплый нюд» и т.п. */
export function describeShade(hex: string): string {
  const { h, s, l } = hexToHsl(hex);
  const warm = h >= 5 && h < 45;
  if (l > 62 && s < 55) return warm ? "тёплый нюд" : "розовый нюд";
  if (l < 28) return h >= 280 || h < 5 ? "тёмная слива" : "шоколадный";
  if (h >= 280 && h < 335) return l < 42 ? "ягодный" : "фуксия";
  if (h >= 335 || h < 5) {
    if (s < 40) return "пыльная роза";
    if (l > 55) return "розовый";
    return s > 60 ? "красный" : "малиновый";
  }
  if (h >= 5 && h < 20) return l > 50 ? "коралловый" : s > 55 ? "тёплый красный" : "терракотовый";
  if (h >= 20 && h < 45) return l > 50 ? "персиковый" : "карамельный";
  return "оттенок";
}

/** Публичное название без бренда: «Ягодный №07» */
export function publicName(shade: LipShade, index: number): string {
  const d = describeShade(shade.hex);
  return d.charAt(0).toUpperCase() + d.slice(1) + " №" + String(index + 1).padStart(2, "0");
}
