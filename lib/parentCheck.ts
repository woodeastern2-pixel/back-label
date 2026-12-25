/**
 * 「뒷면 스티커」 v5 — 국내 학부모가 간식 뒷면을 확인하는 실제 순서로 두 출처(AI 답변 원문 ↔ 식약처 공개 DB)를
 * 나란히 정리하는 순수 함수 모음. 값은 전부 data/snapshot.json 의 product.mfds · claims 에서만 온다.
 *
 * 부모 확인 순서(조사 근거)
 *  ① 원재료명 · 주원료          한국식품조리과학회지 학부모 412명 49.5% · 2024 식공간융합연구 1위
 *  ② 식품첨가물 · 감미료        33.5%
 *  ③ 알레르기 유발물질 19종 · 혼입 주의  한국소비자원 식품 알레르기 위해사고 26.6%가 10세 미만
 *  ④ 영양성분 (열량 · 당류 · 나트륨)  28.6%
 *  ⑤ 원산지 · 회수 이력 · 어린이 품질인증  2024 연구 학부모 46.7%만 품질인증 인지
 */
import type { ShelfProduct } from './snapshot';
import { GENERIC_SWEETENER_TERMS } from './detect';
import {
  nutritionKcalText,
  nutritionOriginText,
  nutritionSodiumText,
  nutritionSugarText,
} from './publicDb';

export interface ParentCheckSource {
  step: number;
  key: string;
  label: string;
  stat: string;
  source: string;
}

export const PARENT_CHECK_SOURCES: ParentCheckSource[] = [
  {
    step: 1,
    key: 'ingredients',
    label: '원재료명 · 주원료',
    stat: '학부모 49.5%가 첫 확인 · 2024 연구 1위',
    source: '한국식품조리과학회지 학부모 412명 조사(49.5%) · 2024 식공간융합연구 1위',
  },
  {
    step: 2,
    key: 'additives',
    label: '식품첨가물 · 감미료',
    stat: '학부모 33.5%가 확인',
    source: '한국식품조리과학회지 학부모 412명 조사(33.5%)',
  },
  {
    step: 3,
    key: 'allergens',
    label: '알레르기 유발물질 19종 · 혼입 주의',
    stat: '식품 알레르기 위해사고 26.6%가 10세 미만',
    source: '한국소비자원 식품 알레르기 위해사고 분석',
  },
  {
    step: 4,
    key: 'nutrition',
    label: '영양성분 — 열량 · 당류 · 나트륨',
    stat: '학부모 28.6%가 확인',
    source: '한국식품조리과학회지 학부모 412명 조사(28.6%)',
  },
  {
    step: 5,
    key: 'originSafety',
    label: '원산지 · 회수 이력 · 어린이 품질인증',
    stat: '학부모 46.7%만 품질인증 인지',
    source: '2024 식공간융합연구',
  },
];

export interface NutrientTriple {
  kcal: string | null;
  sugar: string | null;
  sodium: string | null;
}

export function fmt(n: number | null | undefined): string | null {
  if (n === null || n === undefined || !Number.isFinite(n)) return null;
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);
}

/** AI 답변 원문에서 읽은 영양 숫자 (숫자 그대로 — 환산 없음) */
export function aiNutrients(p: Pick<ShelfProduct, 'claims'>): NutrientTriple {
  const c = p.claims;
  return {
    kcal: c.kcal !== null ? fmt(c.kcal) : null,
    sugar: c.sugar !== null ? fmt(c.sugar) : null,
    sodium: c.sodium !== null ? fmt(c.sodium) : null,
  };
}

/** 식약처 공개 DB(전국통합식품영양성분정보) 숫자 — 범위면 "19~50" 처럼 그대로 */
export function dbNutrients(p: Pick<ShelfProduct, 'mfds'>): NutrientTriple {
  const n = p.mfds.nutrition;
  if (!n) return { kcal: null, sugar: null, sodium: null };
  const strip = (s: string | null, unit: string) => (s ? s.replace(unit, '') : null);
  return {
    kcal: strip(nutritionKcalText(n), 'kcal'),
    sugar: strip(nutritionSugarText(n), 'g'),
    sodium: strip(nutritionSodiumText(n), 'mg'),
  };
}

export function dbBasis(p: Pick<ShelfProduct, 'mfds'>): string | null {
  return p.mfds.nutrition?.basis ?? null;
}

/** ② 식품첨가물·감미료 — AI 답변 쪽 표현 */
export function aiSweetenerLine(p: Pick<ShelfProduct, 'claims'>): { text: string; missing: boolean } {
  const c = p.claims;
  if (c.sweeteners.length > 0) return { text: c.sweeteners.join(' · '), missing: false };
  if (c.genericSweetener) return { text: '‘대체당·감미료’라고만 뭉뚱그림', missing: true };
  return { text: '답변에 없음', missing: true };
}

