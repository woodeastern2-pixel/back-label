/**
 * v8 「뒤집으면 내 선택이 달라진다」 — 장보기 선택 규칙.
 *
 * 같은 GenRank 질문(같은 측정 주 2026-12-20)에서 AI가 추천한 두 제품(A·B)을 놓고
 * 사용자가 고른 기준(당류 표기 확인 · 열량 확인 · 감미료 확인) 하나만 뒤집어 본다.
 * 값은 전부 data/snapshot.json 의 claims(GenRank 답변 인용에서 읽은 값)와
 * mfds.nutrition(식약처 공개 DB)에서만 읽는다. 지어낸 수치·인용 0.
 *
 *  - 비교 가능 표시(comparable)는 같은 질문·같은 측정 주·같은 기준량(basis)·정확 일치(exact)일 때만 true
 *  - GenRank 응답의 등장 순서는 추천 1순위가 아니다(순위 문구를 만들지 않는다)
 *  - 같은 측정 주·질문 응답에서 제품 이름이 확인되지 않으면 "추천 0회"라고 하지 않고
 *    "이 질문 응답에서 이 제품을 설명한 문장은 없음"으로만 적는다
 */
import type { ShelfProduct } from './snapshot';
import { pinCell, PIN_STATE_LABEL, type PinCell, type PinItemKey } from './safetyPin';
import { nutritionKcalText, nutritionSugarText } from './publicDb';

export type CriterionKey = 'sugar' | 'kcal' | 'sweetener';

export interface CriterionDef {
  key: CriterionKey;
  /** 기준 탭에 그대로 쓰는 이름 */
  label: string;
  short: string;
  itemKey: PinItemKey;
}

export const CRITERIA: CriterionDef[] = [
  { key: 'sugar', label: '당류 표기 확인', short: '당류', itemKey: 'sugar' },
  { key: 'kcal', label: '열량 확인', short: '열량', itemKey: 'kcal' },
  { key: 'sweetener', label: '감미료 확인', short: '감미료', itemKey: 'sweetener' },
];

export function criterionDef(key: CriterionKey): CriterionDef {
  return CRITERIA.find((c) => c.key === key) ?? CRITERIA[0];
}

/** 한국어 조사 은/는 — 제품 이름 끝 글자의 받침으로 고른다 (빠삐코는 · 죠스바 제로는). */
export function withNeun(name: string): string {
  const last = String(name ?? '').trim().slice(-1);
  const code = last.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0 ? `${name}은` : `${name}는`;
  if (/[0-9]/.test(last)) return '013678'.includes(last) ? `${name}은` : `${name}는`;
  return `${name}는`;
}

export interface DecisionQuote {
  text: string;
  model: string;
  questionSlug: string;
}

export interface DecisionSide {
  slug: string;
  name: string;
  side: 'A' | 'B';
  /** safetyPin.pinCell 결과 — state/value/badge/source/scan */
  cell: PinCell;
  /** AI 답변 원문에서 읽은 값 (없으면 null) */
  aiValue: string | null;
  /** 식약처 공개 DB 값 (없으면 null) */
  dbValue: string | null;
  dbBasis: string | null;
  dbRows: number;
  /** 같은 이름 DB 행의 값이 달라 범위로 적었는지 */
  dbConflicts: boolean;
  /** 공개 DB 이름 대조가 정확 일치(exact)인지 */
  dbExact: boolean;
  dbMatch: 'exact' | 'contains' | null;
  dbSourceDate: string | null;
  /** 같은 질문·같은 측정 주의 GenRank 응답 원문 인용 */
  quote: DecisionQuote | null;
}

export interface DecisionPair {
  /** A·B 제품 식별 — 기준별 값은 cells[key].a / cells[key].b 에 있다 */
  a: { slug: string; name: string };
  b: { slug: string; name: string };
  questionSlug: string;
  questionText: string;
  genrankUrl: string;
  week: string;
  basis: string | null;
  sameQuestion: boolean;
  comparable: boolean;
  cells: Record<CriterionKey, { a: DecisionSide; b: DecisionSide }>;
}

