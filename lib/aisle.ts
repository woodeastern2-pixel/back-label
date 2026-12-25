/**
 * v3 「성수동 컨셉 매대 × X-Ray 광학 돋보기」 공용 규칙.
 * - 10종 시그니처 제품(콘셉트 03/02와 같은 10개) · 카테고리별 자동 생성 패키지 디자인 규칙(시드 기반)
 * - 502개 검색/분류/정렬 · X-Ray 모델(각설탕 환산·미기재 경고·원문 인용)
 * 숫자·문장은 전부 data/snapshot.json 실값에서만 온다(여기서 지어내는 값 0).
 */
import type { GroupKey, PackageType, PublicNutrition, QuestionStats } from './types';
import { sugarCubes, sugarDailyPct, GRAMS_PER_SUGAR_CUBE, type SugarCubeInfo } from './sugar';

export interface ShelfLike {
  slug: string;
  name: string;
  group: GroupKey;
  groups: GroupKey[];
  type: PackageType;
  quote: {
    text: string;
    modelName: string;
    modelId: string;
    questionSlug: string;
    questionText: string;
  } | null;
  claims: {
    kcal: number | null;
    sugar: number | null;
    sodium: number | null;
    sweeteners: string[];
    genericSweetener: boolean;
    origin: boolean;
  };
  missing: string[];
  mentionCount: number;
  modelCount: number;
  questionCount: number;
  questions: string[];
  featuredRank: number | null;
  /** 식약처 공개 DB(전국통합식품영양성분정보) 이름 일치 결과 — 없으면 미등록 */
  mfds?: { nutrition?: PublicNutrition | null } | null;
}

/** v5.3 — 전체 매대 첫 탭은 ‘식약처 DB 확인됨’(매칭 완료 203개), 그다음 추천 10 · 카테고리 */
export type ShelfTabKey = 'db' | 'featured' | GroupKey;

/** v5.3 — 매칭 완료 필터·배지 문구 (식약처 공개 DB 영양성분 이름 일치 제품만) */
export const DB_VERIFIED_LABEL = '식약처 DB 확인됨';
export const DB_TAB: ShelfTabKey = 'db';

/** 식약처 공개 DB(영양성분)와 이름이 일치한 제품인지 — 매칭 규칙은 build-snapshot/match-public-db 그대로, 여기서 지어내지 않는다. */
export function isDbVerified(p: Pick<ShelfLike, 'mfds'>): boolean {
  return Boolean(p.mfds && p.mfds.nutrition);
}

/** 탭 이름 — 'db' 는 식약처 DB 확인됨, 'featured' 는 추천, 나머지는 묶음 이름 */
export function tabLabel(tab: ShelfTabKey): string {
  if (tab === 'db') return DB_VERIFIED_LABEL;
  if (tab === 'featured') return '추천';
  return GROUP_NAME[tab] ?? tab;
}

/**
 * v5.3.1 — 빌드 때 미리 그려 두는(정적 생성) 제품 페이지의 기본 목록.
 * AWS Amplify Gen3 배포는 라우트 설정이 409,600바이트(약 1,780 라우트)를 넘으면 배포를 거절한다(1,413제품 × 3라우트 = 4,515라우트 ≈ 1.04MB).
 * 그래서 식약처 DB 확인 제품(203) + 시그니처 10 만 정적으로 미리 그리고, 나머지 제품 페이지는 `dynamicParams` 로 첫 요청 때 서버리스에서 렌더한다(내용·URL 동일).
 */
export function preRenderProductSlugs<T extends ShelfLike>(products: T[]): string[] {
  const out = new Set<string>();
  for (const p of products) if (isDbVerified(p)) out.add(p.slug);
  for (const s of SIGNATURES) out.add(s.slug);
  return [...out];
}

/* ------------------------------------------------------------------ */
/* 10종 시그니처 — concepts/03-aisle-shelf.html 과 같은 제품·비율·3단 배치 */
/* ------------------------------------------------------------------ */

