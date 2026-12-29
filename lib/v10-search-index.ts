import { snapshot } from './snapshot';
import { packNutrition } from './v10-compare';

export type V10SearchEntry = [slug: string, name: string, packedNutrition: string];

/**
 * v10 「내가 든 제품 찾기」 검색 색인 — 1,413개 [slug, name, 압축 영양값].
 * 압축 영양값은 식약처 공개 DB 이름 정확 일치(exact) 제품만 'basis|sugar|kcal|sodium|date|conflict'로 실린다.
 * (검색 결과에서 바로 [비교 담기]를 누를 때 필요한 값 — 정확 일치가 아니면 빈 문자열)
 */
export function buildV10SearchIndex(): V10SearchEntry[] {
  return snapshot.products.map((p) => [p.slug, p.name, packNutrition(p.mfds.nutrition)]);
}
