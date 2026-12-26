/**
 * v7 「선택 전 안전핀 — A vs B 반반 확인 스티커」 공용 규칙.
 *
 * 같은 GenRank 질문에서 AI가 추천한 두 제품(A·B)을 한 장의 스티커로 나란히 비교한다.
 * 항목마다 상태를 딱 네 가지로만 나눈다 — 지어낸 값은 없다:
 *   ai-stated   AI 말함      : AI 답변 원문이 이 항목을 실제로 말했다 (claims에서만 읽음)
 *   db-verified 식약처 확인됨 : AI는 말하지 않았지만 식약처 공개 DB·공식 목록이 확인해 준다
 *   ai-omitted  AI 빠뜨림     : AI 답변에 없고 식약처 공개 DB에도 없다 → 라벨 촬영으로 확인
 *   scan-needed 직접 촬영 필요 : 공개 DB에 아예 없는 라벨 전용 항목(알레르기·감미료 이름·인증마크)
 */
import type { ShelfProduct } from './snapshot';
import { nutritionKcalText, nutritionOriginText, nutritionSodiumText, nutritionSugarText } from './publicDb';

export type PinState = 'ai-stated' | 'ai-omitted' | 'db-verified' | 'scan-needed';

export const PIN_STATE_LABEL: Record<PinState, string> = {
  'ai-stated': 'AI 말함',
  'ai-omitted': 'AI 빠뜨림',
  'db-verified': '식약처 확인됨',
  'scan-needed': '직접 촬영 필요',
};

export const PIN_STATE_ORDER: PinState[] = ['ai-stated', 'ai-omitted', 'db-verified', 'scan-needed'];

export type PinItemKey = 'sugar' | 'kcal' | 'sodium' | 'sweetener' | 'allergen' | 'origin' | 'cert';

export const PIN_ITEMS: { key: PinItemKey; label: string }[] = [
  { key: 'sugar', label: '당류' },
  { key: 'kcal', label: '열량' },
  { key: 'sodium', label: '나트륨' },
  { key: 'sweetener', label: '감미료' },
  { key: 'allergen', label: '알레르기' },
  { key: 'origin', label: '원산지' },
  { key: 'cert', label: '품질인증' },
];

export interface PinCell {
  key: PinItemKey;
  label: string;
  state: PinState;
  /** 네 상태 중 하나의 배지 문구 — PIN_STATE_LABEL 그대로 */
  badge: string;
  /** 칸에 큰 글씨로 보여 주는 값 (값이 없으면 '—' 계열 안내 문구) */
  value: string;
  /** 값의 출처 한 줄 */
  source: string;
  /** 라벨 촬영(/scan?product=…)으로 확인해야 하는 칸인지 */
  scan: boolean;
}

export interface SafetyPinView {
  slug: string;
  name: string;
  cells: PinCell[];
  /** 확인 완료 = AI 말함 + 식약처 확인됨 */
  confirmed: number;
  /** 직접 촬영 필요 = 남은 칸 (직접 촬영 필요 + AI 빠뜨림) */
  scanNeeded: number;
  aiStated: number;
  aiOmitted: number;
  dbVerified: number;
  scanOnly: number;
}

/** 안전핀 비교에 필요한 최소 제품 정보 — ShelfProduct(snapshot.ts)와 Product(types.ts) 모두 만족한다. */
export interface PinProductLike {
  slug: string;
  name: string;
  claims: ShelfProduct['claims'];
  mfds: ShelfProduct['mfds'];
  quote: { questionSlug: string } | null;
  questions: string[];
}

function num(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);
}

function cell(key: PinItemKey, label: string, state: PinState, value: string, source: string, scan: boolean): PinCell {
  return { key, label, state, badge: PIN_STATE_LABEL[state], value, source, scan };
}

