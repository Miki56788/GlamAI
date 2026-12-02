// Таблица палитр одежды по сезонам (Задача 1, п.3: модель не выбирает цвета сама).
// Порядок важен: первые 6 — «Лучшие», следующие 6 — «Хорошие».
// «Осторожно у лица» = первые 6 цветов противоположного сезона
// (светлый ↔ глубокий, тёплый ↔ холодный, яркий ↔ мягкий).
// Таблицу стоит сверить с визажистом.

import type { AnalysisResult, Depth, Swatch, Undertone } from "../types";

type Row = [hex: string, name: string];

const P: Record<string, Row[]> = {
  "Bright Spring": [
    ["#FF6B4A", "яркий коралл"], ["#2DD4BF", "бирюзовый"], ["#FFD23F", "солнечно-жёлтый"],
    ["#EC4899", "тёплая фуксия"], ["#1E88E5", "ярко-синий"], ["#4CAF50", "травяной зелёный"],
    ["#FF8F3F", "мандариновый"], ["#7B61FF", "фиалковый"], ["#E63946", "маковый красный"],
    ["#1B4F9C", "морской синий"], ["#F5EFE0", "тёплый белый"], ["#C8A165", "светлый кэмел"]
  ],
  "Warm Spring": [
    ["#FB923C", "абрикосовый"], ["#E0A526", "золотисто-жёлтый"], ["#7CB342", "салатовый"],
    ["#EF5B3B", "томатный"], ["#14B8A6", "тёплая бирюза"], ["#F4A582", "персиковый"],
    ["#B45309", "карамельный"], ["#2A9D8F", "морская волна"], ["#5B8C3A", "весенняя зелень"],
    ["#D9B26A", "золотистый беж"], ["#8B5A2B", "молочный шоколад"], ["#FEF3C7", "сливочный"]
  ],
  "Light Spring": [
    ["#FFB38A", "светлый персик"], ["#9EE6C9", "мятный"], ["#FDE68A", "лимонный крем"],
    ["#FDA4AF", "розовый коралл"], ["#8FD3F4", "небесно-голубой"], ["#F9C784", "светлое золото"],
    ["#B5E48C", "светлый салатовый"], ["#7FC8C0", "светлая бирюза"], ["#F7CAC9", "нежно-розовый"],
    ["#E8B4A0", "светлый абрикос"], ["#C9B79C", "светлый бежевый"], ["#FFF6E5", "тёплая слоновая кость"]
  ],
  "Light Summer": [
    ["#A7C7E7", "незабудка"], ["#DDD6FE", "лавандовый"], ["#FBCFE8", "пудрово-розовый"],
    ["#B8E0D2", "холодная мята"], ["#C7D2FE", "перванш"], ["#E5B3C4", "розово-лиловый"],
    ["#8FA6CB", "васильковый"], ["#C3B1E1", "светлая сирень"], ["#9DB4C0", "серо-голубой"],
    ["#BAE6FD", "светло-голубой"], ["#D6D3D1", "светло-серый"], ["#F2F2F7", "мягкий белый"]
  ],
  "Cool Summer": [
    ["#F472B6", "холодный розовый"], ["#3A8D8C", "нефритовый"], ["#4A90C2", "средний синий"],
    ["#B03A6E", "малиновый"], ["#A78BFA", "лиловый"], ["#1E3A8A", "тёмно-синий"],
    ["#7E3F8F", "сливовый"], ["#64748B", "сланцевый"], ["#2F5D62", "тёмная бирюза"],
    ["#C9A0DC", "орхидея"], ["#94A3B8", "серо-голубой"], ["#E5E7EB", "холодный светло-серый"]
  ],
  "Soft Summer": [
    ["#9F8FB8", "пыльная сирень"], ["#5E8C8A", "приглушённый бирюзовый"], ["#B5838D", "пыльная роза"],
    ["#7F9CB0", "дымчато-голубой"], ["#8C4A5E", "приглушённая малина"], ["#8FA58F", "шалфейный"],
    ["#3F5873", "джинсовый"], ["#6D7F8C", "серо-синий"], ["#C4B5C9", "дымчатая лаванда"],
    ["#A8A29E", "тауп"], ["#4B5563", "графитовый"], ["#D4C8BE", "розовато-бежевый"]
  ],
  "Soft Autumn": [
    ["#C87854", "мягкая терракота"], ["#5D8A89", "приглушённый тил"], ["#9CA987", "шалфей"],
    ["#B08968", "верблюжий"], ["#C2978F", "пыльный персик"], ["#B9A44C", "мягкая горчица"],
    ["#8A9A5B", "оливковый"], ["#A86B4C", "корица"], ["#D4A373", "тёплый песочный"],
    ["#6B7F7A", "зеленовато-серый"], ["#7D6B57", "тёплый тауп"], ["#E6CCB2", "сливочный беж"]
  ],
  "Warm Autumn": [
    ["#EA580C", "тыквенный"], ["#CA8A04", "горчичный"], ["#4D7C0F", "оливковый"],
    ["#B5371F", "ржаво-красный"], ["#1F5F5B", "петроль"], ["#E07A5F", "терракотовый"],
    ["#92400E", "корица"], ["#D4A017", "золото"], ["#9A3412", "кирпичный"],
    ["#556B2F", "хаки"], ["#8B5E34", "коньячный"], ["#F1E0C5", "тёплый кремовый"]
  ],
  "Deep Autumn": [
    ["#8B2E16", "красное дерево"], ["#134E4A", "тёмный петроль"], ["#1F4D2E", "хвойный"],
    ["#A16207", "бронзовый"], ["#9B2226", "бордо"], ["#C2410C", "жжёный оранжевый"],
    ["#4A1E3F", "баклажан"], ["#5C6B2E", "оливка"], ["#B8860B", "тёмное золото"],
    ["#3F2A1E", "горький шоколад"], ["#3B3B2E", "тёмный хаки"], ["#E9D8A6", "тёплый кремовый"]
  ],
  "Deep Winter": [
    ["#1D3FA6", "королевский синий"], ["#047857", "изумрудный"], ["#BE185D", "фуксия"],
    ["#B91C1C", "вишнёво-красный"], ["#581C87", "тёмный фиолетовый"], ["#1E293B", "чёрно-синий"],
    ["#6D0F2A", "винный"], ["#0E7490", "глубокая бирюза"], ["#5B21B6", "аметист"],
    ["#111111", "чёрный"], ["#374151", "угольно-серый"], ["#F8FAFC", "чистый белый"]
  ],
  "Cool Winter": [
    ["#1E40AF", "сапфировый"], ["#DB2777", "холодная фуксия"], ["#047857", "изумрудный"],
    ["#C8102E", "холодный красный"], ["#7E22CE", "пурпурный"], ["#0E9AA7", "ледяная бирюза"],
    ["#BE123C", "малиновый"], ["#1E1B4B", "полночно-синий"], ["#E0E7FF", "ледяной лавандовый"],
    ["#16161D", "чёрный"], ["#9CA3AF", "холодный серый"], ["#F8FAFC", "белоснежный"]
  ],
  "Bright Winter": [
    ["#2563EB", "ярко-синий"], ["#EC4899", "яркая фуксия"], ["#10B981", "изумрудно-зелёный"],
    ["#E11D48", "алый"], ["#7C3AED", "яркий фиолетовый"], ["#06B6D4", "ярко-бирюзовый"],
    ["#C026D3", "маджента"], ["#FACC15", "лимонный"], ["#1D4ED8", "кобальт"],
    ["#111827", "чёрный"], ["#6B7280", "стальной серый"], ["#F8FAFC", "чистый белый"]
  ]
};

