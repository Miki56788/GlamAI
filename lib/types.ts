export type Questionnaire = {
  eyeColor: string;
  hairColor: string;
  sunReaction: string;
  preferences?: string;
};

export type Swatch = { hex: string; name: string };

export type Undertone = "warm" | "cool" | "neutral";
export type Depth = "light" | "medium" | "deep";

/** Замер кожи кодом по пикселям щёк и лба (передаётся модели вместе с фото). */
export type SkinSample = {
  hex: string;
  /** CIE L*a*b*: L — светлота 0..100, a — красный/зелёный, b — жёлтый/синий */
  lab: [number, number, number];
  /** atan2(b, a) в градусах: выше — желтее/теплее, ниже — розовее/холоднее */
  hueAngle: number;
};

export type LightCheck = { luma: number; tooDark: boolean; tooYellow: boolean };

export type AnalysisResult = {
  season: string;
  undertone: Undertone;
  contrast: "low" | "medium" | "high";
  saturation: "soft" | "clear";
  /** Глубина кожи. Старые ответы её не содержат — тогда берём из сезона (см. lib/makeupPalette). */
  depth?: Depth;
  /** Уверенность модели 0..1. Низкая → предлагаем переснять при дневном свете. */
  confidence?: number;
  palette: Swatch[];
  avoid: Swatch[];
  metals: ("gold" | "silver" | "rose-gold")[];
  makeup: { day: string; evening: string };
  explanation: string;
  /** Какая модель сделала анализ (для сравнения в Задаче 1) */
  provider?: string;
};

export type ChatMessage = { role: "user" | "assistant"; content: string };
