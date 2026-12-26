import test from 'node:test';
import assert from 'node:assert/strict';
import { snapshot, toShelfProduct } from '../lib/snapshot';
import {
  CRITERIA,
  DECISION_LABEL,
  buildDecisionPair,
  comparableLine,
  decisionHeadline,
  decisionTarget,
  defaultReason,
  openQuestion,
  quoteForQuestion,
  withNeun,
  type DecisionPair,
} from '../lib/decision';
import { pickPartner } from '../lib/safetyPin';
import {
  buildDiscoveryInitial,
  contrastQuotes,
  discoveryFromRows,
  evidenceLines,
  snapshotRows,
} from '../lib/liveDiscovery';
import { parseBasket } from '../lib/basket';

const shelf = snapshot.products.map(toShelfProduct);
const by = new Map(shelf.map((p) => [p.slug, p]));
const questionProducts: Record<string, string[]> = Object.fromEntries(snapshot.questions.map((q) => [q.slug, q.productSlugs]));
const questionText: Record<string, string> = Object.fromEntries(snapshot.questions.map((q) => [q.slug, q.text]));
const genrankUrl: Record<string, string> = Object.fromEntries(snapshot.questions.map((q) => [q.slug, q.genrankUrl]));

function pairFor(aSlug: string): { pair: DecisionPair; aSlug: string; bSlug: string } {
  const a = by.get(aSlug);
  assert.ok(a, `${aSlug} not in snapshot`);
  const b = pickPartner(shelf, a!, questionProducts);
  assert.ok(b, `${aSlug} partner`);
  const q = a!.quote?.questionSlug ?? a!.questions[0];
  const pair = buildDecisionPair({
    a: a!,
    b: b!,
    week: snapshot.meta.measuredWeek,
    questionSlug: q,
    questionText: questionText[q],
    genrankUrl: genrankUrl[q],
  });
  return { pair, aSlug: a!.slug, bSlug: b!.slug };
}

test('v8 기준 탭 — 당류 표기 확인 · 열량 확인 · 감미료 확인 3개로 고정', () => {
  assert.deepEqual(
    CRITERIA.map((c) => c.key),
    ['sugar', 'kcal', 'sweetener'],
  );
  assert.deepEqual(
    CRITERIA.map((c) => c.label),
    ['당류 표기 확인', '열량 확인', '감미료 확인'],
  );
  assert.deepEqual(DECISION_LABEL, { change: '후보 변경', keep: '유지', hold: '확인 보류' });
});

test('v8 기본 실측 사례 — 빠삐코 vs 라라스윗 저당 멜론바: 같은 질문·2026-12-20 측정·100ml 기준·정확 일치', () => {
  const { pair } = pairFor('빠삐코');
  assert.equal(pair.a.slug, '빠삐코');
  assert.equal(pair.b.slug, '라라스윗-저당-멜론바');
  assert.equal(pair.questionSlug, 'food-frozen-best-general');
  assert.equal(pair.questionText, '아이들 간식으로 좋은 아이스크림 추천해 줘');
  assert.equal(pair.week, '2026-12-20');
  assert.equal(pair.basis, '100ml');
  assert.equal(pair.comparable, true);
  // 두 제품 모두 식약처 공개 DB 이름 정확 일치(exact)이고 같은 질문의 제품 목록에 있다
  for (const side of [pair.a, pair.b]) {
    const p = by.get(side.slug)!;
    assert.equal(p.mfds.nutrition?.match, 'exact');
    assert.equal(p.mfds.nutrition?.basis, '100ml');
    assert.ok(questionProducts['food-frozen-best-general'].includes(side.slug));
  }
  assert.match(comparableLine(pair), /같은 질문 · GenRank\.com 2026-12-20 측정 · 식약처 공개 DB 정확 일치 · 100ml 기준/);
});

