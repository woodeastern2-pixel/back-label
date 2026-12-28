/**
 * v9 「AI 추천에도 뒷면이 있다」 — 응답 한 판(edition)과 제품 overview를 화면용 렌즈로 만드는 순수 함수.
 *
 * 지어낸 값 0: 모든 숫자는 GenRank API v2 응답(rows·overview·citations)과 data/snapshot.json의
 * 식약처 공개 DB(mfds.nutrition)에서만 읽는다.
 *  - 앞면: 카테고리 노출 순위(예: 96위 / 556) — 영양·품질 순위 아님.
 *  - 뒷면 ①: 모델별 이 제품 언급/미언급/실패 — 미언급 ≠ 위험.
 *  - 뒷면 ②: 해당 답변 짧은 원문과 인용 링크 — 질문 전체 답변의 인용이며 특정 제품의 근거로 귀속하지 않는다.
 *  - 뒷면 ③: 식약처 공개 DB exact 값·단위, AI 답변에서 확인되지 않은 항목 → 포장 확인.
 *  - 모델 전환: 같은 질문의 다른 모델 후보·근거 비교 — 등장 순번은 선호 순위가 아니다.
 *  - 뉴스 1개: 12-27 food-frozen-best-general 인용 26건의 매체 유형 분포(질문 1개·판 1개 한정).
 */
import type { CitationItem, EntityRankItem, FailedRow, ModelInfo } from './genrankApi';
import type { EntityOverviewView } from './entityRank';
import type { PublicNutrition } from './types';

export interface LensRow {
  modelId: string;
  model: string;
  status: string;
  excerpt: string;
  entities: EntityRankItem[];
  citations: CitationItem[];
  stated: string[];
}
export interface LensQuestionStats {
  answers: number;
  kcalStated: number;
  sugarStated: number;
  sodiumStated: number;
  sweetenerSpecific: number;
  originStated: number;
}
export interface LensInput {
  week: string;
  methodology: string;
  scope: string;
  language: string;
  generatedAt?: string | null;
  product: {
    slug: string;
    name: string;
    entitySlug: string;
    nutrition: PublicNutrition | null;
    dbDate: string;
  };
  question: { slug: string; text: string; url: string };
  roster: ModelInfo[];
  rows: LensRow[];
  failed: FailedRow[];
  overview: EntityOverviewView | null;
  /** 이 질문에서 AI가 항목을 말한 답변 수(질문 수준 집계) — rows에서 다시 센 값 */
  statedCounts?: LensQuestionStats;
  sourceLine: string;
  editionCapturedAt?: string;
}

export type ModelAnswerStatus = 'ok' | 'failed' | 'missing';
export interface LensCandidate {
  slug: string;
  name: string;
  /** 답변 안 등장 순번(선호 순위 아님) */
  rank: number | null;
}
export interface LensModelView {
  modelId: string;
  name: string;
  provider: string;
  status: ModelAnswerStatus;
  /** 이 답변에서 이 제품이 언급됐는지 */
  mentioned: boolean;
  mentionRank: number | null;
  /** 짧은 원문(질문 전체 답변의 일부) */
  excerpt: string;
  /** 이 답변에 등장한 다른 제품 후보(등장 순번 순, 선호 아님) */
  candidates: LensCandidate[];
  citationCount: number;
  citations: { url: string; domain: string; title: string; type: string }[];
  /** 답변 실패 상태 문자열(실패 시) */
  failureStatus?: string;
}

export interface LensDbField {
  key: 'kcal' | 'sugar' | 'sodium' | 'sweetener' | 'origin';
  label: string;
  /** 식약처 공개 DB exact 값(단위 포함). DB에 없으면 null */
  value: string | null;
  unit: string;
  basis: string | null;
  /** 이 질문 응답 중 이 항목을 말한 답변 수 */
  aiStated: number;
  answers: number;
  /** true=식약처 공개 DB 값 있음 · false=DB에 없음(라벨 확인) */
  dbHas: boolean;
  /** AI 답변에서 확인되지 않음 → 포장 확인 */
  needsLabel: boolean;
  guidance: string;
}

export interface CitationNews {
  total: number;
  byType: Record<string, number>;
  shopping: number;
  portal: number;
  public: number;
  other: number;
  shoppingPortal: number;
  shoppingPortalPct: number;
  publicPct: number;
  naverShopping: number;
  naverBlog: number;
  naverShoppingBlog: number;
  naverPct: number;
  headline: string;
  detail: string;
  scopeNote: string;
  perModel: { modelId: string; name: string; total: number }[];
}

