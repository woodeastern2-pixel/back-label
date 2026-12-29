import { productMap, questionMap, snapshot } from './snapshot';
import { parseResult } from './genrankApi';
import { loadBundledEdition } from './v9-edition-cache';
import { aggregateCitations, type LensRow } from './v9-answer-lens';
import { getBundledEntityOverview } from './entityRank';
import { extractNaturalMention, uniqueDomains } from './v91-excerpt';
import { genrankQuestionUrl, productPath, scanPath } from './slug';
import type { PublicNutrition } from './types';
import type { V91CardData, V91DbInfo, V91Dot, V91HomeModel, V91Mention } from './v91-types';

/** v9.1 첫 화면 — 질문 1개(food-frozen-best-general) · 2026-12-27 판 · AI 6곳 실측 응답에서 말한 제품 3개. */
export const V91_QUESTION_SLUG = 'food-frozen-best-general';
export const V91_DEFAULT_DB_DATE = '2026-12-23';

/**
 * 실측 후보 3개(2026-12-27 판 정상 응답 6개 기준 · 지어낸 값 0).
 *  - 라라스윗 저당 멜론바 — 6곳 중 1곳(Claude Haiku 5.5) · 식약처 DB exact
 *  - 구구콘 — 6곳 중 1곳(Naver AI Tab) · 식약처 DB exact
 *  - 상하목장 얼려먹는 아이스크림 (밀크 / 초코) — 6곳 중 2곳(Google AI Overviews · Naver AI Tab) · 맛 묶음이라 DB exact 없음 → "맛별 상이 · 포장 확인"
 * 키워드는 답변 원문에서 그 제품이 나오는 문장·항목을 찾는 데만 쓴다(제품명 표기 자체는 snapshot의 이름 그대로).
 */
export const V91_CANDIDATES: { slug: string; keywords: string[] }[] = [
  { slug: '라라스윗-저당-멜론바', keywords: ['멜론바'] },
  { slug: '구구콘', keywords: ['구구콘'] },
  { slug: '상하목장-얼려먹는-아이스크림-밀크-초코', keywords: ['상하목장'] },
];