export type Side = 'A' | 'B';
export type DecisionChoice = 'change' | 'keep' | 'hold';

export const DECISION_LABEL: Record<DecisionChoice, string> = {
  change: '후보 변경',
  keep: '유지',
  hold: '확인 보류',
};

export const DECISION_CHOICES: DecisionChoice[] = ['change', 'keep', 'hold'];

function num(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);
}

/** 같은 질문의 원문 인용 — 제품 대표 인용이 다른 질문이면 mentions에서 그 질문의 문장을 찾는다. */
export function quoteForQuestion(p: ShelfProduct, questionSlug: string): DecisionQuote | null {
  if (p.quote && p.quote.questionSlug === questionSlug && p.quote.text) {
    return { text: p.quote.text, model: p.quote.modelName, questionSlug };
  }
  const m = (p.mentions ?? []).find((x) => x.questionSlug === questionSlug && x.quote);
  if (m && m.quote) return { text: m.quote, model: m.modelName, questionSlug };
  return null;
}

/** 기준 하나에 대한 한 제품의 앞면(AI) vs 뒷면(식약처) — pinCell 규칙을 그대로 쓴다. */
export function decisionSide(p: ShelfProduct, side: Side, questionSlug: string, key: CriterionKey): DecisionSide {
  const def = criterionDef(key);
  const cell = pinCell(p, def.itemKey);
  const c = p.claims;
  const n = p.mfds.nutrition;
  let aiValue: string | null = null;
  let dbValue: string | null = null;
  if (key === 'sugar') {
    aiValue = c.sugar !== null ? `${num(c.sugar)}g` : null;
    dbValue = nutritionSugarText(n);
  } else if (key === 'kcal') {
    aiValue = c.kcal !== null ? `${num(c.kcal)}kcal` : null;
    dbValue = nutritionKcalText(n);
  } else {
    aiValue = c.sweeteners.length > 0 ? c.sweeteners.join(' · ') : null;
    dbValue = null; // 감미료 이름은 식약처 영양성분 공개 DB에 없다 — 라벨 원재료명에서 확인
  }
  return {
    slug: p.slug,
    name: p.name,
    side,
    cell,
    aiValue,
    dbValue,
    dbBasis: n?.basis ?? null,
    dbRows: n?.rows ?? 0,
    dbConflicts: Boolean(n?.valuesConflict),
    dbExact: n?.match === 'exact',
    dbMatch: n?.match ?? null,
    dbSourceDate: n?.sourceDate ?? null,
    quote: quoteForQuestion(p, questionSlug),
  };
}

export function buildDecisionPair(input: {
  a: ShelfProduct;
  b: ShelfProduct;
  week: string;
  questionSlug: string;
  questionText: string;
  genrankUrl: string;
}): DecisionPair {
  const { a, b, week, questionSlug, questionText, genrankUrl } = input;
  const cells = {} as DecisionPair['cells'];
  for (const c of CRITERIA) {
    cells[c.key] = {
      a: decisionSide(a, 'A', questionSlug, c.key),
      b: decisionSide(b, 'B', questionSlug, c.key),
    };
  }
  const na = a.mfds.nutrition;
  const nb = b.mfds.nutrition;
  // 공유 주소의 b는 다른 질문에서 온 제품일 수도 있다. 같은 단위만으로는 비교하지 않는다.
  const sameQuestion = Boolean(questionSlug && a.questions.includes(questionSlug) && b.questions.includes(questionSlug));
  const comparable = Boolean(
    sameQuestion && a.slug !== b.slug && na && nb && na.match === 'exact' && nb.match === 'exact' &&
    na.basis && nb.basis && na.basis === nb.basis,
  );
  return {
    a: { slug: a.slug, name: a.name },
    b: { slug: b.slug, name: b.name },
    questionSlug,
    questionText,
    genrankUrl,
    week,
    basis: na?.basis ?? nb?.basis ?? null,
    sameQuestion,
    comparable,
    cells,
  };
}

