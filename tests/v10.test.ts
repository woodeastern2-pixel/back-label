import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { snapshot } from '../lib/snapshot';
import { EVIDENCE } from '../lib/evidence';
import {
  assembleV10Model,
  buildAllV10Models,
  buildV10CategoryModel,
  buildV91HomeModel,
  excerptForEntity,
  keywordsForEntity,
  selectionBasisOf,
  type V10AssembleInput,
} from '../lib/v91-model';
import {
  V10_CATEGORY_DEFS,
  categoryDef,
  categoryHref,
  categoryTitle,
  chipsFor,
  withObjectParticle,
} from '../lib/v10-categories';
import {
  addCompareRaw,
  barPct,
  basisLabel,
  compareFit,
  compareRows,
  itemFromCard,
  itemFromPacked,
  lowerBy,
  makeCompareItem,
  packNutrition,
  parseRangeStr,
  rangeText,
} from '../lib/v10-compare';
import {
  DEFAULT_PROFILE,
  cardProfileHints,
  compareProfileNotes,
  normalizeProfile,
  parseKeywords,
  profileActive,
} from '../lib/v10-profile';
import results1227 from '../data/v9-editions/2026-12-27/results-food-frozen-best-general.json' with { type: 'json' };

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const NOW_MS = Date.parse('2026-12-29T10:00:00+09:00');
const HOME = buildV91HomeModel(NOW_MS)!;
const RAW_BY_MODEL = new Map<string, string>();
for (const r of (results1227 as unknown as { responses: { model_id: string; response_text: string }[] }).responses) {
  RAW_BY_MODEL.set(r.model_id, r.response_text);
}

/* ========================================================================== */
/* 1. 동적 선정 엔진 — 고정 V91_CANDIDATES 제거 · 판별 JSON 실측 24개 중 3개        */
/* ========================================================================== */

test('v10 동적 엔진 — 아이스크림 판: 24개 엔티티(25회 언급) 중 exact 2 + 최다 언급 묶음 1 = 카드 3개 · 나머지 21개', () => {
  assert.ok(HOME);
  assert.equal(HOME.categoryKey, 'icecream');
  assert.equal(HOME.title, 'AI 6곳, 어떤 아이스크림을 말했을까?');
  assert.equal(HOME.sourceKind, 'edition');
  assert.equal(HOME.week, '2026-12-27');
  assert.equal(HOME.methodology, '7.3');
  assert.equal(HOME.totalEntities, 24);
  assert.equal(HOME.totalEntityMentions, 25);
  assert.equal(HOME.selectionBasis, '이름 일치 2 · 최다 언급 묶음 1');
  assert.deepEqual(
    HOME.cards.map((c) => c.slug),
    ['라라스윗-저당-멜론바', '구구콘', '상하목장-얼려먹는-아이스크림-밀크-초코'],
  );
  assert.equal(HOME.entities.length, 24);
  assert.equal(HOME.entities.filter((e) => e.selected).length, 3);
  assert.equal(HOME.entities.filter((e) => !e.selected).length, 21);
  assert.equal(new Set(HOME.entities.map((e) => e.slug)).size, 24);
  assert.equal(HOME.entities.reduce((n, e) => n + e.mentionCount, 0), 25);
  assert.equal(HOME.entities.filter((e) => e.dbExact).length, 2);
  assert.ok(HOME.entities.every((e) => e.mentionCount >= 1));
  // 카드 3개와 목록의 selected 표시가 일치한다
  assert.deepEqual(
    HOME.entities.filter((e) => e.selected).map((e) => e.slug),
    HOME.cards.map((c) => c.slug),
  );
});

test('v10 V91_CANDIDATES 제거 · firstSentence 폴백 제거 — 소스에 고정 후보·첫 문장 폴백이 없다', () => {
  const modelSrc = readFileSync(ROOT + 'lib/v91-model.ts', 'utf8');
  const homeSrc = readFileSync(ROOT + 'lib/v91-home.ts', 'utf8');
  assert.doesNotMatch(modelSrc, /export const V91_CANDIDATES|V91_CANDIDATES\.map/);
  assert.doesNotMatch(homeSrc, /V91_CANDIDATES/);
  assert.doesNotMatch(modelSrc, /firstSentence/);
  assert.doesNotMatch(modelSrc, /'멜론바'|'구구콘'|'상하목장'/, '후보 제품명 하드코딩 없음');
});

