// Общий вызов модели для консультанта и оценки комбо.
// По умолчанию Claude (если задан ANTHROPIC_API_KEY), иначе OpenAI.
// Переключатель: CHAT_PROVIDER=claude | openai.

import OpenAI from "openai";
import type { AnalysisResult } from "./types";
import { basicsFor, recommend, resolveDepth, resolveUndertone } from "./makeupPalette";

export type ChatMsg = { role: "user" | "assistant"; content: string };

const CLAUDE_CHAT_MODEL = process.env.CLAUDE_CHAT_MODEL || process.env.CLAUDE_MODEL || "claude-sonnet-5-5";
// gpt-4o, а не mini: mini хуже держит правила и выдумывает цвета
const OPENAI_CHAT_MODEL = process.env.OPENAI_CHAT_MODEL || "gpt-4o";

export function chatProvider(): "claude" | "openai" | null {
  const want = (process.env.CHAT_PROVIDER || "").toLowerCase();
  if (want === "openai" && process.env.OPENAI_API_KEY) return "openai";
  if (want === "claude" && process.env.ANTHROPIC_API_KEY) return "claude";
  if (process.env.ANTHROPIC_API_KEY) return "claude";
  if (process.env.OPENAI_API_KEY) return "openai";
  return null;
}

export async function complete(
  system: string,
  messages: ChatMsg[],
  opts: { maxTokens?: number; temperature?: number } = {}
): Promise<string> {
  const provider = chatProvider();
  if (!provider) throw new Error("Не задан ни ANTHROPIC_API_KEY, ни OPENAI_API_KEY");
  // Модели ждут, что диалог начинается с пользователя
  const msgs = messages.filter((m) => m.content?.trim());
  while (msgs.length && msgs[0].role !== "user") msgs.shift();
  if (!msgs.length) throw new Error("пустой диалог");

  if (provider === "claude") {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY ?? "",
        "anthropic-version": "2023-06-01"
      },
      body: JSON.stringify({
        model: CLAUDE_CHAT_MODEL,
        max_tokens: opts.maxTokens ?? 700,
        temperature: opts.temperature ?? 0.5,
        system,
        messages: msgs
      })
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error(`Claude API: ${data?.error?.message || res.status}`);
    return (data?.content ?? [])
      .filter((b: { type: string }) => b.type === "text")
      .map((b: { text: string }) => b.text)
      .join("")
      .trim();
  }

  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const r = await client.chat.completions.create({
    model: OPENAI_CHAT_MODEL,
    // Низкая температура — меньше фантазий, больше следования правилам
    temperature: Math.min(opts.temperature ?? 0.3, 0.3),
    max_tokens: opts.maxTokens ?? 700,
    messages: [{ role: "system", content: system }, ...msgs]
  });
  return r.choices[0]?.message?.content?.trim() ?? "";
}

/** Сжатая карточка пользователя для модели: только то, на что можно опираться. */
export function profileFor(result: Partial<AnalysisResult> | null | undefined): string {
  if (!result || !result.season) return "Анализ цветотипа ещё не сделан.";
  const undertone = resolveUndertone(result.undertone);
  const depth = resolveDepth(result.season, result.depth);
  const mk = recommend(undertone, depth);
  const names = (xs?: { name: string; hex: string }[]) =>
    (xs ?? []).map((x) => `${x.name} ${x.hex}`).join(", ") || "—";
  const tr = { warm: "тёплый", cool: "холодный", neutral: "нейтральный" };
  return [
    `Цветотип: ${result.season}. Подтон: ${tr[undertone]}. Глубина кожи: ${depth}. Контраст: ${result.contrast ?? "—"}. Насыщенность: ${result.saturation ?? "—"}.`,
    `Лучшие цвета у лица: ${names(result.palette?.slice(0, 6))}.`,
    `Хорошие цвета: ${names(result.palette?.slice(6))}.`,
    `Базовые (подходят всегда): ${names(basicsFor(undertone))}.`,
    `Осторожно у лица (можно ниже пояса, в аксессуарах или с базовым цветом у лица): ${names(result.avoid)}.`,
    `Металлы: ${(result.metals ?? []).join(", ") || "—"}.`,
    `Макияж — губы: ${mk.lips.map((s) => s.name).join(", ")}; румяна: ${mk.cheeks.map((s) => s.name).join(", ")}; тени: ${mk.eyes.map((s) => s.name).join(", ")}.`
  ].join("\n");
}

/** Общие правила для консультанта и оценки комбо. */
export const ADVICE_RULES = `Правила советов:
1. Опирайся только на карточку пользователя. Не противоречь ей: не советуй как «идеальный» цвет из списка «Осторожно у лица» и не отговаривай от «Лучших».
2. Цвета для макияжа — только из строки «Макияж» (для губ — только оттенки губ и т.д.). Никогда не предлагай для губ, румян или век цвета одежды вроде зелёного, синего или жёлтого.
3. Советы конкретные и выполнимые: какая вещь, какой цвет из палитры (по названию), где он у тела (у лица / ниже пояса / аксессуар), с чем сочетать. Без общих фраз и без воды.
4. Это рекомендации, а не правила: не используй «нельзя», «не носите», «запрещено». Вместо этого — «осторожно у лица» и как это смягчить (базовый цвет у лица, шарф, аксессуар).
5. Если человек говорит, что ему идёт цвет вне палитры — прими это и подскажи, как его лучше носить.
6. Если не уверен или вопрос не про цвет и стиль (здоровье, кожа как медицина, политика) — честно скажи и верни разговор к стилю. Не выдумывай факты, бренды и артикулы.
7. Отвечай по-русски, дружелюбно, коротко: 2–5 предложений или короткий список.
8. Перед ответом молча проверь: каждый названный цвет есть в карточке? Для макияжа — из строки «Макияж»? Нет «нельзя»? Если нет — перепиши.

Примеры (цвета в примерах условные — бери цвета из карточки пользователя):

Вопрос: «Что надеть на собеседование?»
Плохо: «Наденьте что-нибудь классическое и уверенное, главное — чувствовать себя комфортно.» (общие слова, нет цветов из палитры)
Хорошо: «Возьмите базовый тёмно-синий костюм, а у лица — блузку из лучших цветов, например пыльную розу: она освежит кожу. Металл — серебро, серьги небольшие. Яркий цвет из списка «осторожно у лица» лучше оставить для сумки.»

Вопрос: «Какую помаду выбрать на вечер?»
Плохо: «Попробуйте смелый изумрудный или синий — это модно.» (цвет одежды для губ, не из строки «Макияж»)
Хорошо: «На вечер — ягодный из вашей палитры губ: он глубже дневного розового нюда и хорошо держит холодный подтон. Веки тогда спокойные — серо-коричневый.»

Вопрос: «Мне говорили, что мне идёт оранжевый, а у меня его нет в палитре.»
Плохо: «Оранжевый вам нельзя, он не подходит вашему цветотипу.»
Хорошо: «Если вам в нём хорошо — носите! Чтобы он не спорил с кожей у лица, возьмите его в юбке, брюках или сумке, а у лица оставьте базовый цвет или один из лучших.»`;
