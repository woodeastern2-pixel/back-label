import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { snapshot } from '../lib/snapshot';
import { genrankQuestionUrl } from '../lib/slug';
import {
  RECHECK_INCOMPARABLE_HEADLINE,
  detailLines,
  detailText,
  kstStamp,
  recheckDecision,
  type RecheckBaseline,
  type RecheckInput,
  type RecheckRow,
} from '../lib/recheck';
import {
  parseBasket,
  saveDecision,
  setBasketCheck,
  setBasketReason,
  updateBasketDecision,
  type BasketItem,
} from '../lib/basket';
import { STATES, STATE_NOTE } from '../lib/states';
import { EVIDENCE, RUN_COMMANDS, shortSha } from '../lib/evidence';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DEFAULT_Q = 'food-frozen-best-general';
const DEFAULT_URL = 'https://www.genrank.com/ko-kr/q/food-frozen-best-general';

/* ---------- 2026-12-27 실시간 응답 구조 그대로(v8.1 실측 fixture와 동일) ---------- */
const CLAUDE_SNIPPET =
  '당류를 낮추기 위해 저당통팥시럽과 알룰로오스를 활용했고, 1개(150mL)당 당류는 3g, 열량은 150kcal이며 식이섬유도 6g 들어 있습니다.';
const GPT_SNIPPET = '시판 제품 중엔 셀렉션 딸기맛 미니: 한 개가 50mL라 양이 작고, 표시된 영양정보 기준 당류 8g·77kcal예요.';
const LIVE_ROWS_1227: RecheckRow[] = [
  {
    model: 'Claude Haiku 5.5',
    stated: ['당류', '열량'],
    entities: ['빙그레-붕어싸만코-저당', '마이노멀-저당-아이스크림', '롯데-색고드름', '라라스윗-저당-멜론바'],
    snippets: { sugar: CLAUDE_SNIPPET, kcal: CLAUDE_SNIPPET },
  },
  { model: 'Gemini 3.5 Flash-Lite', stated: [], entities: [], snippets: {} },
  { model: 'GPT-6 Luna', stated: ['당류', '열량'], entities: [], snippets: { sugar: GPT_SNIPPET, kcal: GPT_SNIPPET } },
  {
    model: 'Google AI Overviews',
    stated: ['감미료 이름'],
    entities: ['상하목장-얼려먹는-아이스크림-밀크-초코'],
    snippets: { sweetener: '저당 제품의 경우 설탕 대신 알룰로스나 에리스리톨 같은 대체감미료가 사용되므로…' },
  },
  {
    model: 'Naver AI Tab',
    stated: [],
    entities: ['상하목장-얼려먹는-아이스크림-밀크-초코', '따옴바', '붕어싸만코', '구구콘', '요맘때-블루베리-요거트'],
    snippets: {},
  },
  { model: 'Naver AI Briefing', stated: [], entities: [], snippets: {} },
];

/** 기준 주(2026-12-20) 스냅샷 응답 그대로의 행 — 당류·열량 0/6, 빠삐코 1/6, 라라스윗 저당 멜론바 1/6 */
function baselineRows(week = '2026-12-20'): RecheckRow[] {
  const q = snapshot.questions.find((x) => x.slug === DEFAULT_Q)!;
  return q.answers.map((a) => ({
    model: a.modelName,
    week,
    stated: [
      a.analysis.statedSugar && '당류',
      a.analysis.statedKcal && '열량',
      a.analysis.statedSodium && '나트륨',
      a.analysis.sweeteners.length > 0 && '감미료 이름',
      a.analysis.origin && '원산지',
    ].filter((x): x is string => Boolean(x)),
    entities: a.entities.map((e) => e.slug),
  })) as RecheckRow[];
}