test('v10 선정 기준 문자열 — exact 2 + 묶음 1 / exact 3개면 이름 일치 N개 중 많이 언급된 순 3', () => {
  assert.equal(
    selectionBasisOf(
      [
        { dbExact: true, grouped: false },
        { dbExact: true, grouped: false },
        { dbExact: false, grouped: true },
      ],
      2,
    ),
    '이름 일치 2 · 최다 언급 묶음 1',
  );
  assert.equal(
    selectionBasisOf(
      [
        { dbExact: true, grouped: false },
        { dbExact: true, grouped: false },
        { dbExact: true, grouped: false },
      ],
      8,
    ),
    '이름 일치 8개 중 많이 언급된 순 3',
  );
  assert.equal(
    selectionBasisOf(
      [
        { dbExact: true, grouped: false },
        { dbExact: true, grouped: false },
        { dbExact: false, grouped: false },
      ],
      2,
    ),
    '이름 일치 2 · 최다 언급 1',
  );
});

test('v10 발췌 — 못 찾으면 빈 문자열(첫 문장 폴백 없음) · 모든 카드 발췌는 원문 부분 문자열이고 잘림 0', () => {
  // 없는 제품은 어떤 원문에서도 찾지 않는다
  const raw = RAW_BY_MODEL.get('anthropic/claude-haiku-5.5')!;
  assert.equal(excerptForEntity(new Map([['m', raw]]), ['m'], '존재하지않는제품xyz', 'none-xyz'), '');
  // 키워드 첫 후보는 괄호 뺀 전체 이름
  const kws = keywordsForEntity('상하목장 얼려먹는 아이스크림 (밀크 / 초코)', '상하목장-얼려먹는-아이스크림-밀크-초코');
  assert.equal(kws[0].kw, '상하목장 얼려먹는 아이스크림');
  assert.equal(kws[0].full, true);

  for (const c of HOME.cards) {
    for (const m of c.mentions) {
      if (!m.excerpt) continue; // 빈 발췌는 화면이 '관련 원문 발췌 없음'으로 표시
      assert.doesNotMatch(m.excerpt, /…/, '말줄임표 금지');
      const rawM = RAW_BY_MODEL.get(m.modelId) ?? '';
      assert.ok(rawM, 'matching response ' + m.modelId);
      const norm = rawM.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
      const units = m.excerpt.split(/ · |(?<=[.!?])\s+/).map((u) => u.trim()).filter(Boolean);
      assert.ok(units.length > 0);
      for (const u of units) {
        const body = u.replace(/^[가-힣A-Za-z0-9 ]{2,10}:\s*/, '');
        assert.ok(norm.includes(body), `원문에 없는 문장(지어냄): ${body}`);
      }
    }
  }
  assert.match(HOME.cards[0].mentions[0].excerpt, /당알코올이 전혀 들어가지 않은 유일한 저당 아이스크림으로 확인됐습니다\./);
  assert.match(HOME.cards[1].mentions[0].excerpt, /구구콘이 잘 맞아요\.\s+오리지널 콘 제품으로, 냉동 보관하는 아이스크림입니다\.$/);
});

test('v10 점 — 모든 모델에 이름·상태(ok/failed/missing)가 있고 점 수는 로스터 수와 같다', () => {
  for (const c of HOME.cards) {
    assert.equal(c.dots.length, 6);
    assert.equal(c.dots.length, c.totalModels);
    assert.ok(c.dots.every((d) => d.modelName.length > 0));
    assert.ok(c.dots.every((d) => d.status === 'ok'));
    assert.equal(c.dots.filter((d) => d.mentioned).length, c.mentionCount);
  }
  assert.equal(HOME.cards[2].grouped, true);
  assert.equal(HOME.cards[2].groupedNote, '두 맛을 묶어 말했어요. 포장에서 맛을 확인해 주세요');
  assert.equal(HOME.cards[2].db.notExactNote, '맛별 상이 · 포장 확인');
  assert.equal(HOME.cards[2].db.sugar, null);
  assert.equal(HOME.cards[0].grouped, false);
  assert.equal(HOME.cards[0].db.basis, '100ml');
});