export interface SignatureInfo {
  key: string;
  slug: string;
  no: string;
  short: string;
  kind: string;
  tier: 1 | 2 | 3;
  w: number;
  h: number;
}

export const SIGNATURES: SignatureInfo[] = [
  { key: 'kellogg', slug: '켈로그', no: '01', short: '켈로그', kind: '시리얼', tier: 2, w: 248, h: 300 },
  { key: 'monster', slug: '몬스터-에너지-울트라', no: '02', short: '몬스터', kind: '에너지 드링크', tier: 2, w: 84, h: 248 },
  { key: 'cupnoodle', slug: '오뚜기-컵누들', no: '03', short: '컵누들', kind: '컵라면', tier: 2, w: 118, h: 132 },
  { key: 'pepsi', slug: '펩시-제로슈거-라임향', no: '04', short: '펩시', kind: '제로 탄산', tier: 2, w: 64, h: 150 },
  { key: 'haribo', slug: '하리보-골드베렌', no: '05', short: '하리보', kind: '젤리', tier: 1, w: 150, h: 182 },
  { key: 'fromit', slug: '프롬잇-프로틴칩', no: '06', short: '프롬잇', kind: '단백질 과자', tier: 1, w: 148, h: 184 },
  { key: 'ketolab', slug: '키토랩-스테비아-초콜릿', no: '07', short: '키토랩', kind: '초콜릿', tier: 1, w: 108, h: 174 },
  { key: 'lalasweet', slug: '라라스윗', no: '08', short: '라라스윗', kind: '요거트 아이스크림', tier: 3, w: 150, h: 188 },
  { key: 'soy', slug: '매일두유-99.9', no: '09', short: '매일두유', kind: '두유', tier: 3, w: 92, h: 170 },
  { key: 'diplow', slug: '빙그레-딥앤로우', no: '10', short: '딥앤로우', kind: '아이스크림', tier: 3, w: 148, h: 128 },
];

export const SIGNATURE_BY_SLUG: Map<string, SignatureInfo> = new Map(SIGNATURES.map((s) => [s.slug, s]));

export function signatureOf(slug: string): SignatureInfo | null {
  return SIGNATURE_BY_SLUG.get(slug) ?? null;
}

export function signatureNo(slug: string): string | null {
  return SIGNATURE_BY_SLUG.get(slug)?.no ?? null;
}

export function specimenLabel(p: ShelfLike): string {
  const sig = signatureOf(p.slug);
  if (sig) return `SPECIMEN ${sig.no}`;
  if (p.featuredRank !== null) return `SPECIMEN ${String(p.featuredRank + 1).padStart(2, '0')}`;
  const parts = shortNameParts(p.name);
  return `SPECIMEN · ${parts.brand}`;
}

/* ------------------------------------------------------------------ */
/* 패키지 기본 크기 · 자동 생성 템플릿(카테고리별 8종) · 시드 컬러          */
/* ------------------------------------------------------------------ */

export const PACK_DIMS: Record<PackageType, { w: number; h: number }> = {
  cereal: { w: 210, h: 264 },
  can: { w: 70, h: 150 },
  bottle: { w: 76, h: 176 },
  snack: { w: 138, h: 172 },
  pouch: { w: 126, h: 168 },
  chocolate: { w: 104, h: 160 },
  icecream: { w: 136, h: 162 },
  ramen: { w: 112, h: 128 },
  jar: { w: 100, h: 142 },
  formula: { w: 140, h: 182 },
  dairy: { w: 76, h: 176 },
  box: { w: 170, h: 200 },
};

export const PACK_TEMPLATES = 8;

export function productDims(p: { slug: string; type: PackageType }): { w: number; h: number } {
  const sig = signatureOf(p.slug);
  if (sig) return { w: sig.w, h: sig.h };
  return PACK_DIMS[p.type] ?? { w: 120, h: 160 };
}

