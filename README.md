# GlamAI

> AI-driven personal color analysis web application — find your seasonal color type and get a tailored palette for clothing and makeup.

---

## Overview

GlamAI helps users determine their seasonal color type using the **12-season system** (Bright Spring, True Autumn, Cool Summer, etc.). The user uploads a facial photo and answers a short questionnaire; GPT-4o returns a structured analysis including seasonal type, undertone, contrast, saturation, a 12-color recommended palette, 6 colors to avoid, metal recommendations, and makeup suggestions.

**Key features:**
- 🎨 12-season AI color classification (via GPT-4o multimodal vision)
- 💄 Virtual makeup try-on (MediaPipe face landmarks, client-side)
- 🖼️ Color drape overlay on user photo
- 🤖 AI consultant chat (analysis-aware context)
- 👗 Outfit combo generator
- 📱 Instagram story export (1080×1920 PNG)
- 💾 Analysis archive (browser localStorage)
- 📲 Installable PWA — no account required
- 📨 Human stylist request form with Slack/Telegram webhook

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 14.2 (App Router) |
| UI | React 18 + TypeScript 5.5 (strict) |
| Styling | Tailwind CSS 3.4 |
| Animations | Framer Motion 12 |
| Computer Vision | MediaPipe Tasks Vision 0.10 |
| AI Provider | OpenAI SDK 4.55 — GPT-4o |
| Persistence (current) | Browser localStorage |
| Persistence (planned) | Supabase / PostgreSQL |
| Deployment | Vercel |

---

## Architecture

The application is a single Next.js codebase covering the React client, API routes, and edge endpoints. No separate backend service is required.

### API Routes
- `POST /api/analyze` — multimodal color analysis via GPT-4o
- `POST /api/chat` — analysis-aware AI consultant
- `POST /api/combo` — outfit suggestions
- `POST /api/expert` — human stylist request with optional webhook

### Client-side
- MediaPipe runs entirely in the browser for <100ms landmark detection
- localStorage persistence with UUID keys, JPEG thumbnails, and LRU eviction

### Planned: Supabase
Schema prepared in `supabase/migrations/0001_init.sql` — includes auth, analyses, chat messages, expert requests, photo storage bucket, RLS policies, and 30-day retention via `pg_cron`.

---

## Getting Started

```bash
git clone https://github.com/mseitova/GlamAI.git
cd GlamAI
npm install
```

Create a `.env.local` file:

```env
OPENAI_API_KEY=your_openai_api_key
```

Run the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Sprint 4: what changed

**Photo centred on the face** (`lib/faceGeometry.ts`, `lib/photo.ts`). On upload or selfie, MediaPipe finds the face. The photo is cropped to 4:5 around it, with 40-70% margin for hair and neck. If the face is too large to crop, the photo is fitted with padding instead of being cut. When no face is found, or it is cut off in the photo itself, the user sees "Лицо не видно полностью, загрузите другое фото" and analysis does not start. The colour drape always starts below the chin; when there is no room there, it is drawn under the photo.

**Makeup palettes per zone** (`lib/makeupRules.ts` holds the table to edit, `lib/makeupPalette.ts` the logic). Lips, cheeks and lids each get only shades from their own corridor: the undertone picks the hue family and skin depth picks lightness. `filterCatalog()` sorts a brand catalogue for the in-store QR-code idea. The results screen shows the tiers Лучшие / Хорошие / Базовые / Осторожно у лица, a «Мне идёт» button on every colour (saved in localStorage) and the note "это рекомендации, а не правила".

**Selfie on the site** (`components/CameraCapture.tsx`). It uses `getUserMedia` with the front camera, an oval guide and live hints about lighting, plus Переснять / Использовать. Consent is asked before the first photo. The preview is mirrored; the saved photo is not. Without HTTPS or `getUserMedia`, it falls back to `<input capture="user">`. If camera access is denied, the user gets a clear message and the upload option.

**Claude as a second model** (`lib/analysis/`). Switch with `ANALYSIS_PROVIDER=openai|claude` in `.env`. Claude returns strict JSON: undertone, depth, contrast, saturation, confidence and reason. The season comes from a rule (`seasonFromParams`), and palettes come from the table (`seasonPalettes.ts`). Claude does not pick colours. The skin colour measured from cheek and forehead pixels (Lab) is sent to both models. If `confidence < 0.55`, the user is offered a retake in daylight.

Current model for comparison: `gpt-4o`, temperature 0.4, `response_format: json_object`. The prompt is `OPENAI_SYSTEM` in `lib/analysis/providers.ts`.

### Comparing models on 20-30 photos

```bash
# .env.local: OPENAI_API_KEY, ANTHROPIC_API_KEY, ANALYSIS_ALLOW_OVERRIDE=1
npm run dev
node scripts/compare-models.mjs ./test-photos --runs 5 --price-openai <in>,<out> --price-claude <in>,<out>
```

The folder holds the photos plus `labels.csv` (`file,season,undertone,depth`, the makeup artist's assessment). The script prints the table from Task 1: accuracy, stability (5 runs of the same photo), speed and cost per analysis. Prices are per 1M tokens in $; check them against the current price lists.

## Survey Results

A validation survey (n=52) showed:
- **67%** ready to use GlamAI
- **31%** Maybe
- **2%** No

No statistically significant difference in interest across user roles (χ² = 4.46, p = 0.814) — interest is broadly distributed across consumers, makeup artists, and beauty professionals.

---

## Competitive Position

| Feature | GlamAI | YouCam Makeup | Perfect Corp | Colorwise.me |
|---|---|---|---|---|
| 12-season AI classification | ✅ | ❌ | Partial | Semi-manual |
| Brand-agnostic recommendations | ✅ | ❌ | ❌ | ✅ |
| Makeup + clothing palettes | ✅ | ❌ | ❌ | Clothing only |
| AR try-on | Roadmap | ✅ | ✅ | ❌ |
| No account required | ✅ | ❌ | ❌ | ✅ |
| Web + Mobile PWA | ✅ | Mobile only | Web (embedded) | Web only |

---

## License

MIT
