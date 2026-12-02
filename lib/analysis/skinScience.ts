// Измеримые параметры кожи по замеру пикселей (CIELAB).
//
// ITA (Individual Typology Angle, Chardon и др., 1991) — стандарт дерматологии и косметологии:
//   ITA = arctan((L* − 50) / b*) · 180/π
// Чем больше угол, тем светлее кожа. Стандартные пороги классов:
//   > 55° очень светлая · 41–55° светлая · 28–41° средняя · 10–28° смуглая · −30–10° коричневая · < −30° тёмная
//
// Угол оттенка h° = atan2(b*, a*): больше — желтее (теплее), меньше — краснее/розовее (холоднее).
// Свет при съёмке сдвигает оба числа, поэтому подтон — только подсказка модели, а глубина —
// решение кода (её свет смещает меньше, и при плохом свете мы и так просим переснять).

import type { Depth, SkinSample, Undertone } from "../types";

export function ita(L: number, b: number): number {
  // b* у кожи почти всегда > 0; защищаемся от деления на 0
  const bb = Math.abs(b) < 0.5 ? 0.5 : b;
  return (Math.atan((L - 50) / bb) * 180) / Math.PI;
}

export type ItaClass = "very-light" | "light" | "intermediate" | "tan" | "brown" | "dark";

export function itaClass(angle: number): ItaClass {
  if (angle > 55) return "very-light";
  if (angle > 41) return "light";
  if (angle > 28) return "intermediate";
  if (angle > 10) return "tan";
  if (angle > -30) return "brown";
  return "dark";
}

/** Глубина для палитры: светлая (I–II), средняя (III–IV), глубокая (V–VI). */
export function depthFromIta(angle: number): Depth {
  if (angle > 41) return "light";
  if (angle > 10) return "medium";
  return "deep";
}

/** Подсказка по подтону из угла оттенка кожи. Пороги ориентировочные. */
export function undertoneHint(hueAngle: number): Undertone {
  if (hueAngle >= 60) return "warm";
  if (hueAngle <= 48) return "cool";
  return "neutral";
}

export type SkinMeasure = {
  ita: number;
  itaClass: ItaClass;
  depth: Depth;
  undertoneHint: Undertone;
};

export function measureSkin(skin: SkinSample | null | undefined): SkinMeasure | null {
  if (!skin || !Array.isArray(skin.lab) || skin.lab.length !== 3) return null;
  const [L, , b] = skin.lab;
  if (![L, b, skin.hueAngle].every((v) => typeof v === "number" && Number.isFinite(v))) return null;
  const angle = ita(L, b);
  return {
    ita: Math.round(angle * 10) / 10,
    itaClass: itaClass(angle),
    depth: depthFromIta(angle),
    undertoneHint: undertoneHint(skin.hueAngle)
  };
}

const ITA_RU: Record<ItaClass, string> = {
  "very-light": "очень светлая (I)",
  light: "светлая (II)",
  intermediate: "средняя (III)",
  tan: "смуглая (IV)",
  brown: "коричневая (V)",
  dark: "тёмная (VI)"
};

export function describeMeasure(m: SkinMeasure): string {
  const tone = { warm: "тёплый", cool: "холодный", neutral: "нейтральный" }[m.undertoneHint];
  return `ITA ${m.ita}° → кожа ${ITA_RU[m.itaClass]}, глубина для палитры: ${m.depth}. По углу оттенка подтон скорее ${tone}.`;
}
