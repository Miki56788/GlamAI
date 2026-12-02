// Конфиг «коридоров» цветов для макияжа (Задача 3).
// Меняйте таблицу здесь — код в lib/makeupPalette.ts трогать не нужно.
// Диапазоны должен проверить визажист.
//
// Цвета хранятся в HSL: h — оттенок 0..360, s и l — 0..100.
// Оттенки заданы для средней глубины кожи; для светлой/тёмной кожи
// светлота и насыщенность сдвигаются автоматически (DEPTH_SHIFT).

import type { Depth, Undertone } from "./types";

export type MakeupCategory = "lips" | "cheeks" | "eyes";

export type Shade = { name: string; h: number; s: number; l: number };

export type Corridor = {
  /** Допустимые диапазоны оттенка (hue), включительно. [350, 15] — через 0°. */
  hues: [number, number][];
  /** Ахроматические цвета (серый, серебро, тауп) допустимы — только для век. */
  allowNeutrals?: boolean;
  /** Пределы светлоты, чтобы не было «белых губ» или чёрных румян. */
  lightness: [number, number];
  shades: Shade[];
};

export const MAKEUP_RULES: Record<MakeupCategory, Record<Undertone, Corridor>> = {
  lips: {
    warm: {
      hues: [[0, 28]],
      lightness: [25, 75],
      shades: [
        { name: "коралл", h: 9, s: 72, l: 58 },
        { name: "терракота", h: 14, s: 55, l: 44 },
        { name: "тёплый нюд", h: 18, s: 42, l: 62 },
        { name: "кирпичный", h: 8, s: 55, l: 37 }
      ]
    },
    cool: {
      hues: [[315, 360]],
      lightness: [22, 78],
      shades: [
        { name: "ягодный", h: 335, s: 55, l: 37 },
        { name: "холодный розовый", h: 338, s: 60, l: 62 },
        { name: "розовый нюд", h: 348, s: 35, l: 67 },
        { name: "сливовый", h: 322, s: 38, l: 32 }
      ]
    },
    neutral: {
      hues: [[345, 360], [0, 14]],
      lightness: [25, 75],
      shades: [
        { name: "классический красный", h: 356, s: 70, l: 45 },
        { name: "роза", h: 350, s: 50, l: 58 },
        { name: "нюд", h: 8, s: 30, l: 62 },
        { name: "приглушённая роза", h: 352, s: 32, l: 50 }
      ]
    }
  },
  cheeks: {
    warm: {
      hues: [[5, 35]],
      lightness: [45, 85],
      shades: [
        { name: "персик", h: 22, s: 72, l: 72 },
        { name: "абрикос", h: 28, s: 76, l: 65 },
        { name: "тёплый коралл", h: 12, s: 65, l: 67 }
      ]
    },
    cool: {
      hues: [[300, 360]],
      lightness: [45, 88],
      shades: [
        { name: "нежно-розовый", h: 345, s: 62, l: 78 },
        { name: "лиловый", h: 310, s: 30, l: 70 },
        { name: "холодный розовый", h: 335, s: 50, l: 68 }
      ]
    },
    neutral: {
      hues: [[340, 360], [0, 18]],
      lightness: [45, 85],
      shades: [
        { name: "розово-персиковый", h: 6, s: 56, l: 72 },
        { name: "пыльная роза", h: 350, s: 30, l: 64 }
      ]
    }
  },
  eyes: {
    warm: {
      hues: [[18, 80]],
      allowNeutrals: false,
      lightness: [15, 80],
      shades: [
        { name: "коричневый", h: 25, s: 40, l: 34 },
        { name: "бронза", h: 30, s: 50, l: 40 },
        { name: "золото", h: 42, s: 60, l: 56 },
        { name: "оливковый", h: 68, s: 34, l: 37 }
      ]
    },
    cool: {
      hues: [[200, 330]],
      allowNeutrals: true,
      lightness: [12, 82],
      shades: [
        { name: "серо-коричневый", h: 20, s: 12, l: 40 },
        { name: "сливовый", h: 300, s: 25, l: 32 },
        { name: "серебристый", h: 220, s: 8, l: 74 },
        { name: "тёмно-синий", h: 225, s: 45, l: 24 }
      ]
    },
    neutral: {
      hues: [[15, 50], [270, 300]],
      allowNeutrals: true,
      lightness: [15, 90],
      shades: [
        { name: "коричневый", h: 25, s: 30, l: 35 },
        { name: "лиловый", h: 285, s: 22, l: 55 },
        { name: "шампань", h: 38, s: 40, l: 80 }
      ]
    }
  }
};

/** Глубина кожи меняет светлоту: светлая кожа → нежнее и светлее, тёмная → глубже и насыщеннее. */
export const DEPTH_SHIFT: Record<Depth, { l: number; s: number }> = {
  light: { l: +8, s: -8 },
  medium: { l: 0, s: 0 },
  deep: { l: -10, s: +8 }
};

/** Базовые нейтральные цвета гардероба — работают для любого цветотипа; оттенок чуть подстраиваем под подтон. */
export const BASICS: Record<Undertone, { name: string; hex: string }[]> = {
  warm: [
    { name: "бежевый", hex: "#d6c1a1" },
    { name: "тёплый серый", hex: "#8c857b" },
    { name: "тёмно-синий", hex: "#2b3550" },
    { name: "шоколадный", hex: "#3e2c23" },
    { name: "слоновая кость", hex: "#f3ead8" }
  ],
  cool: [
    { name: "серо-бежевый", hex: "#c9c0b6" },
    { name: "серый", hex: "#8a8d93" },
    { name: "тёмно-синий", hex: "#1f2a44" },
    { name: "чёрный", hex: "#16161a" },
    { name: "белый", hex: "#f7f7f5" }
  ],
  neutral: [
    { name: "бежевый", hex: "#d2c3ae" },
    { name: "серый", hex: "#8b8a88" },
    { name: "тёмно-синий", hex: "#25304a" },
    { name: "графит", hex: "#2e2d2f" },
    { name: "молочный", hex: "#f4efe6" }
  ]
};
