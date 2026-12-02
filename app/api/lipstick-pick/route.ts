import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { LIP_CATALOG } from "@/lib/lipCatalog";
import { filterCatalog, resolveUndertone } from "@/lib/makeupPalette";
import { describeMeasure, measureSkin } from "@/lib/analysis/skinScience";
import type { SkinSample } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

// ИИ выбирает 3 помады L'Oréal под лицо: на день, на вечер, смелый вариант.
// Выбор только из каталога (по id) — несуществующую помаду предложить нельзя.

type Pick = { id: string; role: "day" | "evening" | "bold"; reason: string };

const SYSTEM = `Ты — визажист-консультант L'Oréal Paris. По фото лица и замеру кожи выбери 3 помады Colour Riche Satin из списка:
- "day" — на каждый день, естественно подчёркивает губы;
- "evening" — на вечер, насыщеннее;
- "bold" — смелый акцент, который всё равно гармонирует с подтоном.

Правила:
- Выбирай ТОЛЬКО id из списка. Три разных оттенка.
- Учитывай подтон и глубину кожи, естественный цвет губ, контраст волос/глаз/кожи.
- reason — 1 короткое предложение по-русски для покупателя: почему этот оттенок идёт именно этому лицу. Без «нельзя», без общих слов.
- Ответ — строго JSON: {"picks":[{"id":"...","role":"day","reason":"..."},{"id":"...","role":"evening","reason":"..."},{"id":"...","role":"bold","reason":"..."}]}`;

export async function POST(req: NextRequest) {
  try {
    const { image, skin } = (await req.json()) as { image?: string; skin?: SkinSample | null };
    const measure = measureSkin(skin);
    const undertone = resolveUndertone(measure?.undertoneHint);

    // Кандидаты: сначала коридор подтона, остальные — тоже можно (для «смелого»)
    const { recommended, others } = filterCatalog(
      LIP_CATALOG.map((s) => ({ ...s, name: s.ref.shade })),
      "lips",
      undertone
    );
    const candidates = [...recommended, ...others];
    const fallback = fallbackPicks(recommended.length >= 3 ? recommended : candidates);

    if (!process.env.OPENAI_API_KEY || !image || typeof image !== "string") {
      return NextResponse.json({ picks: fallback, source: "rules" });
    }

    const list = candidates
      .map((s) => `${s.id} | ${s.ref.shade} | ${s.hex}${recommended.includes(s) ? " | в коридоре подтона" : ""}`)
      .join("\n");
    const context = measure
      ? `Замер кожи кодом: ${describeMeasure(measure)}`
      : "Замера кожи нет — оценивай по фото.";

    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const r = await client.chat.completions.create({
      model: process.env.OPENAI_MODEL || "gpt-4o",
      temperature: 0.3,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM },
        {
          role: "user",
          content: [
            { type: "text", text: `${context}\n\nСписок помад (id | оттенок | цвет):\n${list}` },
            { type: "image_url", image_url: { url: image, detail: "low" } }
          ]
        }
      ]
    });

    const parsed = JSON.parse(r.choices[0]?.message?.content || "{}") as { picks?: Pick[] };
    const ids = new Set(LIP_CATALOG.map((s) => s.id));
    const seen = new Set<string>();
    const picks = (parsed.picks ?? []).filter(
      (p) =>
        p &&
        ids.has(p.id) &&
        !seen.has(p.id) &&
        (p.role === "day" || p.role === "evening" || p.role === "bold") &&
        typeof p.reason === "string" &&
        !!seen.add(p.id)
    );
    if (picks.length < 3) return NextResponse.json({ picks: fallback, source: "rules" });
    return NextResponse.json({ picks: picks.slice(0, 3), source: "ai" });
  } catch (e: unknown) {
    console.error("lipstick-pick:", e);
    return NextResponse.json({ picks: [], source: "error" }, { status: 200 });
  }
}

/** Без ИИ: светлый, средний и самый насыщенный из коридора. */
function fallbackPicks(list: { id: string; hex: string }[]): Pick[] {
  if (list.length < 3) return [];
  const light = (hex: string) => {
    const v = hex.replace("#", "");
    return [0, 2, 4].reduce((a, i) => a + parseInt(v.slice(i, i + 2), 16), 0);
  };
  const sorted = [...list].sort((a, b) => light(b.hex) - light(a.hex));
  const day = sorted[0];
  const evening = sorted[Math.floor(sorted.length / 2)];
  const bold = sorted[sorted.length - 1];
  return [
    { id: day.id, role: "day", reason: "Самый лёгкий оттенок из вашего коридора — естественно на каждый день." },
    { id: evening.id, role: "evening", reason: "Насыщеннее дневного, но в том же подтоне — для вечера." },
    { id: bold.id, role: "bold", reason: "Самый глубокий оттенок вашего коридора — смелый акцент." }
  ];
}
