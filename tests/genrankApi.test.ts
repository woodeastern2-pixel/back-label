import test from 'node:test';
import assert from 'node:assert/strict';
import { createGenRankClient } from '../lib/genrankApi';
import { questionMap, snapshot } from '../lib/snapshot';

const q = questionMap.get('food-frozen-best-general')!;
const sample = (week = q.weekStart) => ({
  question: { slug: q.slug, text: q.text }, week_start: week,
  models: [{ model_id: 'fixture', name: '테스트 모델' }],
  responses: [{ model_id: 'fixture', status: 'ok', week_start: week,
    response_text: '빠삐코. 당류 5g, 나트륨 50mg.', entities: [{ slug: '빠삐코', role: 'answer' }] }],
});
const initial = Date.parse('2026-12-26T23:59:59+09:00');
const now = () => initial;

test('환경변수가 없으면 네트워크 요청 없이 57개 질문의 기존 측정값을 제공한다', async () => {
  let calls = 0;
  const read = createGenRankClient(undefined, async () => { ++calls; throw Error(); });
  for (const question of snapshot.questions) {
    const r = await read(question);
    assert.equal(r.source, 'snapshot');
    assert.equal(r.reason, 'unconfigured');
    assert.equal(r.week, question.weekStart);
    assert.equal(r.rows.length, question.stats.answers);
    assert.equal(r.rows.filter(row => row.stated.includes('당류')).length, question.stats.sugarStated);
  }
  assert.equal(calls, 0);
});

test('동시 조회는 1회만 요청하고 일요일 한국 자정에 최신 완료 주를 다시 요청한다', async () => {
  let time = initial;
  const urls: string[] = [];
  const read = createGenRankClient('server-fixture', async (url, init) => {
    urls.push(String(url));
    assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer server-fixture');
    assert.equal(init?.redirect, 'error');
    assert.ok(init?.signal);
    return Response.json(sample(time === initial ? q.weekStart : '2026-12-27'));
  }, () => time);
  const [a,b] = await Promise.all([read(q),read(q)]);
  assert.deepEqual(a,b);
  assert.equal(a.source, 'live');
  assert.equal(urls[0], 'https://www.genrank.com/api/v2/questions/food-frozen-best-general/results?language=ko');
  assert.deepEqual(a.rows[0].stated, ['당류','나트륨']);
  assert.deepEqual(a.rows[0].entities, ['빠삐코']);
  assert.equal(a.rows[0].model, '테스트 모델');
  assert.equal((await read(q)).source, 'cache');
  assert.equal(urls.length, 1);
  time += 1000;
  const next = await read(q);
  assert.equal(next.week, '2026-12-27');
  assert.equal(next.baseline.week, '2026-12-20');
  assert.equal(urls.length, 2);
  assert.doesNotMatch(JSON.stringify(next), /server-fixture/);
});

test('빈 모델, 중복 모델과 다른 주의 응답을 섞어 세지 않는다', async () => {
  const s = sample();
  const one = s.responses[0];
  const read = createGenRankClient('fixture', async () => Response.json({
    ...s, responses: [one, one, { ...one, model_id: 'b', status: 'empty' },
      { ...one, model_id: 'c', week_start: '2026-12-13' }, { ...one, model_id: 'd', response_text: ' ' }],
  }), now);
  const r = await read(q);
  assert.equal(r.rows.length, 1);
  assert.equal(r.omitted, 4);
});

test('429 Retry-After 동안 다른 질문도 호출하지 않고 만료 후 복구한다', async () => {
  let calls = 0, time = initial;
  const read = createGenRankClient('fixture', async () => {
    if (++calls === 1) return new Response(null, { status: 429, headers: { 'Retry-After': '120' } });
    return Response.json(sample());
  }, () => time);
  assert.equal((await read(q)).reason, 'limited');
  time += 100_000;
  assert.equal((await read(snapshot.questions[0])).reason, 'limited');
  assert.equal(calls, 1);
  time += 20_000;
  assert.equal((await read(q)).source, 'live');
  assert.equal(calls, 2);
});

test('응답이 지연되면 실제로 취소하고 날짜를 표시할 수 있는 스냅샷을 돌려준다', async () => {
  let aborted = false;
  const read = createGenRankClient('fixture', async (_, init) => new Promise((_, reject) => {
    init?.signal?.addEventListener('abort', () => { aborted = true; reject(Error()); });
  }), now, 10);
  const r = await read(q);
  assert.ok(aborted);
  assert.equal(r.reason, 'timeout');
  assert.equal(r.source, 'snapshot');
});

for (const [name, response, reason] of [
  ['빈 본문', () => new Response(' '), 'empty'],
  ['빈 답변', () => Response.json({ ...sample(), responses: [] }), 'empty'],
  ['비정상 JSON', () => new Response('<html>'), 'invalid'],
  ['다른 질문', () => Response.json({ ...sample(), question: {slug:'wrong'} }), 'invalid'],
  ['주 경계가 아닌 날짜', () => Response.json(sample('2026-12-23')), 'invalid'],
  ['미래 주', () => Response.json(sample('2027-01-03')), 'invalid'],
  ['이전 측정으로 회귀', () => Response.json(sample('2026-12-13')), 'previous'],
  ['지연된 원본', () => Response.json(sample(), {headers:{'X-GenRank-Stale':'1'}}), 'previous'],
  ['503', () => new Response('private-fixture', {status:503}), 'unavailable'],
  ['인증 실패', () => new Response('private-fixture', {status:401}), 'unavailable'],
  ['연결 실패', () => { throw Error('private-fixture'); }, 'unavailable'],
] as const) {
  test(name + ' 시 마지막 정상 캐시 유지 · 원본 오류와 키 미노출', async () => {
    let time = initial;
    const read = createGenRankClient('private-fixture', async () =>
      time === initial ? Response.json(sample()) : response(), () => time);
    const good = await read(q);
    time += 1000;
    const r = await read(q);
    assert.equal(r.source, 'cache');
    assert.equal(r.reason, reason);
    assert.deepEqual(r.rows, good.rows);
    assert.doesNotMatch(JSON.stringify(r), /private-fixture/);
  });
}