/**
 * 스티커 하단 한 줄 — "아직 확인해야 할 질문".
 * 지금 고른 기준에서 공개 DB만으로는 끝나지 않는 것(값이 갈린 범위·라벨 전용 항목)을 그대로 적는다.
 */
export function openQuestion(pair: DecisionPair, key: CriterionKey): string {
  const def = criterionDef(key);
  const { a, b } = pair.cells[key];
  const sides = [a, b];
  const names = sides.map((s) => s.name).join('·');
  if (key === 'sweetener') {
    const generic = sides.filter((s) => s.cell.state === 'scan-needed');
    const anyAi = sides.filter((s) => s.aiValue);
    if (anyAi.length) {
      return `AI가 말한 감미료 이름(${anyAi.map((s) => `${s.name} ${s.aiValue}`).join(', ')})이 지금 사려는 제품의 원재료명과 같은지 라벨에서 확인했나요?`;
    }
    return `감미료 이름은 ${names} 모두 AI 답변에도, 식약처 공개 DB에도 없습니다 — 라벨 원재료명을 직접 확인했나요?${generic.length ? '' : ''}`;
  }
  const conflict = sides.filter((s) => s.dbConflicts && s.dbValue);
  const missing = sides.filter((s) => !s.dbValue);
  const bits: string[] = [];
  if (conflict.length) {
    const rows = Math.max(...conflict.map((s) => s.dbRows));
    bits.push(
      `${withNeun(conflict.map((s) => s.name).join('·'))} 식약처 공개 DB ${rows}건의 ${def.short} 값이 달라 ${conflict
        .map((s) => `${s.dbValue}(${s.dbBasis ?? '기준량'})`)
        .join(' · ')} 범위로 적었습니다 — 지금 사려는 포장 규격과 같은지 라벨에서 확인했나요?`,
    );
  } else if (missing.length) {
    bits.push(`${withNeun(missing.map((s) => s.name).join('·'))} 공개 DB에 ${def.short} 수치가 없습니다 — 라벨 영양정보에서 확인했나요?`);
  }
  bits.push('알레르기 표시와 감미료 이름은 공개 DB에 없어 라벨에서 확인해야 합니다.');
  return bits.join(' ');
}

/** 결정했을 때 장바구니에 담을 제품 — 유지·확인 보류는 처음 고른 쪽, 후보 변경은 반대쪽. */
export function decisionTarget(pair: DecisionPair, choice: DecisionChoice, initial: Side, key: CriterionKey): DecisionSide {
  const cur = pair.cells[key];
  const init = initial === 'A' ? cur.a : cur.b;
  const other = initial === 'A' ? cur.b : cur.a;
  return choice === 'change' ? other : init;
}

/** 결정 문구 — 화면과 장바구니 저장에 같은 문장을 쓴다. */
export function decisionHeadline(pair: DecisionPair, choice: DecisionChoice, initial: Side, key: CriterionKey): string {
  const def = criterionDef(key);
  const target = decisionTarget(pair, choice, initial, key);
  if (choice === 'hold') return `${DECISION_LABEL.hold} · ${def.label}을 라벨에서 직접 확인한 뒤 정하기`;
  return `${DECISION_LABEL[choice]} · ${def.label} 후 ${target.name}`;
}

/** 장바구니에 저장할 기본 이유 (80자 이내) */
export function defaultReason(pair: DecisionPair, choice: DecisionChoice, initial: Side, key: CriterionKey): string {
  const def = criterionDef(key);
  const target = decisionTarget(pair, choice, initial, key);
  const cur = pair.cells[key];
  void cur;
  const value = target.dbValue
    ? `${target.dbValue}${target.dbBasis ? `(${target.dbBasis})` : ''}`
    : target.aiValue
      ? `AI ${target.aiValue}`
      : null;
  if (choice === 'hold') return `${def.short} ${DECISION_LABEL.hold} · 라벨 직접 확인 후 결정`.slice(0, 80);
  const suffix = choice === 'change' ? `후보 변경 → ${target.name}` : `유지 → ${target.name}`;
  if (!value) return `${def.short} 라벨에서 직접 확인 · ${suffix}`.slice(0, 80);
  return `${def.short} ${value} 확인 · ${suffix}`.slice(0, 80);
}

