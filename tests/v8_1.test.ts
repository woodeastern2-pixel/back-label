import test from 'node:test';
import assert from 'node:assert/strict';
import { snapshot, toShelfProduct } from '../lib/snapshot';
import {
  LOWER_DISCLAIMER,
  V81_COPY,
  buildDecisionPair,
  comparableLine,
  dbDateOf,
  lowerLine,
  lowerSide,
  nextWeekLine,
  numericMin,
  reversalText,
  type DecisionPair,
} from '../lib/decision';
import { pickPartner } from '../lib/safetyPin';
import {
  changeEvidence,
  discoveryFromRows,
  discoveryHeadline,
  honestCases,
  parseStatedNumbers,
  sourceLine,
  type LiveRowLike,
} from '../lib/liveDiscovery';

const shelf = snapshot.products.map(toShelfProduct);
const by = new Map(shelf.map((p) => [p.slug, p]));
const questionProducts: Record<string, string[]> = Object.fromEntries(snapshot.questions.map((q) => [q.slug, q.productSlugs]));
const questionText: Record<string, string> = Object.fromEntries(snapshot.questions.map((q) => [q.slug, q.text]));
const genrankUrl: Record<string, string> = Object.fromEntries(snapshot.questions.map((q) => [q.slug, q.genrankUrl]));

function pairFor(aSlug: string): DecisionPair {
  const a = by.get(aSlug);
  assert.ok(a, `${aSlug} not in snapshot`);
  const b = pickPartner(shelf, a!, questionProducts);
  assert.ok(b, `${aSlug} partner`);
  const q = a!.quote?.questionSlug ?? a!.questions[0];
  return buildDecisionPair({
    a: a!,
    b: b!,
    week: snapshot.meta.measuredWeek,
    questionSlug: q,
    questionText: questionText[q],
    genrankUrl: genrankUrl[q],
  });
}

/** 2026-12-27 실시간 응답 구조 그대로(2026-12-27 실측 live_api_2026-12-27.json 기준) */
const CLAUDE_SNIPPET =
  '당류를 낮추기 위해 저당통팥시럽과 알룰로오스를 활용했고, 1개(150mL)당 당류는 3g, 열량은 150kcal이며 식이섬유도 6g 들어 있습니다.';
const GPT_SNIPPET = '시판 제품 중엔 셀렉션 딸기맛 미니: 한 개가 50mL라 양이 작고, 표시된 영양정보 기준 당류 8g·77kcal예요.';
const LIVE_ROWS_1227: (LiveRowLike & { entityMeta?: Record<string, { name: string; db: boolean }>; quotes?: Record<string, string> })[] = [
  {
    model: 'Claude Haiku 5.5',
    stated: ['당류', '열량'],
    entities: ['빙그레-붕어싸만코-저당', '마이노멀-저당-아이스크림', '롯데-색고드름', '라라스윗-저당-멜론바'],
    snippets: { sugar: CLAUDE_SNIPPET, kcal: CLAUDE_SNIPPET },
    entityMeta: {
      '빙그레-붕어싸만코-저당': { name: '빙그레 붕어싸만코 저당', db: false },
      '마이노멀-저당-아이스크림': { name: '마이노멀 저당 아이스크림', db: false },
      '롯데-색고드름': { name: '롯데 색고드름', db: false },
      '라라스윗-저당-멜론바': { name: '라라스윗 저당 멜론바', db: true },
    },
    quotes: {
      '빙그레-붕어싸만코-저당':
        '빙그레 저당 붕어싸만코 — 당류를 낮추기 위해 저당통팥시럽과 알룰로오스를 활용했고, 1개(150mL)당 당류는 3g, 열량은 150kcal이며 식이섬유도 6g 들어 있습니다. 익숙한 맛이라 아이들이 거부감 없이 먹기 좋습니다.',
      '라라스윗-저당-멜론바': '저당 멜론바 (라라스윗) — 당알코올이 전혀 들어가지 않은 유일한 저당 아이스크림으로 확인됐습니다.',
    },
  },
  { model: 'Gemini 3.5 Flash-Lite', stated: [], entities: [], snippets: {}, entityMeta: {}, quotes: {} },
  {
    model: 'GPT-6 Luna',
    stated: ['당류', '열량'],
    entities: [],
    snippets: { sugar: GPT_SNIPPET, kcal: GPT_SNIPPET },
    entityMeta: {},
    quotes: {},
  },
  {
    model: 'Google AI Overviews',
    stated: ['감미료 이름'],
    entities: ['상하목장-얼려먹는-아이스크림-밀크-초코'],
    snippets: { sweetener: '저당 제품의 경우 설탕 대신 알룰로스나 에리스리톨 같은 대체감미료가 사용되므로…' },
    entityMeta: { '상하목장-얼려먹는-아이스크림-밀크-초코': { name: '상하목장 얼려먹는 아이스크림', db: false } },
    quotes: { '상하목장-얼려먹는-아이스크림-밀크-초코': '상하목장 얼려먹는 아이스크림 85ml 24개입' },
  },
  {
    model: 'Naver AI Tab',
    stated: [],
    entities: ['상하목장-얼려먹는-아이스크림-밀크-초코', '따옴바', '붕어싸만코', '구구콘', '요맘때-블루베리-요거트'],
    snippets: {},
    entityMeta: {},
    quotes: {},
  },
  { model: 'Naver AI Briefing', stated: [], entities: [], snippets: {}, entityMeta: {}, quotes: {} },
];
const BASELINE_1220 = { answers: 6, kcal: 0, sugar: 0, sodium: 0, sweetener: 1, origin: 0 };