test('v10 6→8모델 로스터 확장 — 실패·누락 응답을 미언급과 구분하고 점 8개·exact 선정이 동적으로 계산된다', () => {
  const roster = [
    { modelId: 'm1', name: 'Model One' },
    { modelId: 'm2', name: 'Model Two' },
    { modelId: 'm3', name: 'Model Three' },
    { modelId: 'm4', name: 'Model Four' },
    { modelId: 'm5', name: 'Model Five' },
    { modelId: 'm6', name: 'Model Six' },
    { modelId: 'm7', name: 'Model Seven' },
    { modelId: 'm8', name: 'Model Eight' },
  ];
  const rawText = new Map<string, string>([
    ['m1', '라라스윗 저당 멜론바는 당류가 낮아요. 구구콘도 소개합니다.'],
    ['m2', '라라스윗 저당 멜론바를 추천해요.'],
  ]);
  const input: V10AssembleInput = {
    categoryKey: 'icecream',
    title: 'AI 8곳, 어떤 아이스크림을 말했을까?',
    question: { slug: 'food-frozen-best-general', text: '질문', url: 'https://example.test' },
    week: '2027-01-03',
    methodology: '7.3',
    capturedAt: '2027-01-04T00:00:00+09:00',
    sourceKind: 'edition',
    roster,
    okRows: [
      {
        modelId: 'm1',
        entitiesRanked: [
          { slug: '라라스윗-저당-멜론바', name: '라라스윗 저당 멜론바', rank: 1 },
          { slug: '구구콘', name: '구구콘', rank: 2 },
          { slug: '없는제품-묶음', name: '없는제품 (밀크 / 초코)', rank: 3 },
        ],
        citations: [],
        stated: [],
        excerpt: '',
      },
      {
        modelId: 'm2',
        entitiesRanked: [{ slug: '라라스윗-저당-멜론바', name: '라라스윗 저당 멜론바', rank: 1 }],
        citations: [],
        stated: [],
        excerpt: '',
      },
    ],
    failed: [{ modelId: 'm7' }],
    rawTextByModel: rawText,
    rankExample: null,
  };
  const m = assembleV10Model(input);
  assert.equal(m.totalModels, 8);
  assert.equal(m.okModels, 2);
  assert.equal(m.totalEntities, 3);
  assert.equal(m.totalEntityMentions, 4);
  assert.equal(m.selectionBasis, '이름 일치 2 · 최다 언급 묶음 1');
  assert.equal(m.cards.length, 3);
  assert.equal(m.cards[0].slug, '라라스윗-저당-멜론바');
  assert.equal(m.cards[0].mentionCount, 2);
  assert.equal(m.cards[0].dots.length, 8);
  assert.deepEqual(
    m.cards[0].dots.map((d) => d.status),
    ['ok', 'ok', 'missing', 'missing', 'missing', 'missing', 'failed', 'missing'],
  );
  assert.deepEqual(
    m.cards[0].dots.filter((d) => d.mentioned).map((d) => d.modelName),
    ['Model One', 'Model Two'],
  );
  assert.equal(m.cards[0].mentions.length, 2);
  assert.ok(m.cards[0].mentions[0].excerpt.includes('라라스윗 저당 멜론바는 당류가 낮아요.'));
  // exact 2개 다음에는 가장 많이 언급된 비일치 묶음이 세 번째 카드
  const missingCard = m.cards[2];
  assert.equal(missingCard.slug, '없는제품-묶음');
  assert.equal(missingCard.db.exact, false);
  assert.equal(missingCard.grouped, true);
  assert.equal(missingCard.groupedNote, '두 맛을 묶어 말했어요. 포장에서 맛을 확인해 주세요');
  assert.equal(missingCard.productHref, null, '카탈로그에 없으면 링크를 지어내지 않는다');
});

