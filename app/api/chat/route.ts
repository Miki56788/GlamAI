import { NextRequest, NextResponse } from "next/server";
import { ADVICE_RULES, chatProvider, complete, profileFor, type ChatMsg } from "@/lib/llm";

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
    const { messages, result } = await req.json();
    if (!Array.isArray(messages)) {
      return NextResponse.json({ error: "no messages" }, { status: 400 });
    }

    const system = `Ты — персональный колорист и стилист пользователя в приложении GlamAI.

Карточка пользователя (результат анализа):
${profileFor(result)}

${ADVICE_RULES}`;

    const history: ChatMsg[] = messages
      .filter(
        (m: ChatMsg) =>
          (m?.role === "user" || m?.role === "assistant") && typeof m.content === "string"
      )
      .slice(-12)
      .map((m: ChatMsg) => ({ role: m.role, content: m.content.slice(0, 2000) }));

    const reply = await complete(system, history, { maxTokens: 600, temperature: 0.4 });
    return NextResponse.json({ reply });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "unknown";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