export interface V9Lens {
  week: string;
  methodology: string;
  scope: string;
  language: string;
  generatedAt: string | null;
  editionCapturedAt: string | null;
  sourceLine: string;
  question: { slug: string; text: string; url: string };
  product: {
    slug: string;
    name: string;
    entitySlug: string;
    dbName: string;
    dbDate: string;
    dbRows: number;
    dbBasis: string;
    dbConflict: boolean;
    dbMatch: string;
  };
  rank: {
    categoryKey: string;
    categoryName: string;
    rank: number;
    total: number;
    score: number | null;
    all: { key: string; nameKo: string; rank: number; total: number }[];
    trend: { week: string; methodology: string; rank: number; total: number }[];
    /** 145 → 103 → 96 형태 */
    trendArrow: string;
    trendNote: string;
    /** 최근 4주 점수 요약(overview.score_summary) */
    scoreSummary: EntityOverviewView['scoreSummary'];
  } | null;
  models: LensModelView[];
  mentionSummary: { total: number; mentioned: number; unmentioned: number; failed: number; missing: number };
  /** 모델 전환 버튼이 넘어갈 모델 순서(정상 응답 우선) */
  switchOrder: string[];
  dbFields: LensDbField[];
  dbHeadline: string;
  aiStated: LensQuestionStats;
  news: CitationNews;
  disclaimers: {
    rank: string;
    mention: string;
    quote: string;
    order: string;
    trend: string;
  };
}

export const V9_DISCLAIMERS = {
  rank: 'GenRank 아이스크림 노출 순위 · 영양/품질 순위 아님',
  mention: '미언급이 위험이나 품질 나쁨을 뜻하지 않습니다.',
  quote: '이 인용은 질문 전체 답변의 일부이며, 특정 제품의 근거로 귀속하지 않습니다.',
  order: '등장 순번은 답변 안 순서일 뿐 추천 1순위(선호)가 아닙니다.',
  trend: '분모와 방법론이 달라 단순 개선으로 해석하지 않습니다.',
} as const;

