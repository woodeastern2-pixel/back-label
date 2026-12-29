import { productMap, questionMap, snapshot } from './snapshot';
import { parseResult, type CitationItem, type EntityRankItem } from './genrankApi';
import { loadBundledEdition } from './v9-edition-cache';
import { aggregateCitations, type LensRow } from './v9-answer-lens';
import { getBundledEntityOverview } from './entityRank';
import { extractNaturalMention, uniqueDomains } from './v91-excerpt';
import { genrankQuestionUrl, productPath, scanPath } from './slug';
import { V10_CATEGORY_DEFS, categoryDef, categoryTitle, type V10CategoryDef } from './v10-categories';
import type { PublicNutrition, Product } from './types';
import type {
  V91CardData,
  V91DbInfo,
  V91Dot,
  V91EntityRow,
  V91HomeModel,
  V91Mention,
  V91RankExample,
} from './v91-types';

/**
 * v10 — 첫 화면 엔진.
 *  - 기본(아이스크림): data/v9-editions/2026-12-27/results-food-frozen-best-general.json (GenRank API v2 실측 · 방법론 7.3)
 *  - 간식 카테고리(/c/…): data/snapshot.json 의 해당 질문 답변 (2026-12-20 GenRank 스냅샷 · 방법론 7.2)
 *  - v9.1의 고정 후보 목록(V91_CANDIDATES)을 제거하고, 판별 JSON에서 엔티티 수·언급 횟수·exact 여부·선정 3개·나머지 전체를
 *    매번 다시 계산한다. 다음 판 JSON(1/3 · 1/10 …)이 추가되면 코드 수정 없이 반영된다(6→8모델 로스터도 그대로).
 */
export const V91_QUESTION_SLUG = 'food-frozen-best-general';
export const V91_DEFAULT_DB_DATE = '2026-12-23';
export const V10_SELECTED_COUNT = 3;

/** 엔티티 slug · entitySlug → 카탈로그 제품(식약처 공개 DB 대조 결과 포함) */
const PRODUCT_BY_ENTITY = new Map<string, Product>();
for (const p of snapshot.products) {
  if (!PRODUCT_BY_ENTITY.has(p.slug)) PRODUCT_BY_ENTITY.set(p.slug, p);
  if (p.entitySlug && !PRODUCT_BY_ENTITY.has(p.entitySlug)) PRODUCT_BY_ENTITY.set(p.entitySlug, p);
}

/** 발췌 키워드에서 빼는 일반 단어(제품 고유명이 아닌 것) — 오귀속 방지 */
const GENERIC_TOKENS = new Set([
  '저당', '아이스크림', '우유', '초코', '밀크', '요거트', '젤리', '주스', '과자', '쿠키', '시리즈', '브랜드', '제품',
  '프리미엄', '미니', '유기농', '어린이', '대용량', '빙과', '무설탕', '제로', '저칼로리', '떡뻥', '쌀과자', '과일주스',
  '말차', '치즈케이크', '모나카', '캔디', '구미', '초코바', '아이스바', '바닐라', '딸기', '망고', '사과', '포도', '레몬',
  '블루베리', '스틱', '파인트', '소프트', '얼려먹는', '초코밀크향', '생우유', '생요거트', '아이스', '라떼', '커피',
]);