export function hash32(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** 제품별 시드 — 같은 slug는 서버/클라이언트에서 항상 같은 그림이 된다. */
export function templateIndex(slug: string): number {
  return hash32(`tpl|${slug}`) % PACK_TEMPLATES;
}

export interface PackPalette {
  main: string;
  deep: string;
  soft: string;
  accent: string;
  ink: string;
  paper: string;
}

/** 보라·자홍·네온을 뺀 식품 패키지 팔레트 16종 */
export const PALETTES: PackPalette[] = [
  { main: '#D8232A', deep: '#9E151B', soft: '#F6DAD7', accent: '#F2B233', ink: '#1A1412', paper: '#FFF9F2' },
  { main: '#E4741F', deep: '#A84D10', soft: '#FBE5D2', accent: '#1F4A35', ink: '#24160C', paper: '#FFFBF5' },
  { main: '#E8B231', deep: '#A97A14', soft: '#FBF0CF', accent: '#1F3C66', ink: '#241C0A', paper: '#FFFDF6' },
  { main: '#9BC53D', deep: '#63861F', soft: '#ECF5D5', accent: '#1B2A12', ink: '#14200B', paper: '#FAFDF2' },
  { main: '#2E6B4F', deep: '#1A4532', soft: '#DCEBE1', accent: '#E9C46A', ink: '#10241A', paper: '#F8FBF8' },
  { main: '#1E7F82', deep: '#0F5457', soft: '#D6EDED', accent: '#F4C95D', ink: '#0B2425', paper: '#F5FBFB' },
  { main: '#1F3C66', deep: '#122647', soft: '#DCE5F2', accent: '#7FDCFF', ink: '#0B1626', paper: '#F7FAFE' },
  { main: '#3E8EC4', deep: '#235F8C', soft: '#D9EBF7', accent: '#1B2A38', ink: '#0D2233', paper: '#F7FBFE' },
  { main: '#BFE1EE', deep: '#6FA9C4', soft: '#EEF8FC', accent: '#1E3A4D', ink: '#122631', paper: '#FFFFFF' },
  { main: '#6B4226', deep: '#412614', soft: '#EBDCCB', accent: '#E9B872', ink: '#23150B', paper: '#FBF6F0' },
  { main: '#F1E3C8', deep: '#C9B28D', soft: '#FBF6EA', accent: '#9E2B25', ink: '#2B2114', paper: '#FFFDF8' },
  { main: '#77793B', deep: '#4C4E20', soft: '#ECECD4', accent: '#F2E5B8', ink: '#1F2110', paper: '#FBFBF0' },
  { main: '#C8452D', deep: '#8C2A1A', soft: '#F7DDD4', accent: '#2B2D2F', ink: '#26100A', paper: '#FFF8F4' },
  { main: '#2B2F36', deep: '#15181D', soft: '#E3E5E8', accent: '#E0B567', ink: '#241E15', paper: '#F7F2E8' },
  { main: '#F3D36A', deep: '#BC9A2C', soft: '#FBF2CE', accent: '#2B2A26', ink: '#2A2311', paper: '#FFFDF4' },
  { main: '#3FA7A0', deep: '#1F6F6A', soft: '#DAF0EE', accent: '#F6D06B', ink: '#0C2624', paper: '#F6FCFB' },
];

export function packPalette(slug: string): PackPalette {
  return PALETTES[hash32(`pal|${slug}`) % PALETTES.length];
}

/** 이름 → 패키지 라벨의 큰 줄(brand)·작은 줄(sub). 넘치는 글자는 잘라 넣는다. */
export function shortNameParts(name: string): { brand: string; sub: string } {
  const clean = String(name ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return { brand: '제품', sub: '' };
  const dash = clean.split(/\s+[-–—]\s+/);
  if (dash.length >= 2 && dash[0].trim()) {
    return { brand: clip(dash[0].trim(), 7), sub: clip(dash.slice(1).join(' ').trim(), 16) };
  }
  const tokens = clean.split(' ').filter(Boolean);
  if (tokens.length >= 2) {
    const brand = tokens[0];
    const sub = tokens.slice(1).join(' ');
    if (brand.length <= 8) return { brand: clip(brand, 8), sub: clip(sub, 16) };
    return { brand: clip(brand, 7), sub: clip(`${brand.slice(7)} ${sub}`.trim(), 16) };
  }
  const only = tokens[0] ?? clean;
  if (only.length <= 6) return { brand: only, sub: '' };
  return { brand: clip(only, 6), sub: clip(only.slice(6), 16) };
}

function clip(s: string, max: number): string {
  const chars = Array.from(s);
  if (chars.length <= max) return s;
  return `${chars.slice(0, max - 1).join('')}…`;
}

export const TYPE_LABEL: Record<PackageType, string> = {
  cereal: '시리얼',
  can: '캔 음료',
  bottle: '병 음료',
  snack: '과자',
  pouch: '파우치 간식',
  chocolate: '초콜릿',
  icecream: '아이스크림',
  ramen: '컵라면',
  jar: '병·단지',
  formula: '분유·영양',
  dairy: '유제품',
  box: '박스',
};

export function kindLabel(p: Pick<ShelfLike, 'slug' | 'type'>): string {
  const sig = signatureOf(p.slug);
  return sig ? sig.kind : TYPE_LABEL[p.type] ?? '제품';
}

export const GROUP_NAME: Record<GroupKey, string> = {
  kids: '아이 먹거리',
  zero: '제로·저당',
  import: '수입 과자',
  protein: '단백질·건강 간식',
  coffee: '커피·차',
  convenience: '편의점 간편식',
};

export function groupName(key: GroupKey): string {
  return GROUP_NAME[key] ?? key;
}

/* ------------------------------------------------------------------ */
/* FACT A/B/C 한 줄 — data/snapshot.json 의 집계에서만 만든다             */
/* ------------------------------------------------------------------ */

export interface FactLine {
  head: string;
  line: string;
}

export function factLineFor(group: GroupKey, stats: QuestionStats): FactLine {
  const head = `${GROUP_NAME[group] ?? group} ${stats.answers}답변`;
  let line: string;
  if (group === 'kids') {
    line = `열량 ${stats.kcalStated} · 원산지 ${stats.originStated} · 감미료 이름 ${stats.sweetenerSpecific}`;
  } else if (group === 'zero') {
    line = `감미료 이름 ${stats.sweetenerSpecific} · 언급 없음 ${stats.sweetenerNone} (${stats.sweetenerNonePct}%)`;
  } else if (group === 'import') {
    line = `원산지 ${stats.originStated} · 나라 이름 ${stats.countryStated} · 열량 ${stats.kcalStated}`;
  } else if (group === 'protein') {
    line = `열량 ${stats.kcalStated} · 당류 ${stats.sugarStated} · 감미료 이름 ${stats.sweetenerSpecific}`;
  } else if (group === 'coffee') {
    line = `감미료 이름 ${stats.sweetenerSpecific} · 언급 없음 ${stats.sweetenerNone} (${stats.sweetenerNonePct}%)`;
  } else {
    line = `열량 ${stats.kcalStated} · 원산지 ${stats.originStated} · 감미료 이름 ${stats.sweetenerSpecific}`;
  }
  return { head, line };
}

/* ------------------------------------------------------------------ */
/* X-Ray 광학 돋보기 모델 — 렌즈 안쪽에 투시되는 값·경고·원문              */
/* ------------------------------------------------------------------ */

export interface XrayModel {
  hasSugar: boolean;
  sugar: SugarCubeInfo | null;
  sugarPct: number;
  heroMain: string;
  heroUnit: string;
  heroSubMain: string;
  heroSubNote: string;
  warnings: string[];
  allStated: boolean;
  quoteText: string;
  quoteModel: string;
  quoteQuestion: string;
  quoteModelLine: string;
  side: { label: string; value: string; empty: boolean }[];
  readoutHero: string;
  readoutQuote: string;
  sugarLabel: string;
}

export function fmtNum(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);
}

export function buildXrayModel(
  p: Pick<ShelfLike, 'name' | 'claims' | 'missing' | 'quote' | 'questionCount' | 'modelCount'>,
): XrayModel {
  const c = p.claims;
  const hasSugar = c.sugar !== null && c.sugar !== undefined && Number.isFinite(c.sugar);
  const sugar = hasSugar ? sugarCubes(c.sugar) : null;
  const sugarPct = hasSugar ? sugarDailyPct(c.sugar) : 0;
  const warnings = p.missing.map((m) => `${m} 미기재`);
  const allStated = warnings.length === 0;
  const q = p.quote;

  const heroMain = hasSugar && sugar ? fmtNum(sugar.grams) : '수치 미기재';
  const heroUnit = hasSugar ? 'g' : '';
  const heroSubMain = hasSugar && sugar ? `= 각설탕 ${Number.isInteger(sugar.displayCubes) ? sugar.displayCubes : sugar.displayCubes.toFixed(1)}개` : '당류 수치 미기재';
  const heroSubNote = hasSugar ? `1개 ${GRAMS_PER_SUGAR_CUBE}g · 1일 기준치 참고 ${sugarPct}%` : `AI 원문에 당류 g 수치 없음 · 1개 ${GRAMS_PER_SUGAR_CUBE}g 기준`;

  const side: XrayModel['side'] = [
    { label: '열량', value: c.kcal !== null ? `${fmtNum(c.kcal)} kcal` : '—', empty: c.kcal === null },
    { label: '원산지', value: c.origin ? '언급' : '—', empty: !c.origin },
    {
      label: '감미료',
      value: c.sweeteners.length > 0 ? c.sweeteners.join('·') : c.genericSweetener ? '뭉뚱그림' : '—',
      empty: c.sweeteners.length === 0 && !c.genericSweetener,
    },
    { label: '당류', value: c.sugar !== null ? `${fmtNum(c.sugar)} g` : '—', empty: c.sugar === null },
    { label: '나트륨', value: c.sodium !== null ? `${c.sodium} mg` : '—', empty: c.sodium === null },
  ];

  const sugarLabel = hasSugar && sugar ? sugar.label : '수치 미기재';
  const readoutHero = hasSugar && sugar ? `당류 ${fmtNum(sugar.grams)}g = ${sugar.label}` : '당류 수치 미기재 · 각설탕 환산 불가';
  const quoteSnippet = q ? q.text.replace(/\s+/g, ' ').slice(0, 16) : '원문 없음';
  const readoutQuote = q ? `AI 답변 원문 · “${quoteSnippet}…”` : 'AI 답변 원문 없음';

  return {
    hasSugar,
    sugar,
    sugarPct,
    heroMain,
    heroUnit,
    heroSubMain,
    heroSubNote,
    warnings,
    allStated,
    quoteText: q ? q.text : 'AI 답변의 추천 목록에 이름이 올랐지만, 이 제품을 설명한 문장은 찾지 못했습니다.',
    quoteModel: q ? q.modelName : 'GenRank.com 측정 응답',
    quoteQuestion: q ? q.questionText : `질문 ${p.questionCount}개 · AI ${p.modelCount}곳에서 언급`,
    quoteModelLine: q ? `— ${q.modelName} · Q. ${q.questionText}` : `— GenRank.com · 질문 ${p.questionCount}개 · AI ${p.modelCount}곳`,
    side,
    readoutHero,
    readoutQuote,
    sugarLabel,
  };
}

/* ------------------------------------------------------------------ */
/* 매대 진열 정렬 · 502개 즉시 검색 · 페이지(12개)                        */
/* ------------------------------------------------------------------ */

export const PAGE_SIZE = 12;

function norm(s: string): string {
  return String(s ?? '').toLowerCase().replace(/\s+/g, '');
}

export function searchProducts<T extends ShelfLike>(products: T[], rawQuery: string): T[] {
  const q = norm(rawQuery.trim());
  if (!q) return [];
  const hits = products.filter((p) => norm(p.name).includes(q) || norm(p.slug).includes(q) || norm(kindLabel(p)).includes(q));
  return sortShelf(hits);
}

export function sortShelf<T extends ShelfLike>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    // v5.3 — 식약처 공개 DB와 이름이 일치한 제품(203개)이 먼저 보이게. 나머지 정렬은 그대로.
    const da = isDbVerified(a) ? 0 : 1;
    const db = isDbVerified(b) ? 0 : 1;
    if (da !== db) return da - db;
    const ra = a.featuredRank ?? Number.POSITIVE_INFINITY;
    const rb = b.featuredRank ?? Number.POSITIVE_INFINITY;
    if (ra !== rb) return ra - rb;
    if (b.mentionCount !== a.mentionCount) return b.mentionCount - a.mentionCount;
    if (b.modelCount !== a.modelCount) return b.modelCount - a.modelCount;
    if (b.questionCount !== a.questionCount) return b.questionCount - a.questionCount;
    return a.name.localeCompare(b.name, 'ko');
  });
}

