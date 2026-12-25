import test from 'node:test';
import assert from 'node:assert/strict';
import { snapshot } from '../lib/snapshot';
import {
  PALETTES,
  PACK_DIMS,
  PACK_TEMPLATES,
  PAGE_SIZE,
  SIGNATURES,
  buildXrayModel,
  chunkRows,
  dbNoteFrom,
  factLineFor,
  packPalette,
  paginate,
  productDims,
  productsForTab,
  searchProducts,
  shortNameParts,
  signatureOf,
  specimenLabel,
  templateIndex,
} from '../lib/aisle';
import type { ShelfLike } from '../lib/aisle';

const shelf = snapshot.products as unknown as ShelfLike[];

test('v3 시그니처 10종 — 실데이터에 모두 있고 개념 03과 같은 순서·비율·3단 배치', () => {
  assert.equal(SIGNATURES.length, 10);
  const bySlug = new Map(shelf.map((p) => [p.slug, p]));
  for (const s of SIGNATURES) {
    assert.ok(bySlug.has(s.slug), `${s.slug} not in snapshot`);
    assert.ok(s.w > 0 && s.h > 0 && [1, 2, 3].includes(s.tier));
    assert.equal(signatureOf(s.slug)?.key, s.key);
    assert.equal(productDims(bySlug.get(s.slug)!).w, s.w);
  }
  // 개념 03의 3단 구성: 1단 하리보·프롬잇·키토랩 / 2단 켈로그·몬스터·컵누들·펩시 / 3단 라라스윗·매일두유·딥앤로우
  const tiers = [1, 2, 3].map((t) => SIGNATURES.filter((s) => s.tier === t).map((s) => s.key));
  assert.deepEqual(tiers, [
    ['haribo', 'fromit', 'ketolab'],
    ['kellogg', 'monster', 'cupnoodle', 'pepsi'],
    ['lalasweet', 'soy', 'diplow'],
  ]);
  assert.deepEqual(SIGNATURES.map((s) => s.no), ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10']);
  // 세 묶음이 모두 들어 있다
  const groups = new Set(SIGNATURES.map((s) => bySlug.get(s.slug)!.group));
  assert.deepEqual([...groups].sort(), ['import', 'kids', 'zero']);
  // 첫 제품 켈로그 = 당류 21g · 누락 3칸
  const kellogg = bySlug.get('켈로그')!;
  assert.equal(kellogg.claims.sugar, 21);
  assert.deepEqual(kellogg.missing, ['열량', '원산지', '감미료']);
  assert.equal(specimenLabel(kellogg), 'SPECIMEN 01');
});

test('자동 생성 패키지 — 1413개 전부 치수·팔레트·시드를 갖고, 카테고리별 6~8종 템플릿이 고르게 나온다', () => {
  assert.equal(PALETTES.length, 16);
  assert.equal(PACK_TEMPLATES, 8);
  for (const p of shelf) {
    const d = productDims(p);
    assert.ok(d.w >= 60 && d.w <= 260 && d.h >= 120 && d.h <= 310, `${p.name} dims`);
    const pal = packPalette(p.slug);
    assert.match(pal.main, /^#[0-9A-Fa-f]{6}$/);
    assert.match(pal.paper, /^#[0-9A-Fa-f]{6}$/);
    assert.equal(packPalette(p.slug).main, pal.main, 'palette must be deterministic');
    const ti = templateIndex(p.slug);
    assert.equal(ti, templateIndex(p.slug));
    assert.ok(ti >= 0 && ti < PACK_TEMPLATES);
    const parts = shortNameParts(p.name);
    assert.ok(parts.brand.length >= 1, p.name);
  }
  // 카테고리별 템플릿 분포 — 20개 이상인 카테고리는 6종 이상의 서로 다른 템플릿이 나온다
  const byType = new Map<string, Set<number>>();
  const countByType = new Map<string, number>();
  for (const p of shelf) {
    if (signatureOf(p.slug)) continue; // 시그니처 10종은 손그림 고정
    countByType.set(p.type, (countByType.get(p.type) ?? 0) + 1);
    if (!byType.has(p.type)) byType.set(p.type, new Set());
    byType.get(p.type)!.add(templateIndex(p.slug));
  }
  for (const [type, set] of byType) {
    if ((countByType.get(type) ?? 0) >= 20) {
      assert.ok(set.size >= 6 && set.size <= 8, `${type}: ${set.size} templates`);
    }
  }
  // 모든 PackageType 기본 치수가 있다
  for (const type of Object.keys(PACK_DIMS)) assert.ok(PACK_DIMS[type as keyof typeof PACK_DIMS].w > 0);
});

test('매대 검색·분류·페이지 — 1413개 즉시 필터, 카테고리 12개/페이지, 새 3묶음 탭', () => {
  const featured = productsForTab(shelf, 'featured');
  assert.equal(featured.length, 10);
  assert.equal(featured[0].name, '켈로그');
  assert.equal(featured[1].name, '몬스터 에너지 울트라');

  const kids = productsForTab(shelf, 'kids');
  const zero = productsForTab(shelf, 'zero');
  const imp = productsForTab(shelf, 'import');
  const protein = productsForTab(shelf, 'protein');
  const coffee = productsForTab(shelf, 'coffee');
  const convenience = productsForTab(shelf, 'convenience');
  for (const [key, list] of [
    ['kids', kids],
    ['zero', zero],
    ['import', imp],
    ['protein', protein],
    ['coffee', coffee],
    ['convenience', convenience],
  ] as const) {
    assert.equal(list.length, snapshot.groups.find((g) => g.key === key)!.productCount, key);
  }
  assert.equal(protein.length, 261);
  assert.equal(coffee.length, 252);
  assert.equal(convenience.length, 422);
  // 묶음이 겹치는 제품이 있어 합은 1441 — 합집합은 1413그대로
  assert.equal(new Set([...kids, ...zero, ...imp, ...protein, ...coffee, ...convenience].map((p) => p.slug)).size, snapshot.products.length);

  // 제품명·브랜드 부분 검색
  const kellogg = searchProducts(shelf, '켈로그');
  assert.equal(kellogg.length, 5);
  assert.ok(kellogg.some((p) => p.slug === '켈로그'));
  assert.equal(searchProducts(shelf, '하리보').length, 6);
  assert.equal(searchProducts(shelf, '  하리보  ')[0].slug, '하리보-골드베렌');
  assert.equal(searchProducts(shelf, '없는제품xyz').length, 0);
  assert.equal(searchProducts(shelf, '').length, 0);

  // 12개/페이지 · 페이지 이동
  assert.equal(PAGE_SIZE, 12);
  const p0 = paginate(zero, 0);
  assert.equal(p0.items.length, 12);
  assert.equal(p0.start, 1);
  assert.equal(p0.end, 12);
  assert.equal(p0.pages, Math.ceil(zero.length / 12));
  const pLast = paginate(zero, 999);
  assert.equal(pLast.page, p0.pages - 1);
  assert.ok(pLast.items.length >= 1 && pLast.items.length <= 12);
  // 범위를 벗어난 페이지는 마지막 페이지로 당긴다
  assert.equal(paginate([], 3).pages, 1);
  assert.equal(paginate(zero, -5).page, 0);
  assert.deepEqual(chunkRows([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
});

test('FACT A/B/C 한 줄 · 공개 DB 고지 — 스냅샷 집계에서만 만든다', () => {
  const kids = factLineFor('kids', snapshot.facts.kids.stats);
  assert.equal(kids.head, '아이 먹거리 54답변');
  assert.equal(kids.line, '열량 0 · 원산지 0 · 감미료 이름 1');
  const zero = factLineFor('zero', snapshot.facts.zero.stats);
  assert.equal(zero.head, '제로·저당 66답변');
  assert.equal(zero.line, '감미료 이름 16 · 언급 없음 42 (64%)');
  const imp = factLineFor('import', snapshot.facts.import.stats);
  assert.equal(imp.head, '수입 과자 6답변');
  assert.equal(imp.line, '원산지 0 · 나라 이름 3 · 열량 0');
  const protein = factLineFor('protein', snapshot.facts.protein.stats);
  assert.equal(protein.head, '단백질·건강 간식 66답변');
  assert.equal(protein.line, '열량 8 · 당류 13 · 감미료 이름 7');
  const coffee = factLineFor('coffee', snapshot.facts.coffee.stats);
  assert.equal(coffee.head, '커피·차 72답변');
  assert.equal(coffee.line, '감미료 이름 3 · 언급 없음 68 (94%)');
  const convenience = factLineFor('convenience', snapshot.facts.convenience.stats);
  assert.equal(convenience.head, '편의점 간편식 78답변');
  assert.equal(convenience.line, '열량 7 · 원산지 0 · 감미료 이름 0');

  const db = dbNoteFrom(snapshot.mfds);
  assert.equal(db.rows, 350238);
  assert.equal(db.hit, 256);
  assert.ok(db.note.includes('공개 공식 DB 4종 350,238행'));
  assert.ok(db.note.includes('영양성분 253/1413'));
  assert.ok(db.note.includes('어린이 품질인증 3/1413'));
  assert.ok(db.note.includes('안전 보증이 아닙니다'));
  assert.ok(db.note.includes('‘미확인’'));
  assert.ok(db.short.includes('영양 253'));
  assert.ok(db.short.includes('/ 1413'));
});

test('X-Ray 모델 — 켈로그 21g=각설탕 7개·누락 경고 3종, 몬스터 0g, 수치 없는 제품은 수치 미기재', () => {
  const bySlug = new Map(shelf.map((p) => [p.slug, p]));
  const k = buildXrayModel(bySlug.get('켈로그')!);
  assert.equal(k.hasSugar, true);
  assert.equal(k.heroMain, '21');
  assert.equal(k.heroUnit, 'g');
  assert.equal(k.sugar?.displayCubes, 7);
  assert.equal(k.sugar?.blocks, 7);
  assert.equal(k.sugarPct, 42);
  assert.equal(k.heroSubMain, '= 각설탕 7개');
  assert.deepEqual(k.warnings, ['열량 미기재', '원산지 미기재', '감미료 미기재']);
  assert.ok(k.quoteText.includes('당류가 21g'));
  assert.equal(k.quoteModel, 'Claude Haiku 5.5');
  assert.equal(k.readoutHero, '당류 21g = 각설탕 7개 분량');
  assert.ok(k.readoutQuote.includes('AI 답변 원문'));
  const side = Object.fromEntries(k.side.map((r) => [r.label, r.value]));
  assert.equal(side['당류'], '21 g');
  assert.equal(side['열량'], '—');
  assert.equal(side['감미료'], '—');
  assert.equal(side['원산지'], '—');

  const m = buildXrayModel(bySlug.get('몬스터-에너지-울트라')!);
  assert.equal(m.hasSugar, true);
  assert.equal(m.heroMain, '0');
  assert.equal(m.sugar?.blocks, 0);
  assert.equal(m.sugarPct, 0);
  assert.deepEqual(m.warnings, ['원산지 미기재', '감미료 미기재']);
  assert.equal(m.side.find((r) => r.label === '열량')?.value, '14 kcal');

  // 당류 수치가 없는 제품(대다수) → '수치 미기재'
  const noSugar = shelf.find((p) => p.claims.sugar === null && !signatureOf(p.slug))!;
  const n = buildXrayModel(noSugar);
  assert.equal(n.hasSugar, false);
  assert.equal(n.heroMain, '수치 미기재');
  assert.equal(n.heroUnit, '');
  assert.equal(n.sugar, null);
  assert.ok(n.heroSubMain.includes('수치 미기재'));
  assert.ok(n.readoutHero.includes('수치 미기재'));

  // 뭉뚱그림 감미료만 있는 제품 — 감미료 이름은 없지만 '감미료 미기재' 경고는 붙이지 않는다 (스냅샷 missing 그대로)
  const generic = shelf.find((p) => p.claims.genericSweetener && p.claims.sweeteners.length === 0)!;
  const g = buildXrayModel(generic);
  assert.equal(g.side.find((r) => r.label === '감미료')?.value, '뭉뚱그림');
  assert.equal(g.warnings.includes('감미료 미기재'), false);

  // 인용 없는 제품 — 원문 대신 안내 문장 (지어낸 인용 금지)
  const noQuote = shelf.find((p) => p.quote === null)!;
  const q = buildXrayModel(noQuote);
  assert.ok(q.quoteText.includes('설명한 문장은 찾지 못했습니다'));
  assert.equal(q.readoutQuote, 'AI 답변 원문 없음');

  // 모든 제품: 경고는 missing 과 1:1, 경고 문구는 '… 미기재'
  for (const p of shelf) {
    const model = buildXrayModel(p);
    assert.deepEqual(
      model.warnings,
      p.missing.map((x) => `${x} 미기재`),
      p.name,
    );
    assert.equal(model.allStated, p.missing.length === 0);
  }
});

test('패키지 라벨 이름 분해 — 긴 이름도 brand·sub 로 나눠 넘치지 않는다', () => {
  assert.deepEqual(shortNameParts('켈로그'), { brand: '켈로그', sub: '' });
  const bibigo = shortNameParts('비비고 - 우리아이 한입 백김치');
  assert.equal(bibigo.brand, '비비고');
  assert.ok(bibigo.sub.startsWith('우리아이'));
  const long = shortNameParts('닛신 다이어트 샐러드 드레싱 콜레스테롤 제로 흑초 어니언');
  assert.ok(Array.from(long.brand).length <= 8);
  assert.ok(Array.from(long.sub).length <= 16);
  assert.deepEqual(shortNameParts(''), { brand: '제품', sub: '' });
});
