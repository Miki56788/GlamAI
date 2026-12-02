#!/usr/bin/env node
// Сравнение моделей для Задачи 1: точность, стабильность, скорость, цена.
//
// Подготовка:
//   1. Папка с 20–30 фото (jpg/png/webp, лучше уже уменьшенных до ~1024 px)
//      и файл labels.csv в ней:  file,season,undertone,depth
//      (оценка визажиста; season/undertone/depth можно оставить пустыми)
//   2. В .env.local: OPENAI_API_KEY, ANTHROPIC_API_KEY, ANALYSIS_ALLOW_OVERRIDE=1
//   3. npm run dev
//
// Запуск:
//   node scripts/compare-models.mjs ./test-photos --runs 5 \
//     --price-openai 2.5,10 --price-claude 3,15
//
// --price-*: цена за 1 млн входных и выходных токенов в $ (сверьте с актуальным прайсом).
// Результат: таблица в консоли и scripts/compare-results.json.
//
// Важно: скрипт шлёт фото как есть, без кропа по лицу и замера кожи,
// которые делает браузер, — условия одинаковые для обеих моделей.

import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const dir = args.find((a) => !a.startsWith("--"));
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
const RUNS = Number(opt("runs", 5));
const URL_ = opt("url", "http://localhost:3000/api/analyze");
const PROVIDERS = opt("providers", "openai,claude").split(",");
const PRICES = {
  openai: opt("price-openai", "").split(",").map(Number),
  claude: opt("price-claude", "").split(",").map(Number)
};

if (!dir) {
  console.error("Укажите папку с фото: node scripts/compare-models.mjs ./test-photos");
  process.exit(1);
}

const labels = readLabels(path.join(dir, "labels.csv"));
const files = fs
  .readdirSync(dir)
  .filter((f) => /\.(jpe?g|png|webp)$/i.test(f))
  .sort();
if (!files.length) {
  console.error("В папке нет фото");
  process.exit(1);
}

const mime = (f) =>
  /\.png$/i.test(f) ? "image/png" : /\.webp$/i.test(f) ? "image/webp" : "image/jpeg";

const results = []; // { file, provider, run, ok, season, undertone, depth, confidence, ms, usage, error }

for (const file of files) {
  const image = `data:${mime(file)};base64,${fs.readFileSync(path.join(dir, file)).toString("base64")}`;
  for (const provider of PROVIDERS) {
    for (let run = 1; run <= RUNS; run++) {
      const t0 = Date.now();
      try {
        const res = await fetch(URL_, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ image, provider, questionnaire: {} })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
        if (data._meta?.provider && data._meta.provider !== provider) {
          throw new Error("сервер проигнорировал выбор модели — включите ANALYSIS_ALLOW_OVERRIDE=1");
        }
        results.push({
          file,
          provider,
          run,
          ok: true,
          season: data.season,
          undertone: data.undertone,
          depth: data.depth,
          confidence: data.confidence,
          ms: data._meta?.ms ?? Date.now() - t0,
          usage: data._meta?.usage
        });
        process.stdout.write(".");
      } catch (e) {
        results.push({ file, provider, run, ok: false, error: String(e.message || e), ms: Date.now() - t0 });
        process.stdout.write("x");
        if (/ANALYSIS_ALLOW_OVERRIDE/.test(String(e.message))) {
          console.error("\n" + e.message);
          process.exit(1);
        }
      }
    }
  }
}
console.log("\n");

fs.writeFileSync(
  path.join(path.dirname(new URL(import.meta.url).pathname), "compare-results.json"),
  JSON.stringify(results, null, 2)
);

// ── сводка ────────────────────────────────────────────────────────────
const rows = [];
for (const provider of PROVIDERS) {
  const mine = results.filter((r) => r.provider === provider && r.ok);
  const errors = results.filter((r) => r.provider === provider && !r.ok).length;

  // Точность: первый прогон каждого фото против оценки визажиста
  let seasonHit = 0, seasonTotal = 0, toneHit = 0, toneTotal = 0;
  for (const file of files) {
    const first = mine.find((r) => r.file === file);
    const lab = labels[file];
    if (!first || !lab) continue;
    if (lab.season) { seasonTotal++; if (first.season === lab.season) seasonHit++; }
    if (lab.undertone) { toneTotal++; if (first.undertone === lab.undertone) toneHit++; }
  }

  // Стабильность: доля фото, где все прогоны дали один сезон
  let stable = 0, stableTotal = 0;
  for (const file of files) {
    const seasons = mine.filter((r) => r.file === file).map((r) => r.season);
    if (seasons.length < 2) continue;
    stableTotal++;
    if (new Set(seasons).size === 1) stable++;
  }

  const ms = mine.map((r) => r.ms).sort((a, b) => a - b);
  const median = ms.length ? ms[Math.floor(ms.length / 2)] : NaN;

  const [pin, pout] = PRICES[provider] ?? [];
  const costs = mine
    .filter((r) => r.usage)
    .map((r) => (r.usage.input_tokens * pin + r.usage.output_tokens * pout) / 1e6);
  const cost = costs.length && pin >= 0 && pout >= 0 && !Number.isNaN(pin)
    ? `$${(costs.reduce((a, b) => a + b, 0) / costs.length).toFixed(4)}`
    : "укажите --price-" + provider;

  rows.push({
    provider,
    "точность (сезон)": seasonTotal ? `${seasonHit}/${seasonTotal}` : "нет меток",
    "точность (подтон)": toneTotal ? `${toneHit}/${toneTotal}` : "нет меток",
    "стабильность": stableTotal ? `${stable}/${stableTotal} фото` : "—",
    "скорость (медиана)": Number.isNaN(median) ? "—" : `${(median / 1000).toFixed(1)} с`,
    "цена анализа": cost,
    "ошибки": errors
  });
}
console.table(rows);

// Markdown — сразу в таблицу из Задачи 1
console.log("| Критерий | " + rows.map((r) => r.provider).join(" | ") + " |");
console.log("|---|" + rows.map(() => "---").join("|") + "|");
for (const key of ["точность (сезон)", "точность (подтон)", "стабильность", "скорость (медиана)", "цена анализа", "ошибки"]) {
  console.log(`| ${key} | ` + rows.map((r) => r[key]).join(" | ") + " |");
}

function readLabels(file) {
  if (!fs.existsSync(file)) return {};
  const [header, ...lines] = fs.readFileSync(file, "utf8").trim().split(/\r?\n/);
  const cols = header.split(",").map((s) => s.trim());
  const out = {};
  for (const line of lines) {
    const cells = line.split(",").map((s) => s.trim());
    const row = Object.fromEntries(cols.map((c, i) => [c, cells[i] ?? ""]));
    if (row.file) out[row.file] = row;
  }
  return out;
}
