#!/usr/bin/env node
/**
 * /scan OCR 실전 스트레스 평가 — docs/screenshots-ocr-stress/*.png 를 실제 앱과 같은
 * tesseract.js(eng+kor, LSTM) + lib/ocr.ts 파서로 전수 실측한다.
 *
 * 실행: node --import tsx scripts/ocr-stress-eval.ts
 * 출력: docs/screenshots-ocr-stress/results.json
 */
import fs from 'node:fs';
import sharp from 'sharp';
import { normalizeLabelPixels } from '../lib/labelContrast';
import path from 'node:path';
import { createWorker, OEM } from 'tesseract.js';
import {
  draftFromParsed,
  fieldStates,
  linesFromBlocks,
  missingFieldLabels,
  parseNutritionLabel,
  repairedFieldLabels,
  type OcrLine,
  type ParsedLabel,
} from '../lib/ocr';

const PROJECT = process.cwd();
const DIR = path.join(PROJECT, 'docs', 'screenshots-ocr-stress');
const GT_PATH = path.join(DIR, 'ground-truth.json');
const enhance = process.argv.includes('--enhance');
const OUT = path.join(DIR, enhance ? 'results-enhanced.json' : 'results.json');

type Result = '성공' | '부분' | '오인식' | '미검출' | '지어냄' | '해당없음';

interface FixtureGT {
  slug: string;
  file: string;
  title: string;
  condition: string;
  groundTruth: {
    productName: string | null;
    kcal: number | null;
    sugar: number | null;
    sodium: number | null;
    origin: string | null;
    sweeteners: string[];
    allergens: string[];
    ingredientKeywords?: string[];
  };
}

const norm = (s: string | null | undefined) => String(s ?? '').replace(/\s+/g, '').toLowerCase();

function evalNum(expected: number | null, got: number | null): Result {
  if (expected === null) return got === null ? '해당없음' : '지어냄';
  if (got === null) return '미검출';
  return Math.abs(expected - got) < 0.005 ? '성공' : '오인식';
}

function evalText(expected: string | null, got: string | null, partialOk = true): Result {
  if (!expected) return !got ? '해당없음' : '지어냄';
  if (!got) return '미검출';
  const e = norm(expected);
  const g = norm(got);
  if (e === g) return '성공';
  if (partialOk && (g.includes(e) || e.includes(g))) return '부분';
  return '오인식';
}

function evalSet(expected: string[], got: string[]): Result {
  const e = [...new Set(expected)];
  const g = [...new Set(got)];
  if (e.length === 0) return g.length === 0 ? '해당없음' : '오인식';
  if (g.length === 0) return '미검출';
  const eSet = new Set(e);
  const gSet = new Set(g);
  const same = e.length === g.length && e.every((x) => gSet.has(x));
  if (same) return '성공';
  const allInExpected = g.every((x) => eSet.has(x));
  if (allInExpected) return '부분';
  return '오인식';
}

function evalIngredients(keywords: string[] | undefined, got: string | null): Result {
  if (!keywords || keywords.length === 0) return !got ? '해당없음' : '지어냄';
  if (!got) return '미검출';
  const g = norm(got);
  const hits = keywords.filter((k) => g.includes(norm(k))).length;
  if (hits === keywords.length) return '성공';
  if (hits > 0) return '부분';
  return '오인식';
}

function fieldSnapshot(p: ParsedLabel) {
  return Object.fromEntries(
    p.fields.map((f) => [
      f.key,
      { value: f.value, found: f.found, confidence: f.confidence, repaired: !!f.repaired, unit: f.unit ?? null },
    ]),
  );
}