function normKey(s: string): string {
  return String(s ?? '')
    .toLowerCase()
    .replace(/[\s·()[\]{}.,'"’“”\-_/]/g, '');
}

function rangeStr(r: { min: number; max: number } | null | undefined): string | null {
  if (!r) return null;
  return r.min === r.max ? String(r.min) : `${r.min}~${r.max}`;
}

function dbInfoOf(n: PublicNutrition | null): V91DbInfo {
  const exact = Boolean(n && n.match === 'exact');
  if (exact && n) {
    return {
      exact: true,
      dbName: n.dbName,
      basis: n.basis,
      date: n.sourceDate ?? V91_DEFAULT_DB_DATE,
      sugar: rangeStr(n.sugar),
      kcal: rangeStr(n.kcal),
      sodium: rangeStr(n.sodium),
      rows: n.rows,
      conflict: Boolean(n.valuesConflict),
      notExactNote: null,
    };
  }
  return {
    exact: false,
    dbName: n?.dbName ?? null,
    basis: n?.basis ?? null,
    date: n?.sourceDate ?? V91_DEFAULT_DB_DATE,
    sugar: null,
    kcal: null,
    sodium: null,
    rows: n?.rows ?? 0,
    conflict: Boolean(n?.valuesConflict),
    notExactNote: '맛별 상이 · 포장 확인',
  };
}

/** 발췌 추출이 비었을 때만 쓰는 안전 폴백 — 첫 문장을 자르지 않고 통째로 쓴다. */
function firstSentence(text: string): string {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim();
  const m = t.match(/^.*?[.!?](?=\s|$)/);
  return (m ? m[0] : t).trim();
}

/**
 * 서버(SSR)에서 2026-12-27 판 응답(배포 포함 판별 JSON)과 식약처 공개 DB(snapshot)로
 * v9.1 첫 화면 모델을 만든다. 판이 없거나 파서가 거부하면 null.
 */
export function buildV91HomeModel(now: number = Date.now()): V91HomeModel | null {
  const q = questionMap.get(V91_QUESTION_SLUG);
  if (!q) return null;
  const edition = loadBundledEdition({
    kind: 'question-results',
    path: `/questions/${q.slug}/results`,
    params: { language: 'ko' },
  });
  if (!edition) return null;
  const parsed = parseResult(edition.raw, q, q.weekStart, now);
  if (typeof parsed === 'string') return null;

  // 원문 발췌는 마크다운이 살아 있는 응답 원문(response_text)에서 뽑는다 — 문장 경계가 정확해야 한다.
  const rawTextByModel = new Map<string, string>();
  const rawObj = edition.raw as { responses?: unknown[] };
  for (const r of rawObj.responses ?? []) {
    if (r && typeof r === 'object') {
      const o = r as { model_id?: unknown; response_text?: unknown };
      if (typeof o.model_id === 'string' && typeof o.response_text === 'string') {
        rawTextByModel.set(o.model_id, o.response_text);
      }
    }
  }

  const okRows = parsed.rows.filter((r) => r.status === 'ok');
  const roster = parsed.roster;
  const week = parsed.week;
  const dbDate = V91_DEFAULT_DB_DATE;

  const cards: V91CardData[] = [];
  for (const cand of V91_CANDIDATES) {
    const p = productMap.get(cand.slug);
    if (!p) continue;
    const target = new Set([normKey(p.entitySlug), normKey(p.slug), normKey(p.name)]);
    const hitOf = (row: (typeof okRows)[number]) =>
      row.entitiesRanked.find((e) => target.has(normKey(e.slug)) || target.has(normKey(e.name))) ?? null;

    const dots: V91Dot[] = roster.map((m) => {
      const row = okRows.find((r) => r.modelId === m.modelId);
      if (!row) {
        const failed = parsed.failed.some((f) => f.modelId === m.modelId);
        return { modelId: m.modelId, modelName: m.name, mentioned: false, status: failed ? 'failed' : 'missing' };
      }
      return { modelId: m.modelId, modelName: m.name, mentioned: Boolean(hitOf(row)), status: 'ok' };
    });

    const mentions: V91Mention[] = [];
    for (const m of roster) {
      const row = okRows.find((r) => r.modelId === m.modelId);
      if (!row) continue;
      const hit = hitOf(row);
      if (!hit) continue;
      const raw = rawTextByModel.get(row.modelId) ?? '';
      const excerpt = extractNaturalMention(raw, cand.keywords) || firstSentence(row.text);
      mentions.push({
        modelId: m.modelId,
        modelName: m.name,
        provider: m.provider ?? '',
        mentionRank: hit.rank ?? null,
        excerpt,
        citationDomains: uniqueDomains(row.citations.map((c) => c.domain)),
        citationCount: row.citations.length,
      });
    }

    cards.push({
      slug: p.slug,
      name: p.name,
      entitySlug: p.entitySlug,
      mentionCount: dots.filter((d) => d.mentioned).length,
      totalModels: roster.length,
      dots,
      mentions,
      db: dbInfoOf(p.mfds.nutrition),
      productHref: productPath(p.slug),
      scanHref: scanPath(p.slug),
    });
  }

  const rows: LensRow[] = parsed.rows.map((r) => ({
    modelId: r.modelId,
    model: r.model,
    status: r.status,
    excerpt: r.excerpt,
    entities: r.entitiesRanked,
    citations: r.citations,
    stated: r.stated,
  }));
  const news = aggregateCitations(rows, roster, q.slug, week);

  // ⓘ 안에만 조용히 적는 예시 — GenRank 아이스크림 및 빙과 노출 순위(빠삐코 96위/556). 영양·품질 순위 아님.
  const heroP = productMap.get('빠삐코');
  const heroOv = getBundledEntityOverview('빠삐코');
  const rankExample =
    heroP && heroOv?.view.primaryCategory
      ? {
          productName: heroP.name,
          rank: heroOv.view.primaryCategory.rank,
          total: heroOv.view.primaryCategory.total,
          categoryName: heroOv.view.primaryCategory.nameKo,
        }
      : null;

  return {
    week,
    methodology: parsed.methodology,
    capturedAt: edition.meta.capturedAt,
    question: { slug: q.slug, text: q.text, url: q.genrankUrl || genrankQuestionUrl(q.slug) },
    totalModels: roster.length,
    okModels: okRows.length,
    cards,
    news,
    rankExample,
    dbDate: cards.find((c) => c.db.exact)?.db.date ?? dbDate,
    catalog: {
      products: snapshot.meta.totals.products,
      questions: snapshot.meta.totals.questions,
      answers: snapshot.meta.totals.answers,
      dbMatched: snapshot.mfds.matched.nutrition,
    },
  };
}
