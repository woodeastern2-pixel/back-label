/**
 * 공개 공식 DB 대조 결과를 화면 문장으로 바꾸는 순수 함수 모음.
 * 값은 전부 data/snapshot.json 의 product.mfds 에서만 온다(여기서 지어내는 값 0).
 */
import type { MfdsHit, NumRange, Product, PublicNutrition } from './types';

export type ProductDb = Pick<Product, 'mfds'>['mfds'];

/** 17.07 → "17.07" · 4.6 → "4.6" · 0.00 → "0" (소수 둘째 자리까지, 뒤 0 제거) */
export function fmtDbNum(n: number): string {
  if (!Number.isFinite(n)) return '—';
  if (Number.isInteger(n)) return String(n);
  return String(Number(n.toFixed(2)));
}

/** {min,max} + 단위 → "4kcal" 또는 "136~370kcal" */
export function rangeText(r: NumRange | null | undefined, unit: string): string | null {
  if (!r) return null;
  return r.min === r.max ? `${fmtDbNum(r.min)}${unit}` : `${fmtDbNum(r.min)}~${fmtDbNum(r.max)}${unit}`;
}

export function nutritionKcalText(n: PublicNutrition | null | undefined): string | null {
  return rangeText(n?.kcal, 'kcal');
}

export function nutritionSugarText(n: PublicNutrition | null | undefined): string | null {
  return rangeText(n?.sugar, 'g');
}

export function nutritionSodiumText(n: PublicNutrition | null | undefined): string | null {
  return rangeText(n?.sodium, 'mg');
}

/** 원산지 칸에 쓸 공식 표기 — 수입이면 원산지국명(여러 나라면 튀르키예·독일), 국내(IMPT_YN=N)면 "수입 아님(N)", 모르면 null */
export function nutritionOriginText(n: PublicNutrition | null | undefined): string | null {
  if (!n) return null;
  const origins = (n.origins ?? []).filter(Boolean);
  if (origins.length > 0) return origins.slice(0, 2).join('·');
  if (n.origin) return n.origin;
  if (n.imported === false) return '수입 아님(N)';
  return null;
}

/** 공식 행 묶음 한 줄: "하리보 골드베렌(650g) · 공식 10건 · 100g 기준 · 기준일 2026-12-23" */
export function nutritionBaseLine(n: PublicNutrition | null | undefined): string | null {
  if (!n) return null;
  const bits = [n.dbName];
  bits.push(n.rows > 1 ? `공식 ${n.rows}건` : '공식 1건');
  if (n.basis) bits.push(`${n.basis} 기준`);
  if (n.valuesConflict) bits.push('값이 달라 범위로 표시');
  if (n.sourceDate) bits.push(`기준일 ${n.sourceDate}`);
  return bits.join(' · ');
}

/** 영양 3항목 요약: "열량 4kcal · 당류 0g · 나트륨 77mg" */
export function nutritionSummaryText(n: PublicNutrition | null | undefined): string | null {
  if (!n) return null;
  const bits = [
    `열량 ${nutritionKcalText(n) ?? '—'}`,
    `당류 ${nutritionSugarText(n) ?? '—'}`,
    `나트륨 ${nutritionSodiumText(n) ?? '—'}`,
  ];
  return bits.join(' · ');
}

export function dbHitCount(mfds: ProductDb): number {
  return mfds.recall.length + mfds.cert.length + mfds.blocked.length + (mfds.nutrition ? 1 : 0);
}

/** 품질인증·회수·차단 일치 한 줄 */
export function certHitLine(h: MfdsHit): string {
  return h.detail ? `${h.name} — ${h.detail}` : h.name;
}

export function recallHitLine(h: MfdsHit): string {
  return h.detail ? `${h.name} — ${h.detail}` : h.name;
}

export function blockedHitLine(h: MfdsHit): string {
  return h.detail ? `${h.name} — ${h.detail}` : h.name;
}

/** 숫자에 천 단위 쉼표 — 로케일 독립 */
export function withCommas(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
