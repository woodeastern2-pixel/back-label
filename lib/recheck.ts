/**
 * v8.2 — 「이번 주, 내 선택 다시 뒤집기」 재확인 규칙 (순수 함수, 서버 호출 없음).
 *
 * 저장해 둔 결정(기준·질문·A/B 제품·비교 기준 주·이유)을 /api/genrank/{slug} 의
 * 이번 주 응답과 다시 대조한다. 결론은 절대 자동으로 바꾸지 않는다 —
 *   same         같은 근거 → 「변경 없음 · 확인 시각」
 *   changed      근거·후보 언급 변화 → 「재확인 필요」 + 달라진 모델·원문 (사용자가 직접 변경/유지/보류 저장)
 *   incomparable 부분·빈·지연·429·오류·단위 불일치·감미료(DB 미수록) → 「비교 불가, 기준 주 유지 / 포장 확인」
 *
 * 정직 표기 원칙:
 *  - 질문 수준 집계(응답 6개 중 몇 개가 항목을 말했나)는 제품별 영양성분 변화가 아니다.
 *  - 제품 언급 횟수는 그 응답들 중 제품 엔티티가 붙은 답변 수다(‘0회 추천’ 같은 표현 금지).
 *  - 같은 주 응답이면 같은 근거다. 새 주에서 달라진 게 없을 때만 ‘변경 없음’이라고 적는다.
 *  - 충분한 표본(응답 수 == 기준 주 응답 수)일 때만 ‘변경 없음’을 말한다.
 */

export type RecheckCriterion = 'sugar' | 'kcal' | 'sweetener';
export type RecheckOutcome = 'same' | 'changed' | 'incomparable';
export type RecheckFetchError = 'timeout' | 'http' | 'limited' | null;

export const RECHECK_INCOMPARABLE_HEADLINE = '비교 불가, 기준 주 유지 / 포장 확인';

export const RECHECK_CRITERIA: Record<RecheckCriterion, { label: string; short: string; stated: string }> = {
  sugar: { label: '당류 표기 확인', short: '당류', stated: '당류' },
  kcal: { label: '열량 확인', short: '열량', stated: '열량' },
  sweetener: { label: '감미료 확인', short: '감미료', stated: '감미료 이름' },
};

export interface RecheckRow {
  model: string;
  stated?: string[];
  entities?: string[];
  quotes?: Record<string, string>;
  snippets?: Partial<Record<'kcal' | 'sugar' | 'sodium' | 'sweetener' | 'origin', string>>;
  excerpt?: string;
}

export interface RecheckBaseline {
  week: string;
  answers: number;
  sugar: number;
  kcal: number;
  sweetener: number;
  sodium?: number;
  origin?: number;
  /** v9 — 기준 주의 모델 집합(정렬 무관). 이번 주와 다르면(6→8 · 동일 수 다른 roster) 자동 비교 중단 */
  modelIds?: string[];
  /** v9 — 기준 주의 방법론 버전(예: '7.2'). 이번 주와 다르면 자동 비교 중단 */
  methodology?: string;
  /** v9 — 기준 주의 기준량(단위, 예: '100ml'). 이번 주와 다르면 비교 중단 */
  basis?: string;
}

export interface RecheckLive {
  week: string;
  source?: 'live' | 'cache' | 'edition' | 'snapshot';
  reason?: string;
  rows: RecheckRow[];
  baseline?: RecheckBaseline;
  /** v9 — 이번 주 응답의 모델 집합 */
  modelIds?: string[];
  /** v9 — 이번 주 응답의 방법론 버전 */
  methodology?: string;
  /** v9 — 이번 주 응답의 기준량(단위) */
  basis?: string;
}

export interface RecheckItemInfo {
  slug: string;
  name?: string;
  criterion?: string;
  savedWeek?: string;
  baselineWeek?: string;
  questionSlug?: string;
  pairSlugs?: [string, string];
  dbSourceDate?: string;
}

export interface RecheckPairInfo {
  aName?: string;
  bName?: string;
  /** 두 제품이 같은 기준량·이름 정확 일치인지. false=단위 불일치, null/undefined=예전 저장이라 모름 */
  comparable?: boolean | null;
  dbSourceDate?: string | null;
  /** 기준 주(2026-12-20) 응답에서 두 제품의 엔티티 언급 답변 수 (서버 catalog에서 계산) */
  baselineMentions?: { a: number; b: number } | null;
}

export interface RecheckInput {
  item: RecheckItemInfo;
  pair?: RecheckPairInfo | null;
  baseline: RecheckBaseline;
  live: RecheckLive | null;
  fetchError?: RecheckFetchError;
  /** 확인 시각 (ISO) — 테스트에서 고정값 주입 */
  checkedAt: string;
}

