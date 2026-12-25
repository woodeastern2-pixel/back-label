import test from 'node:test';
import assert from 'node:assert/strict';
import { snapshot } from '../lib/snapshot';
import { summarizeAnalyses, mergeStats, nextWeekStart } from '../lib/facts';
import { sugarCubes } from '../lib/sugar';

test('스냅샷 규모 — 57질문 · 342답변 · 1413제품 · 측정 주 2026-12-20', () => {
  assert.equal(snapshot.meta.measuredWeek, '2026-12-20');
  assert.equal(snapshot.meta.nextExpectedWeek, '2026-12-27');
  assert.equal(snapshot.questions.length, 57);
  assert.equal(snapshot.meta.totals.questions, 57);
  assert.equal(snapshot.meta.totals.answers, 342);
  assert.equal(snapshot.meta.totals.products, 1413);
  assert.equal(snapshot.meta.totals.models, 6);
  assert.equal(snapshot.products.length, 1413);
  const byGroup = Object.fromEntries(snapshot.groups.map((g) => [g.key, g]));
  assert.equal(byGroup.kids.questionCount, 9);
  assert.equal(byGroup.kids.answerCount, 54);
  assert.equal(byGroup.zero.questionCount, 11);
  assert.equal(byGroup.zero.answerCount, 66);
  assert.equal(byGroup.import.questionCount, 1);
  assert.equal(byGroup.import.answerCount, 6);
  // v3.5 확장 묶음
  assert.equal(byGroup.protein.questionCount, 11);
  assert.equal(byGroup.protein.answerCount, 66);
  assert.equal(byGroup.coffee.questionCount, 12);
  assert.equal(byGroup.coffee.answerCount, 72);
  assert.equal(byGroup.convenience.questionCount, 13);
  assert.equal(byGroup.convenience.answerCount, 78);
  // 질문마다 AI 6곳
  for (const q of snapshot.questions) assert.equal(q.answers.length, 6, q.slug);
  assert.equal(snapshot.questions.reduce((n, q) => n + q.answers.length, 0), 342);
});

test('v3.5 확장 — 단백질·건강 간식 66답변 · 커피·차 72답변 · 편의점 간편식 78답변을 같은 규칙으로 재집계', () => {
  const p = snapshot.facts.protein;
  assert.equal(p.questions, 11);
  assert.equal(p.answers, 66);
  assert.equal(p.products, 261);
  assert.equal(p.stats.kcalStated, 8);
  assert.equal(p.stats.sugarStated, 13);
  assert.equal(p.stats.originStated, 0);
  assert.equal(p.stats.sweetenerSpecific, 7);
  assert.equal(p.stats.sweetenerNone, 54);
  assert.equal(p.stats.sweetenerNonePct, 82);
  assert.equal(p.perQuestionSweetener.reduce((n, x) => n + x.answers, 0), 66);
  assert.equal(p.perQuestionSweetener.reduce((n, x) => n + x.specific, 0), 7);

  const c = snapshot.facts.coffee;
  assert.equal(c.questions, 12);
  assert.equal(c.answers, 72);
  assert.equal(c.products, 252);
  assert.equal(c.stats.kcalStated, 2);
  assert.equal(c.stats.sugarStated, 1);
  assert.equal(c.stats.originStated, 6);
  assert.equal(c.stats.sweetenerSpecific, 3);
  assert.equal(c.stats.sweetenerNone, 68);
  assert.equal(c.stats.sweetenerNonePct, 94);
  assert.equal(c.perQuestionSweetener.reduce((n, x) => n + x.answers, 0), 72);

  const v = snapshot.facts.convenience;
  assert.equal(v.questions, 13);
  assert.equal(v.answers, 78);
  assert.equal(v.products, 422);
  assert.equal(v.stats.kcalStated, 7);
  assert.equal(v.stats.sugarStated, 0);
  assert.equal(v.stats.originStated, 0);
  assert.equal(v.stats.sweetenerSpecific, 0);
  assert.equal(v.stats.sweetenerNone, 78);
  assert.equal(v.stats.sweetenerNonePct, 100);
  assert.equal(v.perQuestionSweetener.reduce((n, x) => n + x.answers, 0), 78);

  // 새 묶음 질문은 서로 겹치지 않고, 기존 묶음 질문과도 겹치지 않는다
  const slugs = snapshot.questions.map((q) => q.slug);
  assert.equal(new Set(slugs).size, 57);
  // 새 묶음 제품은 기존 3묶음 카탈로그 수를 바꾸지 않는다
  assert.equal(snapshot.facts.kids.products, 173);
  assert.equal(snapshot.facts.zero.products, 294);
  assert.equal(snapshot.facts.import.products, 39);
});

