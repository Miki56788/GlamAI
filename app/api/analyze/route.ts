import { NextRequest, NextResponse } from "next/server";
import {
  analyze,
  defaultProvider,
  providerKeyMissing,
  type Provider
} from "@/lib/analysis/providers";

export const runtime = "nodejs";
export const maxDuration = 60;

// Модель выбирается в .env: ANALYSIS_PROVIDER=openai | claude.
// Для сравнения моделей (scripts/compare-models.mjs) можно разрешить выбор
// в запросе: ANALYSIS_ALLOW_OVERRIDE=1 — только локально, не в продакшене.

export async function POST(req: NextRequest) {
  try {
    const { image, questionnaire, skin, provider: requested } = await req.json();
    if (!image || typeof image !== "string") {
      return NextResponse.json({ error: "no image" }, { status: 400 });
    }

    let provider: Provider = defaultProvider();
    if (
      process.env.ANALYSIS_ALLOW_OVERRIDE === "1" &&
      (requested === "openai" || requested === "claude")
    ) {
      provider = requested;
    }

    const missing = providerKeyMissing(provider);
    if (missing) return NextResponse.json({ error: missing }, { status: 500 });

    const { result, meta } = await analyze(provider, { image, questionnaire, skin });
    return NextResponse.json({ ...result, _meta: meta });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "unknown";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
