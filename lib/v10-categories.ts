/**
 * v10 — 간식 카테고리 칩 정의.
 * data/snapshot.json의 57개 질문 중 실제로 데이터가 있는 질문만 칩으로 노출한다(없는 질문을 지어내지 않는다).
 *  - icecream: 2026-12-27 판별 JSON(data/v9-editions) 실측 · 방법론 7.3
 *  - 나머지: 배포에 포함된 2026-12-20 GenRank 스냅샷(data/snapshot.json) · 방법론 7.2
 */
export type V10SourceKind = 'edition' | 'snapshot';

export interface V10CategoryDef {
  key: string;
  label: string;
  /** GenRank 질문 slug — snapshot.questions에 실제로 있어야 한다(테스트가 확인) */
  slug: string;
  /** 'AI 6곳, 어떤 {ask}을/를 말했을까?' 의 {ask} */
  ask: string;
  source: V10SourceKind;
}

export const V10_CATEGORY_DEFS: V10CategoryDef[] = [
  { key: 'icecream', label: '아이스크림', slug: 'food-frozen-best-general', ask: '아이스크림', source: 'edition' },
  { key: 'snack', label: '과자', slug: 'food-snacks-best-general-2', ask: '과자', source: 'snapshot' },
  { key: 'jelly', label: '젤리', slug: 'food-chocolate-best-jelly-candy', ask: '젤리', source: 'snapshot' },
  { key: 'juice', label: '과일주스', slug: 'food-softdrinks-best-fruit-juice-2', ask: '과일주스', source: 'snapshot' },
  { key: 'rice-snack', label: '떡뻥·쌀과자', slug: 'baby-food-best-general-4', ask: '떡뻥·쌀과자', source: 'snapshot' },
  { key: 'low-sugar', label: '저당 아이스크림', slug: 'low-sugar-frozen-desserts-ko', ask: '저당 아이스크림', source: 'snapshot' },
];

export const V10_DEFAULT_CATEGORY = 'icecream';

export function categoryDef(key: string): V10CategoryDef | null {
  return V10_CATEGORY_DEFS.find((d) => d.key === key) ?? null;
}

/** 아이스크림(기본 판)은 홈 '/', 나머지 간식은 '/c/{key}' 정적 페이지 */
export function categoryHref(key: string): string {
  return key === V10_DEFAULT_CATEGORY ? '/' : `/c/${key}`;
}

/** 을/를 받침 판별 — '아이스크림' → 을, '과자' → 를 */
export function withObjectParticle(word: string): string {
  const w = String(word ?? '').trim();
  if (!w) return w;
  const last = w.charCodeAt(w.length - 1);
  if (last < 0xac00 || last > 0xd7a3) return `${w}을(를)`;
  return (last - 0xac00) % 28 > 0 ? `${w}을` : `${w}를`;
}

export function categoryTitle(def: Pick<V10CategoryDef, 'ask'>, totalModels: number): string {
  return `AI ${totalModels}곳, 어떤 ${withObjectParticle(def.ask)} 말했을까?`;
}

export interface V10Chip {
  key: string;
  label: string;
  href: string;
  active: boolean;
}

export function chipsFor(activeKey: string): V10Chip[] {
  return V10_CATEGORY_DEFS.map((d) => ({
    key: d.key,
    label: d.label,
    href: categoryHref(d.key),
    active: d.key === activeKey,
  }));
}