function normalizeName(s: string): string {
  return String(s ?? '').toLowerCase().replace(/[\s·()[\],.'"’“”\-_/]/g, '');
}

function cutExcerpt(text: string, max = 112): string {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1).trimEnd()}…`;
}

export function countStated(rows: LensRow[]): LensQuestionStats {
  const ok = rows.filter((r) => r.status === 'ok');
  const has = (r: LensRow, label: string) => r.stated.includes(label);
  return {
    answers: ok.length,
    kcalStated: ok.filter((r) => has(r, '열량')).length,
    sugarStated: ok.filter((r) => has(r, '당류')).length,
    sodiumStated: ok.filter((r) => has(r, '나트륨')).length,
    sweetenerSpecific: ok.filter((r) => has(r, '감미료 이름')).length,
    originStated: ok.filter((r) => has(r, '원산지')).length,
  };
}

function fmtPct(n: number, total: number): number {
  if (!total) return 0;
  return Math.round((n / total) * 1000) / 10;
}

export function aggregateCitations(
  rows: LensRow[],
  roster: ModelInfo[],
  questionSlug: string,
  week: string,
): CitationNews {
  const byType: Record<string, number> = {};
  let total = 0;
  let naverShopping = 0;
  let naverBlog = 0;
  const perModel: { modelId: string; name: string; total: number }[] = [];
  for (const m of roster) {
    const r = rows.find((x) => x.modelId === m.modelId && x.status === 'ok');
    perModel.push({ modelId: m.modelId, name: m.name, total: r ? r.citations.length : 0 });
  }
  for (const r of rows) {
    if (r.status !== 'ok') continue;
    for (const c of r.citations) {
      total++;
      const type = c.type || 'unknown';
      byType[type] = (byType[type] ?? 0) + 1;
      if (c.domain === 'product.shopping.naver.com') naverShopping++;
      else if (c.domain === 'blog.naver.com') naverBlog++;
    }
  }
  const shopping = byType.shopping ?? 0;
  const portal = byType.portal ?? 0;
  const publicC = byType.public ?? 0;
  const shoppingPortal = shopping + portal;
  const naverShoppingBlog = naverShopping + naverBlog;
  const covered = total > 0;
  return {
    total,
    byType,
    shopping,
    portal,
    public: publicC,
    other: total - shopping - portal - publicC,
    shoppingPortal,
    shoppingPortalPct: fmtPct(shoppingPortal, total),
    publicPct: fmtPct(publicC, total),
    naverShopping,
    naverBlog,
    naverShoppingBlog,
    naverPct: fmtPct(naverShoppingBlog, total),
    headline: covered
      ? `아이스크림 추천 AI 답변, 인용 항목 약 10건 중 ${Math.round((shoppingPortal / total) * 10)}건이 쇼핑·포털`
      : '인용 항목 없음',
    detail: covered
      ? `인용 ${total}건 중 쇼핑 ${shopping} · 포털 ${portal} = ${shoppingPortal}건(${fmtPct(shoppingPortal, total)}%) · 공공 ${publicC}건(${fmtPct(publicC, total)}%). 네이버 쇼핑 ${naverShopping} + 블로그 ${naverBlog} = ${naverShoppingBlog}건(${fmtPct(naverShoppingBlog, total)}%).`
      : '이 판의 응답에는 인용이 없습니다.',
    scopeNote: `질문 1개(${questionSlug}) · ${week} 판 · 응답 ${rows.filter((r) => r.status === 'ok').length}개 인용 ${total}건 한정 — 다른 질문·판에 일반화하지 않습니다. 구매 원인이나 소비자 반응의 증거가 아닙니다.`,
    perModel,
  };
}

function dbFieldsFor(input: LensInput, ai: LensQuestionStats, mentionCount: number): LensDbField[] {
  const n = input.product.nutrition;
  const basis = n?.basis ?? null;
  const field = (
    key: LensDbField['key'],
    label: string,
    value: string | null,
    unit: string,
    aiStated: number,
    dbHas: boolean,
  ): LensDbField => {
    const answers = ai.answers;
    const needsLabel = !dbHas || mentionCount === 0;
    const guidance = !dbHas
      ? '식약처 공개 DB에 없는 항목 — 포장 라벨에서 직접 확인'
      : mentionCount === 0
        ? `AI 답변 0/${answers}에서 이 제품 언급 없음 — 포장 확인`
        : `질문 답변 ${aiStated}/${answers}가 이 항목을 말함(질문 전체 기준) — 이 제품 값은 포장 확인`;
    return { key, label, value, unit, basis, aiStated, answers, dbHas, needsLabel, guidance };
  };
  const kcal = n?.kcal ? (n.kcal.min === n.kcal.max ? `${n.kcal.min}` : `${n.kcal.min}~${n.kcal.max}`) : null;
  const sugar = n?.sugar ? (n.sugar.min === n.sugar.max ? `${n.sugar.min}` : `${n.sugar.min}~${n.sugar.max}`) : null;
  const sodium = n?.sodium ? (n.sodium.min === n.sodium.max ? `${n.sodium.min}` : `${n.sodium.min}~${n.sodium.max}`) : null;
  const origins = (n?.origins ?? []).filter(Boolean);
  const originVal = origins.length ? origins.slice(0, 2).join('·') : n?.origin ? n.origin : n?.imported === false ? '수입 아님(N)' : null;
  return [
    field('kcal', '열량', kcal, 'kcal', ai.kcalStated, Boolean(n?.kcal)),
    field('sugar', '당류', sugar, 'g', ai.sugarStated, Boolean(n?.sugar)),
    field('sodium', '나트륨', sodium, 'mg', ai.sodiumStated, Boolean(n?.sodium)),
    field('sweetener', '감미료', null, '', ai.sweetenerSpecific, false),
    field('origin', '원산지', originVal, '', ai.originStated, Boolean(originVal)),
  ];
}

export function buildV9Lens(input: LensInput): V9Lens {
  const ai = input.statedCounts ?? countStated(input.rows);
  const okRows = input.rows.filter((r) => r.status === 'ok');
  const targetSlugs = new Set([normalizeName(input.product.entitySlug), normalizeName(input.product.slug), normalizeName(input.product.name)]);
  const mentionedIn = (r: LensRow): EntityRankItem | null => {
    for (const e of r.entities) {
      if (targetSlugs.has(normalizeName(e.slug)) || targetSlugs.has(normalizeName(e.name))) return e;
    }
    return null;
  };

  const models: LensModelView[] = input.roster.map((m) => {
    const r = okRows.find((x) => x.modelId === m.modelId);
    const fail = input.failed.find((f) => f.modelId === m.modelId);
    if (!r) {
      return {
        modelId: m.modelId,
        name: m.name,
        provider: m.provider ?? '',
        status: fail ? 'failed' : 'missing',
        mentioned: false,
        mentionRank: null,
        excerpt: '',
        candidates: [],
        citationCount: 0,
        citations: [],
        ...(fail ? { failureStatus: fail.status } : {}),
      };
    }
    const hit = mentionedIn(r);
    const candidates = [...r.entities]
      .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999))
      .slice(0, 4)
      .map((e) => ({ slug: e.slug, name: e.name, rank: e.rank }));
    return {
      modelId: m.modelId,
      name: m.name,
      provider: m.provider ?? '',
      status: 'ok',
      mentioned: Boolean(hit),
      mentionRank: hit?.rank ?? null,
      excerpt: cutExcerpt(r.excerpt, 112),
      candidates,
      citationCount: r.citations.length,
      citations: r.citations,
    };
  });

  const mentioned = models.filter((m) => m.mentioned).length;
  const failed = models.filter((m) => m.status === 'failed').length;
  const missing = models.filter((m) => m.status === 'missing').length;
  const switchOrder = [
    ...models.filter((m) => m.status === 'ok').map((m) => m.modelId),
    ...models.filter((m) => m.status !== 'ok').map((m) => m.modelId),
  ];

  const dbFields = dbFieldsFor(input, ai, mentioned);
  const n = input.product.nutrition;
  const ov = input.overview;
  const rank = ov
    ? {
        categoryKey: ov.primaryCategory?.key ?? '',
        categoryName: ov.primaryCategory?.nameKo ?? '',
        rank: ov.primaryCategory?.rank ?? 0,
        total: ov.primaryCategory?.total ?? 0,
        score: ov.primaryCategory?.score ?? null,
        all: ov.categories.map((c) => ({ key: c.key, nameKo: c.nameKo, rank: c.rank, total: c.total })),
        trend: ov.trend,
        trendArrow: ov.trend.map((p) => String(p.rank)).join(' → '),
        trendNote: ov.trend.length
          ? `세 번의 관측(${ov.trend.map((p) => p.week.slice(5)).join(' · ')}) · 분모 ${ov.trend.map((p) => p.total).join('→')} · 방법론 ${ov.trend.map((p) => p.methodology || '?').join('→')} — ${V9_DISCLAIMERS.trend}`
          : '',
        scoreSummary: ov.scoreSummary,
      }
    : null;

  return {
    week: input.week,
    methodology: input.methodology,
    scope: input.scope,
    language: input.language,
    generatedAt: input.generatedAt ?? null,
    editionCapturedAt: input.editionCapturedAt ?? null,
    sourceLine: input.sourceLine,
    question: input.question,
    product: {
      slug: input.product.slug,
      name: input.product.name,
      entitySlug: input.product.entitySlug,
      dbName: n?.dbName ?? input.product.name,
      dbDate: input.product.dbDate,
      dbRows: n?.rows ?? 0,
      dbBasis: n?.basis ?? '',
      dbConflict: Boolean(n?.valuesConflict),
      dbMatch: n?.match ?? 'none',
    },
    rank,
    models,
    mentionSummary: { total: models.length, mentioned, unmentioned: models.length - mentioned - failed - missing, failed, missing },
    switchOrder,
    dbFields,
    dbHeadline: n
      ? `식약처 공개 DB exact · ${n.basis ?? '기준량 미상'} 기준 · DB ${n.rows}건${n.valuesConflict ? ' · 값이 달라 범위' : ''} · 기준일 ${input.product.dbDate}`
      : `식약처 공개 DB 이름 일치 없음 · 포장 확인 · 기준일 ${input.product.dbDate}`,
    aiStated: ai,
    news: aggregateCitations(input.rows, input.roster, input.question.slug, input.week),
    disclaimers: { ...V9_DISCLAIMERS },
  };
}

/** 랭크 스티커의 짧은 추이 문구 (예: "145 → 103 → 96") */
export function trendArrow(lens: V9Lens): string {
  return lens.rank?.trendArrow ?? '—';
}

/** 다음 모델 인덱스 — [다른 AI 답변 보기] 한 탭에 쓸 다음 모델 */
export function nextModelId(lens: V9Lens, currentId: string | null): string {
  const order = lens.switchOrder;
  if (!order.length) return '';
  const idx = currentId ? order.indexOf(currentId) : -1;
  return order[(idx + 1) % order.length];
}

/** 모델 선택 상태 기본값: 첫 정상 응답 모델 */
export function defaultModelId(lens: V9Lens): string {
  return lens.switchOrder[0] ?? '';
}