/** 사용자가 직접 선택한 직후에만 채울 문장. 보류·닫힌 칸은 보지 않은 수치로 이유를 만들지 않는다. */
export function choiceReason(
  pair: DecisionPair,
  choice: DecisionChoice,
  initial: Side,
  key: CriterionKey,
  revealed = true,
): string {
  const { short } = criterionDef(key);
  const check = key === 'sweetener' ? '포장 원재료명에서 감미료를' : `포장 영양정보에서 ${key === 'sugar' ? '당류를' : '열량을'}`;
  if (choice === 'hold') return `${check} 확인한 뒤 고를게요.`;
  const target = decisionTarget(pair, choice, initial, key);
  const name = target.slug === '라라스윗-저당-멜론바' && [pair.a.slug, pair.b.slug].includes('빠삐코')
    ? '라라스윗' : target.name;
  const last = name.slice(-1).charCodeAt(0);
  const batchim = last >= 0xac00 && last <= 0xd7a3 ? (last - 0xac00) % 28 : 0;
  const action = choice === 'change'
    ? `${name}${batchim && batchim !== 8 ? '으로' : '로'} 바꿨어요`
    : `${name}${batchim ? '을' : '를'} 유지했어요`;
  const reason = revealed && key !== 'sweetener' && target.dbExact && target.dbBasis && target.dbValue
    ? `${short} ${target.dbValue}/${target.dbBasis}를 보고 ${action}`
    : `${action}. ${check} 확인할게요.`;
  return reason.slice(0, 80);
}

/** 두 제품의 식약처 DB 기준일 — 둘 다 같은 날짜일 때만 그 날짜를 적는다. */
export function dbDateOf(pair: DecisionPair): string | null {
  const dates = [pair.cells.sugar.a.dbSourceDate, pair.cells.sugar.b.dbSourceDate];
  return dates[0] && dates[1] && dates[0] === dates[1] ? dates[0] : null;
}

/** 두 제품이 같은 질문·같은 측정 주·같은 기준량·정확 일치인지 사람이 읽는 한 줄 (+ 식약처 DB 기준일 라벨) */
export function comparableLine(pair: DecisionPair): string {
  const dbDate = dbDateOf(pair);
  if (!pair.sameQuestion) {
    return `GenRank.com ${pair.week} 측정 · 같은 질문에서 두 제품을 확인할 수 없어 비교하지 않아요. 포장을 확인해 주세요.`;
  }
  if (pair.comparable) {
    return `같은 질문 · GenRank.com ${pair.week} 측정 · 식약처 공개 DB 정확 일치 · ${pair.basis ?? '기준량'} 기준${dbDate ? ` · 식약처 DB 기준일 ${dbDate}` : ''}`;
  }
  const bits = [`같은 질문 · GenRank.com ${pair.week} 측정`];
  const bases = [pair.cells.sugar.a.dbBasis, pair.cells.sugar.b.dbBasis].filter(Boolean);
  if (bases.length === 2 && bases[0] === bases[1]) bits.push(`${bases[0]} 기준`);
  else if (bases.length) bits.push(`기준량 ${bases.join(' / ')}`);
  bits.push('식약처 공개 DB 값은 제품별로 확인 필요');
  if (dbDate) bits.push(`식약처 DB 기준일 ${dbDate}`);
  return bits.join(' · ');
}

/* ==========================================================================
   v8.1 — 「기준을 바꾸면 유리한 후보가 바뀝니다 — AI 추천이 아니라 내 기준 값 비교」
   같은 기준 안에서 두 제품의 공개 DB 값을 숫자로만 비교해 '수치가 낮은 쪽'을 표시한다.
   영양·품질의 우열을 판정하지 않는다. 비교할 수 없으면 아무 쪽도 표시하지 않는다.
   ========================================================================== */

export const V81_COPY = '기준을 바꾸면 유리한 후보가 바뀝니다 — AI 추천이 아니라 내 기준 값 비교.';