/* ========================================================================== */
/* 2. 간식 카테고리 — 실제 데이터가 있는 질문만 · 질문마다 다른 실측 값            */
/* ========================================================================== */

test('v10 간식 카테고리 정의 — 모든 칩이 data/snapshot.json의 실제 질문과 이어지고 지어낸 카테고리 0', () => {
  assert.equal(V10_CATEGORY_DEFS.length, 6);
  assert.deepEqual(
    V10_CATEGORY_DEFS.map((d) => d.key),
    ['icecream', 'snack', 'jelly', 'juice', 'rice-snack', 'low-sugar'],
  );
  const slugs = new Set(snapshot.questions.map((q) => q.slug));
  for (const d of V10_CATEGORY_DEFS) {
    assert.ok(slugs.has(d.slug), `실제 질문 ${d.slug}`);
    assert.ok(categoryDef(d.key));
  }
  assert.equal(categoryDef('yogurt'), null, '데이터가 없는 요거트 카테고리는 만들지 않는다');
  assert.equal(categoryHref('icecream'), '/');
  assert.equal(categoryHref('snack'), '/c/snack');
  assert.equal(withObjectParticle('아이스크림'), '아이스크림을');
  assert.equal(withObjectParticle('과자'), '과자를');
  assert.equal(categoryTitle({ ask: '아이스크림' }, 6), 'AI 6곳, 어떤 아이스크림을 말했을까?');
  assert.equal(categoryTitle({ ask: '과자' }, 6), 'AI 6곳, 어떤 과자를 말했을까?');
  assert.equal(chipsFor('snack').find((c) => c.active)?.key, 'snack');
  assert.equal(chipsFor('snack').find((c) => c.key === 'icecream')?.href, '/');
});

test('v10 카테고리 모델 — 탭마다 질문·엔티티 수·exact 수·선정 기준이 실제 데이터로 바뀐다(12-20 스냅샷 · 방법론 7.2)', () => {
  const all = buildAllV10Models(NOW_MS);
  assert.equal(all.length, 6);
  const byKey = new Map(all.map((m) => [m.categoryKey, m]));
  const expect: Record<string, { ents: number; basis: string; week: string; kind: string }> = {
    icecream: { ents: 24, basis: '이름 일치 2 · 최다 언급 묶음 1', week: '2026-12-27', kind: 'edition' },
    snack: { ents: 49, basis: '이름 일치 8개 중 많이 언급된 순 3', week: '2026-12-20', kind: 'snapshot' },
    jelly: { ents: 41, basis: '이름 일치 9개 중 많이 언급된 순 3', week: '2026-12-20', kind: 'snapshot' },
    juice: { ents: 31, basis: '이름 일치 3개 중 많이 언급된 순 3', week: '2026-12-20', kind: 'snapshot' },
    'rice-snack': { ents: 30, basis: '이름 일치 2 · 최다 언급 1', week: '2026-12-20', kind: 'snapshot' },
    'low-sugar': { ents: 43, basis: '이름 일치 10개 중 많이 언급된 순 3', week: '2026-12-20', kind: 'snapshot' },
  };
  for (const [key, e] of Object.entries(expect)) {
    const m = byKey.get(key)!;
    assert.ok(m, key);
    assert.equal(m.totalEntities, e.ents, `${key} 엔티티 수`);
    assert.equal(m.selectionBasis, e.basis, `${key} 선정 기준`);
    assert.equal(m.week, e.week, `${key} 판`);
    assert.equal(m.sourceKind, e.kind, `${key} 출처`);
    assert.equal(m.cards.length, 3, `${key} 카드 3개`);
    assert.equal(m.entities.length, m.totalEntities);
    assert.equal(m.entities.filter((e2) => e2.selected).length, 3);
    assert.equal(m.okModels, 6);
    assert.equal(m.totalModels, 6);
    if (e.kind === 'snapshot') {
      assert.equal(m.methodology, '7.2');
      assert.equal(m.rankExample, null);
      assert.equal(categoryTitle(categoryDef(key)!, 6), m.title);
      // 스냅샷 뉴스는 인용 유형 분류가 없어 비율을 지어내지 않는다
      assert.equal(m.news.shoppingPortal, 0);
      assert.match(m.news.scopeNote, /2026-12-20 판/);
      assert.ok(m.question.slug === categoryDef(key)!.slug);
      for (const c of m.cards) {
        for (const mm of c.mentions) {
          assert.ok(mm.excerpt === '' || !mm.excerpt.includes('…'));
        }
      }
    } else {
      assert.equal(m.methodology, '7.3');
    }
  }
  // 카테고리마다 질문이 다르다
  const qSlugs = new Set(all.map((m) => m.question.slug));
  assert.equal(qSlugs.size, 6);
  assert.equal(buildV10CategoryModel('없는키'), null);
});

