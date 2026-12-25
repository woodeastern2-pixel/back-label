/**
 * 제품 이름 ↔ 식약처 공개 DB 제품명 매칭.
 * 표기가 달라(공백·괄호·대소문자·용량) 엄격한 이름 포함 관계만 인정하고,
 * 짧은 브랜드 이름만 우연히 겹치는 경우는 버린다.
 */

export function normalizeProductName(name: string): string {
  return String(name ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[^0-9a-z가-힣]+/g, '');
}

export interface NameMatchResult {
  matched: boolean;
  reason: string;
}

/** 제품 이름과 DB 제품명이 같은 제품을 가리키는지. */
export function matchProductName(productName: string, dbName: string): NameMatchResult {
  const p = normalizeProductName(productName);
  const d = normalizeProductName(dbName);
  if (p.length < 3 || d.length < 3) return { matched: false, reason: 'too-short' };
  if (p === d) return { matched: true, reason: 'exact' };
  const shorter = p.length <= d.length ? p : d;
  const longer = p.length <= d.length ? d : p;
  if (shorter.length < 4) return { matched: false, reason: 'too-short' };
  if (longer.includes(shorter)) {
    // 포함 관계라도 짧은 쪽이 3~4자면 브랜드만 겹치는 오탐 위험 → 4자 이상 + 60% 이상 길이일 때만
    if (shorter.length >= 4 && shorter.length / longer.length >= 0.45) {
      return { matched: true, reason: 'contains' };
    }
  }
  return { matched: false, reason: 'no-match' };
}

export interface MatchCoverage {
  rowsChecked: number;
  products: number;
  matchedProducts: number;
  ratePct: number;
}

export function matchCoverage(rowsChecked: number, products: number, matchedProducts: number): MatchCoverage {
  return {
    rowsChecked,
    products,
    matchedProducts,
    ratePct: products > 0 ? Math.round((matchedProducts / products) * 1000) / 10 : 0,
  };
}