test('v8.1 카피 — 기준을 바꾸면 유리한 후보가 바뀝니다 (AI 추천이 아니라 내 기준 값 비교)', () => {
  assert.equal(V81_COPY, '기준을 바꾸면 유리한 후보가 바뀝니다 — AI 추천이 아니라 내 기준 값 비교.');
  assert.match(LOWER_DISCLAIMER, /영양·품질 우열 판정이 아니라/);
});

test('v8.1 수치 비교 — 당류는 B(4.29g), 열량은 A(123~125kcal)가 낮고 기준을 바꾸면 역전된다', () => {
  const pair = pairFor('빠삐코');
  assert.equal(numericMin('17.69~20g'), 17.69);
  assert.equal(numericMin('123~125kcal'), 123);
  assert.equal(numericMin('4.29g'), 4.29);
  assert.equal(numericMin('없음'), null);

  const sugar = lowerSide(pair, 'sugar');
  assert.ok(sugar);
  assert.equal(sugar!.side, 'B');
  assert.equal(sugar!.name, '라라스윗 저당 멜론바');
  assert.equal(sugar!.value, '4.29g');
  assert.equal(sugar!.otherValue, '17.69~20g');
  const kcal = lowerSide(pair, 'kcal');
  assert.ok(kcal);
  assert.equal(kcal!.side, 'A');
  assert.equal(kcal!.name, '빠삐코');
  assert.equal(kcal!.value, '123~125kcal');
  assert.equal(kcal!.otherValue, '143kcal');
  // 감미료는 공개 DB 수치가 없어 어느 쪽도 '낮다'고 하지 않는다
  assert.equal(lowerSide(pair, 'sweetener'), null);

  // 기준을 바꿀 때 역전 문장 — 값과 낮은 쪽을 그대로 적는다
  const rev = reversalText(pair, 'sugar', 'kcal');
  assert.ok(rev);
  assert.match(rev!, /기준을 바꾸면 유리한 후보가 바뀝니다/);
  assert.match(rev!, /당류: B 라라스윗 저당 멜론바 4\.29g\(낮음\) → 열량: A 빠삐코 123~125kcal\(낮음\)/);
  assert.equal(reversalText(pair, 'sugar', 'sugar'), null);
  // 되돌려도 역전 문장이 다시 나온다
  assert.match(reversalText(pair, 'kcal', 'sugar')!, /열량: A 빠삐코 123~125kcal\(낮음\) → 당류: B 라라스윗 저당 멜론바 4\.29g\(낮음\)/);
  // 감미료로 바꾸면 비교 불가 — 역전 문장 없음, 한 줄도 '표시하지 않습니다'
  assert.equal(reversalText(pair, 'sugar', 'sweetener'), null);
  assert.match(lowerLine(pair, 'sweetener'), /표시하지 않습니다/);
  assert.match(lowerLine(pair, 'sugar'), /당류 기준 수치가 낮은 쪽 → B · 라라스윗 저당 멜론바 \(4\.29g vs 17\.69~20g · 100ml\)/);
});

test('v8.1 비교 불가 쌍(불닭볶음면↔농심 신라면, contains)은 수치가 낮은 쪽을 표시하지 않는다', () => {
  const pair = pairFor('불닭볶음면');
  assert.equal(pair.comparable, false);
  assert.equal(lowerSide(pair, 'kcal'), null);
  assert.equal(reversalText(pair, 'sugar', 'kcal'), null);
  assert.doesNotMatch(lowerLine(pair, 'kcal'), /낮은 쪽 → [AB]/);
});

test('v8.1 날짜 3분리 — 식약처 DB 기준일 2026-12-23 라벨과 이번 주 실시간 언급 횟수', () => {
  const pair = pairFor('빠삐코');
  assert.equal(dbDateOf(pair), '2026-12-23');
  assert.match(comparableLine(pair), /식약처 DB 기준일 2026-12-23/);

  // 첫 HTML(조회 전) — 기준 주 비교 유지 + 이번 주는 실시간 조회로 확인
  const pending = nextWeekLine(pair, null, false);
  assert.equal(pending.state, 'pending');
  assert.match(pending.text, /비교 기준 주 2026-12-20 · 이번 주 응답 언급은 실시간 조회로 확인 → 기준 주 비교 유지/);
  const failed = nextWeekLine(pair, null, true);
  assert.equal(failed.state, 'failed');
  assert.match(failed.text, /이번 주 응답을 불러오지 못해 기준 주 비교 유지/);

  // 2026-12-27 실시간 응답 — 빠삐코 0/6 · 라라스윗 1/6, 함께 언급 0 → 기준 주 비교 유지
  const liveNote = nextWeekLine(pair, { week: '2026-12-27', rows: LIVE_ROWS_1227 }, false);
  assert.equal(liveNote.state, 'no-together');
  assert.equal(
    liveNote.text,
    '비교 기준 주 2026-12-20 · 이번 주(12-27)엔 두 제품 함께 언급 없음(빠삐코 0/6 · 라라스윗 1/6) → 기준 주 비교 유지',
  );

  // 같은 주 응답이면 같은 주 언급 횟수만 적는다 (기준 주 비교 유지 문구 없음)
  const same = nextWeekLine(pair, { week: '2026-12-20', rows: LIVE_ROWS_1227 }, false);
  assert.equal(same.state, 'same');
  assert.doesNotMatch(same.text, /기준 주 비교 유지/);
});