const OPPOSITE: Record<string, string> = {
  "Light Spring": "Deep Winter",
  "Deep Winter": "Light Spring",
  "Light Summer": "Deep Autumn",
  "Deep Autumn": "Light Summer",
  "Warm Spring": "Cool Winter",
  "Cool Winter": "Warm Spring",
  "Warm Autumn": "Cool Summer",
  "Cool Summer": "Warm Autumn",
  "Bright Spring": "Soft Summer",
  "Soft Summer": "Bright Spring",
  "Bright Winter": "Soft Autumn",
  "Soft Autumn": "Bright Winter"
};

export const SEASON_NAMES = Object.keys(P);

const toSwatch = ([hex, name]: Row): Swatch => ({ hex, name });

export function paletteFor(season: string): Swatch[] {
  return (P[season] ?? []).map(toSwatch);
}

export function cautionFor(season: string): Swatch[] {
  const opp = OPPOSITE[season];
  return opp ? P[opp].slice(0, 6).map(toSwatch) : [];
}

export function metalsFor(undertone: Undertone, season: string): AnalysisResult["metals"] {
  if (undertone === "warm") return ["gold"];
  if (undertone === "cool") return ["silver"];
  return /^Soft /.test(season) ? ["rose-gold", "gold", "silver"] : ["silver", "gold"];
}

/**
 * Сезон из измеренных параметров — правило, а не «мнение» модели.
 * Глубина решает светлые/глубокие сезоны, дальше — насыщенность и контраст.
 */
export function seasonFromParams(p: {
  undertone: Undertone;
  depth: Depth;
  contrast: "low" | "medium" | "high";
  saturation: "soft" | "clear";
}): string {
  const { undertone: u, depth: d, contrast: c, saturation: s } = p;
  if (d === "light") {
    if (u === "warm") return "Light Spring";
    if (u === "cool") return "Light Summer";
    return s === "clear" ? "Light Spring" : "Light Summer";
  }
  if (d === "deep") {
    if (u === "warm") return "Deep Autumn";
    if (u === "cool") return "Deep Winter";
    return s === "clear" || c === "high" ? "Deep Winter" : "Deep Autumn";
  }
  if (u === "warm") {
    if (s === "clear") return c === "high" ? "Bright Spring" : "Warm Spring";
    return c === "low" ? "Soft Autumn" : "Warm Autumn";
  }
  if (u === "cool") {
    if (s === "clear") return c === "high" ? "Bright Winter" : "Cool Winter";
    return c === "low" ? "Soft Summer" : "Cool Summer";
  }
  // neutral
  if (s === "clear") return c === "high" ? "Bright Winter" : "Bright Spring";
  return c === "low" ? "Soft Summer" : "Soft Autumn";
}