/* ========================================================================== */
/* 3. 비교 라이브러리 — 같은 기준량만 막대 · 기준 다름·수치 없음 정직 표시          */
/* ========================================================================== */

test('v10 비교 — 범위 파싱·압축 영양값·최대 2개·기준 다름·수치 없음', () => {
  assert.deepEqual(parseRangeStr('4.29'), { min: 4.29, max: 4.29 });
  assert.deepEqual(parseRangeStr('11.88~12.12'), { min: 11.88, max: 12.12 });
  assert.equal(parseRangeStr('—'), null);
  assert.equal(parseRangeStr(''), null);
  assert.equal(rangeText({ min: 4.29, max: 4.29 }), '4.29');
  assert.equal(rangeText({ min: 11.88, max: 12.12 }), '11.88~12.12');
  assert.equal(basisLabel('100ml'), '100ml당');
  assert.equal(basisLabel('100g'), '100g당');

  const lala = HOME.cards[0];
  const gugu = HOME.cards[1];
  assert.equal(packNutrition(null), '');
  assert.equal(packNutrition({ match: 'contains', basis: '100g' }), '');
  const packed = packNutrition({ match: 'exact', basis: '100ml', sugar: { min: 4.29, max: 4.29 }, kcal: { min: 143, max: 143 }, sodium: { min: 79, max: 79 }, sourceDate: '2026-12-23', valuesConflict: false });
  assert.equal(packed, '100ml|4.29|143|79|2026-12-23|0');
  const fromPacked = itemFromPacked('라라스윗-저당-멜론바', '라라스윗 저당 멜론바', packed, 'T');
  assert.equal(fromPacked.exact, true);
  assert.deepEqual(fromPacked.sugar, { min: 4.29, max: 4.29 });
  assert.equal(itemFromPacked('x', 'x', '', 'T').exact, false);

  const a = itemFromCard(lala, 'T1');
  const b = itemFromCard(gugu, 'T2');
  assert.equal(compareFit(a, b), 'ok');
  const rows = compareRows(a, b);
  assert.deepEqual(rows.map((r) => r.key), ['sugar', 'kcal', 'sodium']);
  assert.equal(rows[0].aPct, 35.4); // 4.29 / 12.12
  assert.equal(rows[0].bPct, 100);
  assert.equal(barPct({ min: 1, max: 2 }, 4), 50);
  assert.equal(lowerBy(a, b, 'sugar'), 'a');
  assert.equal(lowerBy(a, b, 'kcal'), 'a');

  // 최대 2개 · 중복은 그대로 성공
  const r1 = addCompareRaw([], a);
  assert.equal(r1.ok, true);
  const r2 = addCompareRaw(r1.items, b);
  assert.equal(r2.ok, true);
  assert.equal(r2.items.length, 2);
  const dup = addCompareRaw(r2.items, a);
  assert.equal(dup.ok, true);
  assert.equal(dup.items.length, 2);
  const third = addCompareRaw(r2.items, makeCompareItem({ slug: '셋째', name: '셋째', exact: true, basis: '100ml', sugar: '1', kcal: '1', sodium: '1' }));
  assert.equal(third.ok, false);
  assert.equal(third.reason, 'full');

  // 기준 다름 — 환산하지 않는다
  const per100g = makeCompareItem({ slug: 'g', name: '그램제품', exact: true, basis: '100g', sugar: '40', kcal: '500', sodium: '300' });
  assert.equal(compareFit(a, per100g), 'basis-different');
  assert.equal(lowerBy(a, per100g, 'sugar'), null);
  // 정확 일치 없음
  const sangha = itemFromCard(HOME.cards[2], 'T3');
  assert.equal(sangha.exact, false);
  assert.equal(compareFit(a, sangha), 'missing-db');
  assert.equal(lowerBy(a, sangha, 'sugar'), null);
});

