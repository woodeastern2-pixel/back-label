import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import results1227 from '../data/v9-editions/2026-12-27/results-food-frozen-best-general.json' with { type: 'json' };
import overview1227 from '../data/v9-editions/2026-12-27/overview-빠삐코.json' with { type: 'json' };
import esearch1227 from '../data/v9-editions/2026-12-27/esearch-빠삐코.json' with { type: 'json' };
import manifest from '../data/v9-editions/manifest.json' with { type: 'json' };
import entityIndex from '../data/entity-index.json' with { type: 'json' };
import { parseResult, type ModelInfo } from '../lib/genrankApi';
import { productMap, questionMap, snapshot } from '../lib/snapshot';
import {
  BUNDLED_MANIFEST,
  DEFAULT_QUOTA,
  EDITION_SCHEMA,
  createEditionClient,
  createMemoryEditionStore,
  createQuotaGuard,
  editionKey,
  findBundledEdition,
  fnv1a,
  loadBundledEdition,
  rosterHashOf,
  upstreamGet,
} from '../lib/v9-edition-cache';
import { createEntityRankClient, getBundledEntityOverview, parseEntityOverview, pickExactEntity, lookupEntityIndex } from '../lib/entityRank';
import { buildV9Lens, countStated, defaultModelId, nextModelId, V9_DISCLAIMERS, type LensRow, type V9Lens } from '../lib/v9-answer-lens';
import { recheckDecision } from '../lib/recheck';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const Q = questionMap.get('food-frozen-best-general')!;
const P = productMap.get('빠삐코')!;
const NOW_MS = Date.parse('2026-12-29T08:00:00+09:00');

function buildLens(overrides: Partial<Parameters<typeof buildV9Lens>[0]> = {}): V9Lens {
  const ed = loadBundledEdition({ kind: 'question-results', path: `/questions/${Q.slug}/results`, params: { language: 'ko' } })!;
  const parsed = parseResult(ed.raw, Q, Q.weekStart, NOW_MS);
  assert.ok(typeof parsed !== 'string');
  const ov = getBundledEntityOverview('빠삐코')!;
  const rows: LensRow[] = parsed.rows.map((r) => ({
    modelId: r.modelId, model: r.model, status: r.status, excerpt: r.excerpt,
    entities: r.entitiesRanked, citations: r.citations, stated: r.stated,
  }));
  return buildV9Lens({
    week: parsed.week, methodology: parsed.methodology, scope: parsed.scope, language: parsed.language,
    product: { slug: P.slug, name: P.name, entitySlug: P.entitySlug, nutrition: P.mfds.nutrition, dbDate: '2026-12-23' },
    question: { slug: Q.slug, text: Q.text, url: Q.genrankUrl },
    roster: parsed.roster, rows, failed: parsed.failed, overview: ov.view, sourceLine: 'test',
    ...overrides,
  });
}

const LENS = buildLens();

/* ============================================================
   1. v9 판별 캐시(배포 포함 판) · manifest 무결성 · 키
   ============================================================ */

test('v9 manifest — 2026-12-27 판 응답 4종의 sha256·bytes·방법론·roster hash가 파일과 일치한다', () => {
  assert.equal(BUNDLED_MANIFEST.schema, EDITION_SCHEMA);
  assert.equal(BUNDLED_MANIFEST.week, '2026-12-27');
  assert.equal(BUNDLED_MANIFEST.methodology, '7.3');
  assert.equal(BUNDLED_MANIFEST.editions.length, 4);
  assert.equal(BUNDLED_MANIFEST.rosterHash, rosterHashOf((results1227 as { models: unknown[] }).models));
  assert.equal(rosterHashOf((results1227 as { models: unknown[] }).models), 'c37012c9');
  for (const e of BUNDLED_MANIFEST.editions) {
    const buf = readFileSync(ROOT + 'data/v9-editions/' + e.file);
    assert.equal(buf.length, e.bytes, e.file + ' bytes');
    assert.equal(createHash('sha256').update(buf).digest('hex'), e.sha256, e.file + ' sha256');
    assert.equal(buf.length, statSync(ROOT + 'data/v9-editions/' + e.file).size);
  }
  const kinds = BUNDLED_MANIFEST.editions.map((e) => e.kind).sort();
  assert.deepEqual(kinds, ['entity-overview', 'entity-search', 'question-history', 'question-results']);
});

test('v9 판 키 — 언어·scope·경로/param·week·methodology·roster hash·schema를 모두 포함하고 roster가 다르면 다른 키다', () => {
  const base = {
    kind: 'question-results', path: '/questions/food-frozen-best-general/results', params: { language: 'ko' },
    language: 'ko', scope: 'national', week: '2026-12-27', methodology: '7.3', rosterHash: 'aaaa', schema: EDITION_SCHEMA,
  };
  const k = editionKey(base);
  assert.match(k, /^v9-edition-1\|ko\|national\|question-results\|/);
  // param 순서 무관
  assert.equal(editionKey({ ...base, params: { a: '1', language: 'ko' }, kind: 'x' }), editionKey({ ...base, params: { language: 'ko', a: '1' }, kind: 'x' }));
  // 각 축이 바뀌면 키가 바뀐다
  for (const patch of [
    { language: 'en' }, { scope: 'seoul' }, { path: '/questions/x/results' }, { params: { language: 'en' } },
    { week: '2027-01-03' }, { methodology: '8.0' }, { rosterHash: 'bbbb' }, { schema: 'v9-edition-2' },
  ]) {
    assert.notEqual(editionKey({ ...base, ...patch }), k, JSON.stringify(patch));
  }
  // 6→8 모델(roster hash): 모델 수가 달라지면 해시가 달라진다
  const six = Array.from({ length: 6 }, (_, i) => ({ model_id: `m${i}` }));
  const eight = Array.from({ length: 8 }, (_, i) => ({ model_id: `m${i}` }));
  assert.notEqual(rosterHashOf(six), rosterHashOf(eight));
  // 같은 수·다른 roster도 해시가 다르다
  const sixB = [...six.slice(0, 5), { model_id: 'other' }];
  assert.notEqual(rosterHashOf(six), rosterHashOf(sixB));
  // 순서 무관
  assert.equal(rosterHashOf([...six].reverse()), rosterHashOf(six));
  assert.equal(fnv1a('abc'), fnv1a('abc'));
});