test('모든 질문 통계 = 답변 analysis 재집계와 일치 (하드코딩 없음)', () => {
  for (const q of snapshot.questions) {
    const fresh = summarizeAnalyses(q.answers.map((a) => a.analysis));
    assert.deepEqual(fresh, q.stats, `${q.slug} stats mismatch`);
  }
  for (const g of snapshot.groups) {
    const fresh = mergeStats(snapshot.questions.filter((q) => q.group === g.key).map((q) => q.stats));
    assert.deepEqual(fresh, g.stats, `${g.key} group stats mismatch`);
    assert.equal(g.answerCount, g.stats.answers);
  }
});

test('핵심 팩트 — 아이 먹거리 54답변: 열량 0 · 원산지 0 · 감미료 이름 1 (91% 언급 없음)', () => {
  const kids = snapshot.facts.kids;
  assert.equal(kids.questions, 9);
  assert.equal(kids.answers, 54);
  assert.equal(kids.stats.kcalStated, 0);
  assert.equal(kids.stats.originStated, 0);
  assert.equal(kids.stats.sweetenerSpecific, 1);
  assert.equal(kids.stats.sweetenerNone, 49);
  assert.equal(kids.stats.sweetenerNonePct, 91);
  assert.equal(kids.products, 173);
  assert.equal(kids.stats.sweetenerSpecific + kids.stats.sweetenerGenericOnly + kids.stats.sweetenerNone, 54);
});

test('핵심 팩트 — 제로·저당 66답변: 감미료 이름 16, 무설탕 초콜릿 6/6 vs 제로탄산·저칼로리 라면·단백질 아이스크림 0/6', () => {
  const zero = snapshot.facts.zero;
  assert.equal(zero.questions, 11);
  assert.equal(zero.answers, 66);
  assert.equal(zero.stats.sweetenerSpecific, 16);
  assert.equal(zero.stats.sweetenerGenericOnly, 8);
  assert.equal(zero.stats.sweetenerNone, 42);
  assert.equal(zero.stats.sweetenerNonePct, 64);
  assert.equal(zero.products, 294);
  const perSlug = Object.fromEntries(zero.perQuestionSweetener.map((x) => [x.slug, x]));
  assert.equal(perSlug['food-chocolate-best-sugar-free'].specific, 6);
  assert.equal(perSlug['food-softdrinks-best-zero-soda'].specific, 0);
  assert.equal(perSlug['food-softdrinks-transactional-zero-soda'].specific, 0);
  assert.equal(perSlug['food-instant-best-diet-meal'].specific, 0);
  assert.equal(perSlug['food-frozen-best-low-calorie'].specific, 0);
  // 질문별 합 = 전체 합
  assert.equal(zero.perQuestionSweetener.reduce((n, x) => n + x.specific, 0), 16);
  assert.equal(zero.perQuestionSweetener.reduce((n, x) => n + x.answers, 0), 66);
});

test('핵심 팩트 — 수입 과자 6답변: 원산지 0/6', () => {
  const imp = snapshot.facts.import;
  assert.equal(imp.answers, 6);
  assert.equal(imp.stats.originStated, 0);
  assert.equal(imp.products, 39);
  // 6답변 중 나라 이름을 말한 답변은 3개 (리서치 REPORT: 제조국을 말하지 않은 답변 3/6)
  assert.equal(imp.stats.countryStated, 3);
});