test('v8 당류 기준 — AI는 둘 다 말하지 않았고 식약처 값은 17.69~20g vs 4.29g, 인용은 같은 질문 원문', () => {
  const { pair } = pairFor('빠삐코');
  const s = pair.cells.sugar;
  assert.equal(s.a.aiValue, null);
  assert.equal(s.b.aiValue, null);
  assert.equal(s.a.cell.state, 'db-verified');
  assert.equal(s.a.cell.badge, '식약처 확인됨');
  assert.equal(s.a.dbValue, '17.69~20g');
  assert.equal(s.a.dbConflicts, true);
  assert.equal(s.a.dbRows, 3);
  assert.equal(s.b.dbValue, '4.29g');
  assert.equal(s.b.dbConflicts, false);
  // 인용은 같은 질문(food-frozen-best-general)·같은 측정 주의 원문이고 제품 이름이 들어 있다
  assert.ok(s.a.quote && s.b.quote);
  assert.equal(s.a.quote!.questionSlug, 'food-frozen-best-general');
  assert.equal(s.b.quote!.questionSlug, 'food-frozen-best-general');
  assert.equal(s.a.quote!.model, 'Gemini 3.5 Flash-Lite');
  assert.equal(s.b.quote!.model, 'Claude Haiku 5.5');
  assert.match(s.a.quote!.text, /빠삐코/);
  assert.match(s.b.quote!.text, /라라스윗 저당 멜론바/);
  // "추천 0회" 같은 과장 문구, 등장 순서를 1순위로 해석하는 문구는 없다
  assert.doesNotMatch(openQuestion(pair, 'sugar'), /0회|1순위|추천 1위/);
  assert.match(openQuestion(pair, 'sugar'), /빠삐코는 식약처 공개 DB 3건의 당류 값이 달라 17\.69~20g\(100ml\)/);
  assert.match(openQuestion(pair, 'sugar'), /알레르기 표시와 감미료 이름은 공개 DB에 없어 라벨에서 확인/);
});

test('v8 열량 기준 — 123~125kcal vs 143kcal (100ml) · 인용·문구가 기준에 따라 바뀐다', () => {
  const { pair } = pairFor('빠삐코');
  const s = pair.cells.kcal;
  assert.equal(s.a.dbValue, '123~125kcal');
  assert.equal(s.b.dbValue, '143kcal');
  assert.equal(s.a.cell.state, 'db-verified');
  assert.equal(s.b.cell.state, 'db-verified');
  assert.match(openQuestion(pair, 'kcal'), /열량 값이 달라 123~125kcal\(100ml\)/);
  assert.match(decisionHeadline(pair, 'change', 'A', 'kcal'), /후보 변경 · 열량 확인 후 라라스윗 저당 멜론바/);
  assert.match(decisionHeadline(pair, 'keep', 'A', 'kcal'), /유지 · 열량 확인 후 빠삐코/);
});

test('v8 감미료 기준 — 둘 다 공개 DB에 없음(직접 촬영 필요) → /scan?product=… 로 이어지고 확인 보류가 가능하다', () => {
  const { pair } = pairFor('빠삐코');
  const s = pair.cells.sweetener;
  assert.equal(s.a.cell.state, 'scan-needed');
  assert.equal(s.b.cell.state, 'scan-needed');
  assert.equal(s.a.cell.badge, '직접 촬영 필요');
  assert.equal(s.b.cell.badge, '직접 촬영 필요');
  assert.equal(s.a.dbValue, null);
  assert.equal(s.b.dbValue, null);
  assert.equal(s.a.cell.scan, true);
  assert.equal(s.b.cell.scan, true);
  assert.match(s.b.cell.value, /대체당/);
  assert.match(openQuestion(pair, 'sweetener'), /감미료 이름은 빠삐코·라라스윗 저당 멜론바 모두 AI 답변에도, 식약처 공개 DB에도 없습니다/);
  assert.match(defaultReason(pair, 'hold', 'A', 'sweetener'), /확인 보류/);
});

test('v8 결정 — 후보 변경은 B, 유지·확인 보류는 A, 기본 이유는 80자 안에 값·결정이 들어간다', () => {
  const { pair } = pairFor('빠삐코');
  assert.equal(decisionTarget(pair, 'change', 'A', 'sugar').slug, '라라스윗-저당-멜론바');
  assert.equal(decisionTarget(pair, 'keep', 'A', 'sugar').slug, '빠삐코');
  assert.equal(decisionTarget(pair, 'hold', 'A', 'sugar').slug, '빠삐코');
  const change = defaultReason(pair, 'change', 'A', 'sugar');
  assert.match(change, /당류 4\.29g\(100ml\) 확인 · 후보 변경 → 라라스윗 저당 멜론바/);
  assert.ok(change.length <= 80);
  const keep = defaultReason(pair, 'keep', 'A', 'sugar');
  assert.match(keep, /당류 17\.69~20g\(100ml\) 확인 · 유지 → 빠삐코/);
  assert.ok(keep.length <= 80);
  for (const key of ['sugar', 'kcal', 'sweetener'] as const) {
    for (const c of ['change', 'keep', 'hold'] as const) {
      const r = defaultReason(pair, c, 'A', key);
      assert.ok(r.length > 0 && r.length <= 80, `${key}/${c} ${r.length}`);
      assert.doesNotMatch(r, /확인 필요 확인/);
    }
  }
});