/** 항목 하나의 4상태 칸 — 우선순위: AI 말함 → 식약처 확인됨 → (라벨 전용) 직접 촬영 필요 → AI 빠뜨림 */
export function pinCell(p: PinProductLike, key: PinItemKey): PinCell {
  const c = p.claims;
  const n = p.mfds.nutrition;
  const basis = n?.basis ? `${n.basis} 기준` : '기준 미표기';
  switch (key) {
    case 'sugar': {
      if (c.sugar !== null) return cell('sugar', '당류', 'ai-stated', `${num(c.sugar)}g`, 'AI 답변 원문', false);
      const v = nutritionSugarText(n);
      if (v) return cell('sugar', '당류', 'db-verified', v, `식약처 공개 DB · ${basis}`, false);
      return cell('sugar', '당류', 'ai-omitted', '공개 DB에도 없음', '라벨 영양정보에서 확인', true);
    }
    case 'kcal': {
      if (c.kcal !== null) return cell('kcal', '열량', 'ai-stated', `${num(c.kcal)}kcal`, 'AI 답변 원문', false);
      const v = nutritionKcalText(n);
      if (v) return cell('kcal', '열량', 'db-verified', v, `식약처 공개 DB · ${basis}`, false);
      return cell('kcal', '열량', 'ai-omitted', '공개 DB에도 없음', '라벨 영양정보에서 확인', true);
    }
    case 'sodium': {
      if (c.sodium !== null) return cell('sodium', '나트륨', 'ai-stated', `${c.sodium}mg`, 'AI 답변 원문', false);
      const v = nutritionSodiumText(n);
      if (v) return cell('sodium', '나트륨', 'db-verified', v, `식약처 공개 DB · ${basis}`, false);
      return cell('sodium', '나트륨', 'ai-omitted', '공개 DB에도 없음', '라벨 영양정보에서 확인', true);
    }
    case 'sweetener': {
      if (c.sweeteners.length > 0) return cell('sweetener', '감미료', 'ai-stated', c.sweeteners.join(' · '), 'AI 답변 원문', false);
      if (c.genericSweetener) return cell('sweetener', '감미료', 'scan-needed', '‘대체당·감미료’로만 언급', '이름은 라벨 원재료명에서 확인', true);
      return cell('sweetener', '감미료', 'scan-needed', 'AI 답변에 없음', '라벨 원재료명에서 확인', true);
    }
    case 'allergen': {
      return cell('allergen', '알레르기', 'scan-needed', '공개 DB에 없는 항목', '라벨 알레르기 19종 표시에서 확인', true);
    }
    case 'origin': {
      if (c.origin) return cell('origin', '원산지', 'ai-stated', '원산지 언급', 'AI 답변 원문', false);
      const o = nutritionOriginText(n);
      if (o === '수입 아님(N)') return cell('origin', '원산지', 'db-verified', '수입 아님(국내 제조)', '식약처 공개 DB', false);
      if (o) return cell('origin', '원산지', 'db-verified', `${o} (수입)`, '식약처 공개 DB', false);
      return cell('origin', '원산지', 'ai-omitted', n ? 'DB 표기 없음' : '공개 DB 미등록', n ? '라벨 원산지 표시에서 확인' : '라벨 표시에서 확인', true);
    }
    case 'cert': {
      if (p.mfds.cert.length > 0) return cell('cert', '품질인증', 'db-verified', `어린이 품질인증 일치 ${p.mfds.cert.length}건`, '식약처 공개 DB 공식 목록', false);
      return cell('cert', '품질인증', 'scan-needed', '공식 목록 일치 없음', '포장의 어린이 품질인증 마크 확인', true);
    }
  }
}

export function safetyPin(p: PinProductLike): SafetyPinView {
  const cells = PIN_ITEMS.map((it) => pinCell(p, it.key));
  const count = (s: PinState) => cells.filter((c) => c.state === s).length;
  return {
    slug: p.slug,
    name: p.name,
    cells,
    confirmed: count('ai-stated') + count('db-verified'),
    scanNeeded: cells.filter((c) => c.scan).length,
    aiStated: count('ai-stated'),
    aiOmitted: count('ai-omitted'),
    dbVerified: count('db-verified'),
    scanOnly: count('scan-needed'),
  };
}