test('측정 공백 — 활성 194질문 중 57개 측정, 아이×제로 겹침 0', () => {
  const s = snapshot.facts.scope;
  assert.equal(s.activeFoodHealthQuestions, 194);
  assert.equal(s.measuredQuestions, 57);
  assert.equal(s.overlapKidsZero, 0);
  assert.equal(s.kidsMeasured, 9);
  assert.equal(s.zeroMeasured, 11);
  assert.equal(s.importMeasured, 1);
  assert.equal(s.proteinMeasured, 11);
  assert.equal(s.coffeeMeasured, 12);
  assert.equal(s.convenienceMeasured, 13);
});

test('제품 — 인용·주장은 원문 문장에서만 왔고, 지어낸 수치가 없다', () => {
  for (const p of snapshot.products) {
    if (p.quote) {
      assert.ok(p.quote.text.length <= 160, `${p.name} quote too long`);
      // 인용 문장 안에 claim 수치가 실제로 들어 있어야 한다
      const compactQuote = p.quote.text.replace(/\s+/g, '');
      if (p.claims.sugar !== null) {
        assert.ok(compactQuote.includes(`${p.claims.sugar}g`), `${p.name}: sugar ${p.claims.sugar} not in quote`);
      }
      if (p.claims.kcal !== null) {
        assert.ok(compactQuote.toLowerCase().includes(`${p.claims.kcal}kcal`), `${p.name}: kcal ${p.claims.kcal} not in quote`);
      }
      for (const sw of p.claims.sweeteners) {
        assert.ok(p.quote.text.includes(sw), `${p.name}: sweetener ${sw} not in quote`);
      }
    } else {
      assert.equal(p.claims.kcal, null);
      assert.equal(p.claims.sugar, null);
      assert.deepEqual(p.claims.sweeteners, []);
      assert.equal(p.claims.origin, false);
    }
    // 누락 표시는 claim과 모순되지 않는다
    if (p.claims.kcal === null) assert.ok(p.missing.includes('열량'), p.name);
    else assert.ok(!p.missing.includes('열량'), p.name);
  }
});

test('대표 카드 — 첫 카드는 켈로그(당류 21g 원문 인용), 인용 없는 제품은 없다', () => {
  assert.equal(snapshot.featured.length, 63);
  const first = snapshot.products.find((p) => p.slug === snapshot.featured[0]);
  assert.equal(first?.name, '켈로그');
  assert.equal(first?.claims.sugar, 21);
  assert.equal(first?.quote?.modelName, 'Claude Haiku 5.5');
  assert.deepEqual(first?.missing, ['열량', '원산지', '감미료']);
  const cubes = sugarCubes(first?.claims.sugar);
  assert.equal(cubes?.displayCubes, 7);
  assert.equal(cubes?.blocks, 7);
  assert.equal(cubes?.label, '각설탕 7개 분량');
  for (const slug of snapshot.featured) {
    const p = snapshot.products.find((x) => x.slug === slug);
    assert.ok(p, slug);
    assert.ok(p.quote, `${slug} featured without quote`);
    assert.ok(p.quote!.text.length > 10, slug);
  }
  // 대표 카드 셋은 서로 다른 묶음이 모두 들어 있다
  const groups = new Set(snapshot.featured.map((s) => snapshot.products.find((p) => p.slug === s)?.group));
  assert.deepEqual([...groups].sort(), ['coffee', 'convenience', 'import', 'kids', 'protein', 'zero']);
});