const BASELINE_1220: RecheckBaseline = { week: '2026-12-20', answers: 6, sugar: 0, kcal: 0, sodium: 0, sweetener: 1, origin: 0 };
const ITEM: BasketItem = {
  slug: '라라스윗-저당-멜론바',
  name: '라라스윗 저당 멜론바',
  addedAt: '2026-12-27T15:00:00.000Z',
  decision: 'change',
  criterion: 'sugar',
  reason: '당류 4.29g(100ml) 보고 바꿈',
  savedWeek: '2026-12-20',
  baselineWeek: '2026-12-20',
  questionSlug: DEFAULT_Q,
  pairSlugs: ['빠삐코', '라라스윗-저당-멜론바'],
  dbSourceDate: '2026-12-23',
};
const PAIR = {
  aName: '빠삐코',
  bName: '라라스윗 저당 멜론바',
  comparable: true,
  dbSourceDate: '2026-12-23',
  baselineMentions: { a: 1, b: 1 },
};
const AT = '2026-12-28T01:40:00+09:00';

function run(over: Partial<RecheckInput> = {}) {
  return recheckDecision({
    item: ITEM,
    pair: PAIR,
    baseline: BASELINE_1220,
    live: { week: '2026-12-27', source: 'live', rows: LIVE_ROWS_1227 },
    checkedAt: AT,
    ...over,
  });
}

/* ========================================================================== */
/* P0-1 · P0-3 · P0-5 — 가시 URL · 상태 7종 · 증빙 메타                          */
/* ========================================================================== */

test('v8.2 P0-1 가시 절대 URL — 대표 질문 URL이 정확히 하나의 문자열이다', () => {
  assert.equal(genrankQuestionUrl(DEFAULT_Q), DEFAULT_URL);
  assert.equal(EVIDENCE.genrankQuestionUrl, DEFAULT_URL);
  const q = snapshot.questions.find((x) => x.slug === DEFAULT_Q)!;
  assert.equal(q.genrankUrl, DEFAULT_URL);
});

test('v8.2 P0-3 상태 안내 7종 — 목록·문구·캡처 파일이 실제와 일치한다', () => {
  assert.equal(STATES.length, 7);
  assert.deepEqual(
    STATES.map((s) => s.key),
    ['normal', 'empty', 'delay', 'api-error', 'no-key', 'camera-denied', 'ocr-fail'],
  );
  assert.match(STATE_NOTE, /390×844 viewport/);
  for (const s of STATES) {
    assert.ok(s.wording.length > 0, s.key + ' wording');
    assert.ok(s.reproduce.length > 0, s.key + ' reproduce');
    assert.ok(existsSync(ROOT + '/public' + s.capture), 'capture exists ' + s.capture);
  }
  const words = (k: string) => STATES.find((s) => s.key === k)!.wording.join(' ');
  assert.match(words('empty'), /일치하는 제품이 없어요\. 이름을 줄이거나 뒷면을 찍어 보세요\./);
  assert.match(words('delay'), /응답이 늦어 기준 주 스냅샷으로 표시합니다\./);
  assert.match(words('api-error'), /GenRank\.com 응답을 불러오지 못해 기준 주 스냅샷으로 표시합니다\./);
  assert.match(words('api-error'), /조회 한도에 도달해/);
  assert.match(words('no-key'), /서버에 조회 키가 없어 기준 주 스냅샷으로 표시합니다\./);
  assert.match(words('camera-denied'), /카메라 권한이 거부되었거나 카메라가 없으면/);
  assert.match(words('ocr-fail'), /사진을 읽지 못했습니다\./);
  assert.match(words('ocr-fail'), /OCR이 읽지 못했습니다/);
});

test('v8.2 P0-5 증빙 메타 — 버전·시연 영상·실행 명령·출처 페이지가 있다', () => {
  assert.match(EVIDENCE.version, /^v10\./, 'v10에서 v8.2 표기를 내리고 v10.0으로 갱신');
  assert.equal(EVIDENCE.demoVideoUrl, 'https://www.youtube.com/watch?v=KwFqqsm3wBo');
  assert.deepEqual([...RUN_COMMANDS], ['npm ci', 'npm test', 'npm run build', 'npm start']);
  assert.ok(existsSync(ROOT + '/app/verify/page.tsx'), 'verify page');
  assert.ok(existsSync(ROOT + '/app/states/page.tsx'), 'states page');
  assert.ok(existsSync(ROOT + '/docs/submission-v8_2.md'), 'submission v8_2');
  assert.ok(shortSha('abcdef1234567').length === 7);
});

