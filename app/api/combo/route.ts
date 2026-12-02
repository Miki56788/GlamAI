import { NextRequest, NextResponse } from "next/server";
import { ADVICE_RULES, chatProvider, complete, profileFor } from "@/lib/llm";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  if (!chatProvider()) {
    return NextResponse.json(
      { error: "Не задан ANTHROPIC_API_KEY или OPENAI_API_KEY" },
      { status: 500 }
    );
  }
  try {
    const { result, swatches } = await req.json();
    if (!Array.isArray(swatches) || swatches.length < 2) {
      return NextResponse.json({ error: "нужно минимум 2 цвета" }, { status: 400 });
    }

    const colorList = swatches
      .slice(0, 3)
      .map((s: { hex: string; name: string }) => `${s.name} (${s.hex})`)
      .join(", ");

    const system = `Ты — персональный колорист и стилист. Оцени комбинацию цветов одежды для этого человека.

Карточка пользователя:
${profileFor(result)}

${ADVICE_RULES}

Формат ответа — 3–4 предложения, сразу к сути:
1) Работает ли сочетание и почему (контраст, температура цвета).
2) Какой из цветов носить у лица, а какой ниже.
3) Для какого случая (повседневно / офис / вечер).
4) Чем дополнить: базовый цвет, металл из карточки.`;

    const reply = await complete(
      system,
      [{ role: "user", content: `Оцени комбо: ${colorList}` }],
      { maxTokens: 400, temperature: 0.4 }
    );
    return NextResponse.json({ reply });
  } catch (e: unknown) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "unknown" },
      { status: 500 }
    );
  }
}
