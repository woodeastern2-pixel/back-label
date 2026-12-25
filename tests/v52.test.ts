import test from 'node:test';
import assert from 'node:assert/strict';
import { snapshot, toShelfProduct } from '../lib/snapshot';
import { dbSafetyLine, evidenceTags, heroView } from '../lib/parentCheck';

const shelfOf = (slug: string) => {
  const p = snapshot.products.find((x) => x.slug === slug);
  assert.ok(p, `${slug} not in snapshot`);
  return toShelfProduct(p!);
};
const productOf = (slug: string) => snapshot.products.find((x) => x.slug === slug)!;
const totals = { recall: 398, cert: 540, blocked: 5479 };
const urlOf = (slug: string) => {
  const p = productOf(slug);
  const q = snapshot.questions.find((x) => x.slug === (p.quote?.questionSlug ?? p.questions[0]));
  return q?.genrankUrl ?? null;
};
const rose = (slug: string) =>
  evidenceTags(shelfOf(slug))
    .filter((t) => t.tone === 'rose')
    .map((t) => t.text);
const emerald = (slug: string) =>
  evidenceTags(shelfOf(slug))
    .filter((t) => t.tone === 'emerald')
    .map((t) => t.text);

test('v5.2 반반 대비 카드 — 빠삐코·구구콘: AI 답변에 빠진 5개 항목이 모두 로즈 태그', () => {
  for (const slug of ['빠삐코', '구구콘']) {
    assert.deepEqual(rose(slug), ['열량 없음', '당류 없음', '나트륨 없음', '감미료 없음', '원산지 없음'], slug);
    assert.deepEqual(emerald(slug), [], slug);
  }
});

test('v5.2 돼지바 저당 — 감미료 말티톨만 에메랄드 태그, 나머지 4개는 로즈 "없음"', () => {
  assert.deepEqual(emerald('돼지바-저당'), ['감미료 말티톨']);
  assert.deepEqual(rose('돼지바-저당'), ['열량 없음', '당류 없음', '나트륨 없음', '원산지 없음']);
  assert.equal(evidenceTags(shelfOf('돼지바-저당')).some((t) => t.text === '감미료 없음'), false);
});

test('v5.2 라라스윗 멜론바 — 감미료를 ‘당알코올’로만 언급(에메랄드) · "감미료 없음" 아님', () => {
  // 인용문: “... 당알코올이 전혀 들어가지 않은 유일한 저당 아이스크림 ...”
  assert.ok(productOf('라라스윗-저당-멜론바').quote?.text.includes('당알코올'));
  assert.deepEqual(emerald('라라스윗-저당-멜론바'), ['감미료 ‘당알코올’로만 언급']);
  assert.deepEqual(rose('라라스윗-저당-멜론바'), ['열량 없음', '당류 없음', '나트륨 없음', '원산지 없음']);
  assert.equal(evidenceTags(shelfOf('라라스윗-저당-멜론바')).some((t) => t.text === '감미료 없음'), false);
});

test('v5.2 불닭볶음면 — AI가 말한 열량 530kcal만 에메랄드, 당류·나트륨·감미료·원산지는 로즈', () => {
  assert.deepEqual(emerald('불닭볶음면'), ['열량 530kcal']);
  assert.deepEqual(rose('불닭볶음면'), ['당류 없음', '나트륨 없음', '감미료 없음', '원산지 없음']);
});

test('v5.2 실제 뒷면(식약처) 하단 한 줄 — 수입 아님(국내 제조) · 회수 0건 (DB 값 동적)', () => {
  for (const slug of ['빠삐코', '구구콘', '돼지바-저당', '라라스윗-저당-멜론바']) {
    assert.equal(dbSafetyLine(shelfOf(slug)), '수입 아님(국내 제조) · 회수 0건', slug);
  }
  // 수입 제품 — 원산지국명이 그대로 나온다
  const haribo = shelfOf('하리보-골드베렌');
  assert.equal(haribo.mfds.nutrition?.imported, true);
  assert.equal(dbSafetyLine(haribo), '튀르키예·독일 (수입) · 회수 0건');
  // 공개 DB 이름 일치가 없는 제품 — 지어내지 않고 그대로 안내
  assert.equal(dbSafetyLine(shelfOf('거버-주스')), '공개 DB 이름 일치 없음 · 회수 0건');
});

test('v5.2 heroView에 반반 대비 카드 데이터(tags · dbSafety)가 실린다', () => {
  const h = heroView(shelfOf('돼지바-저당'), '돼지바 저당', totals, urlOf('돼지바-저당'));
  assert.equal(h.tags.length, 5);
  assert.equal(h.tags.filter((t) => t.tone === 'emerald').length, 1);
  assert.equal(h.dbSafety, '수입 아님(국내 제조) · 회수 0건');
  assert.equal(h.db.sugar, '2.43');
  assert.equal(h.basis, '100ml');
  assert.equal(h.quoteModel, 'Google AI Overviews');
});