/* ========================================================================== */
/* 4. 내 아이 기준 — 저장 정규화 · 카드·비교 하이라이트 · 정직한 포장 확인           */
/* ========================================================================== */

test('v10 내 아이 기준 — 키워드 파싱·정규화·당류 기준선/무저당/피할 재료 하이라이트', () => {
  assert.deepEqual(parseKeywords('땅콩, 우유 · 견과류'), ['땅콩', '우유', '견과류']);
  assert.deepEqual(parseKeywords('땅콩, , 땅콩'), ['땅콩']);
  assert.equal(normalizeProfile({ sugarLine: 99 }).sugarLine, 50);
  assert.equal(normalizeProfile({ sugarLine: -3 }).sugarLine, 0);
  assert.equal(normalizeProfile(null).sugarLine, DEFAULT_PROFILE.sugarLine);
  assert.equal(profileActive(DEFAULT_PROFILE), false);
  assert.equal(profileActive({ ...DEFAULT_PROFILE, sugarWatch: true }), true);

  const p = normalizeProfile({ sugarWatch: true, sugarLine: 5, lowSugarInterest: true, avoidKeywords: '땅콩, 우유' });
  const lala = HOME.cards[0];
  const gugu = HOME.cards[1];
  const sangha = HOME.cards[2];
  const lalaHints = cardProfileHints(p, lala);
  assert.ok(lalaHints.some((h) => h.key === 'sugar-under' && h.tone === 'ok' && h.text.includes('4.29')));
  assert.ok(lalaHints.some((h) => h.key === 'low-sugar' && h.tone === 'ok'));
  assert.ok(lalaHints.some((h) => h.key === 'avoid-none' && h.tone === 'info' && h.text.includes('포장 확인')));
  const guguHints = cardProfileHints(p, gugu);
  assert.ok(guguHints.some((h) => h.key === 'sugar-over' && h.tone === 'warn'));
  const sanghaHints = cardProfileHints(p, sangha);
  assert.ok(sanghaHints.some((h) => h.key === 'sugar-none' && h.tone === 'info' && h.text.includes('포장 확인')));
  assert.equal(cardProfileHints(DEFAULT_PROFILE, lala).length, 0);

  // 피할 재료가 이름에 있으면 warn
  const peanut = { name: '스키피 피넛버터바', db: { exact: true, basis: '100g', sugar: '10', kcal: '300' } };
  const hit = cardProfileHints(normalizeProfile({ avoidKeywords: '피넛' }), peanut);
  assert.ok(hit.some((h) => h.key === 'avoid-hit' && h.tone === 'warn'));

  // 비교 화면 노트 — 숫자가 낮은 쪽만 표시(건강 판정 아님)
  const notes = compareProfileNotes(p, lala, gugu, 'a');
  assert.ok(notes.some((n) => n.key === 'cmp-sugar-lower' && n.text.includes('라라스윗 저당 멜론바')));
  assert.ok(notes.some((n) => n.key === 'cmp-low-sugar'));
  assert.ok(notes.some((n) => n.key === 'cmp-avoid-none' && n.text.includes('포장 확인')));
  const noCompare = compareProfileNotes(p, lala, gugu, null);
  assert.equal(noCompare.some((n) => n.key === 'cmp-sugar-lower'), false);
});

/* ========================================================================== */
/* 5. 증빙 정합 — v8.2 / 133 / 8956e17 잔재 0 · 라이브 배포 완료 · v10 표기          */
/* ========================================================================== */