test('v8 검색으로 고른 제품 — 불닭볶음면(농심 신라면 짝): AI 530kcal [AI 말함] vs 식약처 100g 379kcal, comparable=false 정직 표시', () => {
  const { pair } = pairFor('불닭볶음면');
  assert.equal(pair.b.slug, '농심-신라면');
  assert.equal(pair.questionSlug, 'instant-noodles-ready-meals-ko');
  assert.equal(pair.basis, '100g');
  assert.equal(pair.comparable, false); // 신라면은 contains(이름 포함 일치)라 정확 일치가 아니다
  const kcal = pair.cells.kcal;
  assert.equal(kcal.a.cell.state, 'ai-stated');
  assert.equal(kcal.a.aiValue, '530kcal');
  assert.equal(kcal.a.dbValue, '379kcal');
  assert.equal(kcal.b.dbValue, '417kcal');
  const sugar = pair.cells.sugar;
  assert.equal(sugar.a.dbValue, '5g');
  assert.equal(sugar.b.dbValue, '3.33g');
  // 같은 질문의 인용 — B(신라면)도 이 질문(food-frozen-best-general 아님)의 인용을 쓴다
  assert.equal(kcal.b.quote?.questionSlug, 'instant-noodles-ready-meals-ko');
  assert.doesNotMatch(comparableLine(pair), /정확 일치/);
});

test('v8 미매칭 제품 — 죠스바 제로(돼지바 저당 짝): 지어낸 수치 0, 공개 DB에도 없음 · 라벨 확인 안내', () => {
  const { pair } = pairFor('죠스바-제로');
  assert.equal(pair.b.slug, '돼지바-저당');
  assert.equal(pair.comparable, false);
  const sugar = pair.cells.sugar;
  assert.equal(sugar.a.dbValue, null);
  assert.equal(sugar.a.aiValue, null);
  assert.equal(sugar.a.cell.state, 'ai-omitted');
  assert.equal(sugar.a.cell.badge, 'AI 빠뜨림');
  assert.equal(sugar.b.dbValue, '2.43g');
  assert.match(openQuestion(pair, 'sugar'), /죠스바 제로는 공개 DB에 당류 수치가 없습니다/);
  // 감미료는 AI가 말한 말티톨이 있지만 라벨 대조가 필요하다
  assert.equal(pair.cells.sweetener.b.cell.state, 'ai-stated');
  assert.equal(pair.cells.sweetener.b.aiValue, '말티톨');
  assert.match(openQuestion(pair, 'sweetener'), /AI가 말한 감미료 이름\(돼지바 저당 말티톨\)/);
});

test('v8 예시 칩 4개 모두 같은 질문·같은 기준량·실측값으로 쌍이 만들어진다 (예외 0)', () => {
  for (const slug of ['빠삐코', '구구콘', '돼지바-저당', '라라스윗-저당-멜론바']) {
    const { pair } = pairFor(slug);
    assert.equal(pair.cells.sugar.a.side, 'A');
    assert.equal(pair.cells.sugar.b.side, 'B');
    assert.notEqual(pair.a.slug, pair.b.slug);
    for (const c of CRITERIA) {
      const cur = pair.cells[c.key];
      for (const side of [cur.a, cur.b]) {
        // 값은 셋 중 하나만: AI 값 / DB 값 / 직접 촬영 필요(라벨)
        assert.ok(side.aiValue !== null || side.dbValue !== null || side.cell.state === 'scan-needed' || side.cell.state === 'ai-omitted');
        if (side.quote) assert.equal(side.quote.questionSlug, pair.questionSlug);
      }
    }
    assert.ok(pair.cells.kcal.a.dbValue || pair.cells.kcal.a.aiValue);
    assert.ok(pair.cells.kcal.b.dbValue || pair.cells.kcal.b.aiValue);
  }
});

test('v8 한국어 조사 — 받침에 따라 은/는', () => {
  assert.equal(withNeun('빠삐코'), '빠삐코는');
  assert.equal(withNeun('죠스바 제로'), '죠스바 제로는');
  assert.equal(withNeun('빠삐코·라라스윗 저당 멜론바'), '빠삐코·라라스윗 저당 멜론바는');
  assert.equal(withNeun('불닭볶음면'), '불닭볶음면은');
});