export function productsForTab<T extends ShelfLike>(products: T[], tab: ShelfTabKey): T[] {
  if (tab === 'featured') {
    const bySlug = new Map(products.map((p) => [p.slug, p]));
    return SIGNATURES.map((s) => bySlug.get(s.slug)).filter((p): p is T => Boolean(p));
  }
  if (tab === 'db') return sortShelf(products.filter((p) => isDbVerified(p)));
  return sortShelf(products.filter((p) => p.groups.includes(tab)));
}

export function paginate<T>(list: T[], page: number, size = PAGE_SIZE): { items: T[]; page: number; pages: number; total: number; start: number; end: number } {
  const pages = Math.max(1, Math.ceil(list.length / size));
  const safe = Math.min(Math.max(0, page), pages - 1);
  const start = safe * size;
  const items = list.slice(start, start + size);
  return { items, page: safe, pages, total: list.length, start: list.length ? start + 1 : 0, end: start + items.length };
}

export function chunkRows<T>(items: T[], perRow: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += perRow) rows.push(items.slice(i, i + perRow));
  return rows;
}

/** 공개 DB 고지 문장 — 실데이터(행 수·일치 수·제품 수)에서 만든다. */
export function dbNoteFrom(mfds: {
  keyMode: string;
  products: number;
  matched: { recall: number; cert: number; blocked: number; nutrition?: number; origin?: number };
  endpoints: Record<string, { rowsFetched: number }>;
}): { rows: number; hit: number; note: string; short: string } {
  const rows = Object.values(mfds.endpoints).reduce((n, e) => n + e.rowsFetched, 0);
  const comma = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const nut = mfds.matched.nutrition ?? 0;
  const org = mfds.matched.origin ?? 0;
  const hit = mfds.matched.recall + mfds.matched.cert + mfds.matched.blocked + nut;
  if (mfds.keyMode === 'sample') {
    const keyLabel = '샘플 키';
    const note = `AI 답변 원문에서 읽은 값입니다. 공개 DB 열은 ‘미확인’(식약처 ${keyLabel} ${rows}행 중 이름 일치 ${hit}건 · 대상 ${mfds.products}개)이며, 회수·부적합 ‘조회 결과 없음’은 안전 보증이 아닙니다.`;
    const short = `식약처 ${keyLabel} ${rows}행 조회 · 일치 ${hit}/${mfds.products} · 전수 대조 전`;
    return { rows, hit, note, short };
  }
  const note = `AI 답변 원문에서 읽은 값입니다. 공개 공식 DB 4종 ${comma(rows)}행과 이름 전수 대조: 영양성분 ${nut}/${mfds.products} · 원산지(수입 국가) ${org}/${mfds.products} · 어린이 품질인증 ${mfds.matched.cert}/${mfds.products} · 회수·판매중지 ${mfds.matched.recall}/${mfds.products} · 해외직구 차단 ${mfds.matched.blocked}/${mfds.products}. 이름이 맞지 않은 칸은 ‘미확인’이며, 조회 결과 없음은 안전 보증이 아닙니다.`;
  const short = `공개 공식 DB ${comma(rows)}행 전수 대조 · 영양 ${nut} · 원산지 ${org} · 품질인증 ${mfds.matched.cert} · 회수 ${mfds.matched.recall} · 차단 ${mfds.matched.blocked} / ${mfds.products}`;
  return { rows, hit, note, short };
}
