import test from 'node:test';
import assert from 'node:assert/strict';
import { snapshot } from '../lib/snapshot';
import {
  DB_TAB,
  DB_VERIFIED_LABEL,
  PAGE_SIZE,
  SIGNATURES,
  isDbVerified,
  paginate,
  productsForTab,
  searchProducts,
  sortShelf,
  tabLabel,
  type ShelfLike,
} from '../lib/aisle';

const shelf = snapshot.products as unknown as ShelfLike[];

test('v5.3 식약처 DB 확인됨 — 공개 DB(영양성분) 이름 일치 253개만 확인 제품(지어낸 매칭 0)', () => {
  const verified = shelf.filter((p) => isDbVerified(p));
  assert.equal(verified.length, 253);
  assert.equal(verified.length, snapshot.mfds.matched.nutrition);
  // 모든 확인 제품은 실제 영양성분 행이 있다
  for (const p of verified) assert.ok(p.mfds?.nutrition, `${p.slug} nutrition missing`);
  // 미등록 제품은 확인 대상이 아니다
  assert.equal(isDbVerified(shelf.find((p) => p.slug === '켈로그')!), false);
  assert.equal(isDbVerified(shelf.find((p) => p.slug === '빠삐코')!), true);
});

test('v5.3 전체 매대 첫 탭은 식약처 DB 확인됨(253개) — 전부 매칭 완료 제품, 12개/페이지', () => {
  assert.equal(DB_TAB, 'db');
  assert.equal(DB_VERIFIED_LABEL, '식약처 DB 확인됨');
  assert.equal(tabLabel('db'), '식약처 DB 확인됨');
  assert.equal(tabLabel('featured'), '추천');
  assert.equal(tabLabel('kids'), '아이 먹거리');

  const db = productsForTab(shelf, 'db');
  assert.equal(db.length, 253);
  assert.ok(db.every((p) => isDbVerified(p)), 'db tab must contain only verified products');
  assert.deepEqual(
    db.slice(0, 4).map((p) => p.slug),
    ['함소아-유기농-푸룬사과-주스', '몬스터-에너지-울트라', '매일두유-99.9', '키토랩-스테비아-초콜릿'],
  );
  // 히어로 대표 제품 중 하나(돼지바 저당)는 첫 페이지에 들어온다
  const page0 = paginate(db, 0, PAGE_SIZE);
  assert.equal(page0.items.length, 12);
  assert.ok(page0.items.some((p) => p.slug === '돼지바-저당'));
  assert.equal(page0.pages, Math.ceil(253 / 12));
  // 미등록 제품(켈로그 등)은 이 목록에 없다
  assert.equal(db.some((p) => p.slug === '켈로그'), false);
});

test('v5.3 기본 노출·추천 목록 — 카테고리 탭과 검색 결과에서도 DB 확인 제품이 먼저', () => {
  for (const key of ['kids', 'zero', 'import', 'protein', 'coffee', 'convenience'] as const) {
    const list = productsForTab(shelf, key);
    const firstUnverified = list.findIndex((p) => !isDbVerified(p));
    // 앞쪽은 전부 확인 제품, 뒤쪽은 전부 미등록(정렬이 지켜진다)
    assert.ok(firstUnverified > 0, `${key} has verified first`);
    assert.ok(list.slice(0, firstUnverified).every((p) => isDbVerified(p)), `${key} prefix verified`);
    assert.ok(list.slice(firstUnverified).every((p) => !isDbVerified(p)), `${key} suffix unverified`);
  }

  // 아이 먹거리 첫 14개는 전부 확인 제품(빠삐코·구구콘 포함), 그다음이 미등록(켈로그·베베쿡)
  const kids = productsForTab(shelf, 'kids');
  assert.equal(kids.slice(0, 14).every((p) => isDbVerified(p)), true);
  assert.equal(isDbVerified(kids[14]), false);
  assert.ok(kids.slice(0, 14).some((p) => p.slug === '빠삐코'));

  // 검색 결과도 확인 제품 먼저 — ‘켈로그’ 5개 중 확인 제품 3개가 앞, 미등록 ‘켈로그’는 뒤
  const kel = searchProducts(shelf, '켈로그');
  assert.equal(kel.length, 5);
  assert.deepEqual(
    kel.map((p) => isDbVerified(p)),
    [true, true, true, false, false],
  );
  assert.ok(kel.slice(3).some((p) => p.slug === '켈로그'), '미등록 켈로그는 뒤쪽에 그대로 남는다');

  // sortShelf 는 확인 여부 → 기존 정렬(추천순·언급순) 순서를 지킨다
  const shuffled = [...shelf].reverse();
  assert.deepEqual(
    sortShelf(shuffled).slice(0, 5).map((p) => p.slug),
    productsForTab(shelf, 'db').slice(0, 5).map((p) => p.slug),
  );
});

test('v5.3 추천 10 시그니처 — 확인 제품 5개 / 미등록 5개 그대로 (정직 표시 유지)', () => {
  const bySlug = new Map(shelf.map((p) => [p.slug, p]));
  const verifiedSig = SIGNATURES.map((s) => s.slug).filter((slug) => isDbVerified(bySlug.get(slug)!));
  assert.deepEqual(verifiedSig, ['몬스터-에너지-울트라', '펩시-제로슈거-라임향', '하리보-골드베렌', '키토랩-스테비아-초콜릿', '매일두유-99.9']);
  // 추천 10 순서·구성은 v3 그대로 (켈로그가 첫 번째)
  const featured = productsForTab(shelf, 'featured');
  assert.equal(featured.length, 10);
  assert.equal(featured[0].slug, '켈로그');
  // 전체 1,413개 검색은 그대로 — 미등록 제품도 검색된다
  assert.equal(shelf.length, 1413);
  assert.equal(searchProducts(shelf, '없는제품xyz').length, 0);
});