test('v10 증빙·버전 — evidence.json v10.0 · 라이브 배포 완료 · 실제 커밋/테스트 수 형식 · v8.2 잔재 0', () => {
  assert.equal(EVIDENCE.version, 'v10.0');
  assert.match(EVIDENCE.liveStatus, /라이브/);
  assert.equal(EVIDENCE.liveDeploymentId, 'p2cywn829p');
  assert.equal(EVIDENCE.liveCommit, EVIDENCE.appCommit.slice(0, 7));
  assert.match(EVIDENCE.liveStatus, /2026-12-29 배포 완료/);
  assert.match(EVIDENCE.appCommit, /^(PENDING|[0-9a-f]{40})$/);
  assert.match(EVIDENCE.docsCommit, /^(PENDING|[0-9a-f]{40})$/);
  assert.ok(EVIDENCE.testCount >= 173, '테스트 수 173 이상');
  assert.ok(EVIDENCE.staticPages >= 13);
  assert.equal(EVIDENCE.previousAppCommit, '8e22934');

  const surfaces = [
    'app/verify/page.tsx',
    'app/states/page.tsx',
    'components/SiteFooter.tsx',
    'data/evidence.json',
    'lib/evidence.ts',
    'lib/states.ts',
    'lib/site.ts',
    'app/layout.tsx',
  ];
  for (const f of surfaces) {
    const src = readFileSync(ROOT + f, 'utf8');
    assert.doesNotMatch(src, /v8\.2|v8_2|8956e17/, `${f}에 v8.2/8956e17 잔재 없음`);
  }
  // 133(옛 테스트 수) 잔재가 evidence·verify에 없다
  assert.doesNotMatch(readFileSync(ROOT + 'data/evidence.json', 'utf8'), /"testCount": 133/);
  assert.doesNotMatch(readFileSync(ROOT + 'app/verify/page.tsx', 'utf8'), /133/);
  // 전역 메타·푸터에 2026-12-20 잔재 없음
  assert.doesNotMatch(readFileSync(ROOT + 'lib/site.ts', 'utf8'), /2026-12-20/);
  assert.doesNotMatch(readFileSync(ROOT + 'app/layout.tsx', 'utf8'), /2026-12-20/);
  assert.doesNotMatch(readFileSync(ROOT + 'components/SiteFooter.tsx', 'utf8'), /2026-12-20|measuredWeek/);
  // /verify 날짜 3종 라벨 분리
  const verify = readFileSync(ROOT + 'app/verify/page.tsx', 'utf8');
  for (const needle of ['GenRank 판', '방법론', '식약처 DB 기준일', 'force-static', 'verify:v10']) {
    assert.ok(verify.includes(needle), '/verify에 ' + needle);
  }
});

/* ========================================================================== */
/* 6. v10 화면 구조 — P0 문구·버튼·접근성 라벨이 실제 컴포넌트에 있다             */
/* ========================================================================== */