/** ② 식품첨가물·감미료 — 식약처 공개 DB 쪽 (영양성분 필드에는 감미료·첨가물 이름이 없다) */
export function dbAdditiveLine(): { text: string; missing: boolean } {
  return { text: '공개 DB에 없는 항목 — 라벨 원재료명에서 확인', missing: true };
}

/** ③ 알레르기 유발물질 19종 — AI 답변은 알레르기 정보를 말하지 않는다(스냅샷 필드 없음) */
export function aiAllergenLine(): { text: string; missing: boolean } {
  return { text: '답변에 없음', missing: true };
}

export function dbAllergenLine(): { text: string; missing: boolean } {
  return { text: '공개 DB에 없는 항목 — 라벨의 알레르기 유발물질 19종 표시에서 확인', missing: true };
}

/** ⑤ 원산지 — AI 원문 쪽 */
export function aiOriginLine(p: Pick<ShelfProduct, 'claims'>): { text: string; missing: boolean } {
  return p.claims.origin ? { text: '원산지 언급', missing: false } : { text: '답변에 없음', missing: true };
}

/** ⑤ 원산지 — 식약처 공개 DB 쪽 (수입 국가명 · 국내 제품은 '수입 아님') */
export function dbOriginLine(p: Pick<ShelfProduct, 'mfds'>): { text: string; missing: boolean } {
  const n = p.mfds.nutrition;
  if (!n) return { text: '공개 DB 이름 일치 없음', missing: true };
  const o = nutritionOriginText(n);
  if (o === '수입 아님(N)') return { text: '수입 아님 (국내 제조)', missing: false };
  if (o) return { text: `${o} (수입)`, missing: false };
  return { text: '원산지 표기 없음', missing: true };
}

/** v5.2 반반 대비 카드 — '실제 뒷면 (식약처)' 맨 아래 한 줄: `수입 아님(국내 제조) · 회수 0건` (DB 값 동적) */
export function dbSafetyLine(p: Pick<ShelfProduct, 'mfds'>): string {
  const origin = dbOriginLine(p).text.replace('수입 아님 (국내 제조)', '수입 아님(국내 제조)');
  return `${origin} · 회수 ${p.mfds.recall.length}건`;
}

export interface SafetySummary {
  recall: number;
  cert: number;
  blocked: number;
  nutritionHit: boolean;
  recallTotal: number;
  certTotal: number;
  blockedTotal: number;
}

/** 공개 DB 4종 전수 대조 결과 — 화면에는 "일치 0건 · 398건 전수 대조"처럼 정직하게 적는다 */
export interface SafetyTotals {
  recall: number;
  cert: number;
  blocked: number;
}

export function safetySummary(p: Pick<ShelfProduct, 'mfds'>, totals: SafetyTotals): SafetySummary {
  return {
    recall: p.mfds.recall.length,
    cert: p.mfds.cert.length,
    blocked: p.mfds.blocked.length,
    nutritionHit: !!p.mfds.nutrition,
    recallTotal: totals.recall,
    certTotal: totals.cert,
    blockedTotal: totals.blocked,
  };
}

/** ④ 영양성분 — 숫자를 단위까지 붙여 그대로 보여 준다 (환산·큐브 없음) */
export function nutrientText(v: string | null, unit: string): string {
  return v ? `${v}${unit}` : '미기재';
}

/** AI 답변 쪽 수치 — 숫자가 없으면 '답변에 없음' (DB 값과 섞이지 않게 문구를 나눈다) */
export function aiNutrientText(v: string | null, unit: string): string {
  return v ? `${v}${unit}` : '답변에 없음';
}

/**
 * ‘AI 답변에 없는 정보’ — claims 기준으로만 세고, AI가 말한 항목은 뺀다.
 * (열량·당류·나트륨 = claims 수치 null · 감미료 = 이름도 뭉뚱그림도 없음 · 원산지 = 원문에 ‘원산지’ 언급 없음)
 */
export function missingEvidence(p: Pick<ShelfProduct, 'claims'>): string[] {
  const c = p.claims;
  const out: string[] = [];
  if (c.kcal === null) out.push('열량');
  if (c.sugar === null) out.push('당류');
  if (c.sodium === null) out.push('나트륨');
  if (c.sweeteners.length === 0 && !c.genericSweetener) out.push('감미료');
  if (!c.origin) out.push('원산지');
  return out;
}

export function missingEvidenceText(p: Pick<ShelfProduct, 'claims'>): string {
  return missingEvidence(p).join(' · ');
}

