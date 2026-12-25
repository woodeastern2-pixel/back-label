/** 당류(g)를 각설탕 블록으로 환산한다. 각설탕 1개 = 3g (표준 각설탕 한 봉지 무게 기준). */

export const GRAMS_PER_SUGAR_CUBE = 3;

/** 1일 당류 섭취 기준치 참고값(g) — 총 에너지의 10% 수준(WHO/한국인 영양소 섭취기준 참고). */
export const DAILY_SUGAR_REFERENCE_G = 50;

/** 당류 g → 1일 기준치 대비 백분율(0~100, 반올림). 화면의 게이지 바 전용 참고 수치. */
export function sugarDailyPct(grams: number | null | undefined): number {
  if (grams === null || grams === undefined || !Number.isFinite(grams) || grams <= 0) return 0;
  return Math.min(100, Math.round((grams / DAILY_SUGAR_REFERENCE_G) * 100));
}

export interface SugarCubeInfo {
  grams: number;
  cubes: number;
  /** 0.5개 단위로 반올림한 표시용 개수 */
  displayCubes: number;
  /** "각설탕 7개 분량" 같은 표기 */
  label: string;
  /** 그려 넣을 블록 수 (최대 20개로 제한) */
  blocks: number;
}

export function sugarCubes(grams: number | null | undefined): SugarCubeInfo | null {
  if (grams === null || grams === undefined || !Number.isFinite(grams) || grams < 0) return null;
  const exact = grams / GRAMS_PER_SUGAR_CUBE;
  const displayCubes = Math.round(exact * 2) / 2;
  const blocks = Math.min(20, Math.max(grams > 0 ? 1 : 0, Math.ceil(exact)));
  const shown = Number.isInteger(displayCubes) ? String(displayCubes) : displayCubes.toFixed(1);
  const label = grams === 0 ? '각설탕 0개' : `각설탕 ${shown}개 분량`;
  return { grams, cubes: Math.round(exact * 100) / 100, displayCubes, label, blocks };
}