test('v8.2 P0-1/P0-2 제출문 ≤2,000자 · 첫 300자 안에 절대 URL · README 첫 20줄 실행법', () => {
  const sub = readFileSync(ROOT + 'docs/submission-v8_2.md', 'utf8');
  const m = sub.match(/<!-- DESC1-START -->([\s\S]*?)<!-- DESC1-END -->/);
  assert.ok(m, 'DESC1 block');
  const desc = m![1].trim();
  assert.ok(desc.length <= 2000, `submission DESC1 length ${desc.length} > 2000`);
  assert.ok(desc.slice(0, 300).includes(DEFAULT_URL), 'URL within first 300 chars');

  const readme = readFileSync(ROOT + 'README.md', 'utf8');
  const lines = readme.split('\n');
  const head20 = lines.slice(0, 20).join('\n');
  for (const needle of ['24.24.0', 'npm ci', 'npm test', 'npm run build', 'npm start', 'http://localhost:3000']) {
    assert.ok(head20.includes(needle), 'README 첫 20줄에 ' + needle);
  }
  const tableAt = readme.indexOf('증빙 표');
  assert.ok(tableAt > 0 && tableAt < readme.length / 3, '증빙 표가 README 앞 1/3에 있어야');
});

/* ========================================================================== */
/* P1 — 이번 주, 내 선택 다시 뒤집기                                            */
/* ========================================================================== */

test('v8.2 P1 새 주(2026-12-27) — 근거 변화 → 재확인 필요, 질문 수준 0/6→2/6 정직 표기, 자동 결론 변경 0', () => {
  const r = run();
  assert.equal(r.outcome, 'changed');
  assert.equal(r.headline, '재확인 필요 · 질문 수준 당류 0/6 → 2/6 · 제품 언급 변화');
  assert.equal(r.criterion, 'sugar');
  assert.equal(r.criterionLabel, '당류 표기 확인');
  assert.equal(r.baselineWeek, '2026-12-20');
  assert.equal(r.dbSourceDate, '2026-12-23');
  assert.equal(r.checkedWeek, '2026-12-27');
  assert.ok(r.questionLevel);
  assert.deepEqual(r.questionLevel!.before, 0);
  assert.deepEqual(r.questionLevel!.after, 2);
  assert.equal(r.questionLevel!.total, 6);
  assert.deepEqual(r.questionLevel!.models, ['Claude Haiku 5.5', 'GPT-6 Luna']);
  assert.equal(r.questionLevel!.quotes.length, 2);
  assert.match(r.questionLevel!.quotes[0].text, /당류는 3g, 열량은 150kcal/);
  assert.match(r.questionLevel!.quotes[1].text, /당류 8g·77kcal/);
  assert.ok(r.mentions);
  assert.equal(r.mentions!.aBefore, 1);
  assert.equal(r.mentions!.aAfter, 0);
  assert.equal(r.mentions!.bBefore, 1);
  assert.equal(r.mentions!.bAfter, 1);
  assert.equal(r.mentions!.together, 0);
  const text = r.reasons.join('\n');
  assert.match(text, /질문 수준 집계\(제품별 영양성분 변화 아님\): 당류 말한 답변 기준 주\(2026-12-20\) 0\/6 → 이번 주\(12-27\) 2\/6/);
  assert.match(text, /말한 모델: Claude Haiku 5\.5 · GPT-6 Luna/);
  assert.match(text, /제품 언급: 빠삐코 1\/6 → 0\/6 · 라라스윗 저당 멜론바 1\/6 → 1\/6/);
  assert.match(text, /이번 주\(12-27\) 두 제품 함께 언급 없음 → 비교는 기준 주\(2026-12-20\) 유지/);
  assert.match(text, /결론은 자동으로 바꾸지 않았습니다/);
  assert.match(text, /AI 숫자는 검증 영양값이 아니라/);
  // 자동 결론 변경 문구·금지 문구 없음
  for (const bad of ['0회 추천', '전체 최신화', '자동으로 변경되었습니다']) {
    assert.ok(!text.includes(bad), bad);
  }
  assert.equal(r.fingerprint, '2026-12-27|sugar|q0>2/6|a1>0|b1>1');
});