/** ‘AI가 말한 항목’ — 없는 정보(위 목록)의 반대편. 있는 항목만 짧게 적는다. */
export function mentionedEvidence(p: Pick<ShelfProduct, 'claims'>): string[] {
  const c = p.claims;
  const out: string[] = [];
  if (c.kcal !== null) out.push(`열량 ${fmt(c.kcal)}kcal`);
  if (c.sugar !== null) out.push(`당류 ${fmt(c.sugar)}g`);
  if (c.sodium !== null) out.push(`나트륨 ${c.sodium}mg`);
  if (c.sweeteners.length > 0) out.push(`감미료 ${c.sweeteners.join('·')}`);
  else if (c.genericSweetener) out.push('감미료 ‘대체당·감미료’라고만 뭉뚱그림');
  if (c.origin) out.push('원산지 언급');
  return out;
}

export interface EvidenceTag {
  key: 'kcal' | 'sugar' | 'sodium' | 'sweetener' | 'origin';
  text: string;
  /** rose = AI 답변에 빠진 항목(… 없음) · emerald = AI가 실제로 말한 항목 */
  tone: 'rose' | 'emerald';
}

/**
 * v5.2 반반 대비 카드 왼쪽(AI가 한 말) 아래 태그 — claims 기준 동적.
 * 빠진 항목은 rose `열량 없음` 처럼, AI가 말한 항목은 emerald(예: `감미료 말티톨`).
 * 감미료를 이름 없이 뭉뚱그린 경우에는 인용문에 실제로 나온 그 표현만 읽는다(지어내지 않음).
 */
export function evidenceTags(p: Pick<ShelfProduct, 'claims' | 'quote'>): EvidenceTag[] {
  const c = p.claims;
  const out: EvidenceTag[] = [];
  if (c.kcal === null) out.push({ key: 'kcal', text: '열량 없음', tone: 'rose' });
  else out.push({ key: 'kcal', text: `열량 ${fmt(c.kcal)}kcal`, tone: 'emerald' });
  if (c.sugar === null) out.push({ key: 'sugar', text: '당류 없음', tone: 'rose' });
  else out.push({ key: 'sugar', text: `당류 ${fmt(c.sugar)}g`, tone: 'emerald' });
  if (c.sodium === null) out.push({ key: 'sodium', text: '나트륨 없음', tone: 'rose' });
  else out.push({ key: 'sodium', text: `나트륨 ${c.sodium}mg`, tone: 'emerald' });
  if (c.sweeteners.length > 0) {
    out.push({ key: 'sweetener', text: `감미료 ${c.sweeteners.join('·')}`, tone: 'emerald' });
  } else if (c.genericSweetener) {
    const quote = p.quote?.text ?? '';
    const term = GENERIC_SWEETENER_TERMS.find((t) => quote.includes(t));
    out.push({ key: 'sweetener', text: term ? `감미료 ‘${term}’로만 언급` : '감미료 이름 없음', tone: 'emerald' });
  } else {
    out.push({ key: 'sweetener', text: '감미료 없음', tone: 'rose' });
  }
  if (c.origin) out.push({ key: 'origin', text: '원산지 언급', tone: 'emerald' });
  else out.push({ key: 'origin', text: '원산지 없음', tone: 'rose' });
  return out;
}

/** AI 답변 원문에 세 영양 수치 중 하나라도 숫자로 적혔는지 */
export function hasAiNutrientNumbers(p: Pick<ShelfProduct, 'claims'>): boolean {
  const c = p.claims;
  return c.kcal !== null || c.sugar !== null || c.sodium !== null;
}

/**
 * AI 답변 원문이 기준으로 삼은 단위 표현 — 인용문 안에 실제로 적힌 경우에만 찾는다(지어내지 않음).
 * 예: “한 봉지에 530kcal입니다.” → `1봉지 기준` · “40g 기준 약 185kcal” → `40g 기준`
 */
