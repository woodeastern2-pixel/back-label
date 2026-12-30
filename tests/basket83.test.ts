import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDecisionPair, choiceReason, comparableLine, decisionTarget, lowerSide } from '../lib/decision';
import { productMap, questionMap, toShelfProduct } from '../lib/snapshot';
import {
  BASKET_KEY, parseBasket, readBasket, saveDecision, setBasketCheck, updateBasketDecision, type BasketItem,
} from '../lib/basket';

const question = questionMap.get('food-frozen-best-general')!;
const a = toShelfProduct(productMap.get('빠삐코')!);
const b = toShelfProduct(productMap.get('라라스윗-저당-멜론바')!);
const input = {
  a, b, questionSlug: question.slug, questionText: question.text, week: question.weekStart, genrankUrl: question.genrankUrl,
};
const pair = buildDecisionPair(input);
const item: BasketItem = {
  slug: b.slug, name: b.name, addedAt: '2026-12-30T11:00:00.000Z',
  questionSlug: question.slug, pairSlugs: [a.slug, b.slug],
  decision: 'change', criterion: 'sugar', reason: choiceReason(pair, 'change', 'A', 'sugar'),
  savedWeek: question.weekStart, baselineWeek: question.weekStart, dbSourceDate: pair.cells.sugar.b.dbSourceDate!,
};

test('v8.3 변경·유지 이유에는 내가 확인한 쪽의 DB 값과 기준량만 들어간다', () => {
  assert.equal(choiceReason(pair, 'change', 'A', 'sugar'), '당류 4.29g/100ml를 보고 라라스윗으로 바꿨어요');
  assert.equal(choiceReason(pair, 'keep', 'A', 'kcal'), '열량 123~125kcal/100ml를 보고 빠삐코를 유지했어요');
  assert.equal(choiceReason(pair, 'keep', 'B', 'sugar'), '당류 4.29g/100ml를 보고 라라스윗을 유지했어요');
  assert.equal(decisionTarget(pair, 'change', 'B', 'kcal').slug, a.slug);
});

test('v8.3 닫힌 칸·보류·감미료는 수치나 AI 인용을 이유로 미리 채우지 않는다', () => {
  for (const key of ['sugar', 'kcal', 'sweetener'] as const) {
    for (const choice of ['change', 'keep', 'hold'] as const) {
      const reason = choiceReason(pair, choice, 'A', key, false);
      assert.doesNotMatch(reason, /\d|추천|AI|낮은|유리한/);
      assert.match(reason, /포장/);
      assert.ok(reason.length <= 80);
    }
    assert.doesNotMatch(choiceReason(pair, 'hold', 'A', key), /빠삐코|라라스윗|\d|바꿨어요|유지했어요/);
  }
  assert.match(choiceReason(pair, 'hold', 'A', 'sweetener'), /포장 원재료명에서 감미료를 확인한 뒤 고를게요/);
});

test('v8.3 이름·기준량이 같아도 질문이 다른 공유 주소나 동일 제품이면 비교하지 않는다', () => {
  const other = buildDecisionPair({ ...input, b: { ...b, questions: [] } });
  assert.equal(other.sameQuestion, false);
  assert.equal(other.comparable, false);
  assert.equal(lowerSide(other, 'sugar'), null);
  assert.match(comparableLine(other), /같은 질문에서 두 제품을 확인할 수 없어/);
  assert.equal(buildDecisionPair({ ...input, b: a }).comparable, false);
  assert.equal(lowerSide({ ...pair, comparable: false }, 'sugar'), null);
});

test('v8.3 범위가 겹치거나 경계가 같으면 최솟값이 달라도 낮은 쪽을 표시하지 않는다', () => {
  for (const value of ['4.29~17.69g', '4.29~20g', '17.69g', '20g', '20~4.29g', '4.29kcal']) {
    const overlap = buildDecisionPair(input);
    overlap.cells.sugar.b.dbValue = value;
    assert.equal(lowerSide(overlap, 'sugar'), null, value);
  }
  assert.equal(lowerSide(pair, 'sugar')?.side, 'B');
  assert.equal(lowerSide(pair, 'kcal')?.side, 'A');
});