test('v10 첫 화면·카드 구조 — 24개 중 3개 · 선정 기준 · 나머지 모두 보기 · 100ml당 · AI 경고 · 발췌 없음 · 맛 묶음 버튼', () => {
  const home = readFileSync(ROOT + 'components/PosterHome.tsx', 'utf8');
  for (const needle of [
    '이 질문에서 AI가 말한 {totalEntities}개 중 {cards.length}개를 먼저 보여 드려요',
    'model.selectionBasis',
    '나머지 {restCount}개 모두 보기 →',
    'data-testid="v91-all-entities"',
    'data-testid="v10-chips"',
    '부모용 3줄 요약',
    'data-testid="v91-tldr"',
    'GenRank 판',
    '방법론',
    '식약처 DB 기준일',
    '포장 1개 분량 아님',
    'data-testid="v91-noscript"',
    'data-testid="v91-info-body"',
  ]) {
    assert.ok(home.includes(needle), 'PosterHome: ' + needle);
  }
  // 3줄 요약이 출처·주의 섹션보다 먼저
  assert.ok(home.indexOf('v91-tldr') < home.indexOf('v91-info-grid'), '3줄 요약이 먼저');
  assert.doesNotMatch(home, /2026-12-20|12-20/, '홈 화면 소스에 12-20 잔재 없음');

  const card = readFileSync(ROOT + 'components/V91Card.tsx', 'utf8');
  for (const needle of [
    'AI 답변 원문이에요. 당알코올·건강 관련 주장은 확인하지 않았어요.',
    '관련 원문 발췌 없음',
    'card.groupedNote',
    '뒷면 찍기',
    '맛별 검색',
    '포장 1개 분량 아님',
    'aria-label={dotsLabel(card)}',
    'v91-model-label-',
    '응답 실패·누락',
    '비교 담기',
    'v10:search',
    'v91-profile-hints',
    'v91-quote-warn-',
  ]) {
    assert.ok(card.includes(needle), 'V91Card: ' + needle);
  }
  // 경고 문구가 인용 목록(v91-mentions) 바로 위에 있다
  assert.ok(card.indexOf('v91-quote-warn-') < card.indexOf('className="v91-mentions"'));

  const search = readFileSync(ROOT + 'components/V91Search.tsx', 'utf8');
  for (const needle of ['비교 담기', 'v10:search', 'itemFromPacked', 'addCompare']) {
    assert.ok(search.includes(needle), 'V91Search: ' + needle);
  }

  const compare = readFileSync(ROOT + 'components/V10CompareView.tsx', 'utf8');
  for (const needle of ['내 아이 기준', '기준 다름', '포장 1개 분량 아님', 'v10-compare-basis-warn', 'v10-compare-missing-warn', '당류 덜 보기', '피할 재료 메모', '무·저당 관심']) {
    assert.ok(compare.includes(needle), 'V10CompareView: ' + needle);
  }

  assert.ok(existsSync(ROOT + 'app/c/[key]/page.tsx'));
  assert.ok(existsSync(ROOT + 'app/compare/page.tsx'));
  assert.ok(existsSync(ROOT + 'app/v10.css'));
  const catPage = readFileSync(ROOT + 'app/c/[key]/page.tsx', 'utf8');
  assert.match(catPage, /generateStaticParams/);
  assert.match(catPage, /buildV10CategoryModel/);
});

/* ========================================================================== */
/* 7. 제출문 v10 — ≤2,000자 · 첫 300자 안에 원문 URL · 정직한 force-static 서술      */
/* ========================================================================== */

test('v10 제출문 docs/submission-v10.md — DESC1 ≤2,000자 · 첫 300자 안에 URL · 핵심 수치·force-static·한계 포함', () => {
  const p = ROOT + 'docs/submission-v10.md';
  assert.ok(existsSync(p), 'docs/submission-v10.md');
  const sub = readFileSync(p, 'utf8');
  const d1 = sub.match(/<!-- DESC1-START -->([\s\S]*?)<!-- DESC1-END -->/);
  const d2 = sub.match(/<!-- DESC2-START -->([\s\S]*?)<!-- DESC2-END -->/);
  assert.ok(d1 && d2);
  assert.ok(d1![1].trim().length <= 2000, `DESC1 ${d1![1].trim().length}`);
  assert.ok(d2![1].trim().length <= 400, `DESC2 ${d2![1].trim().length}`);
  assert.ok(
    d1![1].trim().slice(0, 300).includes('https://www.genrank.com/ko-kr/q/food-frozen-best-general'),
    'URL within first 300 chars',
  );
  for (const needle of [
    'v10.0',
    'AI 6곳, 어떤 아이스크림을 말했을까?',
    '24개',
    '이름 일치 2 · 최다 언급 묶음 1',
    '나머지 21개 모두 보기',
    '2026-12-27',
    '7.3',
    '2026-12-23',
    '출처: GenRank.com',
    '100ml당',
    '포장 1개 분량 아님',
    '두 맛을 묶어 말했어요. 포장에서 맛을 확인해 주세요',
    'AI 답변 원문이에요. 당알코올·건강 관련 주장은 확인하지 않았어요.',
    '관련 원문 발췌 없음',
    'force-static',
    '실시간 API 재호출·자동 갱신은 하지 않습니다',
    '기준 다름',
    '내 아이 기준',
  ]) {
    assert.ok(sub.includes(needle), '제출문에 ' + needle);
  }
});