/** 값 문자열에서 첫 숫자(범위면 최솟값)만 읽는다 — '17.69~20g' → 17.69, '123~125kcal' → 123 */
export function numericMin(text: string | null | undefined): number | null {
  if (!text) return null;
  const m = String(text).match(/\d+(?:\.\d+)?/);
  if (!m) return null;
  const n = Number(m[0]);
  return Number.isFinite(n) ? n : null;
}

export interface LowerSideInfo {
  side: Side;
  name: string;
  value: string;
  otherName: string;
  otherValue: string;
  basis: string | null;
  criterionLabel: string;
  criterionShort: string;
}

/**
 * 지금 기준에서 두 제품 모두 식약처 공개 DB 수치가 있고 같은 기준량일 때만 '수치가 낮은 쪽'을 돌려준다.
 * 값이 같거나, AI 값뿐이거나, 감미료처럼 공개 DB에 없는 기준이면 null (우열을 말하지 않는다).
 */
export function lowerSide(pair: DecisionPair, key: CriterionKey): LowerSideInfo | null {
  if (!pair.sameQuestion || !pair.comparable || key === 'sweetener') return null;
  const def = criterionDef(key);
  const cur = pair.cells[key];
  const a = cur.a;
  const b = cur.b;
  if (!a.dbValue || !b.dbValue) return null;
  if (!a.dbBasis || !b.dbBasis || a.dbBasis !== b.dbBasis) return null;
  if (a.dbMatch !== 'exact' || b.dbMatch !== 'exact') return null;
  if (!a.dbExact || !b.dbExact) return null;
  // 최솟값만 비교하면 두 범위가 겹칠 때 일관되게 낮다는 잘못된 표시가 생긴다.
  const bounds = (value: string) => {
    const m = /^(\d+(?:\.\d+)?)(?:~(\d+(?:\.\d+)?))?(g|kcal)$/.exec(value);
    if (!m || m[3] !== (key === 'sugar' ? 'g' : 'kcal')) return null;
    const min = Number(m[1]);
    const max = Number(m[2] ?? m[1]);
    return Number.isFinite(max) && min <= max ? { min, max } : null;
  };
  const av = bounds(a.dbValue);
  const bv = bounds(b.dbValue);
  if (!av || !bv || (av.max >= bv.min && bv.max >= av.min)) return null;
  const [low, high] = av.max < bv.min ? [a, b] : [b, a];
  return {
    side: low.side,
    name: low.name,
    value: low.dbValue as string,
    otherName: high.name,
    otherValue: high.dbValue as string,
    basis: low.dbBasis,
    criterionLabel: def.label,
    criterionShort: def.short,
  };
}

/** 지금 기준의 한 줄 — "당류 기준 수치가 낮은 쪽 → B · 라라스윗 저당 멜론바 (4.29g vs 17.69~20g)" */
export function lowerLine(pair: DecisionPair, key: CriterionKey): string {
  const low = lowerSide(pair, key);
  if (!low) return '두 제품의 공개 DB 수치가 같거나 비교할 수 없어 수치가 낮은 쪽을 표시하지 않습니다.';
  return `${low.criterionShort} 기준 수치가 낮은 쪽 → ${low.side} · ${low.name} (${low.value} vs ${low.otherValue}${low.basis ? ` · ${low.basis}` : ''})`;
}

/**
 * 기준을 바꿨을 때 '수치가 낮은 쪽'이 실제로 뒤집히면 그 사실을 그대로 적는다.
 * 뒤집히지 않았거나 비교할 수 없으면 null.
 */
export function reversalText(pair: DecisionPair, fromKey: CriterionKey, toKey: CriterionKey): string | null {
  if (fromKey === toKey) return null;
  const from = lowerSide(pair, fromKey);
  const to = lowerSide(pair, toKey);
  if (!from || !to || from.side === to.side) return null;
  return `기준을 바꾸면 유리한 후보가 바뀝니다 — ${from.criterionShort}: ${from.side} ${from.name} ${from.value}(낮음) → ${to.criterionShort}: ${to.side} ${to.name} ${to.value}(낮음)`;
}

