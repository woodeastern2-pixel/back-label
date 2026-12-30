/** 「우리 집 장바구니」 — 브라우저 localStorage 저장 (계정 없음). */

export const BASKET_KEY = 'back-label:basket:v1';
export const BASKET_EVENT = 'back-label:basket';

export type BasketDecision = 'change' | 'keep' | 'hold';
export type BasketCriterion = 'sugar' | 'kcal' | 'sweetener';
export type BasketCheckOutcome = 'same' | 'changed' | 'incomparable';

export interface BasketItem {
  slug: string;
  name: string;
  addedAt: string;
  /** v7 — 내가 고른 이유 (사용자가 적은 한 줄) */
  reason?: string;
  /** v7 — 담은 시점의 GenRank 측정 주. 새 측정 주가 오면 ‘다시 확인’ 표시의 기준이 된다. */
  savedWeek?: string;
  /** v8 — 장보기 결정: 후보 변경 / 유지 / 확인 보류 */
  decision?: BasketDecision;
  /** v8 — 어떤 기준(당류·열량·감미료)으로 결정했는지 */
  criterion?: BasketCriterion;
  /* ---------- v8.2 — 「이번 주, 내 선택 다시 뒤집기」 선택 필드 (구형 저장은 그대로 유효) ---------- */
  /** 결정이 나온 GenRank 질문 slug */
  questionSlug?: string;
  /** 비교한 A·B 제품 slug (정확한 두 제품) */
  pairSlugs?: [string, string];
  /** 비교 기준 주 (GenRank 측정 주, 예: 2026-12-20) */
  baselineWeek?: string;
  /** 식약처 공개 DB 기준일 (예: 2026-12-23) */
  dbSourceDate?: string;
  /** 마지막으로 ‘이번 주 다시 확인’한 GenRank 측정 주 (예: 2026-12-27) */
  lastCheckedWeek?: string;
  /** 마지막 확인 시각 (ISO) */
  lastCheckedAt?: string;
  /** 마지막 확인 결과: same 변경 없음 / changed 재확인 필요 / incomparable 비교 불가 */
  lastCheckOutcome?: BasketCheckOutcome;
  /** 마지막 확인 한 줄 제목 (예: 변경 없음 · 2026-12-28 01:40 확인) */
  lastCheckSummary?: string;
  /** 마지막 확인 상세 (줄바꿈 구분, 모델·원문·질문 수준 집계 표기 포함) */
  lastCheckDetail?: string;
  /** 같은 응답인지 비교하는 지문 (주·기준·집계·제품 언급) */
  lastCheckFingerprint?: string;
  /** 재확인 뒤 사용자가 직접 변경/유지/보류를 다시 저장한 시각 (ISO) */
  decidedAgainAt?: string;
}

const DECISIONS = ['change', 'keep', 'hold'] as const;
const CRITERIA_KEYS = ['sugar', 'kcal', 'sweetener'] as const;
const OUTCOMES = ['same', 'changed', 'incomparable'] as const;

function str(v: unknown): string | undefined {
  return typeof v === 'string' && v ? v : undefined;
}

function isPair(v: unknown): v is [string, string] {
  return Array.isArray(v) && v.length === 2 && Boolean(str(v[0]) && str(v[1])) && v[0] !== v[1];
}