export function aiBasisHint(quoteText: string | null | undefined): string | null {
  const t = String(quoteText ?? '').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  if (/1\s*회\s*제공량|1회\s*분량/.test(t)) return '1회 제공량 기준';
  const unit = t.match(/(\d+(?:\.\d+)?)\s*(ml|mL|ML|g|그램)\s*(?:당|기준|에|짜리|[-—–·,])/);
  if (unit) {
    const u = unit[2] === '그램' ? 'g' : unit[2].toLowerCase();
    return `${unit[1]}${u} 기준`;
  }
  if (/(?:한|1)\s*봉지|(?:한|1)\s*봉(?!\s*[가-힣])|봉지\s*당|1\s*봉당|한\s*봉에|한\s*봉은|한\s*봉이/.test(t)) return '1봉지 기준';
  if (/(?:한|1)\s*개(?:\(|\s|에|는|가|당|,)|개당|(?:한|1)\s*입/.test(t)) return '1개 기준';
  if (/(?:한|1)\s*캔(?:\(|\s|에|은|는|당|,)|캔당/.test(t)) return '1캔 기준';
  if (/(?:한|1)\s*병(?:\(|\s|에|은|는|당|,)|병당/.test(t)) return '1병 기준';
  if (/(?:한|1)\s*팩(?:\(|\s|에|은|는|당|,)|팩당/.test(t)) return '1팩 기준';
  if (/(?:한|1)\s*꼬치|꼬치\s*당/.test(t)) return '1꼬치 기준';
  if (/(?:한|1)\s*조각|(?:한|1)\s*스푼|(?:한|1)\s*숟갈/.test(t)) return '1회 분량 기준';
  return null;
}

/**
 * ④ 영양성분 단위 기준 안내 — AI는 봉지·개 기준으로 말하고 식약처 DB는 100g·100ml 기준이라
 * 두 숫자를 나란히 둘 때 오해가 없도록 기준을 나란히 적는다. AI가 숫자를 아예 안 말하면 그렇다고 적는다.
 */
export function nutritionBasisNote(p: Pick<ShelfProduct, 'claims' | 'mfds' | 'quote'>): string | null {
  const basis = dbBasis(p);
  if (!hasAiNutrientNumbers(p)) {
    return basis ? `식약처 DB ${basis} 기준 · AI 답변에는 열량·당류·나트륨 수치가 없습니다` : null;
  }
  const ai = aiBasisHint(p.quote?.text ?? null);
  const dbText = basis ? `${basis} 기준` : '기준 미표기';
  return `AI: ${ai ?? '원문 표기 기준'} / 식약처: ${dbText}`;
}

export interface HeroProductView {
  slug: string;
  name: string;
  short: string;
  type: ShelfProduct['type'];
  quoteText: string;
  quoteModel: string;
  quoteQuestion: string;
  /** 해당 질문의 GenRank.com 원문 주소 (snapshot.questions[].genrankUrl) */
  genrankUrl: string | null;
  ai: NutrientTriple;
  db: NutrientTriple;
  basis: string | null;
  dbMatch: string | null;
  aiSweetener: { text: string; missing: boolean };
  dbAdditive: { text: string; missing: boolean };
  aiAllergen: { text: string; missing: boolean };
  dbAllergen: { text: string; missing: boolean };
  aiOrigin: { text: string; missing: boolean };
  dbOrigin: { text: string; missing: boolean };
  safety: SafetySummary;
  totalMentions: number;
  modelCount: number;
  /** AI 답변에 없는 정보 (claims 기준 동적 목록) */
  missingItems: string[];
  missingSummary: string;
  /** AI가 말한 항목 (없는 정보의 반대편 — 있는 항목만) */
  mentionedSummary: string;
  aiBasis: string | null;
  hasAiNumbers: boolean;
  basisNote: string | null;
  /** v5.2 반반 대비 카드 — AI가 한 말 아래 태그(로즈: 빠진 항목 · 에메랄드: 말한 항목) */
  tags: EvidenceTag[];
  /** v5.2 반반 대비 카드 — 실제 뒷면(식약처) 맨 아래 한 줄 (`수입 아님(국내 제조) · 회수 0건`) */
  dbSafety: string;
}

export function heroView(p: ShelfProduct, short: string, totals: SafetyTotals, genrankUrl: string | null = null): HeroProductView {
  const n = p.mfds.nutrition;
  const missingItems = missingEvidence(p);
  const mentionedItems = mentionedEvidence(p);
  return {
    slug: p.slug,
    name: p.name,
    short,
    type: p.type,
    quoteText: p.quote?.text ?? '',
    quoteModel: p.quote?.modelName ?? 'GenRank.com 측정 응답',
    quoteQuestion: p.quote?.questionText ?? '',
    genrankUrl,
    ai: aiNutrients(p),
    db: dbNutrients(p),
    basis: dbBasis(p),
    dbMatch: n ? (n.match === 'exact' ? '이름 완전일치' : '이름 포함일치') : null,
    aiSweetener: aiSweetenerLine(p),
    dbAdditive: dbAdditiveLine(),
    aiAllergen: aiAllergenLine(),
    dbAllergen: dbAllergenLine(),
    aiOrigin: aiOriginLine(p),
    dbOrigin: dbOriginLine(p),
    safety: safetySummary(p, totals),
    totalMentions: p.mentionCount,
    modelCount: p.modelCount,
    missingItems,
    missingSummary: missingItems.join(' · '),
    mentionedSummary: mentionedItems.join(' · '),
    aiBasis: aiBasisHint(p.quote?.text ?? null),
    hasAiNumbers: hasAiNutrientNumbers(p),
    basisNote: nutritionBasisNote(p),
    tags: evidenceTags(p),
    dbSafety: dbSafetyLine(p),
  };
}
