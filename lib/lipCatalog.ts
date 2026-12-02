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
// Источник: lorealparisusa.com, страница Colour Riche Satin Lipstick (свотчи), декабрь 2026.
const COLOUR_RICHE: [string, string][] = [
  ["135 Ballerina Shoes", "#E86B9E"],
  ["300 Le Rouge Paris", "#BA1A2F"],
  ["601 Worth It", "#D57A75"],
  ["635 Worth It Medium", "#A45354"],
  ["120 Rouge St. Germain", "#AB0016"],
  ["124 S'il Vous Plait", "#600E37"],
  ["125 Maison Marais", "#D32318"],
  ["127 Paris.NY", "#690530"],
  ["129 Montmartre", "#C5717E"],
  ["137 Berry Parisienne", "#A62669"],
  ["140 Mauved", "#C26D79"],
  ["165 Tickled Pink", "#C88DAD"],
  ["175 I Pink You're Cute", "#F67C8B"],
  ["180 Pink Flamingo", "#F51999"],
  ["185 Miss Magenta", "#90072C"],
  ["236 Organza", "#AB5763"],
  ["251 Wisteria Rose", "#C93237"],
  ["254 Everbloom", "#C01752"],
  ["260 Raspberry Rush", "#E9003D"],
  ["262 Fresh As A Rose", "#C80043"],
  ["297 Red Passion", "#C30015"],
  ["303 Blazing Lava", "#6B1311"],
  ["317 Ruby Flame", "#8D101E"],
  ["350 British Red", "#CE1B22"],
  ["410 Volcanic", "#D93A37"],
  ["417 Peach Fuzz", "#B5533F"],
  ["444 Tropical Coral", "#B84A4C"],
  ["560 Saucy Mauve", "#882F43"],
  ["580 Peony Pink", "#994D65"],
  ["590 Blushing Berry", "#A33750"],
  ["620 Mica", "#8C5458"],
  ["752 Classic Wine", "#A51734"],
  ["754 Sugar Plum", "#AC3D60"],
  ["755 Spiced Cider", "#8E3F3E"],
  ["760 Silverstone", "#8D5248"],
  ["762 Divine Wine", "#7C3C3F"],
  ["766 Plum Explosion", "#920229"],
  ["799 Caramel Latte", "#B5816E"],
  ["800 Fairest Nude", "#B3857D"],
  ["805 Golden Splendor", "#8B524B"],
  ["810 Sandstone", "#7D2D2D"],
  ["815 Ginger Spice", "#6E3124"],
  ["825 Bronzine", "#683527"],
  ["835 Bronze Coin", "#824A33"],
  ["839 Cinnamon Toast", "#953E32"],
  ["840 Nature's Blush", "#9D6053"],
  ["843 Toasted Almond", "#B3715F"],
  ["850 Brazil Nut", "#894D3E"],
  ["857 Sunwash", "#804E43"],
  ["860 Spice", "#42211C"],
  ["892 Raisin Rapture", "#8D3033"],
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