export function parseBasket(raw: string | null): BasketItem[] {
  if (!raw) return [];
  const data = JSON.parse(raw);
  if (!Array.isArray(data)) throw new Error('장바구니 형식이 올바르지 않습니다');
  return data
    .filter((x) => x && typeof x.slug === 'string' && typeof x.name === 'string')
    .map((x) => ({
      slug: x.slug,
      name: x.name,
      addedAt: typeof x.addedAt === 'string' ? x.addedAt : new Date(0).toISOString(),
      ...(str(x.reason) ? { reason: x.reason } : {}),
      ...(str(x.savedWeek) ? { savedWeek: x.savedWeek } : {}),
      ...(DECISIONS.includes(x.decision) ? { decision: x.decision as BasketDecision } : {}),
      ...(CRITERIA_KEYS.includes(x.criterion) ? { criterion: x.criterion as BasketCriterion } : {}),
      ...(str(x.questionSlug) ? { questionSlug: x.questionSlug } : {}),
      ...(isPair(x.pairSlugs) && x.pairSlugs.includes(x.slug) ? { pairSlugs: [x.pairSlugs[0], x.pairSlugs[1]] as [string, string] } : {}),
      ...(str(x.baselineWeek) ? { baselineWeek: x.baselineWeek } : {}),
      ...(str(x.dbSourceDate) ? { dbSourceDate: x.dbSourceDate } : {}),
      ...(str(x.lastCheckedWeek) ? { lastCheckedWeek: x.lastCheckedWeek } : {}),
      ...(str(x.lastCheckedAt) ? { lastCheckedAt: x.lastCheckedAt } : {}),
      ...(OUTCOMES.includes(x.lastCheckOutcome) ? { lastCheckOutcome: x.lastCheckOutcome as BasketCheckOutcome } : {}),
      ...(str(x.lastCheckSummary) ? { lastCheckSummary: x.lastCheckSummary } : {}),
      ...(str(x.lastCheckDetail) ? { lastCheckDetail: x.lastCheckDetail } : {}),
      ...(str(x.lastCheckFingerprint) ? { lastCheckFingerprint: x.lastCheckFingerprint } : {}),
      ...(str(x.decidedAgainAt) ? { decidedAgainAt: x.decidedAgainAt } : {}),
    }));
}

/** localStorage 읽기 — 실패하면 던진다(화면에서 '읽기 실패 + 다시 시도' 상태로 받는다). */
export function readBasket(): BasketItem[] {
  if (typeof window === 'undefined') return [];
  return parseBasket(window.localStorage.getItem(BASKET_KEY));
}

export function writeBasket(items: BasketItem[]): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(BASKET_KEY, JSON.stringify(items));
  window.dispatchEvent(new CustomEvent(BASKET_EVENT, { detail: items }));
}

export function addBasketItem(item: BasketItem): BasketItem[] {
  const items = readBasket();
  const existing = items.find((x) => x.slug === item.slug);
  if (existing) {
    // 이미 담긴 제품이면 새로 적어 둔 이유·측정 주만 비어 있을 때 채운다.
    const merged = items.map((x) =>
      x.slug === item.slug
        ? { ...x, ...(x.reason ? {} : item.reason ? { reason: item.reason } : {}), ...(x.savedWeek ? {} : item.savedWeek ? { savedWeek: item.savedWeek } : {}) }
        : x,
    );
    writeBasket(merged);
    return merged;
  }
  const next = [...items, item];
  writeBasket(next);
  return next;
}

/** 제품별 저장을 유지한다. 같은 질문·짝·기준·주에서 직접 다시 고르면 이전 선택을 대체한다. */
export function saveDecision(item: BasketItem): BasketItem[] {
  const items = readBasket();
  const existing = items.find((x) => x.slug === item.slug);
  const clean: BasketItem = {
    slug: item.slug,
    name: item.name,
    addedAt: existing?.addedAt ?? item.addedAt ?? new Date().toISOString(),
    ...(item.reason ? { reason: item.reason.slice(0, 80) } : {}),
    ...(item.savedWeek ? { savedWeek: item.savedWeek } : {}),
    ...(item.decision ? { decision: item.decision } : {}),
    ...(item.criterion ? { criterion: item.criterion } : {}),
    ...(item.questionSlug ? { questionSlug: item.questionSlug } : {}),
    ...(isPair(item.pairSlugs) && item.pairSlugs.includes(item.slug) ? { pairSlugs: item.pairSlugs } : {}),
    ...(item.baselineWeek ? { baselineWeek: item.baselineWeek } : {}),
    ...(item.dbSourceDate ? { dbSourceDate: item.dbSourceDate } : {}),
    // 새 결정을 저장하면 이전 ‘이번 주 다시 확인’ 기록은 지운다 (새 선택에는 새 재확인이 필요).
  };
  const rest = items.filter((x) => {
    if (x.slug === clean.slug || !x.decision || !clean.decision || !clean.pairSlugs || !clean.questionSlug ||
        !clean.baselineWeek || !clean.criterion) return true;
    return x.questionSlug !== clean.questionSlug || x.criterion !== clean.criterion ||
      x.baselineWeek !== clean.baselineWeek || x.pairSlugs?.[0] !== clean.pairSlugs[0] ||
      x.pairSlugs[1] !== clean.pairSlugs[1];
  });
  const next = existing ? rest.map((x) => (x.slug === item.slug ? clean : x)) : [...rest, clean];
  writeBasket(next);
  return next;
}