test('제품 slug는 유일하고 URL 안전하다', () => {
  const set = new Set(snapshot.products.map((p) => p.slug));
  assert.equal(set.size, snapshot.products.length);
  for (const s of set) assert.equal(/[\s/?#%]/.test(s), false, s);
  const ketolog = snapshot.products.find((p) => p.name === '켈로그');
  assert.equal(ketolog?.slug, '켈로그');
});

test('공개 공식 DB — 키리스 4종 전수 대조의 정직한 기록', () => {
  assert.equal(snapshot.mfds.keyMode, 'keyless');
  assert.equal(snapshot.mfds.status, 'ok');
  assert.equal(snapshot.mfds.products, 1413);
  assert.equal(snapshot.mfds.matched.nutrition, 253);
  assert.equal(snapshot.mfds.matched.origin, 38);
  assert.equal(snapshot.mfds.matched.cert, 3);
  assert.equal(snapshot.mfds.matched.recall, 0);
  assert.equal(snapshot.mfds.matched.blocked, 0);
  assert.equal(snapshot.mfds.endpoints.NUTRI.rowsFetched, 343821);
  assert.equal(snapshot.mfds.endpoints.I0490.rowsFetched, 398);
  assert.equal(snapshot.mfds.endpoints.I0080.rowsFetched, 540);
  assert.equal(snapshot.mfds.endpoints.I2715.rowsFetched, 5479);
  assert.equal(snapshot.mfds.coverageNote.includes('전수 대조'), true);
  assert.equal(snapshot.mfds.coverageNote.includes('350,238'), true);
  assert.equal(snapshot.mfds.coverageNote.includes('제품 1413개'), true);
  const exact = snapshot.products.filter((p) => p.mfds.nutrition?.match === 'exact').length;
  const contains = snapshot.products.filter((p) => p.mfds.nutrition?.match === 'contains').length;
  assert.equal(exact, 207);
  assert.equal(contains, 46);
  assert.equal(exact + contains, snapshot.mfds.matched.nutrition);
  for (const p of snapshot.products) {
    assert.ok(Array.isArray(p.mfds.recall) && Array.isArray(p.mfds.cert) && Array.isArray(p.mfds.blocked), p.slug);
    assert.ok(p.mfds.nutrition === null || typeof p.mfds.nutrition === 'object', p.slug);
  }
  // 값은 전부 공식 행에서 그대로: 완전일치 예시
  const monster = snapshot.products.find((p) => p.name === '몬스터 에너지 울트라')!;
  assert.equal(monster.mfds.nutrition?.match, 'exact');
  assert.deepEqual(monster.mfds.nutrition?.kcal, { min: 4, max: 4 });
  assert.deepEqual(monster.mfds.nutrition?.sugar, { min: 0, max: 0 });
  assert.deepEqual(monster.mfds.nutrition?.sodium, { min: 77, max: 77 });
  // 같은 이름 여러 건은 범위로
  const haribo = snapshot.products.find((p) => p.name === '하리보 골드베렌')!;
  assert.equal(haribo.mfds.nutrition?.rows, 10);
  assert.equal(haribo.mfds.nutrition?.valuesConflict, true);
  assert.equal(haribo.mfds.nutrition?.origin, '튀르키예');
  assert.equal(haribo.mfds.nutrition?.imported, true);
  // 이름이 브랜드뿐이면 매칭하지 않는다
  const ketolog = snapshot.products.find((p) => p.name === '켈로그')!;
  assert.equal(ketolog.mfds.nutrition, null);
  assert.deepEqual(ketolog.mfds.recall, []);
  // 품질인증 일치 3건은 실제 인증서 목록의 이름
  const certNames = snapshot.products.flatMap((p) => p.mfds.cert.map((h) => h.name));
  assert.ok(certNames.includes('프레벨롱진한배도라지즙'));
  assert.ok(certNames.includes('하루야채유기농포도비트'));
});

test('nextWeekStart — 2026-12-20 + 7일 = 2026-12-27', () => {
  assert.equal(nextWeekStart('2026-12-20'), '2026-12-27');
  assert.equal(nextWeekStart('2026-12-27'), '2027-01-03');
});