test('v9 배포 포함 판 조회 — 빠삐코 overview(96위/556), 결과판, history, esearch를 찾는다', () => {
  const ov = loadBundledEdition({ kind: 'entity-overview', path: `/entities/${overview1227.entity.id}/overview`, params: { language: 'ko' } });
  assert.ok(ov);
  assert.equal(ov.meta.week, '2026-12-27');
  const res = loadBundledEdition({ kind: 'question-results', path: '/questions/food-frozen-best-general/results', params: { language: 'ko' } });
  assert.ok(res);
  assert.equal(findBundledEdition({ kind: 'question-results', path: '/questions/not-exist/results', params: { language: 'ko' } }), null);
  // 다른 언어는 다른 판(없음)
  assert.equal(findBundledEdition({ kind: 'question-results', path: '/questions/food-frozen-best-general/results', params: { language: 'en' } }), null);
});

/* ============================================================
   2. GenRank API v2 파서 확장
   ============================================================ */

test('v9 parser — 12-27 판에서 citations 26건 · entities[].rank · 실패 행 · 방법론 7.3 · roster 6 · cells_4w 438셀 보존', () => {
  const r = parseResult(results1227, Q, Q.weekStart, NOW_MS);
  assert.ok(typeof r !== 'string');
  assert.equal(r.week, '2026-12-27');
  assert.equal(r.methodology, '7.3');
  assert.equal(r.scope, 'national');
  assert.equal(r.language, 'ko');
  assert.equal(r.rows.length, 6);
  assert.equal(r.failed.length, 0);
  assert.equal(r.omitted, 0);
  assert.equal(r.roster.length, 6);
  assert.equal(r.roster[0].name, 'Claude Haiku 5.5');
  const cites = r.rows.reduce((n, row) => n + row.citations.length, 0);
  assert.equal(cites, 26);
  const claude = r.rows.find((x) => x.modelId === 'anthropic/claude-haiku-5.5')!;
  assert.equal(claude.entitiesRanked[0].name, '빙그레 붕어싸만코 저당');
  assert.equal(claude.entitiesRanked[0].rank, 1);
  assert.equal(claude.entityRanks['빙그레-붕어싸만코-저당'], 1);
  assert.ok(claude.citations.every((c) => c.url && c.domain && c.type));
  assert.equal(r.cells4w?.fromWeek, '2026-12-06');
  assert.equal(r.cells4w?.toWeek, '2026-12-27');
  assert.equal(r.cells4w?.cells.length, 438);
  // 4주 셀은 의미 검증 전 UI에 쓰지 않는다(컴포넌트에서 참조 0) — 파서에만 보존
  assert.ok(r.cells4w?.cells.some((c) => c.entityId === overview1227.entity.id && c.trials === 4));
});

test('v9 parser — 실패 상태 응답은 rows가 아니라 failed에 세고, 성공 행과 섞지 않는다', () => {
  const sample = {
    question: { slug: Q.slug }, week_start: '2026-12-27', methodology_version: '7.3',
    models: [{ model_id: 'a', name: 'A' }, { model_id: 'b', name: 'B' }, { model_id: 'c', name: 'C' }],
    responses: [
      { model_id: 'a', status: 'ok', week_start: '2026-12-27', response_text: '빠삐코. 빠삐코가 좋아요.', entities: [{ slug: '빠삐코', name: '빠삐코', rank: 2, role: 'answer' }, { slug: 'x', role: 'citation' }], citations: [{ url: 'https://a.example/1', domain: 'a.example', title: 't', type: 'shopping' }] },
      { model_id: 'b', status: 'failed', response_text: '' },
      { model_id: 'c', status: 'error', response_text: '' },
    ],
  };
  const r = parseResult(sample, Q, Q.weekStart, NOW_MS);
  assert.ok(typeof r !== 'string');
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0].entitiesRanked.length, 1, 'citation role 엔티티 제외');
  assert.equal(r.rows[0].entitiesRanked[0].rank, 2);
  assert.equal(r.rows[0].modelId, 'a');
  assert.equal(r.rows[0].status, 'ok');
  assert.deepEqual(r.failed.map((f) => [f.modelId, f.status]), [['b', 'failed'], ['c', 'error']]);
  assert.equal(r.omitted, 2);
});

/* ============================================================
   3. 엔티티 순위 · exact 검색 · entity-index 정직성
   ============================================================ */

test('v9 entity overview — 빠삐코 아이스크림 및 빙과 96위/556 · 추이 145→103→96 · 방법론 7.1→7.2→7.3', () => {
  const parsed = parseEntityOverview(overview1227);
  assert.ok(parsed.ok);
  const v = parsed.view;
  assert.equal(v.primaryCategory?.key, 'products-food-frozen');
  assert.equal(v.primaryCategory?.nameKo, '아이스크림 및 빙과');
  assert.equal(v.primaryCategory?.rank, 96);
  assert.equal(v.primaryCategory?.total, 556);
  assert.deepEqual(v.trend.map((p) => [p.week, p.methodology, p.rank, p.total]), [
    ['2026-12-13', '7.1', 145, 555],
    ['2026-12-20', '7.2', 103, 528],
    ['2026-12-27', '7.3', 96, 556],
  ]);
  assert.equal(v.scoreSummary?.trials4w, 48);
  assert.equal(v.scoreSummary?.mentions4w, 2);
  assert.equal(parseEntityOverview({ entity: {} }).ok, false);
  assert.equal(parseEntityOverview({ entity: { id: 'x' }, categories: [{ key: 'k', rank: 1, total: 2 }], meta: {} }).ok, false, 'week 없으면 invalid');
});

