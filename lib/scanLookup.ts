/**
 * /scan 즉시 교차 조회 — public/scan-index.json (snapshot 1413제품 + 식약처 I0490·I0080·I2715) 매칭 규칙.
 * 모두 브라우저 안에서만 돈다. 서버로 보내는 값 0건.
 */
import type { NumRange, PublicNutrition } from './types';

export interface ScanProduct {
  slug: string;
  name: string;
  group: string;
  mentions: number;
  featured: number | null;
  sugar: number | null;
  kcal: number | null;
  sweeteners: string[];
  origin: boolean;
  db: {
    dbName: string;
    match: 'exact' | 'contains';
    rows: number;
    basis: string | null;
    kcal: NumRange | null;
    sugar: NumRange | null;
    sodium: NumRange | null;
    origin: string | null;
    origins: string[];
    imported: boolean | null;
    valuesConflict: boolean;
  } | null;
  cert: number;
  recall: number;
  blocked: number;
}

export interface ScanRecallRow {
  name: string;
  company: string;
  reason: string;
  grade: string;
  date: string;
  category: string;
  barcode: string;
}

export interface ScanCertRow {
  name: string;
  company: string;
  type: string;
  volume: string;
}

export interface ScanBlockedRow {
  name: string;
  company: string;
  country: string;
  date: string;
  ingredientKo: string;
}

export interface ScanIndex {
  builtAt: string;
  measuredWeek: string;
  counts: { products: number; recall: number; cert: number; blocked: number; nutritionRows: number; questions: number; answers: number };
  products: ScanProduct[];
  recall: ScanRecallRow[];
  cert: ScanCertRow[];
  blocked: ScanBlockedRow[];
}

/** 이름 정규화 — NFKC·소문자·괄호 내용 제거·공백/기호 제거 */
export function normName(s: string): string {
  return String(s ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[^0-9a-z가-힣]+/g, '');
}

export function nameTokens(s: string): string[] {
  return String(s ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^0-9a-z가-힣]+/g, ' ')
    .split(' ')
    .filter((t) => t.length >= 2);
}

/** 두 이름이 '같은 제품'일 수 있는지 — 완전일치 · 포함(비율 0.5+) · 모든 토큰 포함. */
export function namesMatch(a: string, b: string): boolean {
  const na = normName(a);
  const nb = normName(b);
  if (na.length < 2 || nb.length < 2) return false;
  if (na === nb) return true;
  const short = na.length <= nb.length ? na : nb;
  const long = na.length <= nb.length ? nb : na;
  if (short.length >= 3 && long.includes(short) && short.length / long.length >= 0.5) return true;
  const toks = nameTokens(a);
  if (toks.length >= 2 && toks.every((t) => nb.includes(t))) return true;
  return false;
}

export interface SnapshotHit extends ScanProduct {
  score: number;
}

/** 스캔된 제품명·키워드로 우리 스냅샷(1413제품)에서 유사 제품을 찾는다. */
export function searchSnapshot(products: ScanProduct[], query: string, limit = 6): SnapshotHit[] {
  const q = normName(query);
  const toks = nameTokens(query);
  if (q.length < 2 && toks.length === 0) return [];
  const hits: SnapshotHit[] = [];
  for (const p of products) {
    const pn = normName(p.name);
    let score = 0;
    if (pn === q) score += 100;
    else if (q.length >= 2 && pn.includes(q)) score += 60;
    else if (pn.length >= 3 && q.includes(pn)) score += 50;
    if (toks.length > 0) {
      const matched = toks.filter((t) => pn.includes(t)).length;
      if (matched > 0) score += matched * 14 * (matched / toks.length);
      if (toks.length >= 2 && matched === toks.length) score += 20;
    }
    if (score <= 0) continue;
    // 같은 점수면 대표·많이 언급된 제품 우선
    score += Math.min(6, p.mentions * 0.5);
    if (p.featured !== null) score += 2;
    hits.push({ ...p, score });
  }
  hits.sort((a, b) => b.score - a.score || b.mentions - a.mentions || a.name.localeCompare(b.name, 'ko'));
  return hits.slice(0, limit);
}

export interface LookupResult<T> {
  rows: T[];
  total: number;
}

/** 회수·판매중지(I0490) · 품질인증(I0080) · 해외직구 차단(I2715) 공통 이름 조회 */
export function lookupByName<T extends { name: string }>(rows: T[], query: string): T[] {
  const q = normName(query);
  if (q.length < 2) return [];
  const toks = nameTokens(query);
  return rows.filter((r) => namesMatch(query, r.name) || (toks.length >= 2 && toks.every((t) => normName(r.name).includes(t))));
}

export function originText(db: ScanProduct['db']): string | null {
  if (!db) return null;
  if (db.origins?.length) return db.origins.slice(0, 2).join('·');
  if (db.origin) return db.origin;
  if (db.imported === false) return '수입 아님(N)';
  return null;
}

export function rangeText(r: NumRange | null | undefined): string | null {
  if (!r) return null;
  const fmt = (n: number) => (Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2))));
  return r.min === r.max ? fmt(r.min) : `${fmt(r.min)}~${fmt(r.max)}`;
}

/** 스캔 결과를 스냅샷 제품과 비교할 때 쓰는 공개 DB 타입 호환 변환 */
export function dbToPublicNutrition(p: ScanProduct): PublicNutrition | null {
  if (!p.db) return null;
  return {
    ...p.db,
    company: [],
    category: null,
    reportNos: [],
    foodCodes: [],
    sourceDate: null,
    source: '전국통합식품영양성분정보(가공식품) 표준데이터',
  };
}