test('v8 SSR 발견 데이터 — 스냅샷 질문 답변 6개에서 다시 센 값이 통계와 일치하고 근거 문장·엇갈린 원문이 바로 있다', () => {
  const q = snapshot.questions.find((x) => x.slug === 'food-frozen-best-general')!;
  const initial = buildDiscoveryInitial(q);
  assert.equal(initial.slug, q.slug);
  assert.equal(initial.week, '2026-12-20');
  assert.equal(initial.question, '아이들 간식으로 좋은 아이스크림 추천해 줘');
  assert.equal(initial.rows.length, 6);
  // 직렬화 가능한 순수 데이터(undefined·함수 없음)
  assert.deepEqual(JSON.parse(JSON.stringify(initial)), initial);
  const d = discoveryFromRows(initial.rows);
  for (const it of d.items) {
    const expected = {
      kcal: q.stats.kcalStated,
      sugar: q.stats.sugarStated,
      sodium: q.stats.sodiumStated,
      sweetener: q.stats.sweetenerSpecific,
      origin: q.stats.originStated,
    }[it.key];
    assert.equal(it.statedCount, expected, it.key);
    assert.equal(it.total, 6);
  }
  assert.equal(d.items.find((i) => i.key === 'kcal')?.statedCount, 0);
  assert.equal(d.items.find((i) => i.key === 'sweetener')?.statedCount, 1);
  // 원문 근거 문장 — 감미료 이름 1/6 은 Google AI Overviews 실제 문장
  const ev = evidenceLines(initial.rows, d);
  assert.equal(ev.length, 1);
  assert.equal(ev[0].key, 'sweetener');
  assert.equal(ev[0].count, 1);
  assert.equal(ev[0].total, 6);
  assert.match(ev[0].model, /Google/);
  assert.match(ev[0].text, /알룰로스|에리스리톨/);
  // 엇갈린 원문 — 말한 모델·빠뜨린 모델 모두 실제 발췌문
  const c = contrastQuotes(initial.rows, d.split);
  assert.ok(c.yes && c.no);
  assert.match(c.yes!.text, /알룰로스|에리스리톨/);
  assert.ok(c.no!.text.length > 10);
  // 57개 질문 전부 같은 방식으로 만들 수 있다
  for (const qq of snapshot.questions) {
    const init = buildDiscoveryInitial(qq);
    assert.equal(init.rows.length, qq.answers.length);
    const dd = discoveryFromRows(init.rows);
    assert.equal(dd.total, qq.stats.answers);
    assert.equal(dd.items.find((i) => i.key === 'sweetener')?.statedCount, qq.stats.sweetenerSpecific);
  }
  // snapshotRows 는 실시간 API 행과 같은 키(model·stated·excerpt·snippets)만 쓴다
  for (const row of snapshotRows(q)) {
    assert.deepEqual(Object.keys(row).sort(), ['excerpt', 'model', 'snippets', 'stated']);
  }
});

test('v8 quoteForQuestion — 같은 질문의 인용이 없으면 지어내지 않고 null', () => {
  const pap = by.get('빠삐코')!;
  assert.equal(quoteForQuestion(pap, 'food-frozen-best-general')?.questionSlug, 'food-frozen-best-general');
  assert.equal(quoteForQuestion(pap, 'not-a-question'), null);
  assert.equal(quoteForQuestion(pap, 'food-instant-best-spicy-ramen'), null);
});

test('v8 장바구니 저장 — 결정(후보 변경/유지/확인 보류)과 기준을 함께 읽고, 잘못된 값은 버린다', () => {
  const raw = JSON.stringify([
    { slug: '빠삐코', name: '빠삐코', addedAt: '2026-12-27T00:00:00.000Z', reason: '당류 4.29g(100ml) 확인 · 후보 변경 → 라라스윗 저당 멜론바', savedWeek: '2026-12-20', decision: 'change', criterion: 'sugar' },
    { slug: '불닭볶음면', name: '불닭볶음면', addedAt: '2026-12-27T00:00:00.000Z', decision: 'bogus', criterion: 'fat' },
  ]);
  const parsed = parseBasket(raw);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].decision, 'change');
  assert.equal(parsed[0].criterion, 'sugar');
  assert.equal(parsed[0].savedWeek, '2026-12-20');
  assert.equal(parsed[1].decision, undefined);
  assert.equal(parsed[1].criterion, undefined);
  assert.equal(parsed[1].name, '불닭볶음면');
});