function withBasket(items: BasketItem[], run: () => void) {
  const g = globalThis as unknown as { window?: unknown };
  const original = g.window;
  const store = new Map([[BASKET_KEY, JSON.stringify(items)]]);
  g.window = {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
    },
    dispatchEvent: () => true,
  };
  try { run(); } finally { g.window = original; }
}

test('v8.3 보류 저장 후 새로고침·실패 재확인에도 사유와 원래 쌍을 유지한다', () => {
  withBasket([], () => {
    const held: BasketItem = {
      ...item, slug: a.slug, name: a.name, decision: 'hold', criterion: 'sweetener',
      reason: choiceReason(pair, 'hold', 'A', 'sweetener'),
    };
    saveDecision(held);
    assert.deepEqual(readBasket(), [held]);
    setBasketCheck(a.slug, { lastCheckOutcome: 'incomparable', lastCheckedWeek: null });
    assert.deepEqual(readBasket(), [{ ...held, lastCheckOutcome: 'incomparable' }]);
  });
});

test('v8.3 재확인만으로는 제품을 바꾸지 않으며 직접 변경하면 짝의 제품명과 slug도 함께 바뀐다', () => {
  withBasket([item], () => {
    setBasketCheck(b.slug, { lastCheckOutcome: 'changed' });
    assert.deepEqual(readBasket(), [{ ...item, lastCheckOutcome: 'changed' }]);
    const at = '2026-12-30T11:20:00.000Z';
    updateBasketDecision(b.slug, 'change', { target: a, at });
    assert.deepEqual(readBasket(), [{
      ...item, slug: a.slug, name: a.name, lastCheckOutcome: 'changed', decidedAgainAt: at,
    }]);
    updateBasketDecision(a.slug, 'keep', { at });
    assert.equal(readBasket()[0].slug, a.slug);
    assert.equal(readBasket()[0].reason, item.reason);
  });
});

test('v8.3 재확인에서 짝 밖의 대상이나 이미 있는 다른 제품의 기록을 덮어쓰지 않는다', () => {
  const legacy = { name: a.name, slug: a.slug, addedAt: item.addedAt, reason: '포장 확인' };
  withBasket([item, legacy], () => {
    assert.throws(() => updateBasketDecision(b.slug, 'change', { target: a }));
    assert.throws(() => updateBasketDecision(b.slug, 'change', { target: productMap.get('돼지바-저당')! }));
    assert.deepEqual(readBasket(), [item, legacy]);
  });
  for (const pairSlugs of [['', b.slug], [a.slug, a.slug], [a.slug, '돼지바-저당']]) {
    const [parsed] = parseBasket(JSON.stringify([{ ...item, pairSlugs }]));
    assert.equal(parsed.pairSlugs, undefined);
    assert.equal(parsed.reason, item.reason);
  }
});

test('v8.3 홈에서 같은 질문·짝·주·기준을 다시 결정하면 이전 선택만 대체한다', () => {
  const keep: BasketItem = {
    ...item, slug: a.slug, name: a.name, decision: 'keep', reason: choiceReason(pair, 'keep', 'A', 'sugar'),
  };
  const other = { slug: '구구콘', name: '구구콘', addedAt: item.addedAt };
  withBasket([other, item], () => {
    saveDecision(keep);
    assert.deepEqual(readBasket(), [other, keep]);
    saveDecision(item);
    assert.deepEqual(readBasket(), [other, item]);
  });
  for (const original of [
    { ...item, criterion: 'kcal' as const },
    { ...item, pairSlugs: [other.slug, b.slug] as [string, string] },
    { ...item, baselineWeek: undefined },
    { ...item, questionSlug: undefined },
    { ...item, decision: undefined },
  ]) {
    withBasket([original], () => {
      saveDecision(keep);
      assert.deepEqual(readBasket(), [parseBasket(JSON.stringify([original]))[0], keep]);
    });
  }
});
