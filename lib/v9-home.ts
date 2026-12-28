import 'server-only';
import { productMap, questionMap } from './snapshot';
import { parseResult } from './genrankApi';
import { getBundledEntityOverview } from './entityRank';
import { buildV9Lens, type V9Lens } from './v9-answer-lens';
import { loadBundledEdition } from './v9-edition-cache';
import { genrankQuestionUrl } from './slug';

/** v9 첫 화면 대표 제품·질문 — 실측 매핑(빠삐코 overview 96위/556 · food-frozen-best-general 12-27 판). */
export const V9_HERO_SLUG = '빠삐코';
export const V9_QUESTION_SLUG = 'food-frozen-best-general';
export const V9_DEFAULT_DB_DATE = '2026-12-23';

/**
 * 서버(SSR)에서 GenRank API v2 2026-12-27 판 응답(배포 포함 판별 JSON)을 그대로 파싱해
 * 첫 화면 렌즈를 만든다. 응답이 없거나 파서가 거부하면 null → 페이지가 12-20 스냅샷으로 폴백.
 */
export function buildV9HomeLens(now: number = Date.now()): V9Lens | null {
  const q = questionMap.get(V9_QUESTION_SLUG);
  const p = productMap.get(V9_HERO_SLUG);
  if (!q || !p) return null;
  const edition = loadBundledEdition({
    kind: 'question-results',
    path: `/questions/${q.slug}/results`,
    params: { language: 'ko' },
  });
  if (!edition) return null;
  const parsed = parseResult(edition.raw, q, q.weekStart, now);
  if (typeof parsed === 'string') return null;

  const ov = getBundledEntityOverview(V9_HERO_SLUG);
  const dbDate = p.mfds.nutrition?.sourceDate ?? V9_DEFAULT_DB_DATE;
  const rows = parsed.rows.map((r) => ({
    modelId: r.modelId,
    model: r.model,
    status: r.status,
    excerpt: r.excerpt,
    entities: r.entitiesRanked,
    citations: r.citations,
    stated: r.stated,
  }));
  return buildV9Lens({
    week: parsed.week,
    methodology: parsed.methodology,
    scope: parsed.scope,
    language: parsed.language,
    generatedAt: parsed.generatedAt ?? null,
    product: {
      slug: p.slug,
      name: p.name,
      entitySlug: p.entitySlug,
      nutrition: p.mfds.nutrition,
      dbDate,
    },
    question: { slug: q.slug, text: q.text, url: q.genrankUrl || genrankQuestionUrl(q.slug) },
    roster: parsed.roster,
    rows,
    failed: parsed.failed,
    overview: ov?.view ?? null,
    sourceLine: `GenRank.com API v2 · ${parsed.week} 판 · 방법론 ${parsed.methodology} · 응답 ${parsed.rows.length}개`,
    editionCapturedAt: edition.meta.capturedAt,
  });
}

/** 12-20 스냅샷만으로 만드는 최소 폴백 렌즈(에디션 파일이 없을 때). */
export function buildV9FallbackLens(): V9Lens | null {
  const q = questionMap.get(V9_QUESTION_SLUG);
  const p = productMap.get(V9_HERO_SLUG);
  if (!q || !p) return null;
  const rows = q.answers.map((a) => ({
    modelId: a.modelId,
    model: a.modelName,
    status: 'ok',
    excerpt: a.text.replace(/[#*_`>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 180),
    entities: a.entities.map((e) => ({ slug: e.slug, name: e.name, rank: e.rank ?? null })),
    citations: (a.citations ?? []).map((c) => ({
      url: c.url,
      domain: c.domain ?? '',
      title: c.title ?? '',
      type: 'unknown',
    })),
    stated: [
      a.analysis.statedSugar && '당류',
      a.analysis.statedKcal && '열량',
      a.analysis.statedSodium && '나트륨',
      a.analysis.sweeteners.length > 0 && '감미료 이름',
      a.analysis.origin && '원산지',
    ].filter((x): x is string => Boolean(x)),
  }));
  return buildV9Lens({
    week: q.weekStart,
    methodology: '7.2',
    scope: 'national',
    language: 'ko',
    product: {
      slug: p.slug,
      name: p.name,
      entitySlug: p.entitySlug,
      nutrition: p.mfds.nutrition,
      dbDate: p.mfds.nutrition?.sourceDate ?? V9_DEFAULT_DB_DATE,
    },
    question: { slug: q.slug, text: q.text, url: q.genrankUrl || genrankQuestionUrl(q.slug) },
    roster: q.answers.map((a) => ({ modelId: a.modelId, name: a.modelName, provider: a.provider })),
    rows,
    failed: [],
    overview: null,
    sourceLine: `기준 주 ${q.weekStart} 스냅샷 · GenRank.com API`,
  });
}