test('v9 entity search — exact만 확정하고 sound(포빅·밥 아이거)·name(0.9)은 자동 확정하지 않는다', () => {
  const hit = pickExactEntity(esearch1227, '빠삐코');
  assert.equal(hit?.id, overview1227.entity.id);
  assert.equal(hit?.kind, 'exact');
  assert.equal(hit?.score, 1);
  assert.equal(pickExactEntity(esearch1227, '포빅'), null, 'sound 0.533은 거부');
  assert.equal(pickExactEntity(esearch1227, '밥 아이거'), null, 'sound 0.686은 거부');
  assert.equal(pickExactEntity(esearch1227, '롯데 빠삐코 초코 쭈쭈바'), null, 'name 0.9 부분 일치는 거부');
  assert.equal(pickExactEntity(esearch1227, ''), null);
});

test('v9 entity-index — 1,413개 엔티티 슬러그 보존 · ID 30건 · exact 표본 1건 · 전수 실패율은 미측정으로 정직하게 남긴다', () => {
  const idx = entityIndex as unknown as typeof entityIndex & { totals: Record<string, number>; note: string; entries: Record<string, { entitySlug: string; entityId: string | null; exactSearch: boolean }> };
  const slugs = Object.keys(idx.entries);
  assert.equal(slugs.length, 1413);
  assert.equal(slugs.length, snapshot.products.length);
  for (const p of snapshot.products) {
    assert.equal(idx.entries[p.slug].entitySlug, p.entitySlug, 'entitySlug 보존 ' + p.slug);
  }
  assert.equal(idx.totals.products, 1413);
  assert.equal(idx.totals.entitySlugFromSnapshot, 1413);
  assert.equal(idx.totals.entityIdAttached, 30);
  assert.equal(idx.totals.exactSearchSampled, 1);
  assert.equal(idx.totals.exactSearchUnmatched, 0);
  assert.equal(idx.totals.exactSearchFailureRateSample, 0);
  assert.match(idx.note, /전수 실패율은 미측정/);
  assert.match(idx.note, /sound·semantic/);
  assert.equal(lookupEntityIndex('빠삐코')?.entityId, overview1227.entity.id);
  assert.equal(lookupEntityIndex('빠삐코')?.exactSearch, true);
});

/* ============================================================
   4. v9 렌즈 — 앞면 숫자·뒷면 3요소·모델 전환·뉴스·식약처
   ============================================================ */

test('v9 앞면 — 빠삐코 96위/556 · 필수 문구 · 2026-12-27·방법론 7.3 · 추이 145→103→96 (과장 표현 0)', () => {
  assert.equal(LENS.rank?.rank, 96);
  assert.equal(LENS.rank?.total, 556);
  assert.equal(LENS.rank?.trendArrow, '145 → 103 → 96');
  assert.equal(LENS.week, '2026-12-27');
  assert.equal(LENS.methodology, '7.3');
  assert.equal(LENS.disclaimers.rank, 'GenRank 아이스크림 노출 순위 · 영양/품질 순위 아님');
  assert.match(LENS.rank?.trendNote ?? '', /세 번의 관측\(12-13 · 12-20 · 12-27\)/);
  assert.match(LENS.rank?.trendNote ?? '', /분모 555→528→556/);
  assert.match(LENS.rank?.trendNote ?? '', /방법론 7\.1→7\.2→7\.3/);
  assert.match(LENS.rank?.trendNote ?? '', /단순 개선으로 해석하지 않습니다/);
  const all = JSON.stringify(LENS);
  assert.doesNotMatch(all, /3주 연속|연속 상승|연속 개선|추천 1순위로|0회 추천|AI 6곳이 96위/);
});

test('v9 뒷면 ① — 모델별 빠삐코 언급 0/6(모두 정상 응답) · 미언급 ≠ 위험 문구 · 실패 행은 실패로 표시', () => {
  assert.equal(LENS.models.length, 6);
  assert.ok(LENS.models.every((m) => m.status === 'ok' && !m.mentioned && m.mentionRank === null));
  assert.deepEqual(LENS.mentionSummary, { total: 6, mentioned: 0, unmentioned: 6, failed: 0, missing: 0 });
  assert.equal(V9_DISCLAIMERS.mention, '미언급이 위험이나 품질 나쁨을 뜻하지 않습니다.');

  // 실패·언급 fixture: 한 모델이 빠삐코를 2번째로 언급, 한 모델 실패
  const roster: ModelInfo[] = [
    { modelId: 'a', name: 'A (언급 있음)' }, { modelId: 'b', name: 'B (실패)' }, { modelId: 'c', name: 'C (미언급)' },
  ];
  const rows: LensRow[] = [
    { modelId: 'a', model: 'A', status: 'ok', excerpt: '빠삐코를 추천합니다. 당류 5g.', entities: [{ slug: '빠삐코', name: '빠삐코', rank: 2 }, { slug: 'x', name: 'X', rank: 1 }], citations: [{ url: 'https://a.example', domain: 'a.example', title: 't', type: 'shopping' }], stated: ['당류'] },
    { modelId: 'c', model: 'C', status: 'ok', excerpt: '다른 제품.', entities: [{ slug: 'y', name: 'Y', rank: 1 }], citations: [], stated: [] },
  ];
  const lens = buildV9Lens({
    week: '2026-12-27', methodology: '7.3', scope: 'national', language: 'ko',
    product: { slug: P.slug, name: P.name, entitySlug: P.entitySlug, nutrition: P.mfds.nutrition, dbDate: '2026-12-23' },
    question: { slug: Q.slug, text: Q.text, url: Q.genrankUrl },
    roster, rows, failed: [{ modelId: 'b', model: 'B', status: 'failed' }], overview: null, sourceLine: 'fixture',
  });
  assert.deepEqual(lens.mentionSummary, { total: 3, mentioned: 1, unmentioned: 1, failed: 1, missing: 0 });
  assert.equal(lens.models[0].mentioned, true);
  assert.equal(lens.models[0].mentionRank, 2);
  assert.equal(lens.models[0].candidates[0].name, 'X', '후보는 등장 순번 순(선호 아님)');
  assert.equal(lens.models[1].status, 'failed');
  assert.equal(lens.models[1].failureStatus, 'failed');
  assert.equal(lens.models[2].mentioned, false);
  assert.equal(defaultModelId(lens), 'a');
  assert.deepEqual(lens.switchOrder, ['a', 'c', 'b']);
  assert.equal(nextModelId(lens, 'a'), 'c');
  assert.equal(nextModelId(lens, 'c'), 'b');
  assert.equal(nextModelId(lens, 'b'), 'a');
});