export interface RecheckQuestionLevel {
  before: number;
  after: number;
  total: number;
  models: string[];
  quotes: { model: string; text: string }[];
}

export interface RecheckMentions {
  aName: string;
  bName: string;
  aBefore: number;
  aAfter: number;
  bBefore: number;
  bAfter: number;
  total: number;
  together: number;
}

export interface RecheckResult {
  outcome: RecheckOutcome;
  headline: string;
  reasons: string[];
  checkedAt: string;
  checkedWeek: string | null;
  criterion: RecheckCriterion;
  criterionLabel: string;
  baselineWeek: string;
  dbSourceDate: string | null;
  fingerprint: string;
  questionLevel?: RecheckQuestionLevel;
  mentions?: RecheckMentions | null;
}

function isCriterion(v: unknown): v is RecheckCriterion {
  return v === 'sugar' || v === 'kcal' || v === 'sweetener';
}

function isValidWeek(week: string): boolean {
  if (typeof week !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(week)) return false;
  const d = new Date(week + 'T00:00:00Z');
  return d.getUTCDay() === 0 && d.toISOString().slice(0, 10) === week;
}

/** ISO 시각을 한국 시간(Asia/Seoul) 문자열로 — 머신 타임존과 무관하게 +9시간 고정. */
export function kstStamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const k = new Date(d.getTime() + 9 * 3600 * 1000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${k.getUTCFullYear()}-${p(k.getUTCMonth() + 1)}-${p(k.getUTCDate())} ${p(k.getUTCHours())}:${p(k.getUTCMinutes())}`;
}

export function mmdd(week: string | null | undefined): string {
  return week ? week.slice(5) : '';
}

const REASON_TEXT: Record<string, string> = {
  unconfigured: '서버에 조회 키가 없어 이번 주 응답을 받을 수 없습니다.',
  timeout: '이번 주 응답이 늦어 받지 못했습니다.',
  unavailable: '이번 주 응답을 불러오지 못했습니다.',
  limited: '이번 주 조회 한도(429)에 도달해 잠시 후 다시 갱신합니다.',
  empty: '이번 주 응답에 읽을 수 있는 답변이 없습니다.',
  invalid: '측정 주 또는 응답 형식을 확인할 수 없습니다.',
  previous: '새 측정이 아직 도착하지 않았습니다.',
};

function fail(
  base: Omit<RecheckResult, 'outcome' | 'headline' | 'reasons' | 'fingerprint'>,
  reason: string,
): RecheckResult {
  return {
    ...base,
    outcome: 'incomparable',
    headline: RECHECK_INCOMPARABLE_HEADLINE,
    reasons: [reason, '결론은 바꾸지 않았습니다 — 기준 주 비교를 유지하고 포장 원재료·영양정보를 직접 확인하세요.'],
    fingerprint: `incomparable|${base.checkedWeek ?? 'none'}|${base.criterion}|${base.baselineWeek}`,
  };
}

/** 이번 주 응답에서 항목을 말한 답변 수 + 모델별 원문 근거(있는 것만) */
function statedEvidence(rows: RecheckRow[], statedLabel: string, key: RecheckCriterion) {
  const hit = rows.filter((r) => (r.stated ?? []).includes(statedLabel));
  const models = hit.map((r) => r.model);
  const quotes: { model: string; text: string }[] = [];
  for (const r of hit) {
    const text = r.snippets?.[key]?.trim();
    if (text) quotes.push({ model: r.model, text });
  }
  return { count: hit.length, models, quotes };
}

function entityCount(rows: RecheckRow[], slug: string): number {
  return rows.filter((r) => (r.entities ?? []).includes(slug)).length;
}

export function recheckDecision(input: RecheckInput): RecheckResult {
  const { item, pair, baseline, live, checkedAt } = input;
  const baselineWeek = item.baselineWeek ?? item.savedWeek ?? baseline.week;
  const dbSourceDate = item.dbSourceDate ?? pair?.dbSourceDate ?? null;
  const criterion: RecheckCriterion | null = isCriterion(item.criterion) ? item.criterion : null;
  const checkedWeek = live && isValidWeek(live.week) ? live.week : null;
  const base: Omit<RecheckResult, 'outcome' | 'headline' | 'reasons' | 'fingerprint'> = {
    checkedAt,
    checkedWeek,
    criterion: criterion ?? 'sugar',
    criterionLabel: criterion ? RECHECK_CRITERIA[criterion].label : '기준 미저장',
    baselineWeek,
    dbSourceDate,
  };

  // 1) 저장된 기준 항목이 없으면(예전 v7 저장 등) 비교할 기준이 없다.
  if (!criterion) return fail(base, '저장된 기준 항목이 없어 이번 주 비교를 할 수 없습니다(예전 저장 항목).');

  // 2) 감미료는 식약처 영양성분 공개 DB에 없다 — 라벨 원재료명으로만 확인할 수 있다.
  if (criterion === 'sweetener') {
    return fail(base, '감미료 이름은 식약처 공개 DB에 없어 자동으로 비교할 수 없습니다 — 포장 원재료명을 직접 확인하세요.');
  }

  // 3) 조회 실패(지연·429·HTTP 오류)
  if (input.fetchError === 'timeout') return fail(base, REASON_TEXT.timeout);
  if (input.fetchError === 'limited') return fail(base, REASON_TEXT.limited);
  if (input.fetchError === 'http') return fail(base, REASON_TEXT.unavailable);

  // 4) 응답 자체가 기준 주 스냅샷 폴백이거나 비어 있으면 비교하지 않는다.
  if (!live) return fail(base, REASON_TEXT.unavailable);
  if (live.source === 'snapshot' || live.reason) {
    const key = input.fetchError ?? live.reason ?? 'unavailable';
    return fail(base, REASON_TEXT[key] ?? REASON_TEXT.unavailable);
  }
  if (!Array.isArray(live.rows) || live.rows.length === 0) return fail(base, REASON_TEXT.empty);

  // 5) 측정 주 검증 — 기준 주보다 이전이거나 형식이 틀리면 비교 불가.
  if (!isValidWeek(live.week)) return fail(base, REASON_TEXT.invalid);
  if (live.week < baselineWeek) return fail(base, '이번 주 응답의 측정 주가 기준 주보다 이전입니다.');

  // 5.5) v9 — 방법론·모델 집합·단위(기준량) 검증. 1/3(v7.4/7.5)·1/10(v8.0, 6→8 모델) 전환처럼
  //      집계 규칙이 바뀐 판과 기준 주를 같은 숫자끼리 자동 비교하지 않는다.
  if (live.methodology && baseline.methodology && live.methodology !== baseline.methodology) {
    return fail(
      base,
      `방법론 버전이 달라(기준 주 ${baseline.methodology} → 이번 주 ${live.methodology}) 같은 기준으로 자동 비교할 수 없습니다.`,
    );
  }
  if (Array.isArray(live.modelIds) && live.modelIds.length > 0 && Array.isArray(baseline.modelIds) && baseline.modelIds.length > 0) {
    const a = [...new Set(baseline.modelIds)].sort();
    const b = [...new Set(live.modelIds)].sort();
    const sameRoster = a.length === b.length && a.every((id, i) => id === b[i]);
    if (!sameRoster) {
      return fail(
        base,
        `모델 구성이 달라(기준 주 ${a.length}곳 → 이번 주 ${b.length}곳) 같은 숫자라도 자동 비교할 수 없습니다.`,
      );
    }
  }
  if (baseline.basis && live.basis && baseline.basis !== live.basis) {
    return fail(base, `기준량(단위)이 달라(기준 주 ${baseline.basis} → 이번 주 ${live.basis}) 비교할 수 없습니다.`);
  }

  // 6) 충분한 표본일 때만 ‘변경 없음’을 말한다. 부분 응답은 비교 불가.
  if (baseline.answers > 0 && live.rows.length < baseline.answers) {
    return fail(
      base,
      `표본이 부분(${live.rows.length}/${baseline.answers}개 응답)이라 같은 기준으로 비교할 수 없습니다.`,
    );
  }

  // 7) 두 제품의 단위(기준량)·이름 일치가 다르면 수치 비교 불가 (예전 저장으로 모르면 질문 수준만 비교).
  if (pair?.comparable === false) {
    return fail(base, '두 제품의 이름 일치·기준량이 달라 단위 비교를 할 수 없습니다.');
  }

  const def = RECHECK_CRITERIA[criterion];
  const label = criterion === 'sugar' ? '당류' : criterion === 'kcal' ? '열량' : '감미료 이름';
  const baselineCount = criterion === 'sugar' ? baseline.sugar : baseline.kcal;
  const ev = statedEvidence(live.rows, def.stated, criterion);
  const total = live.rows.length;
  const after = ev.count;
  const before = baselineCount;
  const questionChanged = after !== before;

  let mentions: RecheckMentions | null = null;
  if (item.pairSlugs && pair?.baselineMentions) {
    const [aSlug, bSlug] = item.pairSlugs;
    const aAfter = entityCount(live.rows, aSlug);
    const bAfter = entityCount(live.rows, bSlug);
    const together = live.rows.filter(
      (r) => (r.entities ?? []).includes(aSlug) && (r.entities ?? []).includes(bSlug),
    ).length;
    mentions = {
      aName: pair.aName ?? aSlug,
      bName: pair.bName ?? bSlug,
      aBefore: pair.baselineMentions.a,
      aAfter,
      bBefore: pair.baselineMentions.b,
      bAfter,
      total,
      together,
    };
  }
  const mentionsChanged = Boolean(
    mentions && (mentions.aBefore !== mentions.aAfter || mentions.bBefore !== mentions.bAfter),
  );
  const questionLevel: RecheckQuestionLevel = { before, after, total, models: ev.models, quotes: ev.quotes };
  const fingerprint = `${live.week}|${criterion}|q${before}>${after}/${total}|a${mentions?.aBefore ?? '?'}>${mentions?.aAfter ?? '?'}|b${mentions?.bBefore ?? '?'}>${mentions?.bAfter ?? '?'}`;

  const stamp = kstStamp(checkedAt);
  const sameWeek = live.week === baselineWeek;

  // 8) 달라진 것이 없고 표본이 충분하면 ‘변경 없음 · 확인 시각’
  if (!questionChanged && !mentionsChanged) {
    const reasons = [
      `질문 수준 집계(제품별 영양성분 변화 아님): ${label} 말한 답변 ${after}/${total} — 기준 주(${baselineWeek}) ${before}/${baseline.answers}와 같음`,
    ];
    if (mentions) {
      reasons.push(
        `제품 언급: ${mentions.aName} ${mentions.aAfter}/${total} · ${mentions.bName} ${mentions.bAfter}/${total} — 기준 주(${baselineWeek}) ${mentions.aBefore}·${mentions.bBefore}/${baseline.answers}와 같음`,
      );
    } else {
      reasons.push('예전 저장 항목이라 제품 짝 정보가 없어 질문 수준으로만 비교했습니다.');
    }
    reasons.push(`${sameWeek ? '같은 측정 주' : `새 측정 주 ${live.week}`} · 응답 ${total}/${baseline.answers}개 확인 · 기준 주(${baselineWeek}) 비교 유지`);
    return {
      ...base,
      outcome: 'same',
      headline: `변경 없음 · ${stamp} 확인`,
      reasons,
      fingerprint,
      questionLevel,
      mentions,
    };
  }

  // 9) 근거·후보 언급 변화 → ‘재확인 필요’ (자동 결론 변경 없음)
  const reasons: string[] = [];
  if (questionChanged) {
    reasons.push(
      `질문 수준 집계(제품별 영양성분 변화 아님): ${label} 말한 답변 기준 주(${baselineWeek}) ${before}/${baseline.answers} → 이번 주(${mmdd(live.week)}) ${after}/${total}`,
    );
    if (ev.models.length) reasons.push(`말한 모델: ${ev.models.join(' · ')}`);
    for (const q of ev.quotes) reasons.push(`${q.model} “${q.text}”`);
    if (ev.quotes.length < ev.models.length) reasons.push('원문 근거 문장이 없는 모델은 수치만 말한 답변으로 따로 적지 않았습니다.');
  }
  if (mentions && mentionsChanged) {
    reasons.push(
      `제품 언급: ${mentions.aName} ${mentions.aBefore}/${baseline.answers} → ${mentions.aAfter}/${total} · ${mentions.bName} ${mentions.bBefore}/${baseline.answers} → ${mentions.bAfter}/${total}`,
    );
  }
  if (mentions) {
    if (mentions.together === 0) {
      reasons.push(`이번 주(${mmdd(live.week)}) 두 제품 함께 언급 없음 → 비교는 기준 주(${baselineWeek}) 유지`);
    } else {
      reasons.push(
        `이번 주(${mmdd(live.week)}) 두 제품 함께 언급 ${mentions.together}/${total} → 비교는 기준 주(${baselineWeek}) 유지(결론 자동 변경 없음)`,
      );
    }
  } else {
    reasons.push(`비교는 기준 주(${baselineWeek}) 유지 — 결론 자동 변경 없음`);
  }
  reasons.push('AI 숫자는 검증 영양값이 아니라 답변 언급이며, 건강·품질 우열 판단이 아닙니다.');
  reasons.push('결론은 자동으로 바꾸지 않았습니다. 변경 / 유지 / 보류 중 직접 고르세요.');

  const changeBits: string[] = [];
  if (questionChanged) changeBits.push(`질문 수준 ${label} ${before}/${baseline.answers} → ${after}/${total}`);
  if (mentionsChanged) changeBits.push('제품 언급 변화');
  return {
    ...base,
    outcome: 'changed',
    headline: `재확인 필요 · ${changeBits.join(' · ')}`,
    reasons,
    fingerprint,
    questionLevel,
    mentions,
  };
}

/** 결과를 저장할 lastCheckDetail 문자열로 (줄바꿈 구분, 최대 900자) */
export function detailText(result: RecheckResult): string {
  return result.reasons.join('\n').slice(0, 900);
}

/** 저장된 lastCheckDetail을 화면용 줄 목록으로 */
export function detailLines(text: string | undefined): string[] {
  return (text ?? '')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
}