/* ------------------------------------------------------------------ */
/* A vs B 짝짓기                                                        */
/* ------------------------------------------------------------------ */

/**
 * 약속된 맞짱 짝 — 같은 질문(아이들 간식으로 좋은 아이스크림 추천해 줘) 안에서 일반 빠삐코 ↔ 저당 라라스윗 멜론바.
 * 나머지 제품은 같은 질문의 제품 목록에서 첫 식약처 DB 확인 제품을 B로 고른다(pickPartner).
 */
export const PIN_PRESETS: Record<string, string> = {
  빠삐코: '라라스윗-저당-멜론바',
  '라라스윗-저당-멜론바': '빠삐코',
};

/**
 * A의 맞짱 상대(B) 고르기.
 * 1) 대표 4종은 약속된 짝 → 2) 같은 질문의 제품 목록에서 A를 뺀 첫 식약처 DB 확인 제품 → 3) 같은 질문의 첫 제품.
 * 질문 목록의 순서는 GenRank 응답에 나온 순서 그대로다 (지어낸 순위 아님).
 */
export function pickPartner<T extends PinProductLike>(
  products: T[],
  a: T,
  questionProducts: Record<string, string[]> = {},
): T | null {
  const bySlug = new Map(products.map((p) => [p.slug, p]));
  const preset = PIN_PRESETS[a.slug];
  if (preset) {
    const p = bySlug.get(preset);
    if (p && p.slug !== a.slug) return p;
  }
  const q = a.quote?.questionSlug ?? a.questions[0] ?? '';
  const listed = (questionProducts[q] ?? [])
    .map((s) => bySlug.get(s))
    .filter((p): p is T => Boolean(p) && p!.slug !== a.slug);
  const pool = listed.length ? listed : products.filter((p) => p.slug !== a.slug && p.questions.includes(q));
  return pool.find((p) => Boolean(p.mfds?.nutrition)) ?? pool[0] ?? null;
}

/* ------------------------------------------------------------------ */
/* 원클릭 공유 — 링크 / 요약 텍스트                                       */
/* ------------------------------------------------------------------ */

export function pinShareQuery(aSlug: string, bSlug: string | null): string {
  const sp = new URLSearchParams();
  sp.set('a', aSlug);
  if (bSlug) sp.set('b', bSlug);
  return sp.toString();
}

export function pinShareUrl(siteUrl: string, aSlug: string, bSlug: string | null): string {
  return `${siteUrl.replace(/\/$/, '')}/?${pinShareQuery(aSlug, bSlug)}`;
}

export interface PinShareInput {
  question: string;
  week: string;
  genrankUrl: string;
  a: SafetyPinView;
  b: SafetyPinView | null;
  url: string;
}

function pinLine(v: SafetyPinView): string {
  const cells = v.cells.map((c) => `${c.label} ${c.value} [${c.badge}]`).join(' · ');
  return `${v.name} — ${cells}`;
}

/** 남에게 보내는 요약 텍스트 — 화면에 있는 값 그대로, 계산한 숫자만. */
export function pinShareText(input: PinShareInput): string {
  const lines = [
    '[뒷면 스티커] 선택 전 안전핀 — A vs B 확인 스티커',
    `Q. ${input.question} (GenRank.com ${input.week} 측정)`,
    `A. ${pinLine(input.a)}`,
  ];
  if (input.b) lines.push(`B. ${pinLine(input.b)}`);
  lines.push(`GenRank 원문 질문: ${input.genrankUrl}`);
  lines.push(`공유 링크: ${input.url}`);
  lines.push('출처: GenRank.com · 식약처 공개 DB');
  return lines.join('\n');
}