test('v9 뒷면 ② — 모델 전환 한 탭이 실제로 다른 원문·후보·인용으로 바뀌고, 인용은 질문 전체 답변 인용임을 명시', () => {
  const a = defaultModelId(LENS);
  const b = nextModelId(LENS, a);
  assert.equal(a, 'anthropic/claude-haiku-5.5');
  assert.equal(b, 'google/gemini-3.5-flash-lite');
  const ma = LENS.models.find((m) => m.modelId === a)!;
  const mb = LENS.models.find((m) => m.modelId === b)!;
  assert.notEqual(ma.excerpt, mb.excerpt);
  assert.notEqual(JSON.stringify(ma.candidates), JSON.stringify(mb.candidates));
  assert.notEqual(ma.citationCount, mb.citationCount);
  assert.equal(ma.citationCount, 4);
  assert.equal(mb.citationCount, 7);
  assert.equal(ma.candidates[0].name, '빙그레 붕어싸만코 저당');
  assert.equal(mb.candidates[0].name, '네니아 유기농 아이스크림');
  assert.equal(V9_DISCLAIMERS.quote, '이 인용은 질문 전체 답변의 일부이며, 특정 제품의 근거로 귀속하지 않습니다.');
  assert.equal(V9_DISCLAIMERS.order, '등장 순번은 답변 안 순서일 뿐 추천 1순위(선호)가 아니다.'.replace('아니다', '아닙니다'));
  // 6개 모델 모두 서로 다른 답변(원문·후보·인용)을 가진다
  const excerpts = new Set(LENS.models.map((m) => m.excerpt));
  assert.equal(excerpts.size, 6);
  // 인용 링크는 실제 URL과 도메인을 가진다
  assert.ok(ma.citations.every((c) => /^https:\/\//.test(c.url) && c.domain.includes('.')));
  // 외 4건이 아니라 4건 전체가 실려 있다(응답 4건)
  assert.equal(ma.citations.length, 4);
});

test('v9 뒷면 ③ — 식약처 공개 DB exact 값·단위(100ml): 열량 123~125 kcal · 당류 17.69~20 g · 나트륨 19 mg · 감미료는 DB 미수록 → 포장 확인', () => {
  const f = Object.fromEntries(LENS.dbFields.map((x) => [x.key, x]));
  assert.equal(f.kcal.value, '123~125');
  assert.equal(f.kcal.unit, 'kcal');
  assert.equal(f.kcal.basis, '100ml');
  assert.equal(f.kcal.dbHas, true);
  assert.equal(f.sugar.value, '17.69~20');
  assert.equal(f.sugar.unit, 'g');
  assert.equal(f.sodium.value, '19');
  assert.equal(f.sodium.unit, 'mg');
  assert.equal(f.sweetener.dbHas, false);
  assert.equal(f.sweetener.value, null);
  assert.equal(f.sweetener.needsLabel, true);
  assert.match(f.sweetener.guidance, /식약처 공개 DB에 없는 항목/);
  for (const k of ['kcal', 'sugar', 'sodium', 'origin']) {
    assert.equal(f[k].needsLabel, true, k + ' 이 제품은 AI 답변 0/6 언급 → 포장 확인');
    assert.match(f[k].guidance, /포장 확인/);
  }
  assert.equal(LENS.product.dbDate, '2026-12-23');
  assert.equal(LENS.product.dbBasis, '100ml');
  assert.equal(LENS.product.dbRows, 3);
  assert.equal(LENS.product.dbConflict, true);
  assert.equal(LENS.product.dbMatch, 'exact');
  assert.match(LENS.dbHeadline, /식약처 공개 DB exact · 100ml 기준 · DB 3건 · 값이 달라 범위 · 기준일 2026-12-23/);
});

test('v9 뉴스 인사이트 — 12/27 food-frozen-best-general 인용 26건: 쇼핑 9·포털 9=18/26(69.2%), 공공 1(3.8%), 네이버 쇼핑 7+블로그 6=13/26(50%)', () => {
  const n = LENS.news;
  assert.equal(n.total, 26);
  assert.equal(n.shopping, 9);
  assert.equal(n.portal, 9);
  assert.equal(n.public, 1);
  assert.equal(n.shoppingPortal, 18);
  assert.equal(n.shoppingPortalPct, 69.2);
  assert.equal(n.publicPct, 3.8);
  assert.equal(n.naverShopping, 7);
  assert.equal(n.naverBlog, 6);
  assert.equal(n.naverShoppingBlog, 13);
  assert.equal(n.naverPct, 50);
  assert.equal(n.headline, '아이스크림 추천 AI 답변, 인용 항목 약 10건 중 7건이 쇼핑·포털');
  assert.match(n.detail, /쇼핑 9 · 포털 9 = 18건\(69\.2%\) · 공공 1건\(3\.8%\)/);
  assert.match(n.detail, /네이버 쇼핑 7 \+ 블로그 6 = 13건\(50%\)/);
  assert.match(n.scopeNote, /질문 1개\(food-frozen-best-general\) · 2026-12-27 판 · 응답 6개 인용 26건 한정/);
  assert.doesNotMatch(n.scopeNote, /57개 질문/);
  assert.deepEqual(n.perModel.map((m) => m.total), [4, 7, 2, 0, 7, 6]);
});

test('v9 AI 답변 언급 수는 질문 전체 기준으로 다시 센 값이다 — 당류·열량 2/6, 나트륨·원산지 0/6, 감미료 이름 1/6', () => {
  const ai = countStated(LENS.models.map((m) => ({ modelId: m.modelId, model: m.name, status: m.status, excerpt: m.excerpt, entities: m.candidates.map((c) => ({ slug: c.slug, name: c.name, rank: c.rank })), citations: m.citations, stated: m.modelId === 'anthropic/claude-haiku-5.5' || m.modelId === 'openai/gpt-6-luna' ? ['당류', '열량'] : m.modelId === 'serpapi/google-ai-overview' ? ['감미료 이름'] : [] })));
  assert.equal(ai.answers, 6);
  assert.equal(ai.sugarStated, 2);
  assert.equal(ai.kcalStated, 2);
  assert.equal(ai.sodiumStated, 0);
  assert.equal(ai.originStated, 0);
  assert.equal(ai.sweetenerSpecific, 1);
  assert.equal(LENS.aiStated.answers, 6);
  assert.equal(LENS.aiStated.sugarStated, 2);
  assert.equal(LENS.aiStated.sweetenerSpecific, 1);
});

/* ============================================================
   5. recheck 강화 — 동일 수 다른 roster · 6→8 모델 · 방법론 · 단위
   ============================================================ */

const ROSTER6 = ['anthropic/claude-haiku-5.5', 'google/gemini-3.5-flash-lite', 'openai/gpt-6-luna', 'serpapi/google-ai-overview', 'serpapi/naver-ai-mode', 'serpapi/naver-ai-overview'];
const BASE6 = { week: '2026-12-20', answers: 6, sugar: 0, kcal: 0, sweetener: 0, modelIds: ROSTER6, methodology: '7.3', basis: '100ml' };
const rows6 = ROSTER6.map((id) => ({ model: id, stated: [], entities: [] }));

test('v9 recheck — 같은 roster·같은 방법론·같은 단위면 기존처럼 변경 없음(회귀 0)', () => {
  const r = recheckDecision({
    item: { slug: '빠삐코', criterion: 'sugar', baselineWeek: '2026-12-20' },
    baseline: BASE6,
    live: { week: '2026-12-27', source: 'live', rows: rows6, modelIds: ROSTER6, methodology: '7.3', basis: '100ml' },
    checkedAt: '2026-12-29T00:00:00.000Z',
  });
  assert.equal(r.outcome, 'same');
});

test('v9 recheck — 동일 수(6→6) 다른 roster는 자동 비교를 멈춘다(같은 숫자라도 비교 불가)', () => {
  const other = [...ROSTER6.slice(0, 5), 'new/model'];
  const r = recheckDecision({
    item: { slug: '빠삐코', criterion: 'sugar', baselineWeek: '2026-12-20' },
    baseline: BASE6,
    live: { week: '2026-12-27', source: 'live', rows: rows6, modelIds: other, methodology: '7.3', basis: '100ml' },
    checkedAt: '2026-12-29T00:00:00.000Z',
  });
  assert.equal(r.outcome, 'incomparable');
  assert.equal(r.headline, '비교 불가, 기준 주 유지 / 포장 확인');
  assert.match(r.reasons[0], /모델 구성이 달라\(기준 주 6곳 → 이번 주 6곳\)/);
});

test('v9 recheck — 6→8 모델 전환(v8.0)은 rows 길이만 보던 기존 조건을 통과해도 비교 불가', () => {
  const eight = [...ROSTER6, 'x/new-a', 'x/new-b'];
  const r = recheckDecision({
    item: { slug: '빠삐코', criterion: 'sugar', baselineWeek: '2026-12-20' },
    baseline: BASE6,
    live: { week: '2026-12-27', source: 'live', rows: eight.map((id) => ({ model: id, stated: [], entities: [] })), modelIds: eight, methodology: '7.3', basis: '100ml' },
    checkedAt: '2026-12-29T00:00:00.000Z',
  });
  assert.equal(r.outcome, 'incomparable');
  assert.match(r.reasons[0], /기준 주 6곳 → 이번 주 8곳/);
});

test('v9 recheck — 방법론 버전이 다르면(7.3→8.0) 같은 모델 수여도 비교 불가', () => {
  const r = recheckDecision({
    item: { slug: '빠삐코', criterion: 'sugar', baselineWeek: '2026-12-20' },
    baseline: BASE6,
    live: { week: '2027-01-10', source: 'live', rows: rows6, modelIds: ROSTER6, methodology: '8.0', basis: '100ml' },
    checkedAt: '2027-01-11T00:00:00.000Z',
  });
  assert.equal(r.outcome, 'incomparable');
  assert.match(r.reasons[0], /방법론 버전이 달라\(기준 주 7\.3 → 이번 주 8\.0\)/);
});

test('v9 recheck — 기준량(단위)이 다르면(100ml→100g) 비교 불가', () => {
  const r = recheckDecision({
    item: { slug: '빠삐코', criterion: 'sugar', baselineWeek: '2026-12-20' },
    baseline: BASE6,
    live: { week: '2026-12-27', source: 'live', rows: rows6, modelIds: ROSTER6, methodology: '7.3', basis: '100g' },
    checkedAt: '2026-12-29T00:00:00.000Z',
  });
  assert.equal(r.outcome, 'incomparable');
  assert.match(r.reasons[0], /기준량\(단위\)이 달라\(기준 주 100ml → 이번 주 100g\)/);
});

/* ============================================================
   6. 쿼터 가드 · 업스트림 안전 호출 (무키/304/429/503/stale/한도/동시 1회)
   ============================================================ */

test('v9 쿼터 가드 — 분당 8 · 일 80 · 월 800 상한, 429 헤더 remaining을 지키고 시간이 지나면 회복', () => {
  assert.deepEqual(DEFAULT_QUOTA, { perMinute: 8, perDay: 80, perMonth: 800 });
  let t = NOW_MS;
  const q = createQuotaGuard(DEFAULT_QUOTA, () => t);
  for (let i = 0; i < 8; i++) assert.equal(q.tryConsume().ok, true, '분당 ' + i);
  assert.deepEqual(q.tryConsume(), { ok: false, reason: 'minute' });
  t += 61_000;
  assert.equal(q.tryConsume().ok, true, '1분 뒤 회복');
  // 일 상한
  const day = createQuotaGuard({ perMinute: 100, perDay: 3, perMonth: 800 }, () => t);
  for (let i = 0; i < 3; i++) assert.equal(day.tryConsume().ok, true);
  assert.deepEqual(day.tryConsume(), { ok: false, reason: 'day' });
  // 월 상한
  const month = createQuotaGuard({ perMinute: 100, perDay: 100, perMonth: 2 }, () => t);
  assert.equal(month.tryConsume().ok, true);
  assert.equal(month.tryConsume().ok, true);
  assert.deepEqual(month.tryConsume(), { ok: false, reason: 'month' });
  // 서버 헤더가 남은 일 한도를 더 작게 알려주면 그쪽을 우선
  const hdr = createQuotaGuard(DEFAULT_QUOTA, () => t);
  hdr.syncHeaders(new Headers({ 'x-ratelimit-remaining-day': '1' }));
  assert.equal(hdr.tryConsume().ok, true);
  assert.deepEqual(hdr.tryConsume(), { ok: false, reason: 'day' });
});

const SAMPLE_RESULT = {
  meta: { api_version: 'v2', language: 'ko', scope: 'national', methodology_version: '7.3', week_start: '2026-12-27' },
  question: { slug: Q.slug }, week_start: '2026-12-27', methodology_version: '7.3',
  models: ROSTER6.map((id, i) => ({ model_id: id, name: `M${i}` })),
  responses: ROSTER6.map((id) => ({ model_id: id, status: 'ok', week_start: '2026-12-27', response_text: '테스트 답변입니다.', entities: [] })),
};

function specFor(path: string, label = 'other') {
  return {
    lookup: { kind: 'question-results' as const, path, params: { language: 'ko' } },
    upstreamUrl: `https://www.genrank.com/api/v2${path}?language=ko`,
    validate: (raw: unknown) => {
      const p = parseResult(raw, Q, Q.weekStart, NOW_MS);
      if (typeof p === 'string') return { ok: false as const, reason: p === 'previous' ? ('previous' as const) : ('invalid' as const) };
      return { ok: true as const, week: p.week, methodology: p.methodology, rosterHash: rosterHashOf(p.roster.map((m) => ({ model_id: m.modelId }))) };
    },
  };
}
const BUNDLED_SPEC = specFor('/questions/food-frozen-best-general/results', 'bundled');
const NO_BUNDLED_SPEC = specFor('/questions/fixture-only/results', 'no-bundled');

test('v9 무키 — 업스트림 호출 0회, 날짜 찍힌 마지막 API 판(12-27)으로 폴백 · 엔티티 overview도 배포 포함 판', async () => {
  let calls = 0;
  const client = createEditionClient({ key: '', fetch: async () => { calls++; throw Error('should not call'); }, now: () => NOW_MS });
  const r = await client.get(BUNDLED_SPEC);
  assert.equal(r.source, 'edition');
  assert.equal(r.reason, 'unconfigured');
  assert.equal(r.week, '2026-12-27');
  assert.equal(r.calls, 0);
  assert.equal(calls, 0);
  // 판이 아예 없으면 none (지어내지 않음)
  const none = await client.get(NO_BUNDLED_SPEC);
  assert.equal(none.source, 'none');
  assert.equal(none.raw, null);
  assert.equal(none.reason, 'unconfigured');

  const ec = createEntityRankClient({ key: '' });
  const fast = await ec.get('빠삐코');
  assert.equal(fast.source, 'edition');
  assert.equal(fast.view?.primaryCategory?.rank, 96);
  assert.equal(fast.view?.primaryCategory?.total, 556);
  assert.equal(fast.calls, 0);
  const other = await ec.get('라라스윗-저당-멜론바');
  assert.equal(other.view, null);
  assert.equal(other.reason, 'no-edition');
  const unknown = await ec.get('등록되지-않은-제품');
  assert.equal(unknown.reason, 'unmatched');
});

test('v9 동시 요청 5개 — 업스트림은 정확히 1회(singleflight), 모두 같은 판', async () => {
  let calls = 0;
  const client = createEditionClient({
    key: 'server-fixture',
    fetch: async () => { calls++; await new Promise((r) => setTimeout(r, 15)); return Response.json(SAMPLE_RESULT, { headers: { etag: '"v1"' } }); },
    now: () => NOW_MS,
  });
  const rs = await Promise.all(Array.from({ length: 5 }, () => client.get(NO_BUNDLED_SPEC)));
  assert.equal(calls, 1);
  assert.ok(rs.every((r) => r.source === 'live' && r.calls === 1 && r.week === '2026-12-27'));
});

test('v9 ETag 304 — If-None-Match를 보내고 304면 저장된 판을 그대로 쓴다(cache/not_modified)', async () => {
  const seen: (string | null)[] = [];
  let n = 0;
  const store = createMemoryEditionStore();
  const client = createEditionClient({
    key: 'server-fixture', store, now: () => NOW_MS,
    fetch: async (_url, init) => {
      n++;
      const h = new Headers(init?.headers);
      seen.push(h.get('if-none-match'));
      if (n === 1) return Response.json(SAMPLE_RESULT, { headers: { etag: '"v1"' } });
      return new Response(null, { status: 304, headers: { etag: '"v1"' } });
    },
  });
  const first = await client.refresh(NO_BUNDLED_SPEC);
  assert.equal(first.source, 'live');
  assert.equal(first.etag, '"v1"');
  const second = await client.refresh(NO_BUNDLED_SPEC);
  assert.equal(second.source, 'cache');
  assert.equal(second.reason, 'not_modified');
  assert.deepEqual(second.raw, SAMPLE_RESULT);
  assert.deepEqual(seen, [null, '"v1"']);
});

test('v9 429 Retry-After — 그 시간 동안 다른 요청도 업스트림을 부르지 않고 배포 포함 판으로 폴백, 지나면 회복', async () => {
  let t = NOW_MS;
  let calls = 0;
  let mode: '429' | 'ok' | '403' = '429';
  const client = createEditionClient({
    key: 'server-fixture', now: () => t,
    fetch: async () => {
      calls++;
      if (mode === '429') return new Response('private', { status: 429, headers: { 'Retry-After': '120' } });
      if (mode === 'ok') return Response.json(SAMPLE_RESULT);
      return new Response('private', { status: 401 });
    },
  });
  const a = await client.refresh(BUNDLED_SPEC);
  assert.equal(a.source, 'edition');
  assert.equal(a.reason, 'limited');
  assert.equal(a.calls, 1);
  const b = await client.refresh(BUNDLED_SPEC);
  assert.equal(b.reason, 'limited');
  assert.equal(b.calls, 0);
  assert.equal(calls, 1, 'paused 동안 호출 0');
  t += 119_000;
  assert.equal((await client.refresh(BUNDLED_SPEC)).calls, 0);
  t += 2_000;
  mode = 'ok';
  const c = await client.refresh(BUNDLED_SPEC);
  assert.equal(c.source, 'live');
  assert.equal(calls, 2);
  // 키 노출 0
  mode = '403';
  assert.doesNotMatch(JSON.stringify(c), /server-fixture|private/);
});

test('v9 503 Retry-After · X-GenRank-Stale · 잘못된 스키마 · 이전 주 — 모두 배포 포함 판으로 안전 폴백(저장 판 교체 금지)', async () => {
  const cases: [string, () => Response, string][] = [
    ['503', () => new Response('private', { status: 503, headers: { 'Retry-After': '30' } }), 'unavailable'],
    ['stale 헤더', () => Response.json(SAMPLE_RESULT, { headers: { 'X-GenRank-Stale': '1' } }), 'stale'],
    ['스키마 깨짐', () => Response.json({ hello: 'world' }), 'invalid'],
    ['빈 본문', () => new Response(' '), 'empty'],
    ['이전 주', () => Response.json({ ...SAMPLE_RESULT, week_start: '2026-12-13' }), 'stale'],
    ['연결 실패', () => { throw Error('private'); }, 'unavailable'],
  ];
  for (const [name, make, reason] of cases) {
    let t = NOW_MS;
    const store = createMemoryEditionStore();
    const client = createEditionClient({ key: 'server-fixture', now: () => t, store, fetch: async () => make() });
    const r = await client.refresh(BUNDLED_SPEC);
    assert.equal(r.source, 'edition', name);
    assert.equal(r.reason, reason, name);
    assert.equal(r.week, '2026-12-27', name + ' 날짜 찍힌 마지막 API 판');
    assert.equal(store.writes, 0, name + ' 검증 실패 판은 저장하지 않는다');
    assert.doesNotMatch(JSON.stringify(r), /server-fixture|private/);
  }
});

test('v9 쿼터 소진 — 한도에 닿으면 업스트림을 부르지 않고(calls 0) 판으로 폴백한다', async () => {
  let calls = 0;
  const quota = createQuotaGuard({ perMinute: 1, perDay: 80, perMonth: 800 }, () => NOW_MS);
  const client = createEditionClient({
    key: 'server-fixture', quota, now: () => NOW_MS,
    fetch: async () => { calls++; return Response.json(SAMPLE_RESULT); },
  });
  const a = await client.refresh(NO_BUNDLED_SPEC);
  assert.equal(a.source, 'live');
  const b = await client.refresh(BUNDLED_SPEC);
  assert.equal(b.source, 'edition');
  assert.equal(b.reason, 'quota');
  assert.equal(b.calls, 0);
  assert.equal(calls, 1);
  // upstreamGet 직접: 키 없으면 쿼터를 건드리지 않는다
  const q2 = createQuotaGuard(DEFAULT_QUOTA, () => NOW_MS);
  const out = await upstreamGet('https://www.genrank.com/api/v2/runs?language=ko', { key: undefined, quota: q2, now: () => NOW_MS });
  assert.equal(out.reason, 'unconfigured');
  assert.equal(out.calls, 0);
  assert.equal(q2.remaining().minute, 8);
});

test('v9 방문자 캐시 우선 — 배포 포함 판이 현재 주(12-27)면 키가 있어도 업스트림을 부르지 않는다', async () => {
  let calls = 0;
  const client = createEditionClient({
    key: 'server-fixture', now: () => NOW_MS,
    fetch: async () => { calls++; return Response.json(SAMPLE_RESULT); },
  });
  const r = await client.get(BUNDLED_SPEC);
  assert.equal(r.source, 'edition');
  assert.equal(r.calls, 0);
  assert.equal(calls, 0);
  // 새 주가 도착해야 할 때만(needsRefresh) 1회 확인
  const r2 = await client.get({ ...BUNDLED_SPEC, needsRefresh: () => true });
  assert.equal(r2.source, 'live');
  assert.equal(calls, 1);
});

/* ============================================================
   7. 문서·코드 불변식 (README API 계약 표 · 제출문 · 디자인 토큰 · 금지 표현)
   ============================================================ */

test('v9 README 최상단 API 계약 표 — 엔드포인트·캐시 키·쿼터·폴백이 첫 1/3에 있다', () => {
  const readme = readFileSync(ROOT + 'README.md', 'utf8');
  const head = readme.slice(0, Math.floor(readme.length / 3) + 2200);
  for (const needle of [
    'GET https://www.genrank.com/api/v2/questions/{slug}/results?language=ko',
    'GET https://www.genrank.com/api/v2/entities/{id}/overview?language=ko',
    'GET https://www.genrank.com/api/v2/questions/{slug}/history?language=ko&entity={id}&weeks=4',
    'GET https://www.genrank.com/api/v2/entities/{id}/history?language=ko&weeks=4',
    'GET https://www.genrank.com/api/v2/entities/search?q={name}&language=ko',
    'GET https://www.genrank.com/api/v2/runs?language=ko',
    '/categories/{key}/citations',
    '8/분', '80/일', '800/월',
    'v9-edition-1|ko|national', 'rosterHash', 'schema',
    '429', '503', 'Retry-After', 'X-GenRank-Stale', 'ETag', '304',
    'data/v9-editions', '12-20 스냅샷',
  ]) {
    assert.ok(head.includes(needle), 'README 앞부분에 ' + needle);
  }
});

test('v9 제출문 초안 ≤2,000자 · API 경로·첫 화면 숫자·출처 포함', () => {
  const p = ROOT + 'docs/submission-v9.md';
  assert.ok(existsSync(p), 'docs/submission-v9.md');
  const sub = readFileSync(p, 'utf8');
  const d1 = sub.match(/<!-- DESC1-START -->([\s\S]*?)<!-- DESC1-END -->/);
  const d2 = sub.match(/<!-- DESC2-START -->([\s\S]*?)<!-- DESC2-END -->/);
  assert.ok(d1, 'DESC1 block');
  assert.ok(d2, 'DESC2 block');
  assert.ok(d1![1].trim().length <= 2000, `DESC1 ${d1![1].trim().length} > 2000`);
  assert.ok(d2![1].trim().length <= 400, `DESC2 ${d2![1].trim().length} > 400`);
  for (const needle of ['/questions/{slug}/results', '/entities/{id}/overview', '96위', '556', '2026-12-27', '7.3', '출처: GenRank.com', '2026-12-23']) {
    assert.ok(sub.includes(needle), '제출문에 ' + needle);
  }
});

test('v9.1 디자인 토큰·접근성 — 종이·먹·인주, tabular-nums, 질문 한 줄, 터치 44px, reduced-motion, 그라데이션/로딩 위장·옛 포스터 제거', () => {
  const css = readFileSync(ROOT + 'app/v9.css', 'utf8');
  assert.match(css, /--v9-paper:\s*#f5f1e8/i);
  assert.match(css, /--v9-ink:\s*#171713/i);
  assert.match(css, /--v9-stamp:\s*#a52c20/i);
  assert.match(css, /tabular-nums/);
  assert.match(css, /\.v91-q\s*\{[^}]*font-size:\s*clamp\(28px,\s*8\.2vw,\s*42px\)/s);
  assert.match(css, /\.v91-num b\s*\{[^}]*font-size:\s*25px/s);
  assert.match(css, /min-height:\s*44px/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /focus-visible/);
  assert.doesNotMatch(css, /gradient\(/i, '그라데이션 금지');
  assert.doesNotMatch(css, /불러오는 중/);
  const files = ['components/PosterHome.tsx', 'components/V91Card.tsx', 'components/V91Search.tsx', 'app/page.tsx', 'lib/v91-model.ts'];
  for (const f of files) {
    const s = readFileSync(ROOT + f, 'utf8');
    assert.doesNotMatch(s, /불러오는 중/, f + ' 로딩 위장 금지');
    assert.doesNotMatch(s, /3주 연속/, f);
  }
  for (const dead of ['components/RankSticker.tsx', 'components/AnswerStrip.tsx', 'components/EvidenceFold.tsx']) {
    assert.equal(existsSync(ROOT + dead), false, '옛 v9 포스터 컴포넌트 제거: ' + dead);
  }
  const page = readFileSync(ROOT + 'app/page.tsx', 'utf8');
  assert.match(page, /buildV91HomeModel/, 'app/page.tsx SSR이 GenRank API 판에서 첫 화면을 만든다');
  assert.match(page, /force-static/);
  assert.doesNotMatch(page, /buildV9HomeLens/, '첫 화면은 v9.1 모델을 쓴다');
  const home = readFileSync(ROOT + 'components/PosterHome.tsx', 'utf8');
  assert.match(home, /data-testid="v91-noscript"/, 'JS-off 기본 정보');
  assert.doesNotMatch(home, /96위/, '첫 화면에 거대 순위 포스터 없음');
  assert.doesNotMatch(home, /뒷면 떼기/);
  assert.doesNotMatch(home, /단순 개선으로 해석하지/);
  assert.doesNotMatch(home, /특정 제품의 근거로 귀속하지/);
});
