/**
 * v10 — 두 제품 같은 단위 비교(localStorage · 최대 2개).
 *  - 기존 /basket(내 목록)과 별개 저장소(back-label:compare:v1)라 담기 흐름을 건드리지 않는다.
 *  - 기준량(100ml / 100g)이 다르면 환산하지 않고 '기준 다름'으로 정직하게 표시한다.
 *  - 식약처 이름 정확 일치(exact) 수치가 없으면 막대 비교를 하지 않는다('포장 확인').
 */
import type { NumRange } from './types';
import type { V91CardData } from './v91-types';

export type { NumRange };

export interface CompareItem {
  slug: string;
  name: string;
  exact: boolean;
  basis: string | null;
  sugar: NumRange | null;
  kcal: NumRange | null;
  sodium: NumRange | null;
  date: string | null;
  conflict: boolean;
  addedAt: string;
}

export const COMPARE_KEY = 'back-label:compare:v1';
export const COMPARE_EVENT = 'back-label:compare';
export const COMPARE_MAX = 2;

const BASIS_UNIT = /^(100\s*(?:ml|g))$/i;

export function normBasis(basis: string | null | undefined): string {
  return String(basis ?? '')
    .toLowerCase()
    .replace(/\s+/g, '');
}

export function basisLabel(basis: string | null | undefined): string {
  const b = normBasis(basis);
  if (!b) return '기준량 미상';
  if (BASIS_UNIT.test(b) || /^100(ml|g)$/.test(b)) return `${b}당`;
  return `${b} 기준`;
}

/** "11.88~12.12" · "4.29" → {min,max}. 숫자가 아니면 null. */
export function parseRangeStr(v: string | null | undefined): NumRange | null {
  const m = String(v ?? '')
    .trim()
    .match(/^(-?\d+(?:\.\d+)?)(?:\s*~\s*(-?\d+(?:\.\d+)?))?$/);
  if (!m) return null;
  const a = Number(m[1]);
  const b = m[2] !== undefined ? Number(m[2]) : a;
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return { min: Math.min(a, b), max: Math.max(a, b) };
}

export function rangeText(r: NumRange | null | undefined): string {
  if (!r) return '—';
  return r.min === r.max ? String(r.min) : `${r.min}~${r.max}`;
}

export function makeCompareItem(input: {
  slug: string;
  name: string;
  exact: boolean;
  basis: string | null;
  sugar: string | NumRange | null;
  kcal: string | NumRange | null;
  sodium: string | NumRange | null;
  date?: string | null;
  conflict?: boolean;
  addedAt?: string;
}): CompareItem {
  const toRange = (v: string | NumRange | null): NumRange | null => {
    if (v === null || v === undefined) return null;
    if (typeof v === 'object') return v;
    return parseRangeStr(v);
  };
  const exact = Boolean(input.exact);
  return {
    slug: input.slug,
    name: input.name,
    exact,
    basis: input.basis ?? null,
    sugar: exact ? toRange(input.sugar) : null,
    kcal: exact ? toRange(input.kcal) : null,
    sodium: exact ? toRange(input.sodium) : null,
    date: input.date ?? null,
    conflict: Boolean(input.conflict),
    addedAt: input.addedAt ?? new Date().toISOString(),
  };
}

export function itemFromCard(card: V91CardData, addedAt: string = new Date().toISOString()): CompareItem {
  return makeCompareItem({
    slug: card.slug,
    name: card.name,
    exact: card.db.exact,
    basis: card.db.basis,
    sugar: card.db.sugar,
    kcal: card.db.kcal,
    sodium: card.db.sodium,
    date: card.db.date,
    conflict: card.db.conflict,
    addedAt,
  });
}

/**
 * 검색 결과용 압축 문자열(정확 일치 제품만 값이 있다).
 * 'basis|sugar|kcal|sodium|date|conflict' — 정확 일치가 아니면 ''.
 */
export function packNutrition(n: {
  match?: string;
  basis?: string | null;
  sugar?: NumRange | null;
  kcal?: NumRange | null;
  sodium?: NumRange | null;
  sourceDate?: string | null;
  valuesConflict?: boolean;
} | null | undefined): string {
  if (!n || n.match !== 'exact') return '';
  return [
    n.basis ?? '',
    rangeText(n.sugar ?? null),
    rangeText(n.kcal ?? null),
    rangeText(n.sodium ?? null),
    n.sourceDate ?? '',
    n.valuesConflict ? '1' : '0',
  ].join('|');
}

export function itemFromPacked(slug: string, name: string, packed: string | null | undefined, addedAt: string = new Date().toISOString()): CompareItem {
  const p = String(packed ?? '').split('|');
  if (p.length < 6 || !p[0]) {
    return makeCompareItem({ slug, name, exact: false, basis: null, sugar: null, kcal: null, sodium: null, date: null, addedAt });
  }
  const [basis, sugar, kcal, sodium, date, conflict] = p;
  return makeCompareItem({
    slug,
    name,
    exact: true,
    basis: basis || null,
    sugar: sugar === '—' ? null : sugar,
    kcal: kcal === '—' ? null : kcal,
    sodium: sodium === '—' ? null : sodium,
    date: date || null,
    conflict: conflict === '1',
    addedAt,
  });
}

