import assert from 'node:assert/strict';
import test from 'node:test';
import { snapshot } from '../lib/snapshot';
import type { ApiRow, WeeklyApiResult } from '../lib/genrankApi';
import { pairAction, validApiRows, withVerifiedMissing, type PairActionInput } from '../lib/pairAction';
import { recheckDecision } from '../lib/recheck';
import { findMentionQuote } from '../lib/liveQuote';

const q = snapshot.questions.find(x => x.slug === 'food-frozen-best-general')!;
const a = '빠삐코', b = '라라스윗-저당-멜론바';
const nameB = snapshot.products.find(p => p.slug === b)!.name;
const meta = { [a]: { name: a, db: true }, [b]: { name: nameB, db: true } };
const baseline = { week: q.weekStart, answers: q.stats.answers, sugar: q.stats.sugarStated, kcal: q.stats.kcalStated,
  sodium: q.stats.sodiumStated, origin: q.stats.originStated, sweetener: q.stats.sweetenerSpecific };
const options = { questionSlug: q.slug, baselineWeek: q.weekStart, pairSlugs: [a,b], criterion: 'sugar',
  comparable: true, expectedAnswers: q.stats.answers } as const;
// 분기 검증용 합성 응답. 실제 모델 인용으로 외부에 표시하지 않는다.
function fixture(first: Partial<ApiRow> = {}): WeeklyApiResult {
  const rows: ApiRow[] = q.answers.map(answer => ({
    model: answer.modelName, stated: [], entities: [], quotes: {}, snippets: {}, excerpt: '',
  }));
  rows[0] = { ...rows[0], entities: [a, b], entityMeta: meta, ...first };
  return { slug: q.slug, question: q.text, week: snapshot.meta.nextExpectedWeek, baseline, source: 'live', omitted: 0, rows };
}
const evaluate = (live: WeeklyApiResult | null, optionsOverride: Partial<PairActionInput> = {}) =>
  pairAction({ ...options, live, ...optionsOverride });

test('v8.3 같은 질문·쌍·기준에서 응답만 바꾸면 근거, 미기재, 기준 주로 갈린다', () => {
  const quotes = { [a]: '빠삐코 당류 17.69g', [b]: nameB + ' 당류 4.29g' };
  const yes = fixture({ stated: ['당류'], quotes });
  const copy = structuredClone(yes);
  const evidence = evaluate(yes);
  assert.equal(evidence.label, '답변 근거 보기');
  assert.deepEqual(evidence.evidence.map(e => e.text), Object.values(quotes));
  assert.ok(evidence.evidence.every(e => e.model === yes.rows[0].model));
  assert.deepEqual(yes, copy);
  const flip = evaluate(fixture());
  assert.equal(flip.label, '해당 빈칸 뒤집기');
  assert.deepEqual(flip.missing, ['A', 'B']);
  const separate = fixture({ entities: [b], stated: ['당류'] });
  const before = evaluate(separate);
  assert.equal(before.kind, 'baseline');
  assert.equal(before.label, '기준 주 비교 보기');
  assert.equal(before.message, '이번 주엔 두 제품이 함께 나오지 않아 12/20 기준으로 비교해요.');
  assert.deepEqual(before.mentions, { a: 0, b: 1, together: 0, total: 6 });
  separate.rows[1].entities = [a];
  assert.equal(evaluate(separate).kind, 'baseline');
});

test('v8.3 기준을 바꿀 때 당류와 열량은 제품별로 독립 검증한다', () => {
  const quotes = { [a]: '빠삐코 100ml당 당류 17.69g, 열량 123kcal', [b]: nameB + ' 당류 4.29g · 143kcal' };
  const live = fixture({ quotes, stated: ['당류', '열량'] });
  assert.equal(evaluate(live).kind, 'evidence');
  assert.equal(evaluate(live, { criterion: 'kcal' }).kind, 'evidence');
  const onlyKcal = fixture({ quotes: { [a]: a + ' 123kcal', [b]: nameB + ' 143kcal' }, stated: ['열량'] });
  assert.equal(evaluate(onlyKcal).kind, 'flip');
  assert.equal(evaluate(onlyKcal, { criterion: 'kcal' }).kind, 'evidence');
  assert.equal(evaluate(live, { criterion: 'sweetener' }).kind, 'unavailable');
  assert.equal(evaluate(live, { comparable: false }).kind, 'unavailable');
});