/** v7 — ‘내가 고른 이유’ 저장 (빈 문자열이면 지움). 다른 필드는 그대로 보존한다. */
export function setBasketReason(slug: string, reason: string): BasketItem[] {
  const trimmed = reason.trim().slice(0, 80);
  const next = readBasket().map((x) => {
    if (x.slug !== slug) return x;
    const { reason: _drop, ...rest } = x;
    return trimmed ? { ...rest, reason: trimmed } : rest;
  });
  writeBasket(next);
  return next;
}

export interface BasketCheckPatch {
  lastCheckedWeek?: string | null;
  lastCheckedAt?: string;
  lastCheckOutcome?: BasketCheckOutcome;
  lastCheckSummary?: string;
  lastCheckDetail?: string;
  lastCheckFingerprint?: string;
}

/** v8.2 — ‘이번 주 다시 확인’ 결과를 저장한다. 기존 필드(이유·결정·기준·짝·구형 데이터)는 손실 없이 그대로 둔다. */
export function setBasketCheck(slug: string, patch: BasketCheckPatch): BasketItem[] {
  const next = readBasket().map((x) => {
    if (x.slug !== slug) return x;
    const out: BasketItem = { ...x };
    if (patch.lastCheckedWeek === null) delete out.lastCheckedWeek;
    else if (patch.lastCheckedWeek) out.lastCheckedWeek = patch.lastCheckedWeek;
    if (patch.lastCheckedAt) out.lastCheckedAt = patch.lastCheckedAt;
    if (patch.lastCheckOutcome) out.lastCheckOutcome = patch.lastCheckOutcome;
    if (patch.lastCheckSummary) out.lastCheckSummary = patch.lastCheckSummary;
    if (patch.lastCheckDetail !== undefined) out.lastCheckDetail = patch.lastCheckDetail.slice(0, 900);
    if (patch.lastCheckFingerprint) out.lastCheckFingerprint = patch.lastCheckFingerprint;
    return out;
  });
  writeBasket(next);
  return next;
}

/** 재확인 뒤 직접 고른 경우에만 바꾼다. 다른 제품으로 변경할 때도 처음 쓴 이유·확인 기록·짝은 보존한다. */
export function updateBasketDecision(
  slug: string,
  decision: BasketDecision,
  opts: { reason?: string; at?: string; checkedWeek?: string; target?: { slug: string; name: string } } = {},
): BasketItem[] {
  const now = opts.at ?? new Date().toISOString();
  const items = readBasket();
  const target = opts.target;
  if (decision === 'change') {
    const previous = items.find((item) => item.slug === slug);
    if (!target || !target.name || target.slug === slug || !previous?.pairSlugs?.includes(target.slug)) {
      throw new Error('저장한 두 제품을 확인해 주세요.');
    }
    if (items.some((item) => item.slug === target.slug)) throw new Error('이미 저장한 제품입니다.');
  }
  const next = items.map((x) => {
    if (x.slug !== slug) return x;
    const out: BasketItem = { ...x, decision, decidedAgainAt: now };
    if (decision === 'change' && target) {
      out.slug = target.slug;
      out.name = target.name;
    }
    if (opts.reason !== undefined) {
      const trimmed = opts.reason.trim().slice(0, 80);
      if (trimmed) out.reason = trimmed;
      else delete out.reason;
    }
    if (opts.checkedWeek) out.lastCheckedWeek = opts.checkedWeek;
    return out;
  });
  writeBasket(next);
  return next;
}

export function removeBasketItem(slug: string): BasketItem[] {
  const next = readBasket().filter((x) => x.slug !== slug);
  writeBasket(next);
  return next;
}

export function clearBasket(): BasketItem[] {
  writeBasket([]);
  return [];
}