function validItem(v: unknown): v is CompareItem {
  if (!v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return typeof o.slug === 'string' && typeof o.name === 'string' && typeof o.exact === 'boolean';
}

export function readCompare(): CompareItem[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = JSON.parse(localStorage.getItem(COMPARE_KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw.filter(validItem).slice(0, COMPARE_MAX);
  } catch {
    return [];
  }
}

export function writeCompare(items: CompareItem[]): void {
  try {
    localStorage.setItem(COMPARE_KEY, JSON.stringify(items.slice(0, COMPARE_MAX)));
  } catch {
    /* 저장 실패는 호출부에서 처리 */
  }
  try {
    window.dispatchEvent(new CustomEvent(COMPARE_EVENT));
  } catch {
    /* noop */
  }
}

export type AddCompareResult =
  | { ok: true; items: CompareItem[] }
  | { ok: false; reason: 'exists' | 'full' | 'storage'; items: CompareItem[] };

export function addCompareRaw(items: CompareItem[], item: CompareItem): AddCompareResult {
  if (items.some((x) => x.slug === item.slug)) return { ok: true, items };
  if (items.length >= COMPARE_MAX) return { ok: false, reason: 'full', items };
  return { ok: true, items: [...items, item] };
}

export function addCompare(item: CompareItem): AddCompareResult {
  const cur = readCompare();
  const res = addCompareRaw(cur, item);
  if (res.ok && res.items !== cur) {
    try {
      localStorage.setItem(COMPARE_KEY, JSON.stringify(res.items));
      window.dispatchEvent(new CustomEvent(COMPARE_EVENT));
    } catch {
      return { ok: false, reason: 'storage', items: cur };
    }
  }
  return res;
}

export function removeCompare(slug: string): CompareItem[] {
  const next = readCompare().filter((x) => x.slug !== slug);
  writeCompare(next);
  return next;
}

export function subscribeCompare(cb: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (e: StorageEvent) => {
    if (!e.key || e.key === COMPARE_KEY) cb();
  };
  window.addEventListener(COMPARE_EVENT, cb);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(COMPARE_EVENT, cb);
    window.removeEventListener('storage', onStorage);
  };
}

export type CompareFit = 'ok' | 'basis-different' | 'missing-db';

/** 같은 기준량(100ml/100g)이고 둘 다 정확 일치 수치가 있어야 막대 비교를 한다. */
export function compareFit(a: CompareItem, b: CompareItem): CompareFit {
  if (!a.exact || !b.exact) return 'missing-db';
  if (!a.sugar || !a.kcal || !a.sodium || !b.sugar || !b.kcal || !b.sodium) return 'missing-db';
  const ba = normBasis(a.basis);
  const bb = normBasis(b.basis);
  if (!ba || !bb || ba !== bb) return 'basis-different';
  return 'ok';
}

export type NutrientKey = 'sugar' | 'kcal' | 'sodium';

export const COMPARE_NUTRIENTS: { key: NutrientKey; label: string; unit: string }[] = [
  { key: 'sugar', label: '당류', unit: 'g' },
  { key: 'kcal', label: '열량', unit: 'kcal' },
  { key: 'sodium', label: '나트륨', unit: 'mg' },
];

/** 막대 폭(%) — 두 제품 최댓값 기준으로 비례. 0~100. */
export function barPct(r: NumRange | null, max: number): number {
  if (!r || !(max > 0)) return 0;
  return Math.max(0, Math.min(100, Math.round((r.max / max) * 1000) / 10));
}

export interface CompareRow {
  key: NutrientKey;
  label: string;
  unit: string;
  a: NumRange | null;
  b: NumRange | null;
  aText: string;
  bText: string;
  aPct: number;
  bPct: number;
}

export function compareRows(a: CompareItem, b: CompareItem): CompareRow[] {
  return COMPARE_NUTRIENTS.map((n) => {
    const ra = a[n.key];
    const rb = b[n.key];
    const max = Math.max(ra?.max ?? 0, rb?.max ?? 0);
    return {
      key: n.key,
      label: n.label,
      unit: n.unit,
      a: ra,
      b: rb,
      aText: rangeText(ra),
      bText: rangeText(rb),
      aPct: barPct(ra, max),
      bPct: barPct(rb, max),
    };
  });
}

/** 같은 기준량일 때만 어느 쪽이 숫자가 낮은지(건강·품질 판정 아님 — 숫자 비교만). */
export function lowerBy(a: CompareItem, b: CompareItem, key: NutrientKey): 'a' | 'b' | 'same' | null {
  if (compareFit(a, b) !== 'ok') return null;
  const ra = a[key];
  const rb = b[key];
  if (!ra || !rb) return null;
  const va = (ra.min + ra.max) / 2;
  const vb = (rb.min + rb.max) / 2;
  if (va === vb) return 'same';
  return va < vb ? 'a' : 'b';
}