function normKey(s: string): string {
  return String(s ?? '')
    .toLowerCase()
    .replace(/[\s·()[\]{}.,'"’“”\-_/]/g, '');
}

function rangeStr(r: { min: number; max: number } | null | undefined): string | null {
  if (!r) return null;
  return r.min === r.max ? String(r.min) : `${r.min}~${r.max}`;
}

/** 괄호(맛 묶음 등)를 뺀 이름 — '상하목장 얼려먹는 아이스크림 (밀크 / 초코)' → '상하목장 얼려먹는 아이스크림' */
export function cleanEntityName(name: string): string {
  return String(name ?? '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 이름에 괄호·슬래시가 있어 한 이름이 여러 맛/종류를 묶고 있는지 */
export function isGroupedEntity(name: string): boolean {
  const n = String(name ?? '');
  return /\([^)]*[/·,][^)]*\)/.test(n) || /\([^)]*\)\s*$/.test(n) || / \/ /.test(n);
}

export interface EntityKeyword {
  kw: string;
  /** 괄호 뺀 전체 이름(또는 slug 문장) — 이것 자체가 원문에 나오면 강한 일치로 본다 */
  full: boolean;
}

function entityTokens(name: string, slug: string): string[] {
  const out: string[] = [];
  for (const t of [...cleanEntityName(name).split(/[\s/·,&+\-]+/), ...String(slug ?? '').split(/-+/)]) {
    const v = t.trim();
    if (v.length < 2) continue;
    if (out.some((x) => x.toLowerCase() === v.toLowerCase())) continue;
    out.push(v);
  }
  return out;
}

/**
 * v10 — 엔티티 이름에서 발췌 검색 키워드 후보를 만든다.
 *  1) 괄호 뺀 전체 이름(full)  2) 3글자 이상 고유 토큰(뒤에서부터)  3) 브랜드 첫 토큰(마지막 후보)
 */
export function keywordsForEntity(name: string, slug: string): EntityKeyword[] {
  const out: EntityKeyword[] = [];
  const add = (kw: string, full: boolean) => {
    const v = String(kw ?? '').trim();
    if (v.length < 2) return;
    if (out.some((x) => x.kw.toLowerCase() === v.toLowerCase())) return;
    out.push({ kw: v, full });
  };
  add(cleanEntityName(name), true);
  const tokens = entityTokens(name, slug);
  const first = (tokens[0] ?? '').toLowerCase();
  for (let i = tokens.length - 1; i >= 0; i--) {
    const t = tokens[i];
    if (t.length < 3) continue;
    const low = t.toLowerCase();
    if (GENERIC_TOKENS.has(low)) continue;
    if (first && low === first) continue;
    add(t, false);
  }
  if (tokens[0] && tokens.length >= 2 && tokens[0].length >= 3 && !GENERIC_TOKENS.has(tokens[0].toLowerCase())) {
    add(tokens[0], false);
  }
  return out;
}

function squash(s: string): string {
  return String(s ?? '')
    .toLowerCase()
    .replace(/[\s\-·/()[\]{},.&+_'"’“”:;~]/g, '');
}

/**
 * 응답 원문(response_text)에서 이 엔티티가 나온 완전한 문장/항목만 뽑는다.
 *  - 전체 이름 일치 → 그 발췌를 채택.
 *  - 토큰 폴백은 발췌 안에 엔티티 토큰이 2개 이상 함께 있을 때만 채택(다른 제품 문장 오귀속 방지).
 *  - 못 찾으면 빈 문자열 — v9.1의 첫 문장 폴백은 완전히 제거했다(화면은 '관련 원문 발췌 없음').
 */
export function excerptForEntity(
  rawTextByModel: Map<string, string>,
  modelIds: string[],
  name: string,
  slug: string,
): string {
  const tokens = entityTokens(name, slug);
  const firstLow = (tokens[0] ?? '').toLowerCase();
  let fallback = '';
  for (const { kw, full } of keywordsForEntity(name, slug)) {
    for (const mid of modelIds) {
      const raw = rawTextByModel.get(mid) ?? '';
      if (!raw) continue;
      const got = extractNaturalMention(raw, [kw]);
      if (!got) continue;
      const g = squash(got);
      const visible = g.includes(squash(kw));
      if (!full) {
        const present = tokens.filter((t) => g.includes(squash(t)));
        const low = kw.toLowerCase();
        // 브랜드 첫 토큰이 아니고 일반 단어가 아닌 고유 토큰이면 토큰 하나만으로도 채택(예: 멜론바)
        if (!(present.length >= 2 || (low !== firstLow && !GENERIC_TOKENS.has(low)))) continue;
      }
      // 발췌 안에 검색어가 실제로 보이면 바로 채택, 아니면(소제목만 일치) 후보로 남겨 둔다
      if (visible) return got;
      if (!fallback) fallback = got;
    }
  }
  return fallback;
}

function dbInfoOf(n: PublicNutrition | null, grouped: boolean): V91DbInfo {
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
    notExactNote: grouped ? '맛별 상이 · 포장 확인' : '포장 확인',
  };
}

/** v10 — 선정 기준 한 줄(예: '이름 일치 2 · 최다 언급 묶음 1' / '이름 일치 8개 중 많이 언급된 순 3') */
export function selectionBasisOf(selected: { dbExact: boolean; grouped: boolean }[], exactTotal: number): string {
  const exactSel = selected.filter((s) => s.dbExact).length;
  const nonExactSel = selected.length - exactSel;
  const parts: string[] = [];
  if (exactSel >= V10_SELECTED_COUNT) parts.push(`이름 일치 ${exactTotal}개 중 많이 언급된 순 ${exactSel}`);
  else if (exactSel > 0) parts.push(`이름 일치 ${exactSel}`);
  if (nonExactSel > 0) {
    const grouped = selected.some((s) => !s.dbExact && s.grouped);
    parts.push(`${grouped ? '최다 언급 묶음' : '최다 언급'} ${nonExactSel}`);
  }
  return parts.join(' · ');
}

export interface V10RosterModel {
  modelId: string;
  name: string;
  provider?: string;
}

export interface V10OkRow {
  modelId: string;
  entitiesRanked: EntityRankItem[];
  citations: CitationItem[];
  stated: string[];
  excerpt: string;
}

export interface V10AssembleInput {
  categoryKey: string;
  title: string;
  question: { slug: string; text: string; url: string };
  week: string;
  methodology: string;
  capturedAt: string;
  sourceKind: 'edition' | 'snapshot';
  roster: V10RosterModel[];
  okRows: V10OkRow[];
  failed: { modelId: string }[];
  rawTextByModel: Map<string, string>;
  rankExample: V91RankExample | null;
  /** 스냅샷 질문의 뉴스 인사이트 문구에 쓰는 이름(예: '과자') */
  topicLabel?: string;
}

interface EntityAgg {
  slug: string;
  name: string;
  mentionCount: number;
  order: number;
  modelNames: string[];
}

/**
 * v10 — 판별 응답(로스터 · 정상 응답 행)에서 엔티티 집계 · 선정 3개 · 전체 목록 · 카드 · 뉴스를 만든다.
 * 순수 함수(파일·네트워크 없음)라 6→8모델 등 임의 로스터로 테스트할 수 있다.
 */
export function assembleV10Model(input: V10AssembleInput): V91HomeModel {
  const { roster, okRows, failed, rawTextByModel } = input;
  const okByModel = new Map(okRows.map((r) => [r.modelId, r]));
  const failedSet = new Set(failed.map((f) => f.modelId));

  // 1) 엔티티 집계 — 로스터 순서대로 정상 응답의 role=answer 엔티티를 슬러그 중복 제거
  const agg = new Map<string, EntityAgg>();
  let order = 0;
  for (const m of roster) {
    const row = okByModel.get(m.modelId);
    if (!row) continue;
    const seenInRow = new Set<string>();
    for (const e of row.entitiesRanked) {
      if (seenInRow.has(e.slug)) continue;
      seenInRow.add(e.slug);
      let a = agg.get(e.slug);
      if (!a) {
        a = { slug: e.slug, name: e.name || e.slug, mentionCount: 0, order: order++, modelNames: [] };
        agg.set(e.slug, a);
      }
      a.mentionCount += 1;
      if (!a.modelNames.includes(m.name)) a.modelNames.push(m.name);
    }
  }
  const all = [...agg.values()];

  // 2) 식약처 공개 DB 정확 일치 여부
  const rowsInfo = all.map((e) => {
    const p = PRODUCT_BY_ENTITY.get(e.slug) ?? null;
    const nut = p?.mfds.nutrition ?? null;
    const grouped = isGroupedEntity(e.name);
    return { ...e, product: p, nutrition: nut, grouped, dbExact: Boolean(nut && nut.match === 'exact') };
  });

  // 3) 선정 — 이름 일치(exact)를 많이 언급된 순으로 먼저, 모자라면 가장 많이 언급된 비일치 엔티티로 3개 채움
  const exactRows = rowsInfo.filter((r) => r.dbExact).sort((a, b) => b.mentionCount - a.mentionCount || a.order - b.order);
  const nonExactRows = rowsInfo.filter((r) => !r.dbExact).sort((a, b) => b.mentionCount - a.mentionCount || a.order - b.order);
  const selected = [...exactRows.slice(0, V10_SELECTED_COUNT)];
  if (selected.length < V10_SELECTED_COUNT) selected.push(...nonExactRows.slice(0, V10_SELECTED_COUNT - selected.length));
  const selectedSlugs = new Set(selected.map((s) => s.slug));

  // 4) 카드 3개 — 점 N개 · 발췌 · 인용 · 식약처 DB
  const cards: V91CardData[] = selected.map((s) => {
    const target = new Set([
      normKey(s.slug),
      normKey(s.name),
      normKey(s.product?.slug ?? ''),
      normKey(s.product?.name ?? ''),
      normKey(s.product?.entitySlug ?? ''),
    ]);
    const hitOf = (row: V10OkRow) =>
      row.entitiesRanked.find((e) => target.has(normKey(e.slug)) || target.has(normKey(e.name))) ?? null;

    const dots: V91Dot[] = roster.map((m) => {
      const row = okByModel.get(m.modelId);
      if (!row) {
        return {
          modelId: m.modelId,
          modelName: m.name,
          mentioned: false,
          status: failedSet.has(m.modelId) ? 'failed' : 'missing',
        };
      }
      return { modelId: m.modelId, modelName: m.name, mentioned: Boolean(hitOf(row)), status: 'ok' };
    });

    const mentions: V91Mention[] = [];
    for (const m of roster) {
      const row = okByModel.get(m.modelId);
      if (!row) continue;
      const hit = hitOf(row);
      if (!hit) continue;
      mentions.push({
        modelId: m.modelId,
        modelName: m.name,
        provider: m.provider ?? '',
        mentionRank: hit.rank ?? null,
        excerpt: excerptForEntity(rawTextByModel, [m.modelId], s.name, s.slug),
        citationDomains: uniqueDomains(row.citations.map((c) => c.domain)),
        citationCount: row.citations.length,
      });
    }

    const groupedNote = s.dbExact
      ? null
      : s.grouped
        ? '두 맛을 묶어 말했어요. 포장에서 맛을 확인해 주세요'
        : '이름이 정확히 일치하는 식약처 영양정보가 없어요. 포장에서 확인해 주세요';

    return {
      slug: s.slug,
      name: s.name,
      entitySlug: s.product?.entitySlug ?? s.slug,
      mentionCount: dots.filter((d) => d.mentioned).length,
      totalModels: roster.length,
      dots,
      mentions,
      db: dbInfoOf(s.nutrition, s.grouped),
      productHref: s.product ? productPath(s.product.slug) : null,
      scanHref: scanPath(s.product?.slug ?? s.slug),
      grouped: s.grouped,
      groupedNote,
      searchQuery: cleanEntityName(s.name),
      inCatalog: Boolean(s.product),
    };
  });

  // 5) 전체 엔티티 목록(먼저 보여 줄 3개 포함) — 선정 3개 먼저, 나머지는 처음 나온 순서
  const ordered = [
    ...rowsInfo.filter((r) => selectedSlugs.has(r.slug)).sort((a, b) => selected.findIndex((s) => s.slug === a.slug) - selected.findIndex((s) => s.slug === b.slug)),
    ...rowsInfo.filter((r) => !selectedSlugs.has(r.slug)).sort((a, b) => a.order - b.order),
  ];
  const entities: V91EntityRow[] = ordered.map((r) => ({
    slug: r.slug,
    name: r.name,
    mentionCount: r.mentionCount,
    order: r.order,
    dbExact: r.dbExact,
    dbBasis: r.dbExact ? (r.nutrition?.basis ?? null) : null,
    grouped: r.grouped,
    selected: selectedSlugs.has(r.slug),
    productHref: r.product ? productPath(r.product.slug) : null,
    modelNames: r.modelNames,
  }));

  // 6) 뉴스 인사이트 — 12-27 판(인용 유형 있음)은 유형별 집계, 12-20 스냅샷은 유형 분류가 없어 총 건수만
  const lensRows: LensRow[] = okRows.map((r) => ({
    modelId: r.modelId,
    model: roster.find((m) => m.modelId === r.modelId)?.name ?? r.modelId,
    status: 'ok',
    excerpt: r.excerpt,
    entities: r.entitiesRanked,
    citations: r.citations,
    stated: r.stated,
  }));
  const baseNews = aggregateCitations(lensRows, roster, input.question.slug, input.week);
  const hasTypes = baseNews.shoppingPortal + baseNews.public > 0;
  const news = hasTypes
    ? baseNews
    : {
        ...baseNews,
        headline: `${input.topicLabel ?? '간식'} 추천 AI 답변 · 인용 ${baseNews.total}건`,
        detail: `인용 ${baseNews.total}건 — 이 질문은 ${input.week} 판 스냅샷이라 인용 유형(쇼핑·포털 등) 분류가 없어 유형별 비율은 세지 않았어요.`,
        scopeNote: `질문 1개(${input.question.slug}) · ${input.week} 판 · 응답 ${okRows.length}개 인용 ${baseNews.total}건 한정 — 다른 질문·판에 일반화하지 않습니다.`,
      };

  const dbDate = cards.find((c) => c.db.exact)?.db.date ?? V91_DEFAULT_DB_DATE;
  const totals = snapshot.meta.totals;

  return {
    categoryKey: input.categoryKey,
    title: input.title,
    sourceKind: input.sourceKind,
    week: input.week,
    methodology: input.methodology,
    capturedAt: input.capturedAt,
    question: input.question,
    totalModels: roster.length,
    okModels: okRows.length,
    cards,
    news,
    rankExample: input.rankExample,
    dbDate,
    catalog: {
      products: totals.products,
      questions: totals.questions,
      answers: totals.answers,
      dbMatched: snapshot.mfds.matched.nutrition,
    },
    totalEntities: all.length,
    totalEntityMentions: all.reduce((n, e) => n + e.mentionCount, 0),
    selectionBasis: selectionBasisOf(selected, exactRows.length),
    entities,
  };
}

interface EditionRaw {
  responses?: unknown[];
}

/**
 * 기본(아이스크림) 모델 — data/v9-editions 의 2026-12-27 판별 JSON(배포 포함 · 실측)에서 만든다.
 * 판이 없거나 파서가 거부하면 null(숫자를 지어내지 않음).
 */
export function buildV91HomeModel(now: number = Date.now()): V91HomeModel | null {
  const def = categoryDef('icecream')!;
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
  const rawObj = edition.raw as EditionRaw;
  for (const r of rawObj.responses ?? []) {
    if (r && typeof r === 'object') {
      const o = r as { model_id?: unknown; response_text?: unknown };
      if (typeof o.model_id === 'string' && typeof o.response_text === 'string') {
        rawTextByModel.set(o.model_id, o.response_text);
      }
    }
  }

  const okRows: V10OkRow[] = parsed.rows
    .filter((r) => r.status === 'ok')
    .map((r) => ({
      modelId: r.modelId,
      entitiesRanked: r.entitiesRanked,
      citations: r.citations,
      stated: r.stated,
      excerpt: r.excerpt,
    }));

  // ⓘ 안에만 조용히 적는 예시 — GenRank 아이스크림 및 빙과 노출 순위(빠삐코 96위/556). 영양·품질 순위 아님.
  const heroP = productMap.get('빠삐코');
  const heroOv = getBundledEntityOverview('빠삐코');
  const rankExample: V91RankExample | null =
    heroP && heroOv?.view.primaryCategory
      ? {
          productName: heroP.name,
          rank: heroOv.view.primaryCategory.rank,
          total: heroOv.view.primaryCategory.total,
          categoryName: heroOv.view.primaryCategory.nameKo,
        }
      : null;

  return assembleV10Model({
    categoryKey: def.key,
    title: categoryTitle(def, parsed.roster.length),
    question: { slug: q.slug, text: q.text, url: q.genrankUrl || genrankQuestionUrl(q.slug) },
    week: parsed.week,
    methodology: parsed.methodology,
    capturedAt: edition.meta.capturedAt,
    sourceKind: 'edition',
    roster: parsed.roster.map((m) => ({ modelId: m.modelId, name: m.name, provider: m.provider })),
    okRows,
    failed: parsed.failed.map((f) => ({ modelId: f.modelId })),
    rawTextByModel,
    rankExample,
    topicLabel: '아이스크림',
  });
}

/**
 * v10 — 간식 카테고리(/c/{key}) 모델. data/snapshot.json 의 해당 질문 답변(2026-12-20 GenRank 스냅샷 · 방법론 7.2)으로
 * 같은 엔진(assembleV10Model)에서 엔티티 수·선정 3개·나머지 전체를 계산한다.
 */
export function buildV10CategoryModel(key: string, _now: number = Date.now()): V91HomeModel | null {
  const def: V10CategoryDef | null = categoryDef(key);
  if (!def) return null;
  if (def.source === 'edition') return buildV91HomeModel(_now);

  const q = questionMap.get(def.slug);
  if (!q) return null;

  const roster: V10RosterModel[] = q.answers.map((a) => ({ modelId: a.modelId, name: a.modelName, provider: a.provider }));
  const rawTextByModel = new Map<string, string>();
  const okRows: V10OkRow[] = [];
  for (const a of q.answers) {
    rawTextByModel.set(a.modelId, a.text);
    const entitiesRanked: EntityRankItem[] = (a.entities ?? []).map((e) => ({
      slug: e.slug,
      name: e.name,
      rank: e.rank ?? null,
    }));
    const citations: CitationItem[] = (a.citations ?? []).map((c) => ({
      url: c.url,
      domain: c.domain ?? '',
      title: c.title ?? '',
      type: 'unknown',
    }));
    okRows.push({
      modelId: a.modelId,
      entitiesRanked,
      citations,
      stated: [],
      excerpt: String(a.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 180),
    });
  }

  return assembleV10Model({
    categoryKey: def.key,
    title: categoryTitle(def, roster.length),
    question: { slug: q.slug, text: q.text, url: q.genrankUrl || genrankQuestionUrl(q.slug) },
    week: q.weekStart,
    methodology: '7.2',
    capturedAt: snapshot.meta.builtAt,
    sourceKind: 'snapshot',
    roster,
    okRows,
    failed: [],
    rawTextByModel,
    rankExample: null,
    topicLabel: def.label,
  });
}

/** 모든 간식 카테고리 모델(홈 칩·검증용) — 키 순서는 V10_CATEGORY_DEFS 그대로 */
export function buildAllV10Models(now: number = Date.now()): V91HomeModel[] {
  return V10_CATEGORY_DEFS.map((d) => buildV10CategoryModel(d.key, now)).filter((m): m is V91HomeModel => Boolean(m));
}