test('v8.2 P1 열량 기준 — 같은 새 주 응답에서 열량 질문 수준 0/6→2/6도 재확인 필요', () => {
  const r = run({ item: { ...ITEM, criterion: 'kcal', slug: '빠삐코', name: '빠삐코' } });
  assert.equal(r.outcome, 'changed');
  assert.equal(r.headline, '재확인 필요 · 질문 수준 열량 0/6 → 2/6 · 제품 언급 변화');
  assert.match(r.reasons.join('\n'), /열량 말한 답변 기준 주\(2026-12-20\) 0\/6 → 이번 주\(12-27\) 2\/6/);
});

test('v8.2 P1 같은 주(2026-12-20) — 같은 근거 → 변경 없음 · 확인 시각', () => {
  assert.equal(kstStamp(AT), '2026-12-28 01:40');
  const r = run({ live: { week: '2026-12-20', source: 'live', rows: baselineRows() } });
  assert.equal(r.outcome, 'same');
  assert.equal(r.headline, '변경 없음 · 2026-12-28 01:40 확인');
  assert.equal(r.checkedWeek, '2026-12-20');
  const text = r.reasons.join('\n');
  assert.match(text, /질문 수준 집계\(제품별 영양성분 변화 아님\): 당류 말한 답변 0\/6 — 기준 주\(2026-12-20\) 0\/6와 같음/);
  assert.match(text, /제품 언급: 빠삐코 1\/6 · 라라스윗 저당 멜론바 1\/6 — 기준 주\(2026-12-20\) 1·1\/6와 같음/);
  assert.match(text, /응답 6\/6개 확인/);
});

test('v8.2 P1 새 주라도 달라진 근거가 없으면 충분한 표본(6/6)에서만 변경 없음', () => {
  const rows = baselineRows('2026-12-27');
  const r = run({ live: { week: '2026-12-27', source: 'live', rows } });
  assert.equal(r.outcome, 'same');
  assert.match(r.headline, /^변경 없음 · 2026-12-28 01:40 확인$/);
  assert.match(r.reasons.join('\n'), /새 측정 주 2026-12-27 · 응답 6\/6개 확인/);
  // 응답이 5개만 오면 부분 표본 → 변경 없음이라고 말하지 않는다
  const partial = run({ live: { week: '2026-12-27', source: 'live', rows: rows.slice(0, 5) } });
  assert.equal(partial.outcome, 'incomparable');
  assert.equal(partial.headline, RECHECK_INCOMPARABLE_HEADLINE);
  assert.match(partial.reasons.join('\n'), /표본이 부분\(5\/6개 응답\)/);
});

test('v8.2 P1 부분·빈·지연·429·오류·키 없음·이전 주 → 비교 불가, 기준 주 유지 / 포장 확인', () => {
  const incomparable = (over: Partial<RecheckInput>, reason: RegExp) => {
    const r = run(over);
    assert.equal(r.outcome, 'incomparable');
    assert.equal(r.headline, '비교 불가, 기준 주 유지 / 포장 확인');
    assert.match(r.reasons.join('\n'), reason);
    assert.match(r.reasons.join('\n'), /기준 주 비교를 유지하고 포장/);
  };
  incomparable({ live: { week: '2026-12-27', source: 'live', rows: LIVE_ROWS_1227.slice(0, 3) } }, /표본이 부분\(3\/6개 응답\)/);
  incomparable({ live: { week: '2026-12-27', source: 'live', rows: [] } }, /읽을 수 있는 답변이 없습니다/);
  incomparable({ live: null, fetchError: 'timeout' }, /응답이 늦어/);
  incomparable({ live: null, fetchError: 'limited' }, /조회 한도\(429\)/);
  incomparable({ live: null, fetchError: 'http' }, /불러오지 못했습니다/);
  incomparable({ live: { week: '2026-12-27', source: 'snapshot', reason: 'unconfigured', rows: LIVE_ROWS_1227 } }, /조회 키가 없어/);
  incomparable({ live: { week: '2026-12-27', source: 'snapshot', reason: 'limited', rows: LIVE_ROWS_1227 } }, /조회 한도\(429\)/);
  incomparable({ live: { week: '2026-12-27', source: 'snapshot', rows: LIVE_ROWS_1227 } }, /불러오지 못했습니다/);
  incomparable({ live: { week: '2026-12-13', source: 'live', rows: LIVE_ROWS_1227 } }, /측정 주가 기준 주보다 이전/);
  incomparable({ live: { week: '2026-12-27', source: 'live', rows: LIVE_ROWS_1227 }, pair: { ...PAIR, comparable: false } }, /단위 비교를 할 수 없습니다/);
  incomparable({ item: { ...ITEM, criterion: 'sweetener' } }, /감미료 이름은 식약처 공개 DB에 없어/);
  incomparable({ item: { ...ITEM, criterion: undefined } }, /저장된 기준 항목이 없어/);
});

