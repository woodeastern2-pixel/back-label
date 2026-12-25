/** 「우리 집 장바구니」 — 브라우저 localStorage 저장 (계정 없음). */

export const BASKET_KEY = 'back-label:basket:v1';
export const BASKET_EVENT = 'back-label:basket';

export interface BasketItem {
  slug: string;
  name: string;
  addedAt: string;
}

export function parseBasket(raw: string | null): BasketItem[] {
  if (!raw) return [];
  const data = JSON.parse(raw);
  if (!Array.isArray(data)) throw new Error('장바구니 형식이 올바르지 않습니다');
  return data
    .filter((x) => x && typeof x.slug === 'string' && typeof x.name === 'string')
    .map((x) => ({ slug: x.slug, name: x.name, addedAt: typeof x.addedAt === 'string' ? x.addedAt : new Date(0).toISOString() }));
}

/** localStorage 읽기 — 실패하면 던진다(화면에서 '읽기 실패 + 다시 시도' 상태로 받는다). */
export function readBasket(): BasketItem[] {
  if (typeof window === 'undefined') return [];
  return parseBasket(window.localStorage.getItem(BASKET_KEY));
}

export function writeBasket(items: BasketItem[]): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(BASKET_KEY, JSON.stringify(items));
  window.dispatchEvent(new CustomEvent(BASKET_EVENT, { detail: items }));
}

export function addBasketItem(item: BasketItem): BasketItem[] {
  const items = readBasket();
  if (items.some((x) => x.slug === item.slug)) return items;
  const next = [...items, item];
  writeBasket(next);
  return next;
}

export function removeBasketItem(slug: string): BasketItem[] {
  const next = readBasket().filter((x) => x.slug !== slug);
  writeBasket(next);
  return next;
}

export function clearBasket(): BasketItem[] {
  writeBasket([]);
  return [];
}
