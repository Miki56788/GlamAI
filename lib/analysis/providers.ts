// Анализ цветотипа двумя моделями (Задача 1). Переключатель — ANALYSIS_PROVIDER в .env.
// Только сервер: здесь читаются ключи API.

import OpenAI from "openai";
import type { AnalysisResult, Depth, Questionnaire, SkinSample, Undertone } from "../types";
import { makeupText } from "../makeupPalette";
import { cautionFor, metalsFor, paletteFor, seasonFromParams, SEASON_NAMES } from "./seasonPalettes";
import { seasonsInFamily, familyOf as seasonFamily } from "../seasons";
import { describeMeasure, measureSkin } from "./skinScience";
import { diversify, tame } from "./paletteQuality";

export type Provider = "openai" | "claude";

export type AnalysisInput = {
  image: string; // data URL
  questionnaire?: Partial<Questionnaire> | null;
  skin?: SkinSample | null;
};

export type AnalysisMeta = {
  provider: Provider;
  model: string;
  ms: number;
  usage?: { input_tokens: number; output_tokens: number };
};

export const OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-4o";
export const CLAUDE_MODEL = process.env.CLAUDE_MODEL || "claude-sonnet-5-5";

export function defaultProvider(): Provider {
  const p = (process.env.ANALYSIS_PROVIDER || "").toLowerCase();
  if (p === "claude" || p === "openai") return p;
  return process.env.OPENAI_API_KEY ? "openai" : "claude";
}

export function providerKeyMissing(p: Provider): string | null {
  if (p === "openai" && !process.env.OPENAI_API_KEY) return "OPENAI_API_KEY не задан";
  if (p === "claude" && !process.env.ANTHROPIC_API_KEY) return "ANTHROPIC_API_KEY не задан";
  return null;
}

export async function analyze(
  provider: Provider,
  input: AnalysisInput
): Promise<{ result: AnalysisResult; meta: AnalysisMeta }> {
  return provider === "claude" ? analyzeClaude(input) : analyzeOpenAI(input);
}

// ── общий текст для модели ────────────────────────────────────────────

function userContext(input: AnalysisInput): string {
  const q = input.questionnaire ?? {};
  const lines = [
    "Анкета пользователя:",
    `- Цвет глаз: ${q.eyeColor || "—"}`,
    `- Натуральный цвет волос: ${q.hairColor || "—"}`,
    `- Реакция кожи на солнце: ${q.sunReaction || "—"}`,
    `- Предпочтения по стилю: ${q.preferences || "не указаны"}`
  ];
  const m = measureSkin(input.skin);
  if (input.skin && m) {
    const [L, a, b] = input.skin.lab;
    lines.push(
      "",
      "Замер кожи кодом (средний цвет щёк и лба по пикселям фото, CIELAB):",
      `- hex ${input.skin.hex}; L*=${L}, a*=${a}, b*=${b}; угол оттенка h=${input.skin.hueAngle}°`,
      `- ${describeMeasure(m)}`,
      "- Глубину кожи бери из этого замера. Подтон по замеру — подсказка: свет при съёмке мог его сдвинуть, сверь с фото."
    );
  }
  return lines.join("\n");
}

// ── OpenAI (текущая модель) ───────────────────────────────────────────

const OPENAI_SYSTEM = `Ты — профессиональный колорист и визажист с 15-летним опытом, эксперт по 12-сезонной системе цветотипов (Color Me Beautiful / Sci\\ART).

Твоя задача — проанализировать фото лица пользователя и его анкету, чтобы определить:
1. Подтон кожи: warm (тёплый, желтоватый/золотистый/персиковый), cool (холодный, розоватый/голубоватый), neutral (нейтральный).
2. Глубину (светлоту) кожи: light / medium / deep.
3. Уровень контраста между кожей, глазами и волосами: low / medium / high.
4. Насыщенность: soft (мягкая, приглушённая) или clear (яркая, чистая).
5. Сезон в 12-сезонной системе. Используй ТОЛЬКО эти значения:
   - "Bright Winter", "Cool Winter", "Deep Winter"
   - "Cool Summer", "Light Summer", "Soft Summer"
   - "Soft Autumn", "Warm Autumn", "Deep Autumn"
   - "Light Spring", "Warm Spring", "Bright Spring"
6. confidence — насколько ты уверен (0..1). Низкая уверенность, если свет жёлтый/тёмный, есть фильтр или лицо плохо видно.

Как определять подтон (опирайся на признаки, а не на общее впечатление от фото):
- Холодный: розоватая или оливково-розовая кожа, вены на запястье синие/фиолетовые, глаза голубые, серые, серо-зелёные или холодные карие, волосы пепельные (пепельный блонд, пепельно-русый, холодный тёмный). Кожа легко краснеет на солнце.
- Тёплый: персиковая, золотистая или жёлтая кожа, вены зеленоватые, глаза тёплые карие, ореховые, янтарные, золотисто-зелёные, волосы с золотом или рыжиной. Кожа быстро загорает.
- Нейтральный: признаки смешаны.
- Тёплый свет лампы делает любое фото желтее — не принимай жёлтый оттенок фото за тёплый подтон; при сомнении смотри на глаза, волосы и замер кожи.

Дай практичные рекомендации. Это рекомендации, а не правила: не используй слова «нельзя» и «не носить».
- Палитра из 12 цветов одежды с hex и русским названием, отсортированная от самых выигрышных: первые 6 — лучшие.
  Палитра должна быть живой и разнообразной: цвета минимум из 5 разных семейств (красно-розовые, коралловые, жёлтые/золотые, зелёные, бирюзовые, синие, фиолетовые). Нейтральных (бежевый, серый, коричневый, белый, чёрный) — максимум 2: базовые нейтральные показываются отдельно. Не давай почти одинаковых оттенков. Насыщенность и светлота — по сезону (мягкие сезоны — приглушённые, но всё равно разные по оттенку).
  Палитра — для реального гардероба: основа — красивые носибельные оттенки, плюс несколько чистых ярких акцентов (для ярких сезонов — больше, для мягких — 1–2). Яркие цвета должны быть чистыми и благородными (фуксия, изумруд, кобальт, коралл), но не неоновыми и не кислотными.
- 6 цветов, с которыми стоит быть осторожнее у лица (тоже hex + название).
- Подходящие металлы: gold, silver, rose-gold (один или несколько).
- Идеи макияжа на день и вечер (тон кожи, румяна, помада, тени, акценты). Для губ, румян и век — только оттенки, подходящие для макияжа.

Если фото плохого качества или лица не видно — всё равно сделай разумную оценку на основе анкеты, но укажи это в explanation и снизь confidence.

Отвечай по-русски. Возвращай СТРОГО валидный JSON, без markdown-обёрток.`;