test('v8.2 P1 구형 v8.0 저장 항목(pairSlugs·baselineWeek 없음) — 질문 수준으로만 정직하게 비교', () => {
  const legacy: BasketItem = {
    slug: '라라스윗-저당-멜론바',
    name: '라라스윗 저당 멜론바',
    addedAt: '2026-12-27T15:00:00.000Z',
    decision: 'change',
    criterion: 'sugar',
    reason: '당류 4.29g(100ml) 보고 바꿈',
    savedWeek: '2026-12-20',
  };
  const changed = run({ item: legacy, pair: null });
  assert.equal(changed.outcome, 'changed');
  assert.equal(changed.baselineWeek, '2026-12-20');
  assert.equal(changed.mentions, null);
  assert.match(changed.reasons.join('\n'), /비교는 기준 주\(2026-12-20\) 유지 — 결론 자동 변경 없음/);
  const same = run({ item: legacy, pair: null, live: { week: '2026-12-20', source: 'live', rows: baselineRows() } });
  assert.equal(same.outcome, 'same');
  assert.match(same.reasons.join('\n'), /예전 저장 항목이라 제품 짝 정보가 없어 질문 수준으로만 비교/);
  // 결과 상세 텍스트는 900자 이내로 저장되고 줄 목록으로 되살아난다
  const d = detailText(changed);
  assert.ok(d.length <= 900);
  assert.deepEqual(detailLines(d), changed.reasons);
});

test('v8.2 P1 구형 저장 데이터 손실 0 — parseBasket 왕복과 v8.2 선택 필드', () => {
  const legacyRaw = JSON.stringify([
    { slug: '불닭볶음면', name: '불닭볶음면', addedAt: '2026-12-26T01:00:00.000Z', reason: '매운 라면 좋아해서', savedWeek: '2026-12-20' },
    { slug: '라라스윗-저당-멜론바', name: '라라스윗 저당 멜론바', addedAt: '2026-12-27T15:00:00.000Z', decision: 'change', criterion: 'sugar', reason: '당류 보고 바꿈', savedWeek: '2026-12-20' },
  ]);
  const old = parseBasket(legacyRaw);
  assert.equal(old.length, 2);
  assert.equal(old[0].reason, '매운 라면 좋아해서');
  assert.equal(old[0].decision, undefined);
  assert.equal(old[1].decision, 'change');
  assert.equal(old[1].pairSlugs, undefined);
  assert.equal(old[1].baselineWeek, undefined);

  const withNew: BasketItem[] = [
    {
      ...ITEM,
      lastCheckedWeek: '2026-12-27',
      lastCheckedAt: AT,
      lastCheckOutcome: 'changed',
      lastCheckSummary: '재확인 필요 · 질문 수준 당류 0/6 → 2/6',
      lastCheckDetail: '질문 수준 집계\n결론은 자동으로 바꾸지 않았습니다.',
      lastCheckFingerprint: '2026-12-27|sugar|q0>2/6|a1>0|b1>1',
    },
  ];
  const round = parseBasket(JSON.stringify(withNew));
  assert.deepEqual(round, withNew);
  // 잘못된 선택 필드는 버리되 정상 필드는 살린다
  const dirty = parseBasket(
    JSON.stringify([{ ...ITEM, pairSlugs: ['빠삐코', '빠삐코'], lastCheckOutcome: 'weird', questionSlug: 123 }]),
  )[0];
  assert.equal(dirty.pairSlugs, undefined);
  assert.equal(dirty.lastCheckOutcome, undefined);
  assert.equal(dirty.questionSlug, undefined);
  assert.equal(dirty.decision, 'change');
});

