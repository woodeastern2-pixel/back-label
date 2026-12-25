import { normalizeLabelPixels } from '../lib/labelContrast';
import test from 'node:test';
import assert from 'node:assert/strict';
import { snapshot, questionMap } from '../lib/snapshot';
import { genrankQuestionUrl, scanPath } from '../lib/slug';
import { nextReminderDay } from '../lib/ics';
import index from '../public/scan-index.json';

test('모든 제품의 촬영 주소·선택 제품과 인용 질문이 실측 자료에 연결된다', () => {
  const names = new Map(index.products.map((p) => [p.slug, p.name]));
  for (const p of snapshot.products) {
    const url = new URL(scanPath(p.slug), 'https://back-label.amplify.app');
    const slug = url.searchParams.get('product');
    assert.equal(slug, p.slug);
    assert.equal(names.get(p.slug), p.name);
    const question = p.quote?.questionSlug ?? p.questions[0];
    assert.ok(p.questions.includes(question));
    assert.equal(questionMap.get(question)?.genrankUrl, genrankQuestionUrl(question));
    for (const m of p.mentions) {
      assert.equal(questionMap.get(m.questionSlug)?.genrankUrl, genrankQuestionUrl(m.questionSlug));
    }
  }
});

test('장바구니 알림은 측정 스냅샷이 오래되어도 다음 일요일 09시(한국 시간)에 시작한다', () => {
  assert.equal(nextReminderDay(new Date('2026-12-25T18:05:00+09:00')), '2026-12-27');
  assert.equal(nextReminderDay(new Date('2027-01-03T08:59:59+09:00')), '2027-01-03');
  assert.equal(nextReminderDay(new Date('2027-01-03T09:00:00+09:00')), '2027-01-10');
  assert.equal(nextReminderDay(new Date('2027-01-04T00:00:00+09:00')), '2027-01-10');
});

test('그림자 보정은 바탕을 밝히고 어두운 글자와 투명도를 유지한다', () => {
  const rgba = new Uint8ClampedArray([80,80,80,255, 0,0,0,255, 120,120,120,100]);
  normalizeLabelPixels(rgba, 3, 1);
  assert.deepEqual([...rgba], [255,255,255,255, 0,0,0,255, 255,255,255,100]);
});