const OPENAI_SCHEMA_HINT = `Схема ответа (строго):
{
  "season": "Soft Autumn",
  "undertone": "warm" | "cool" | "neutral",
  "depth": "light" | "medium" | "deep",
  "contrast": "low" | "medium" | "high",
  "saturation": "soft" | "clear",
  "confidence": 0.8,
  "palette": [{"hex": "#A67B5B", "name": "тёплая охра"}, ... 12 штук, лучшие первыми],
  "avoid": [{"hex": "#000000", "name": "чёрный"}, ... 6 штук],
  "metals": ["gold"],
  "makeup": {
    "day": "Тон в тёплых бежевых оттенках, персиковые румяна, ...",
    "evening": "Тёплая бронза на веках, помада терракотового оттенка, ..."
  },
  "explanation": "2-4 предложения: почему именно этот сезон, на какие признаки опирался"
}`;

async function analyzeOpenAI(input: AnalysisInput) {
  const t0 = Date.now();
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const response = await client.chat.completions.create({
    model: OPENAI_MODEL,
    response_format: { type: "json_object" },
    temperature: 0.4,
    messages: [
      { role: "system", content: OPENAI_SYSTEM },
      {
        role: "user",
        content: [
          { type: "text", text: `${userContext(input)}\n\n${OPENAI_SCHEMA_HINT}` },
          { type: "image_url", image_url: { url: input.image, detail: "high" } }
        ]
      }
    ]
  });
  const content = response.choices[0]?.message?.content;
  if (!content) throw new Error("пустой ответ от модели");
  const result = JSON.parse(content) as AnalysisResult;
  if (typeof result.confidence === "number") result.confidence = clamp01(result.confidence);
  if (!isDepth(result.depth)) delete result.depth;
  // Глубину решает измерение (ITA), а не модель
  const measured = measureSkin(input.skin);
  if (measured) result.depth = measured.depth;
  // Страховка: разнообразная палитра (≤2 нейтральных, разные семейства, без дублей)
  const pool = [...paletteFor(result.season), ...siblingPalettes(result.season)];
  result.palette = tame(diversify(result.palette, pool), result.season, pool);
  if (!Array.isArray(result.avoid) || !result.avoid.length) result.avoid = cautionFor(result.season);
  result.provider = "GPT-4o";
  return {
    result,
    meta: {
      provider: "openai" as const,
      model: OPENAI_MODEL,
      ms: Date.now() - t0,
      usage: response.usage
        ? { input_tokens: response.usage.prompt_tokens, output_tokens: response.usage.completion_tokens }
        : undefined
    }
  };
}

// ── Claude: только параметры внешности, палитра — из нашей таблицы ───

const CLAUDE_SYSTEM = `Ты — колорист. По фото лица, анкете и замеру цвета кожи определи только параметры внешности. Цвета одежды и макияжа НЕ подбирай — их возьмут из таблицы по твоим параметрам.

Параметры:
- undertone: warm (желтоватый, золотистый, персиковый), cool (розоватый, голубоватый), neutral.
- depth: светлота кожи — light / medium / deep.
- contrast: контраст между кожей, волосами и глазами — low / medium / high.
- saturation: насколько чистые и яркие природные цвета внешности — soft (мягкие, приглушённые) / clear (чистые, яркие).
- confidence: уверенность 0..1. Снижай, если свет жёлтый или тёмный, есть фильтр, макияж или лицо плохо видно.
- reason: 1–2 предложения по-русски для пользователя: на какие признаки ты опирался. Без слов «нельзя» и «не носить».

Опирайся на измеримые признаки (цвет кожи у щёк и лба, вены, цвет волос и глаз), а не на названия сезонов. Ответ — только через инструмент report_analysis.`;

