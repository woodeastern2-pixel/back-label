import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import results1227 from '../data/v9-editions/2026-12-27/results-food-frozen-best-general.json' with { type: 'json' };
import { buildV91HomeModel } from '../lib/v91-model';
import { extractNaturalMention, looksTruncated, uniqueDomains } from '../lib/v91-excerpt';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const NOW_MS = Date.parse('2026-12-29T10:00:00+09:00');
const BUILT = buildV91HomeModel(NOW_MS);
assert.ok(BUILT, 'v9.1 모델을 만들 수 있어야 한다');
const M = BUILT!;
const card = (slug: string) => M.cards.find((c) => c.slug === slug)!;

const RAW_BY_MODEL = new Map<string, string>();
for (const r of (results1227 as unknown as { responses: { model_id: string; response_text: string }[] }).responses) {
  RAW_BY_MODEL.set(r.model_id, r.response_text);
}

function normForMatch(s: string): string {
  return String(s ?? '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/* ============================================================
   1. 판 · 후보 3개 · 질문
   ============================================================ */

test('v9.1 판 — 2026-12-27 · 방법론 7.3 · AI 6곳 정상 응답 6개 · 실측 후보 카드 3개(순서 고정)', () => {
  assert.equal(M.week, '2026-12-27');
  assert.equal(M.methodology, '7.3');
  assert.equal(M.totalModels, 6);
  assert.equal(M.okModels, 6);
  assert.equal(M.dbDate, '2026-12-23');
  assert.deepEqual(
    M.cards.map((c) => c.slug),
    ['라라스윗-저당-멜론바', '구구콘', '상하목장-얼려먹는-아이스크림-밀크-초코'],
  );
  assert.equal(M.question.slug, 'food-frozen-best-general');
  assert.equal(M.question.text, '아이들 간식으로 좋은 아이스크림 추천해 줘');
  assert.equal(M.question.url, 'https://www.genrank.com/ko-kr/q/food-frozen-best-general');
  assert.deepEqual(M.rankExample, { productName: '빠삐코', rank: 96, total: 556, categoryName: '아이스크림 및 빙과' });
  assert.equal(M.catalog.products, 1413);
  assert.equal(M.catalog.questions, 57);
  assert.equal(M.catalog.answers, 342);
});

/* ============================================================
   2. 언급 수 · 점 6개 — 실제 응답 기준
   ============================================================ */

test('v9.1 언급 수 — 라라스윗 1/6(Claude Haiku 5.5) · 구구콘 1/6(Naver AI Tab) · 상하목장 2/6(Google AI Overviews·Naver AI Tab)', () => {
  const lala = card('라라스윗-저당-멜론바');
  assert.equal(lala.mentionCount, 1);
  assert.equal(lala.totalModels, 6);
  assert.deepEqual(lala.mentions.map((m) => [m.modelName, m.mentionRank]), [['Claude Haiku 5.5', 5]]);
  assert.equal(lala.dots.map((d) => (d.mentioned ? '●' : '○')).join(''), '●○○○○○');

  const gugu = card('구구콘');
  assert.equal(gugu.mentionCount, 1);
  assert.deepEqual(gugu.mentions.map((m) => [m.modelName, m.mentionRank]), [['Naver AI Tab', 4]]);
  assert.equal(gugu.dots.map((d) => (d.mentioned ? '●' : '○')).join(''), '○○○○●○');

  const sangha = card('상하목장-얼려먹는-아이스크림-밀크-초코');
  assert.equal(sangha.mentionCount, 2);
  assert.deepEqual(
    sangha.mentions.map((m) => [m.modelName, m.mentionRank]),
    [
      ['Google AI Overviews', 1],
      ['Naver AI Tab', 1],
    ],
  );
  assert.equal(sangha.dots.map((d) => (d.mentioned ? '●' : '○')).join(''), '○○○●●○');

  // 점 6개는 세 카드 모두 로스터 6곳과 1:1, 말한 모델 수 = mentionCount
  for (const c of M.cards) {
    assert.equal(c.dots.length, 6);
    assert.equal(c.dots.filter((d) => d.mentioned).length, c.mentionCount);
    assert.ok(c.dots.every((d) => d.status === 'ok'));
    assert.equal(c.mentions.length, c.mentionCount);
  }
  // 후보 외 제품(붕어싸만코 등)은 카드에 넣지 않는다 — 합산 금지
  const cardsJson = JSON.stringify(M.cards);
  assert.doesNotMatch(cardsJson, /붕어싸만코|빙그레|따옴바/);
});

/* ============================================================
   3. 식약처 공개 DB — exact만 숫자 · 맛 묶음은 정직하게
   ============================================================ */

test('v9.1 식약처 DB — exact만 숫자: 라라스윗 4.29 g·143 kcal·79 mg, 구구콘 11.88~12.12 g·188~191 kcal·31~36 mg, 상하목장은 exact=false → 맛별 상이 · 포장 확인', () => {
  const lala = card('라라스윗-저당-멜론바').db;
  assert.equal(lala.exact, true);
  assert.equal(lala.sugar, '4.29');
  assert.equal(lala.kcal, '143');
  assert.equal(lala.sodium, '79');
  assert.equal(lala.basis, '100ml');
  assert.equal(lala.date, '2026-12-23');
  assert.equal(lala.conflict, false);
  assert.equal(lala.notExactNote, null);

  const gugu = card('구구콘').db;
  assert.equal(gugu.exact, true);
  assert.equal(gugu.sugar, '11.88~12.12');
  assert.equal(gugu.kcal, '188~191');
  assert.equal(gugu.sodium, '31~36');
  assert.equal(gugu.basis, '100ml');
  assert.equal(gugu.conflict, true);
  assert.equal(gugu.notExactNote, null);

  const sangha = card('상하목장-얼려먹는-아이스크림-밀크-초코').db;
  assert.equal(sangha.exact, false);
  assert.equal(sangha.sugar, null);
  assert.equal(sangha.kcal, null);
  assert.equal(sangha.sodium, null);
  assert.equal(sangha.notExactNote, '맛별 상이 · 포장 확인');
  assert.equal(sangha.date, '2026-12-23');
});

/* ============================================================
   4. AI 원문 발췌 — 문장 중간 잘림 0 · 원문 부분 문자열
   ============================================================ */

test('v9.1 AI 원문 발췌 — 말줄임표 없이 완전한 문장/항목이고, 모든 문장이 실제 응답 원문의 부분 문자열이다', () => {
  for (const c of M.cards) {
    for (const m of c.mentions) {
      const raw = RAW_BY_MODEL.get(m.modelId);
      assert.ok(raw, 'matching response ' + m.modelId);
      assert.ok(m.excerpt.length >= 20, 'excerpt non-trivial: ' + m.excerpt);
      assert.equal(looksTruncated(m.excerpt), false, '잘린 발췌 금지: ' + m.excerpt);
      assert.doesNotMatch(m.excerpt, /…/, '말줄임표 금지: ' + m.excerpt);
      const norm = normForMatch(raw!);
      // 문단(공백) 또는 목록(·)으로 이은 각 단위가 원문에 그대로 있어야 한다
      const units = m.excerpt.split(/ · |(?<=[.!?])\s+/).map((u) => u.trim()).filter(Boolean);
      assert.ok(units.length > 0);
      for (const u of units) {
        const body = u.replace(/^[가-힣A-Za-z ]{2,8}:\s*/, '');
        assert.ok(norm.includes(body), `원문에 없는 문장(지어냄): ${body}`);
      }
    }
  }
  // 실제로 자연스러운 완전한 문장인지 대표 문장 확인
  assert.match(card('라라스윗-저당-멜론바').mentions[0].excerpt, /당알코올이 전혀 들어가지 않은 유일한 저당 아이스크림으로 확인됐습니다\./);
  assert.match(card('구구콘').mentions[0].excerpt, /구구콘이 잘 맞아요\.\s+오리지널 콘 제품으로, 냉동 보관하는 아이스크림입니다\.$/);
  assert.match(card('상하목장-얼려먹는-아이스크림-밀크-초코').mentions[0].excerpt, /유기농 원유로 만든 밀크맛과 유기농 귤·배 과즙 등을 사용한 주스 타입 스틱 제품/);
  assert.match(card('상하목장-얼려먹는-아이스크림-밀크-초코').mentions[1].excerpt, /스틱형 초코 아이스크림이에요\.\s+상품 정보에는 실온 보관으로/);
});

test('v9.1 발췌 함수 — 키워드가 없으면 빈 문자열 · 문단을 넘겨 자르지 않는다', () => {
  const raw = '## 소개\n첫 문장입니다. 둘째 문장입니다.\n\n## 다음\n다른 내용.';
  assert.equal(extractNaturalMention(raw, ['없는키워드']), '');
  const out = extractNaturalMention(raw, ['소개'], 10);
  // 상한이 짧아도 첫 단위를 중간에서 자르지 않는다
  assert.equal(out, '첫 문장입니다.');
  assert.equal(looksTruncated(out), false);
});

/* ============================================================
   5. 인용 도메인 중복 제거
   ============================================================ */

test('v9.1 인용 도메인 — 중복 제거(v.daum.net 2건 → 한 번) · 답변 인용 건수는 전체 기준', () => {
  const lala = card('라라스윗-저당-멜론바').mentions[0];
  assert.equal(lala.citationCount, 4);
  assert.deepEqual(lala.citationDomains, ['esquirekorea.co.kr', 'v.daum.net', 'm.news.nate.com']);
  assert.equal(new Set(lala.citationDomains).size, lala.citationDomains.length);

  const gugu = card('구구콘').mentions[0];
  assert.equal(gugu.citationCount, 7);
  assert.deepEqual(gugu.citationDomains, ['product.shopping.naver.com']);

  const sangha = card('상하목장-얼려먹는-아이스크림-밀크-초코');
  assert.equal(sangha.mentions[0].citationCount, 0);
  assert.deepEqual(sangha.mentions[0].citationDomains, []);
  assert.equal(sangha.mentions[1].citationCount, 7);
  assert.deepEqual(sangha.mentions[1].citationDomains, ['product.shopping.naver.com']);

  assert.deepEqual(uniqueDomains(['youtube.com', 'YouTube.com', 'youtube.com', 'a.com', '']), ['youtube.com', 'a.com']);
});

/* ============================================================
   6. 뉴스 인사이트 · 정직성
   ============================================================ */

test('v9.1 뉴스 인사이트 — 인용 26건 중 쇼핑·포털 18건(69.2%) · 질문 1개·2026-12-27 판 한정', () => {
  const n = M.news;
  assert.equal(n.total, 26);
  assert.equal(n.shoppingPortal, 18);
  assert.equal(n.shoppingPortalPct, 69.2);
  assert.equal(n.headline, '아이스크림 추천 AI 답변, 인용 항목 약 10건 중 7건이 쇼핑·포털');
  assert.match(n.detail, /쇼핑 9 · 포털 9 = 18건\(69\.2%\)/);
  assert.match(n.scopeNote, /질문 1개\(food-frozen-best-general\) · 2026-12-27 판 · 응답 6개 인용 26건 한정/);
});

test('v9.1 정직성 — 과장·추천 순위 표현 0, 빠삐코 96위/556은 ⓘ 예시로만 남긴다', () => {
  const all = JSON.stringify({ cards: M.cards, news: M.news });
  assert.doesNotMatch(all, /3곳이 추천|3곳 추천|추천 1위|1위 추천|0회 추천|연속 상승|3주 연속|건강 순위 \d|품질 순위 \d/);
  assert.ok(!M.cards.some((c) => c.slug === '빠삐코'), '첫 화면 카드에 빠삐코 순위 포스터 없음');
  assert.deepEqual(M.rankExample, { productName: '빠삐코', rank: 96, total: 556, categoryName: '아이스크림 및 빙과' });
});

/* ============================================================
   7. 제출문 · 화면 구조 · OG
   ============================================================ */

test('v9.1 제출문 docs/submission-v9_1.md — DESC1 ≤2,000자 · 첫 300자 안에 절대 URL · 핵심 수치·출처 포함', () => {
  const p = ROOT + 'docs/submission-v9_1.md';
  assert.ok(existsSync(p), 'docs/submission-v9_1.md');
  const sub = readFileSync(p, 'utf8');
  const d1 = sub.match(/<!-- DESC1-START -->([\s\S]*?)<!-- DESC1-END -->/);
  const d2 = sub.match(/<!-- DESC2-START -->([\s\S]*?)<!-- DESC2-END -->/);
  assert.ok(d1 && d2);
  assert.ok(d1![1].trim().length <= 2000, `DESC1 ${d1![1].trim().length}`);
  assert.ok(d2![1].trim().length <= 400, `DESC2 ${d2![1].trim().length}`);
  assert.ok(
    d1![1].trim().slice(0, 300).includes('https://www.genrank.com/ko-kr/q/food-frozen-best-general'),
    'URL within first 300 chars',
  );
  for (const needle of [
    'AI 6곳, 어떤 아이스크림을 말했을까?',
    '2026-12-27', '7.3', '2026-12-23', '출처: GenRank.com',
    '라라스윗 저당 멜론바', '4.29', '143', '구구콘', '11.88~12.12', '188~191',
    '상하목장', '맛별 상이 · 포장 확인', '/questions/{slug}/results', '/entities/{id}/overview',
  ]) {
    assert.ok(sub.includes(needle), '제출문에 ' + needle);
  }
});

test('v9.1 첫 화면 구조 — 질문 한 줄(주인공) · 다정한 한 줄 + ⓘ details · 검색·찍기 · 카드 3개 · noscript · 12-20 제거', () => {
  const home = readFileSync(ROOT + 'components/PosterHome.tsx', 'utf8');
  // v10 — 질문 한 줄 제목은 model.title(동적 선정 엔진이 판별 JSON에서 만든다). 홈에서는 'AI 6곳, 어떤 아이스크림을 말했을까?'.
  assert.match(home, /data-testid="v91-question">\s*\{model\.title\}/, '질문 한 줄이 주인공(model.title)');
  assert.match(home, /AI가 말한 횟수예요\. 건강 순위는 아니에요\./, '다정한 설명 한 줄');
  assert.match(home, /<details className="v91-info"/, 'ⓘ 토글(details) — 내용은 SSR DOM에 보존');
  assert.match(home, /data-testid="v91-info-body"/);
  assert.match(home, /내가 든 제품 찾기/);
  assert.match(home, /뒷면 찍기/);
  assert.match(home, /V91Search/);
  assert.match(home, /V91Card/);
  assert.match(home, /data-testid="v91-noscript"/);
  assert.match(home, /data-testid="v91-news-line"/);
  assert.doesNotMatch(home, /2026-12-20|12-20/);
  assert.doesNotMatch(home, /측정 응답 342/);

  const cardSrc = readFileSync(ROOT + 'components/V91Card.tsx', 'utf8');
  for (const needle of ['곳 중 ${card.mentionCount}곳', 'AI 답변 보기', '등장 순번은 답변 안 순서일 뿐 추천 1순위', '식약처 공개 DB', 'card.db.notExactNote', '내 목록에 담기', '내 목록 보기']) {
    assert.ok(cardSrc.includes(needle), 'V91Card: ' + needle);
  }
  const searchSrc = readFileSync(ROOT + 'components/V91Search.tsx', 'utf8');
  assert.match(searchSrc, /productPath\(slug\)/);
  assert.match(searchSrc, /href="\/scan"/);

  // 푸터에 12-20 날짜를 남기지 않는다(1280 하단 날짜 혼동 제거)
  const footer = readFileSync(ROOT + 'components/SiteFooter.tsx', 'utf8');
  assert.doesNotMatch(footer, /measuredWeek/);
  assert.doesNotMatch(footer, /2026-12-20/);

  // OG는 질문 한 줄 + 제품·점 6개·핵심 숫자만 — 옛 거대 순위 카드 제거
  const og = readFileSync(ROOT + 'lib/og.tsx', 'utf8');
  assert.match(og, /function V91Og/);
  assert.match(og, /function V91Dots/);
  assert.match(og, /AI가 말한 횟수예요\. 건강 순위는 아니에요\./);
  assert.doesNotMatch(og, /function V9Og/);
  assert.doesNotMatch(og, /96위/);
});
