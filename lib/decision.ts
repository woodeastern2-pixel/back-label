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
  const comparable = Boolean(
    na && nb && na.match === 'exact' && nb.match === 'exact' && na.basis && nb.basis && na.basis === nb.basis,
  );
  return {
    a: { slug: a.slug, name: a.name },
    b: { slug: b.slug, name: b.name },
    questionSlug,
    questionText,
    genrankUrl,
    week,
    basis: na?.basis ?? nb?.basis ?? null,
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

/** 두 제품이 같은 질문·같은 측정 주·같은 기준량·정확 일치인지 사람이 읽는 한 줄 */
export function comparableLine(pair: DecisionPair): string {
  if (pair.comparable) {
    return `같은 질문 · GenRank.com ${pair.week} 측정 · 식약처 공개 DB 정확 일치 · ${pair.basis ?? '기준량'} 기준`;
  }
  const bits = [`같은 질문 · GenRank.com ${pair.week} 측정`];
  const bases = [pair.cells.sugar.a.dbBasis, pair.cells.sugar.b.dbBasis].filter(Boolean);
  if (bases.length === 2 && bases[0] === bases[1]) bits.push(`${bases[0]} 기준`);
  else if (bases.length) bits.push(`기준량 ${bases.join(' / ')}`);
  bits.push('식약처 공개 DB 값은 제품별로 확인 필요');
  return bits.join(' · ');
}

/** 배지 문구 — safetyPin 4상태 문구 그대로 (색 외에 문구를 항상 병기) */
export function stateLabel(side: DecisionSide): string {
  return PIN_STATE_LABEL[side.cell.state];
}

export function sidePathForScan(slug: string): string {
  return `/scan?product=${encodeURIComponent(slug)}`;
}