const CLAUDE_TOOL = {
  name: "report_analysis",
  description: "Сообщить параметры внешности для подбора палитры",
  input_schema: {
    type: "object",
    properties: {
      undertone: { type: "string", enum: ["warm", "cool", "neutral"] },
      depth: { type: "string", enum: ["light", "medium", "deep"] },
      contrast: { type: "string", enum: ["low", "medium", "high"] },
      saturation: { type: "string", enum: ["soft", "clear"] },
      confidence: { type: "number", minimum: 0, maximum: 1 },
      reason: { type: "string" }
    },
    required: ["undertone", "depth", "contrast", "saturation", "confidence", "reason"],
    additionalProperties: false
  }
};

type ClaudeParams = {
  undertone: Undertone;
  depth: Depth;
  contrast: "low" | "medium" | "high";
  saturation: "soft" | "clear";
  confidence: number;
  reason: string;
};

async function analyzeClaude(input: AnalysisInput) {
  const t0 = Date.now();
  const img = parseDataUrl(input.image);

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY ?? "",
      "anthropic-version": "2023-06-01"
    },
    body: JSON.stringify({
      model: CLAUDE_MODEL,
      max_tokens: 600,
      system: CLAUDE_SYSTEM,
      tools: [CLAUDE_TOOL],
      tool_choice: { type: "tool", name: CLAUDE_TOOL.name },
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: img.mediaType, data: img.data } },
            { type: "text", text: userContext(input) }
          ]
        }
      ]
    })
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = data?.error?.message || `HTTP ${res.status}`;
    throw new Error(`Claude API: ${msg}`);
  }
  const block = (data?.content ?? []).find(
    (b: { type: string; name?: string }) => b.type === "tool_use" && b.name === CLAUDE_TOOL.name
  );
  if (!block) throw new Error("Claude не вернул параметры анализа");
  const p = validateParams(block.input);
  // Глубину решает измерение (ITA), а не модель
  const measured = measureSkin(input.skin);
  if (measured) p.depth = measured.depth;

  const season = seasonFromParams(p);
  const result: AnalysisResult = {
    season,
    undertone: p.undertone,
    depth: p.depth,
    contrast: p.contrast,
    saturation: p.saturation,
    confidence: p.confidence,
    palette: tame(
      diversify(paletteFor(season), siblingPalettes(season)),
      season,
      [...paletteFor(season), ...siblingPalettes(season)]
    ),
    avoid: cautionFor(season),
    metals: metalsFor(p.undertone, season),
    makeup: makeupText(p.undertone, p.depth),
    explanation: p.reason,
    provider: "Claude"
  };
  return {
    result,
    meta: {
      provider: "claude" as const,
      model: CLAUDE_MODEL,
      ms: Date.now() - t0,
      usage: data?.usage
        ? { input_tokens: data.usage.input_tokens, output_tokens: data.usage.output_tokens }
        : undefined
    }
  };
}

function validateParams(raw: unknown): ClaudeParams {
  const o = (raw ?? {}) as Record<string, unknown>;
  const pick = <T extends string>(v: unknown, allowed: readonly T[], field: string): T => {
    if (typeof v === "string" && (allowed as readonly string[]).includes(v)) return v as T;
    throw new Error(`Claude вернул некорректное поле ${field}: ${JSON.stringify(v)}`);
  };
  return {
    undertone: pick(o.undertone, ["warm", "cool", "neutral"] as const, "undertone"),
    depth: pick(o.depth, ["light", "medium", "deep"] as const, "depth"),
    contrast: pick(o.contrast, ["low", "medium", "high"] as const, "contrast"),
    saturation: pick(o.saturation, ["soft", "clear"] as const, "saturation"),
    confidence: clamp01(typeof o.confidence === "number" ? o.confidence : 0.5),
    reason: typeof o.reason === "string" && o.reason.trim() ? o.reason.trim() : "—"
  };
}

function parseDataUrl(url: string): { mediaType: string; data: string } {
  const m = /^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/.exec(url);
  if (!m) throw new Error("ожидалось изображение в формате data URL (jpeg/png/webp)");
  return { mediaType: m[1], data: m[2] };
}

/** Палитры соседних сезонов того же семейства — для добора разнообразия. */
function siblingPalettes(season: string) {
  const fam = seasonFamily(season);
  if (!fam) return [];
  return seasonsInFamily(fam)
    .filter((x) => x.name !== season)
    .flatMap((x) => paletteFor(x.name));
}

function isDepth(v: unknown): v is Depth {
  return v === "light" || v === "medium" || v === "deep";
}

function clamp01(v: number) {
  return Math.min(1, Math.max(0, v));
}

export { SEASON_NAMES };