test('v8.1 발견 변화 — 지난 주 0/6 → 이번 주 2/6 (당류·열량), 모델·원문 근거가 모두 있을 때만', () => {
  const rows = LIVE_ROWS_1227;
  const changes = changeEvidence(rows, BASELINE_1220);
  assert.deepEqual(changes.map((c) => c.key), ['kcal', 'sugar']);
  for (const c of changes) {
    assert.equal(c.before, 0);
    assert.equal(c.after, 2);
    assert.equal(c.total, 6);
    assert.deepEqual(c.models, ['Claude Haiku 5.5', 'GPT-6 Luna']);
    assert.equal(c.quotes.length, 2);
    assert.match(c.quotes[0].text, /당류는 3g, 열량은 150kcal/);
    assert.match(c.quotes[1].text, /당류 8g·77kcal/);
  }
  // 원문 근거(snippet)가 빠진 모델이 있으면 그 변화는 표시하지 않는다
  const missingEvidence = rows.map((r) => (r.model === 'GPT-6 Luna' ? { ...r, snippets: {} } : r));
  assert.deepEqual(changeEvidence(missingEvidence, BASELINE_1220), []);
  // 기준 주와 같은 값이면 변화 없음
  assert.deepEqual(changeEvidence(rows, { answers: 6, kcal: 2, sugar: 2, sodium: 0, sweetener: 1, origin: 0 }), []);

  // 한 줄 발견 문장 — 말한 항목을 빠짐없이 묶어 적는다
  const d = discoveryFromRows(rows);
  assert.equal(d.total, 6);
  assert.equal(discoveryHeadline(d), 'AI 6곳 중 — 나트륨·원산지 말한 답변 0/6 · 열량·당류 2/6 · 감미료 이름 1/6');
});

test('v8.1 정직 사례 — 빙그레 붕어싸만코 저당: AI 말함(1개 150mL · 당류 3g · 열량 150kcal) · 식약처 DB 미수록 · 직접 촬영 필요', () => {
  const parsed = parseStatedNumbers(
    '빙그레 저당 붕어싸만코 — 1개(150mL)당 당류는 3g, 열량은 150kcal이며 식이섬유도 6g 들어 있습니다.',
  );
  assert.equal(parsed.serving, '1개(150mL)');
  assert.equal(parsed.sugar, '3g');
  assert.equal(parsed.kcal, '150kcal');
  const parsed2 = parseStatedNumbers(GPT_SNIPPET);
  assert.equal(parsed2.sugar, '8g');
  assert.equal(parsed2.kcal, '77kcal');
  assert.equal(parsed2.serving, null);

  const cases = honestCases(LIVE_ROWS_1227);
  assert.equal(cases.length, 1);
  const h = cases[0];
  assert.equal(h.slug, '빙그레-붕어싸만코-저당');
  assert.equal(h.name, '빙그레 붕어싸만코 저당');
  assert.equal(h.model, 'Claude Haiku 5.5');
  assert.equal(h.serving, '1개(150mL)');
  assert.equal(h.sugar, '3g');
  assert.equal(h.kcal, '150kcal');
  assert.match(h.quote, /빙그레 저당 붕어싸만코/);
  // 이 제품은 snapshot 에서 식약처 영양성분이 비어 있다(공개 DB 미수록)
  assert.equal(by.get('빙그레-붕어싸만코-저당')?.mfds.nutrition, null);
  // db:true 인 라라스윗은 정직 사례로 나오지 않는다
  assert.ok(!cases.some((c) => c.slug === '라라스윗-저당-멜론바'));
  // 엔티티 정보가 없으면(스냅샷 SSR) 아무것도 지어내지 않는다
  assert.deepEqual(honestCases(LIVE_ROWS_1227.map((r) => ({ ...r, entityMeta: undefined }))), []);
});

test('v8.1 출처 라인 — 이번 주 실시간 조회 · GenRank.com API / 기준 주 스냅샷 분리', () => {
  assert.equal(sourceLine('live', '2026-12-27'), '이번 주 2026-12-27 실시간 조회 · GenRank.com API');
  assert.equal(sourceLine('cache', '2026-12-27'), '이번 주 2026-12-27 최근 정상 조회 · GenRank.com API');
  assert.equal(sourceLine('snapshot', '2026-12-20'), '기준 주 2026-12-20 스냅샷 · GenRank.com API');
});