async function main() {
  const gt = JSON.parse(fs.readFileSync(GT_PATH, 'utf8')) as { fixtures: FixtureGT[] };
  const worker = await createWorker(['eng', 'kor'], OEM.LSTM_ONLY, {
    langPath: path.join(PROJECT, 'public', 'tessdata'),
    corePath: path.join(PROJECT, 'public', 'tesseract-core'),
    cacheMethod: 'none',
  });

  const images: Array<Record<string, unknown>> = [];
  const summaryByField: Record<string, Record<string, number>> = {};
  const fieldKeys = ['productName', 'ingredients', 'kcal', 'sugar', 'sodium', 'origin', 'sweeteners', 'allergens'];
  for (const k of fieldKeys) summaryByField[k] = {};
  const totals: Record<string, number> = {};
  const bump = (bucket: Record<string, number>, k: string) => {
    bucket[k] = (bucket[k] ?? 0) + 1;
  };

  for (const f of gt.fixtures) {
    const imgPath = path.join(DIR, f.file);
    const t0 = Date.now();
    let target: string | Buffer = imgPath;
    if (enhance) {
      const {data, info} = await sharp(imgPath).resize({ width: 1800, height: 1800, fit: 'inside', withoutEnlargement: true })
        .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const {width, height} = info;
      normalizeLabelPixels(new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength), width, height);
      target = await sharp(data, {raw: {width, height, channels: 4}}).png().toBuffer();
    }
    const res = await worker.recognize(target, {}, { text: true, blocks: true });
    const ms = Date.now() - t0;
    const text = String(res.data.text ?? '');
    const lines = linesFromBlocks(res.data.blocks as unknown);
    const pageConfidence = typeof res.data.confidence === 'number' && Number.isFinite(res.data.confidence) ? Math.round(res.data.confidence) : null;
    const parsed = parseNutritionLabel(text, lines as OcrLine[], pageConfidence);
    const draft = draftFromParsed(parsed);
    const states = fieldStates(parsed, draft, {});
    const missing = missingFieldLabels(states);
    const repaired = repairedFieldLabels(states);

    const g = f.groundTruth;
    const evaluation: Record<string, { expected: unknown; got: unknown; result: Result }> = {
      productName: { expected: g.productName, got: parsed.productName, result: evalText(g.productName, parsed.productName) },
      ingredients: { expected: g.ingredientKeywords ?? [], got: parsed.ingredients, result: evalIngredients(g.ingredientKeywords, parsed.ingredients) },
      kcal: { expected: g.kcal, got: parsed.kcal, result: evalNum(g.kcal, parsed.kcal) },
      sugar: { expected: g.sugar, got: parsed.sugar, result: evalNum(g.sugar, parsed.sugar) },
      sodium: { expected: g.sodium, got: parsed.sodium, result: evalNum(g.sodium, parsed.sodium) },
      origin: { expected: g.origin, got: parsed.origin, result: evalText(g.origin, parsed.origin) },
      sweeteners: { expected: g.sweeteners, got: parsed.sweeteners, result: evalSet(g.sweeteners, parsed.sweeteners) },
      allergens: { expected: g.allergens, got: parsed.allergens, result: evalSet(g.allergens, parsed.allergens) },
    };

    const counts: Record<string, number> = {};
    for (const k of fieldKeys) {
      const r = evaluation[k].result;
      bump(counts, r);
      bump(summaryByField[k], r);
      bump(totals, r);
    }

    images.push({
      slug: f.slug,
      file: f.file,
      title: f.title,
      condition: f.condition,
      ms,
      pageConfidence,
      rawText: text,
      lineCount: lines.length,
      parsed: {
        productName: parsed.productName,
        ingredients: parsed.ingredients,
        kcal: parsed.kcal,
        sugar: parsed.sugar,
        sodium: parsed.sodium,
        origin: parsed.origin,
        sweeteners: parsed.sweeteners,
        allergens: parsed.allergens,
        cautions: parsed.cautions,
        serving: parsed.serving,
      },
      fields: fieldSnapshot(parsed),
      directInputNeeded: missing,
      repairedFields: repaired,
      expected: g,
      evaluation,
      counts,
    });
    console.log(
      `[ocr-stress] ${f.file} ${ms}ms conf=${pageConfidence ?? '-'} :: ` +
        fieldKeys.map((k) => `${k}=${evaluation[k].result}`).join(' ') +
        (missing.length ? ` | 직접입력 ${missing.join(',')}` : ''),
    );
  }

  await worker.terminate();

  const totalChecks = Object.values(totals).reduce((a, b) => a + b, 0);
  const scored = totalChecks - (totals['해당없음'] ?? 0);
  const results = {
    enhance,
    measuredAt: new Date().toISOString(),
    engine: 'tesseract.js 6.0.1 · eng+kor · OEM.LSTM_ONLY · public/tessdata (kor/eng 4.0.0) · Node(같은 wasm/traineddata)',
    pipeline: 'lib/ocr.ts parseNutritionLabel(text, linesFromBlocks(blocks), pageConfidence) → draftFromParsed → fieldStates',
    fixtureManifest: 'docs/screenshots-ocr-stress/ground-truth.json',
    images,
    summary: {
      images: gt.fixtures.length,
      totalFieldChecks: totalChecks,
      scoredChecks: scored,
      totals,
      byField: summaryByField,
      fabricatedValues: totals['지어냄'] ?? 0,
      목표기준: '같은 필드의 정답과 비교: 성공=정확 일치, 부분=일부만/포함, 오인식=다른 값, 미검출=비움(직접 입력 필요), 지어냄=정답이 없는데 값이 나옴',
    },
  };
  fs.writeFileSync(OUT, JSON.stringify(results, null, 1) + '\n');
  console.log(`\n[ocr-stress] totals ${JSON.stringify(totals)}`);
  console.log(`[ocr-stress] 썼다: ${path.relative(PROJECT, OUT)}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