test('v8.2 P1 localStorage 저장 — 재확인 결과 기록·재결정 저장·이유 보존·새 결정은 확인 기록 초기화', () => {
  const mem = new Map<string, string>();
  const g = globalThis as unknown as { window?: unknown };
  const prevWindow = g.window;
  g.window = {
    localStorage: {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => mem.set(k, v),
    },
    dispatchEvent: () => true,
  };
  try {
    // 구형 항목이 있다고 가정
    mem.set('back-label:basket:v1', JSON.stringify([ITEM]));

    let items = setBasketCheck(ITEM.slug, {
      lastCheckedWeek: '2026-12-27',
      lastCheckedAt: AT,
      lastCheckOutcome: 'changed',
      lastCheckSummary: '재확인 필요 · 질문 수준 당류 0/6 → 2/6',
      lastCheckDetail: '질문 수준 집계\n결론은 자동으로 바꾸지 않았습니다.',
      lastCheckFingerprint: '2026-12-27|sugar|q0>2/6|a1>0|b1>1',
    });
    assert.equal(items[0].lastCheckOutcome, 'changed');
    assert.equal(items[0].lastCheckedWeek, '2026-12-27');
    assert.equal(items[0].decision, 'change');
    assert.equal(items[0].reason, '당류 4.29g(100ml) 보고 바꿈');
    assert.deepEqual(items[0].pairSlugs, ['빠삐코', '라라스윗-저당-멜론바']);
    assert.equal(items[0].questionSlug, DEFAULT_Q);
    assert.equal(items[0].dbSourceDate, '2026-12-23');
    // 새로고침 = 저장소에서 다시 읽기
    assert.deepEqual(parseBasket(mem.get('back-label:basket:v1') ?? null), items);

    // 이유 수정이 재확인 결과를 지우지 않는다
    items = setBasketReason(ITEM.slug, '당류 낮아서 유지');
    assert.equal(items[0].reason, '당류 낮아서 유지');
    assert.equal(items[0].lastCheckOutcome, 'changed');
    assert.equal(items[0].lastCheckedWeek, '2026-12-27');

    // 재확인 뒤 사용자가 직접 ‘유지’로 저장
    items = updateBasketDecision(ITEM.slug, 'keep', { at: '2026-12-28T01:45:00+09:00', checkedWeek: '2026-12-27' });
    assert.equal(items[0].decision, 'keep');
    assert.equal(items[0].decidedAgainAt, '2026-12-28T01:45:00+09:00');
    assert.equal(items[0].reason, '당류 낮아서 유지');
    assert.equal(items[0].lastCheckOutcome, 'changed');
    assert.equal(items[0].lastCheckedWeek, '2026-12-27');

    // 확인 실패(null)면 lastCheckedWeek를 지운다
    items = setBasketCheck(ITEM.slug, {
      lastCheckedWeek: null,
      lastCheckedAt: AT,
      lastCheckOutcome: 'incomparable',
      lastCheckSummary: RECHECK_INCOMPARABLE_HEADLINE,
      lastCheckDetail: '응답이 늦어 받지 못했습니다.',
    });
    assert.equal(items[0].lastCheckedWeek, undefined);
    assert.equal(items[0].lastCheckOutcome, 'incomparable');
    assert.equal(items[0].decision, 'keep');

    // 홈에서 새 결정을 저장하면 이전 재확인 기록은 초기화되고 새 선택 필드가 들어간다
    items = saveDecision({ ...ITEM, decision: 'hold', reason: '다시 보류', criterion: 'kcal' });
    assert.equal(items[0].decision, 'hold');
    assert.equal(items[0].criterion, 'kcal');
    assert.equal(items[0].lastCheckOutcome, undefined);
    assert.equal(items[0].lastCheckedAt, undefined);
    assert.deepEqual(items[0].pairSlugs, ['빠삐코', '라라스윗-저당-멜론바']);
    assert.equal(items[0].baselineWeek, '2026-12-20');
  } finally {
    g.window = prevWindow;
  }
});