/** 기준 하나의 숫자 비교가 건강·품질 우열이 아님을 밝히는 고정 문구 */
export const LOWER_DISCLAIMER = '영양·품질 우열 판정이 아니라 내 기준 숫자 하나만 비교합니다.';

/* ==========================================================================
   v8.1 — 날짜 3분리: 비교 기준 주(스냅샷)·이번 주 실시간 조회·식약처 DB 기준일을 섞지 않는다.
   ========================================================================== */

export interface LiveRowsLike {
  entities?: string[];
}

export interface LiveWeekSummary {
  week: string;
  total: number;
  countA: number;
  countB: number;
  together: number;
}

export function liveEntitySummary(week: string, rows: LiveRowsLike[], aSlug: string, bSlug: string): LiveWeekSummary {
  const list = rows ?? [];
  let countA = 0;
  let countB = 0;
  let together = 0;
  for (const r of list) {
    const ents = Array.isArray(r.entities) ? r.entities : [];
    const hasA = ents.includes(aSlug);
    const hasB = ents.includes(bSlug);
    if (hasA) countA += 1;
    if (hasB) countB += 1;
    if (hasA && hasB) together += 1;
  }
  return { week, total: list.length, countA, countB, together };
}

function shortEntityName(name: string): string {
  return name.length > 8 && name.includes(' ') ? name.split(' ')[0] : name;
}

/**
 * 비교 스티커의 '이번 주' 한 줄 — 기준 주(스냅샷)와 이번 주 실시간 응답을 분리해서 적는다.
 *  - live 있고 다른 주: 이번 주 응답 엔티티에서 두 제품 언급 횟수(분모 = 응답 수)를 그대로 적는다
 *  - live 없음(첫 HTML·조회 전): 기준 주 비교 유지 + 이번 주는 실시간 조회로 확인
 *  - 실패: 기준 주 비교 유지 + 이번 주 응답 불러오지 못함
 */
export function nextWeekLine(
  pair: DecisionPair,
  live: { week: string; rows: LiveRowsLike[] } | null,
  failed: boolean,
): { text: string; state: 'same' | 'no-together' | 'together' | 'pending' | 'failed' } {
  const nameA = shortEntityName(pair.a.name);
  const nameB = shortEntityName(pair.b.name);
  if (live && live.rows?.length) {
    const s = liveEntitySummary(live.week, live.rows, pair.a.slug, pair.b.slug);
    const mmdd = live.week.slice(5);
    if (live.week === pair.week) {
      return {
        state: 'same',
        text: `비교 기준 주 ${pair.week} · 이번 주(${mmdd}) 응답에서 ${nameA} ${s.countA}/${s.total} · ${nameB} ${s.countB}/${s.total} 언급`,
      };
    }
    if (s.together === 0) {
      return {
        state: 'no-together',
        text: `비교 기준 주 ${pair.week} · 이번 주(${mmdd})엔 두 제품 함께 언급 없음(${nameA} ${s.countA}/${s.total} · ${nameB} ${s.countB}/${s.total}) → 기준 주 비교 유지`,
      };
    }
    return {
      state: 'together',
      text: `비교 기준 주 ${pair.week} · 이번 주(${mmdd})엔 두 제품 함께 언급 ${s.together}/${s.total}(${nameA} ${s.countA}/${s.total} · ${nameB} ${s.countB}/${s.total}) → 비교는 기준 주 ${pair.week} 유지`,
    };
  }
  if (failed) {
    return {
      state: 'failed',
      text: `비교 기준 주 ${pair.week} · 이번 주 응답을 불러오지 못해 기준 주 비교 유지`,
    };
  }
  return {
    state: 'pending',
    text: `비교 기준 주 ${pair.week} · 이번 주 응답 언급은 실시간 조회로 확인 → 기준 주 비교 유지`,
  };
}

/** 배지 문구 — safetyPin 4상태 문구 그대로 (색 외에 문구를 항상 병기) */
export function stateLabel(side: DecisionSide): string {
  return PIN_STATE_LABEL[side.cell.state];
}

export function sidePathForScan(slug: string): string {
  return `/scan?product=${encodeURIComponent(slug)}`;
}