test('v8.3 같은 행의 다른 제품 수치·질문 snippets·잘린 인용으로 빈칸을 임의로 채우지 않는다', () => {
  const other = '구구콘 당류 17.69g';
  const wrong = fixture({ stated: ['당류'], snippets: { sugar: other },
    quotes: { [a]: a + ' — ' + other, [b]: nameB + '…' } });
  assert.equal(evaluate(wrong).kind, 'unavailable');
  assert.equal(evaluate(fixture({ stated: ['당류'] })).kind, 'unavailable');
  const mixed = fixture({ stated: ['당류'], quotes: { [a]: a + ' 당류 17.69g' } });
  mixed.rows[1] = { ...mixed.rows[1], entities: [a, b], stated: ['당류'], quotes: { [b]: nameB + ' 당류 4.29g' } };
  assert.equal(evaluate(mixed).kind, 'unavailable');
  const contradiction = fixture({ stated: [], quotes: { [a]: a + ' 당류 17.69g' } });
  assert.equal(evaluate(contradiction).kind, 'unavailable');
});

test('v8.3 전체 답변에서 한 제품에만 수치가 귀속되어야 반대편 빈칸을 지목한다', () => {
  const text = a + ' 당류 17.69g\n' + nameB;
  const quotes = { [a]: findMentionQuote(text, a)!, [b]: findMentionQuote(text, nameB)! };
  const entityMeta = withVerifiedMissing(text, meta, quotes);
  const single = fixture({ stated: ['당류'], quotes, entityMeta });
  assert.deepEqual(evaluate(single).missing, ['B']);
  assert.deepEqual(evaluate(single, { pairSlugs: [b, a] }).missing, ['A']);
  assert.deepEqual(withVerifiedMissing(text + ' 당류 4.29g', meta, quotes), meta);
  assert.deepEqual(withVerifiedMissing('당류 4.29g', meta, quotes), meta);
  assert.ok(!JSON.stringify(entityMeta).includes('17.69'));
});

test('v8.3 비교 불가 경계 — 부분·빈·중복·다른 질문·누락·지연·실패·손상·표본 바꿔치기', () => {
  const ok = fixture();
  assert.equal(evaluate({ ...ok, source: 'cache' }).kind, 'flip');
  assert.equal(evaluate(null).kind, 'unavailable');
  assert.equal(evaluate(ok, { pairSlugs: [a, a] }).kind, 'unavailable');
  assert.equal(evaluate(ok, { pairSlugs: undefined }).kind, 'unavailable');
  const short = ok.rows.slice(1);
  for (const data of [
    { rows: [] }, { rows: short }, { omitted: 1 }, { slug: '다른-질문' },
    { rows: [...short, short[0]] }, { rows: [null, ...short] }, { rows: {} },
    { week: '2026-12-23' }, { week: '2026-12-13' }, { source: 'snapshot' },
    { baseline: { ...baseline, answers: short.length }, rows: short },
    { source: 'cache', reason: 'timeout' }, { reason: 'limited' }, { reason: 'previous' },
  ]) {
    const result = evaluate({ ...ok, ...data } as WeeklyApiResult);
    assert.equal(result.label, '비교 불가·포장 확인');
    assert.deepEqual(result.evidence, []);
    assert.deepEqual(result.missing, []);
    assert.equal(result.mentions, null);
  }
  for (const bad of [{ stated: null }, { entities: '' }, { snippets: { sugar: true } }, { model: '  ' },
    { entityMeta: { [b]: null } }, { quotes: { [a]: {} } }]) {
    assert.equal(validApiRows([{ ...ok.rows[0], ...bad }]), false);
  }
});

test('v8.3 장바구니에서도 누락·잘못된 질문과 손상된 행은 비교 불가다', () => {
  const ok = fixture();
  for (const bad of [{ omitted: 1 }, { slug: '다른-질문' }, { rows: [null, ...ok.rows.slice(1)] }]) {
    const result = recheckDecision({
      item: { slug: a, criterion: 'sugar', questionSlug: q.slug, pairSlugs: [a,b] }, pair: { comparable: true },
      live: { ...ok, ...bad } as WeeklyApiResult, baseline, checkedAt: '2026-12-30T12:15:00Z',
    });
    assert.equal(result.outcome, 'incomparable');
  }
});

test('v8.3 개별 언급 횟수가 같아도 함께 나온 답변이 달라지면 재확인한다', () => {
  const live = fixture();
  const result = recheckDecision({
    item: { slug: a, criterion: 'sugar', questionSlug: q.slug, pairSlugs: [a,b] },
    pair: { comparable: true, baselineMentions: { a: 1, b: 1, together: 0 } },
    live, baseline, checkedAt: '2026-12-30T12:15:00Z',
  });
  assert.equal(result.outcome, 'changed');
  assert.equal(result.headline, '재확인 필요 · 두 제품의 동시 언급 변화');
  assert.match(result.fingerprint, /\|ab0>1$/);
});
