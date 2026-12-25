/** 제품 slug 만들기·풀기와 사이트 내부 URL. 한글 제품 이름은 그대로 URL 세그먼트가 된다. */

export function slugifyProductName(name: string): string {
  const base = String(name ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[()[\]{}]/g, '')
    .replace(/[’'"“”‘`]/g, '')
    .replace(/&/g, 'and')
    .replace(/[^0-9a-z가-힣+\-.]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'product';
}

/** 같은 slug가 겹치면 -2, -3 … 을 붙인다. */
export function uniqueSlug(base: string, taken: Set<string>): string {
  if (!taken.has(base)) {
    taken.add(base);
    return base;
  }
  let i = 2;
  while (taken.has(`${base}-${i}`)) i += 1;
  const next = `${base}-${i}`;
  taken.add(next);
  return next;
}

export function productPath(slug: string): string {
  return `/p/${encodeURIComponent(slug)}`;
}

export function scanPath(productSlug: string): string {
  return `/scan?product=${encodeURIComponent(productSlug)}`;
}

export function questionPath(slug: string): string {
  return `/q/${encodeURIComponent(slug)}`;
}

export function decodeSlugParam(param: string): string {
  try {
    return decodeURIComponent(param);
  } catch {
    return param;
  }
}

export const GENRANK_WEB_BASE = 'https://www.genrank.com/ko-kr';

export function genrankQuestionUrl(questionSlug: string): string {
  return `${GENRANK_WEB_BASE}/q/${encodeURIComponent(questionSlug)}`;
}

export function genrankEntityUrl(entitySlug: string): string {
  return `${GENRANK_WEB_BASE}/e/${encodeURIComponent(entitySlug)}`;
}
