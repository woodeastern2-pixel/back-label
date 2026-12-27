/** v8.1 「기준을 바꾸면 유리한 후보가 바뀝니다」 — Run against a production build or BASE.
 *  - 7경로×6크기 가로 넘침 0 · 첫 HTML '불러오는 중' 0 · 키 노출 0 · 미등록 slug 404 · 1,413 링크 회귀 0
 *  - 390×844 첫 폴드: 설명 한 줄 · 기준 탭 3개 · 빈칸 2개 · (뒤집은 뒤) 결정 CTA가 화면 안에 있다
 *  - 기준 탭으로 당류(B) → 열량(A) 역전 · 날짜 3분리 라벨 · 지난 주 0/6 → 이번 주 2/6 · 정직 사례
 *  - 저장 → 내 결정 카드(첫 화면) → 새로고침 유지
 *   BASE=https://back-label.amplify.app REQUIRE_LIVE=1 node scripts/verify-v8_1.mjs
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import sharp from 'sharp';
import snapshot from '../data/snapshot.json' with { type: 'json' };

const port = process.env.PORT || '3187';
const base = process.env.BASE || 'http://127.0.0.1:' + port;
const out = process.env.VERIFY_OUT || '.cache/v8_1';
const sizes = [[320, 720], [360, 800], [390, 844], [430, 932], [1280, 800], [1440, 900]];
const paths = ['/', '/scan', '/facts', '/p', '/p/불닭볶음면', '/q/food-frozen-best-general', '/basket'];
const origin = process.env.NEXT_PUBLIC_SITE_URL || 'https://back-label.amplify.app';
const api = '/api/genrank/food-frozen-best-general';
const FOLD_W = 390;
const FOLD_H = 844;
const stats = { base, capturedAt: new Date().toISOString(), views: [], images: [], checks: [] };
const errors = [];
let server, browser;
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const log = (msg) => { console.log(msg); stats.checks.push(msg); };

async function capture(page, name) {
  await sharp(await page.screenshot({ animations: 'disabled' })).png().toFile(out + '/' + name + '.png');
}
async function ready() {
  if (process.env.BASE) return;
  server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', port], {
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw Error('Next server exited');
    if (await fetch(base + '/robots.txt').then((r) => r.ok).catch(() => false)) return;
    await delay(200);
  }
  throw Error('Next server startup timed out');
}

try {
  await mkdir(out, { recursive: true });
  await ready();
  browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--disable-dev-shm-usage'] });
  const page = await browser.newPage({ locale: 'ko-KR', reducedMotion: 'reduce' });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (e) => { if (e.type() === 'error') errors.push(e.text().slice(0, 150)); });
  page.on('request', (req) => {
    if (/^https?:/.test(req.url()) && (new URL(req.url()).origin !== base || req.method() !== 'GET')) {
      errors.push(req.method() + ' ' + req.url().split('?')[0]);
    }
  });
  const test = (id) => page.getByTestId(id);
  const waitLive = async (pg, id = 'discovery-live') => {
    await pg.waitForFunction(
      (tid) => /실시간 조회|최근 정상 조회/.test(document.querySelector(`[data-testid="${tid}"]`)?.textContent || ''),
      id,
      { timeout: 15000 },
    );
  };
  const openTools = async () => {
    const isOpen = await page.evaluate(() => document.querySelector('[data-testid="more-tools"]')?.hasAttribute('open'));
    if (!isOpen) await test('more-toggle').click();
    await delay(200);
  };

  // ---------- API ----------
  const summary = await (await fetch(base + api)).json();
  assert.equal(summary.slug, 'food-frozen-best-general');
  assert.ok(summary.rows.length > 0);
  assert.ok(summary.week >= snapshot.meta.measuredWeek);
  assert.equal((await fetch(base + '/api/genrank/not-in-catalog')).status, 404);
  assert.doesNotMatch(JSON.stringify(summary), /GENRANK_API_KEY|Bearer |grk_/);
  assert.ok(summary.rows.every((r) => r.quotes && typeof r.quotes === 'object' && r.snippets && typeof r.snippets === 'object' && !('text' in r)), 'v7 API row shape 유지');
  assert.ok(summary.rows.every((r) => r.entityMeta && typeof r.entityMeta === 'object'), 'v8.1 entityMeta 포함');
  assert.ok('kcal' in summary.baseline && 'sweetener' in summary.baseline && 'origin' in summary.baseline, 'baseline 확장 유지');
  log('주간 조회 ' + [summary.source, summary.week, summary.rows.length, summary.reason].filter(Boolean).join(' · '));
  if (process.env.REQUIRE_LIVE === '1') assert.ok(['cache', 'live'].includes(summary.source) && !summary.reason, 'GenRank 인증 및 최신 응답 확인 필요');

  // ---------- 7경로 × 6크기 ----------
  for (const path of paths) {
    const response = await page.goto(base + path, { waitUntil: 'networkidle', timeout: 60000 });
    assert.ok(response.ok(), path);
    const html = await response.text();
    assert.doesNotMatch(html, /불러오는 중/, 'first HTML loading text ' + path);
    assert.ok(html.includes('출처: GenRank.com'), 'SSR 출처 ' + path);
    assert.doesNotMatch(html, /GENRANK_API_KEY|grk_|back-label\.amplifyapp\.com/);
    assert.equal(await page.locator('header.site-header .site-source').innerText(), '출처: GenRank.com');
    assert.ok(await page.locator('header.site-header .site-source').isVisible());
    const canonical = await page.locator('link[rel=canonical]').getAttribute('href');
    assert.equal(decodeURI(new URL(canonical).href), origin + path);
    const og = new URL(await page.locator('meta[property="og:image"]').first().getAttribute('content'));
    assert.equal(og.origin, origin);
    const png = await fetch(base + og.pathname + og.search);
    assert.equal(png.status, 200);
    assert.match(png.headers.get('content-type'), /^image\/png/);
    const bytes = Buffer.from(await png.arrayBuffer());
    const { width, height } = await sharp(bytes).metadata();
    assert.deepEqual([width, height], [1200, 630]);
    stats.images.push({ path, image: og.pathname + og.search, width, height });
    log(path + ' · SSR 출처, canonical, 1200×630 PNG, 첫 HTML에 불러오는 중 0건');

    if (path === '/p') {
      const originals = await page.locator('.product-table a.question-source').evaluateAll((ls) =>
        ls.map((l) => [decodeURIComponent(l.closest('tr').querySelector('.pname').pathname.split('/').at(-1)), l.href]),
      );
      const links = new Map(originals);
      for (const p of snapshot.products) assert.equal(links.get(p.slug), 'https://www.genrank.com/ko-kr/q/' + (p.quote?.questionSlug ?? p.questions[0]));
      log('제품별 실제 질문 링크 ' + links.size + '개');
    }
    if (path === '/facts') {
      const links = await page.locator('.question-source').evaluateAll((ls) => ls.map((l) => l.href));
      for (const q of snapshot.questions) assert.ok(links.includes(q.genrankUrl));
      log('질문 원문 ' + snapshot.questions.length + '개');
    }
    if (path === '/') {
      // v8.1 — 첫 HTML(SSR)에는 기준 주(2026-12-20) 스냅샷만. 이번 주 실시간 문구·불러오는 중 문구 없음
      for (const needle of [
        '뒤집으면', '내 선택이 달라진다',
        '기준을 바꾸면 유리한 후보가 바뀝니다 — AI 추천이 아니라 내 기준 값 비교.',
        '17.69~20g', '4.29g', '123~125kcal', '143kcal',
        '식약처 DB 기준일 2026-12-23', '비교 기준 주 2026-12-20',
        '기준 주 2026-12-20 스냅샷 · GenRank.com API',
        '내 결정 카드 — 아직 저장한 결정이 없습니다',
        'AI 6곳 중', '감미료 이름 1/6', '알룰로스',
        'data-source="snapshot"', '스냅샷 기준일', 'GenRank 원문 질문 보기',
      ]) {
        assert.ok(html.includes(needle), 'SSR 홈에 ' + needle);
      }
      assert.ok(!html.includes('실시간 조회 2026-12-27'), '첫 HTML에 이번 주 실시간 문구가 없어야 한다');
      assert.ok(!html.includes('0회 추천') && !html.includes('전체 최신화'), '금지 문구 없음');
      log('홈 첫 HTML SSR — 기준 주 2026-12-20 스냅샷 · 식약처 DB 기준일 2026-12-23 · 기준 역전 카피 · 결정 카드 빈 상태');
      await capture(page, 'ssr-home-390');
    }

    for (const [w, h] of sizes) {
      await page.setViewportSize({ width: w, height: h });
      if (path === '/') {
        // 첫 진입 상태(모바일 접힘 / 데스크톱 펼침)를 보려면 그 크기에서 새로 연다
        await page.goto(base + '/', { waitUntil: 'networkidle' });
        await delay(250);
      }
      await page.evaluate(async () => { await document.fonts.ready; window.scrollTo({ top: 0, behavior: 'instant' }); });
      await delay(100);
      const metrics = await page.evaluate(() => {
        const rect = (id) => document.querySelector('[data-testid="' + id + '"]')?.getBoundingClientRect();
        const y = (id) => Math.round(rect(id)?.bottom || 0);
        const t = (id) => rect(id);
        return {
          overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth),
          toggleBottom: y('more-toggle'),
          toggleHeight: Math.round(t('more-toggle')?.height || 0),
          searchBottom: y('home-search'),
          toolsOpen: Boolean(document.querySelector('[data-testid="more-tools"]')?.hasAttribute('open')),
          critMinHeight: Math.min(
            ...['criterion-sugar', 'criterion-kcal', 'criterion-sweetener'].map((id) => Math.round(t(id)?.height || 0)),
          ),
        };
      });
      stats.views.push({ path, w, h, ...metrics });
      assert.equal(metrics.overflow, 0, path + ' 가로 넘침 ' + w);
      if (path === '/') {
        if (w <= 430) {
          // 모바일: 검색·예시는 접힘(토글 44px), 기준 탭 44px
          assert.equal(metrics.toolsOpen, false, '모바일 검색 접힘 ' + w);
          assert.ok(metrics.toggleBottom > 0 && metrics.toggleBottom < h, '검색 토글 첫 화면 ' + w);
          assert.ok(metrics.toggleHeight >= 44, '토글 터치 44px ' + w + ' ' + metrics.toggleHeight);
          assert.ok(metrics.critMinHeight >= 44, '기준 탭 터치 44px ' + w + ' ' + metrics.critMinHeight);
        } else {
          // 데스크톱: 검색·예시 펼침
          assert.equal(metrics.toolsOpen, true, '데스크톱 검색 펼침 ' + w);
          assert.ok(metrics.searchBottom > 0 && metrics.searchBottom < h, '검색창 첫 화면 ' + w);
        }
      }
    }
    await page.setViewportSize({ width: 1280, height: 800 });
  }

  // ---------- 390×844 첫 폴드: 설명 한 줄 · 기준 탭 3개 · 빈칸 2개 · 뒤집은 뒤 결정 CTA ----------
  await page.setViewportSize({ width: FOLD_W, height: FOLD_H });
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await test('discovery-live').waitFor();
  if (process.env.REQUIRE_LIVE === '1') await waitLive(page);
  await delay(400);

  assert.equal(await test('criterion-sugar').innerText(), '당류 표기 확인');
  assert.equal(await test('criterion-kcal').innerText(), '열량 확인');
  assert.equal(await test('criterion-sweetener').innerText(), '감미료 확인');
  assert.equal(await test('criterion-sugar').getAttribute('aria-checked'), 'true');
  assert.equal((await test('v5-hero-sub').innerText()).trim(), '기준을 바꾸면 유리한 후보가 바뀝니다 — AI 추천이 아니라 내 기준 값 비교.');
  assert.equal(await test('more-tools').evaluate((el) => el.hasAttribute('open')), false, '390 첫 폴드는 검색 접힘');
  assert.equal(await test('hero-card-name').innerText(), '빠삐코');
  assert.equal(await test('pin-b-name').innerText(), '라라스윗 저당 멜론바');

  const foldRect = async () => page.evaluate(() => {
    const b = (id) => document.querySelector('[data-testid="' + id + '"]')?.getBoundingClientRect();
    const v = (id) => { const r = b(id); return r ? { top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height), visible: r.width > 0 && r.height > 0 } : null; };
    return {
      vh: innerHeight, scrollY: Math.round(scrollY),
      copy: v('v5-hero-sub'), tabs: v('criterion-tabs'), sticker: v('sticker'), blankA: v('blank-a'), blankB: v('blank-b'),
      decision: v('decision'), change: v('decision-change'), keep: v('decision-keep'), hold: v('decision-hold'),
      card: v('my-decision-card'), empty: v('my-decision-empty'), lower: v('lower-banner'),
    };
  });
  const pre = await foldRect();
  assert.equal(pre.scrollY, 0, '첫 폴드 측정 전 스크롤 0');
  for (const k of ['copy', 'tabs', 'blankA', 'blankB', 'change', 'keep', 'hold']) {
    assert.ok(pre[k] && pre[k].visible, '첫 폴드에 보이는 ' + k);
    assert.ok(pre[k].bottom <= FOLD_H, `첫 폴드 안(뒤집기 전) ${k} bottom=${pre[k].bottom}`);
  }
  assert.ok(pre.empty && pre.empty.visible, '저장 전 빈 결정 카드 안내');
  assert.equal(await test('my-decision-card').count(), 0, '저장 전에는 결정 카드 없음');
  assert.equal(await test('reveal-a').isVisible(), false);
  assert.equal(await test('reveal-b').isVisible(), false);
  assert.equal(await test('decision-change').isDisabled(), true, '뒤집기 전 결정 버튼 잠금');
  log('390×844 첫 폴드(뒤집기 전) — 설명 한 줄 · 기준 탭 3개 · 빈칸 2개 · 결정 CTA 전부 화면 안(hold bottom ' + pre.hold.bottom + ')');

  // 빈칸 두 개 뒤집기
  await test('blank-a').click();
  await test('blank-b').click();
  assert.equal(await test('reveal-a').isVisible(), true);
  assert.equal(await test('reveal-b').isVisible(), true);
  const ra = await test('reveal-a').innerText();
  const rb = await test('reveal-b').innerText();
  assert.match(ra, /17\.69~20g/);
  assert.match(ra, /식약처 확인됨/);
  assert.match(ra, /100ml 기준 · 식약처 DB 3건 · 범위 · 식약처 DB 기준일 2026-12-23/);
  assert.match(rb, /4\.29g/);
  assert.match(rb, /식약처 확인됨/);
  assert.match(rb, /100ml 기준 · 식약처 DB 2건 · 식약처 DB 기준일 2026-12-23/);
  assert.match(await test('comparable-line').innerText(), /같은 질문 · GenRank\.com 2026-12-20 측정 · 식약처 공개 DB 정확 일치 · 100ml 기준 · 식약처 DB 기준일 2026-12-23/);
  assert.match(await test('open-question').innerText(), /아직 확인해야 할 질문/);
  assert.match(await test('open-question').innerText(), /빠삐코는 식약처 공개 DB 3건의 당류 값이 달라 17\.69~20g\(100ml\)/);

  const flipped = await foldRect();
  assert.ok(flipped.lower && flipped.lower.visible, '수치 낮은 쪽 배너');
  assert.match(await test('lower-line').innerText(), /당류 기준 수치가 낮은 쪽 → B · 라라스윗 저당 멜론바 \(4\.29g vs 17\.69~20g · 100ml\)/);
  assert.ok(await test('lower-b').isVisible(), '당류 기준 낮은 쪽 = B 강조');
  assert.equal(await test('lower-a').count(), 0);
  assert.equal(await test('hero-card').getAttribute('data-lower'), 'B');
  for (const k of ['change', 'keep', 'hold']) {
    assert.ok(flipped[k] && flipped[k].bottom <= FOLD_H, `첫 폴드 안(뒤집은 뒤) ${k} bottom=${flipped[k]?.bottom}`);
  }
  assert.equal(await test('decision-change').isDisabled(), false);
  await capture(page, 'v8_1-flipped-390');
  log('v8.1 — 빈칸 뒤집기: 17.69~20g vs 4.29g · 수치 낮은 쪽 B 강조 · 뒤집은 뒤 결정 CTA 첫 폴드 안(hold bottom ' + flipped.hold.bottom + ')');

  // 같은 질문·측정 주 GenRank 원문 인용
  await test('quotes-block').waitFor();
  const qa = await test('quote-a').innerText();
  const qb = await test('quote-b').innerText();
  assert.match(qa, /쭈쭈바 형태 \(뽕따, 빠삐코 등\)/);
  assert.match(qa, /Gemini 3\.5 Flash-Lite · GenRank\.com 2026-12-20 측정/);
  assert.match(qb, /라라스윗 저당 멜론바: 한 조사에서 조사한 12개 제품 중/);
  assert.match(qb, /Claude Haiku 5\.5 · GenRank\.com 2026-12-20 측정/);
  const rootQ = snapshot.questions.find((q) => q.slug === 'food-frozen-best-general');
  for (const id of ['hero-genrank', 'pair-genrank-a', 'pair-genrank-b', 'side-genrank-a', 'side-genrank-b', 'discovery-genrank']) {
    assert.equal(await test(id).getAttribute('href'), rootQ.genrankUrl, id + ' href');
  }

  // 기준 바꾸기 — 열량: 뒤집힘 유지 + 역전 강조 + 첫 폴드 안
  await test('criterion-kcal').click();
  assert.equal(await test('criterion-kcal').getAttribute('aria-checked'), 'true');
  assert.equal(await test('reveal-a').isVisible(), true, '기준을 바꿔도 뒤집힘 유지');
  assert.match(await test('reveal-a').innerText(), /123~125kcal/);
  assert.match(await test('reveal-b').innerText(), /143kcal/);
  assert.equal(await test('hero-card').getAttribute('data-reversed'), '1');
  assert.equal(await test('hero-card').getAttribute('data-lower'), 'A');
  const revText = await test('reversal-line').innerText();
  assert.match(revText, /기준을 바꾸면 유리한 후보가 바뀝니다/);
  assert.match(revText, /당류: B 라라스윗 저당 멜론바 4\.29g\(낮음\) → 열량: A 빠삐코 123~125kcal\(낮음\)/);
  assert.match(await test('lower-line').innerText(), /열량 기준 수치가 낮은 쪽 → A · 빠삐코 \(123~125kcal vs 143kcal · 100ml\)/);
  assert.ok(await test('lower-a').isVisible(), '열량 기준 낮은 쪽 = A 강조');
  assert.equal(await test('lower-b').count(), 0);
  assert.equal(await test('decision-change').isDisabled(), false);
  const kcal = await foldRect();
  for (const k of ['change', 'keep', 'hold']) {
    assert.ok(kcal[k] && kcal[k].bottom <= FOLD_H, `첫 폴드 안(열량 역전) ${k} bottom=${kcal[k]?.bottom}`);
  }
  await capture(page, 'v8_1-kcal-reversal-390');
  log('v8.1 — 열량 탭: 123~125kcal vs 143kcal · 낮은 쪽 B→A 역전 배너 · 뒤집힘 유지 · CTA 첫 폴드 안(hold bottom ' + kcal.hold.bottom + ')');

  // 감미료 — 공개 DB에 없음 → 직접 촬영 필요 + /scan?product=, 비교 불가 표시
  await test('criterion-sweetener').click();
  const swA = await test('reveal-a').innerText();
  const swB = await test('reveal-b').innerText();
  assert.match(swA, /직접 촬영 필요/);
  assert.match(swB, /대체당·감미료/);
  assert.match(await test('lower-line').innerText(), /표시하지 않습니다/);
  assert.equal(await test('hero-card').getAttribute('data-reversed'), '0');
  assert.equal(decodeURIComponent(await test('scan-link-a').getAttribute('href')), '/scan?product=빠삐코');
  assert.equal(decodeURIComponent(await test('scan-link-b').getAttribute('href')), '/scan?product=라라스윗-저당-멜론바');
  log('v8.1 — 감미료 기준: 직접 촬영 필요 → /scan?product= · 비교 불가(낮은 쪽 표시 안 함)');

  // 당류 복귀 → 후보 변경 → 이유 → 저장 → 내 결정 카드(첫 화면) → 새로고침 유지
  await test('criterion-sugar').click();
  await test('decision-change').click();
  const reasonVal = await test('decision-reason').inputValue();
  assert.match(reasonVal, /당류 4\.29g\(100ml\) 확인 · 후보 변경 → 라라스윗 저당 멜론바/);
  assert.match(await test('decision-headline').innerText(), /후보 변경 · 당류 표기 확인 후 라라스윗 저당 멜론바/);
  await test('decision-reason').fill('당류 4.29g(100ml) 보고 바꿈');
  await test('decision-save').click();
  await delay(200);
  assert.match(await test('decision-saved').innerText(), /장바구니에 저장됨 — 후보 변경 · 라라스윗 저당 멜론바 · 이유 “당류 4\.29g\(100ml\) 보고 바꿈”/);
  const basket = await page.evaluate(() => JSON.parse(localStorage.getItem('back-label:basket:v1') || '[]'));
  const savedItem = basket.find((x) => x.slug === '라라스윗-저당-멜론바');
  assert.ok(savedItem, 'basket에 결정 저장');
  assert.equal(savedItem.decision, 'change');
  assert.equal(savedItem.criterion, 'sugar');
  assert.equal(savedItem.reason, '당류 4.29g(100ml) 보고 바꿈');
  assert.equal(savedItem.savedWeek, '2026-12-20');
  await test('my-decision-card').waitFor({ timeout: 5000 });
  const cardText = await test('my-decision-card').innerText();
  assert.match(cardText, /내 결정 카드/);
  assert.match(cardText, /후보 변경 · 라라스윗 저당 멜론바/);
  assert.match(cardText, /기준: 당류 표기 확인 · 비교 기준 주 2026-12-20/);
  assert.match(cardText, /이유: “당류 4\.29g\(100ml\) 보고 바꿈”/);
  assert.equal(await test('my-decision-card-link').getAttribute('href'), '/basket');
  assert.equal(await test('my-decision-empty').count(), 0);
  // 저장 직후 스크롤을 맨 위로 올렸을 때 카드가 첫 화면에 보인다
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await delay(150);
  const savedFold = await foldRect();
  assert.ok(savedFold.card && savedFold.card.visible, '저장 뒤 내 결정 카드 보임');
  assert.ok(savedFold.card.top >= 0 && savedFold.card.bottom <= FOLD_H, `내 결정 카드가 첫 화면 안 bottom=${savedFold.card.bottom}`);
  await capture(page, 'v8_1-saved-card-390');
  await page.reload({ waitUntil: 'networkidle' });
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await test('my-decision-card').waitFor({ timeout: 10000 });
  assert.match(await test('my-decision-card').innerText(), /후보 변경 · 라라스윗 저당 멜론바/);
  assert.match(await test('decision-saved').innerText(), /후보 변경 · 라라스윗 저당 멜론바/);
  const reloadFold = await foldRect();
  assert.ok(reloadFold.card && reloadFold.card.bottom <= FOLD_H, `새로고침 뒤 내 결정 카드 첫 화면 bottom=${reloadFold.card?.bottom}`);
  log('v8.1 — 후보 변경·이유 저장 → 내 결정 카드 첫 화면(bottom ' + savedFold.card.bottom + ') → 새로고침 유지');
  await capture(page, 'v8_1-saved-reload-390');
  await page.getByTestId('my-decision-card-link').click();
  await test('basket-filled').waitFor({ timeout: 15000 });
  await delay(300);
  await capture(page, 'v8_1-basket-saved-390');
  await page.evaluate(() => localStorage.removeItem('back-label:basket:v1'));
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await test('discovery-live').waitFor();
  if (process.env.REQUIRE_LIVE === '1') await waitLive(page);
  await delay(300);

  // ---------- 2026-12-27 실시간 발견: 날짜 3분리 · 지난 주 0/6 → 이번 주 2/6 · 정직 사례 ----------
  const badgeText = await test('discovery-live').innerText();
  const liveWeek = badgeText.match(/\d{4}-\d{2}-\d{2}/)?.[0];
  assert.ok(liveWeek >= '2026-12-20', '측정 주 ' + badgeText);
  assert.equal(await page.locator('[data-testid="discovery-tiles"] li').count(), 5);
  assert.match(await test('discovery-headline').innerText(), /AI 6곳 중 — /);
  if (liveWeek !== '2026-12-20') {
    // 실시간(또는 최근 정상 조회) 새 주 — 출처 라인 · 변화 · 정직 사례
    assert.match(await test('discovery-source-line').innerText(), new RegExp(`^이번 주 ${liveWeek} (실시간 조회|최근 정상 조회) · GenRank\\.com API$`));
    assert.equal(await test('discovery-source-line').getAttribute('data-source'), await test('discovery-live').getAttribute('data-source'));
    assert.match(await test('discovery-headline').innerText(), /열량·당류 2\/6/);
    assert.match(await test('discovery-newer').innerText(), new RegExp('새 측정 ' + liveWeek));
    const ck = await test('change-kcal').innerText();
    const cs = await test('change-sugar').innerText();
    assert.match(ck, /지난 주 0\/6 → 이번 주 2\/6/);
    assert.match(ck, /말한 모델: Claude Haiku 5\.5 · GPT-6 Luna/);
    assert.match(ck, /당류는 3g, 열량은 150kcal/);
    assert.match(ck, /당류 8g·77kcal/);
    assert.match(cs, /지난 주 0\/6 → 이번 주 2\/6/);
    const honestText = await test('honest-빙그레-붕어싸만코-저당').innerText();
    assert.match(honestText, /빙그레 붕어싸만코 저당/);
    assert.match(honestText, /1개\(150mL\) 기준/);
    assert.match(honestText, /당류 3g/);
    assert.match(honestText, /열량 150kcal/);
    assert.match(honestText, /AI 말함 · Claude Haiku 5\.5/);
    assert.match(honestText, /식약처 DB 미수록/);
    assert.match(honestText, /직접 촬영 필요/);
    assert.equal(decodeURIComponent(await test('honest-scan-빙그레-붕어싸만코-저당').getAttribute('href')), '/scan?product=빙그레-붕어싸만코-저당');
    log('v8.1 — 이번 주 ' + liveWeek + ': 출처 라인 · 지난 주 0/6 → 이번 주 2/6 (열량·당류, 모델·원문) · 빙그레 붕어싸만코 저당 정직 사례');
  } else {
    assert.match(await test('discovery-source-line').innerText(), /^기준 주 2026-12-20 스냅샷 · GenRank\.com API$/);
    log('v8.1 — 기준 주 2026-12-20 스냅샷 표시(새 주 미도착)');
  }
  // 금지 문구 — 화면 어디에도 없다
  const bodyText = await page.locator('body').innerText();
  for (const bad of ['0회 추천', '전체 최신화', '식약처 실시간']) {
    assert.ok(!bodyText.includes(bad), '금지 문구 ' + bad);
  }
  await test('discovery-matrix').waitFor({ timeout: 15000 });
  assert.equal(await page.locator('[data-testid="discovery-matrix"] tbody tr').count(), 5);
  assert.match(await test('discovery-quotes').innerText(), /GenRank\.com/);
  assert.match(await test('discovery-db').innerText(), /식약처 확인됨/);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await capture(page, 'v8_1-home-390');
  await page.locator('#discovery').screenshot({ path: out + '/v8_1-discovery-live-390.png', animations: 'disabled' }).catch(() => {});

  // ---------- 만점 핵심 기능 회귀: 검색(접기 토글) → 비교 → 기기 내 OCR → 저장·재방문 ----------
  await page.setViewportSize({ width: FOLD_W, height: FOLD_H });
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await test('discovery-live').waitFor();
  await openTools();
  await test('home-search').fill('없는제품xyz');
  assert.match(await test('home-results').innerText(), /일치하는 제품이 없어요/);
  assert.match(await test('home-results').innerText(), /뒷면 사진으로 확인하기/);
  await test('home-search').fill('죠스바 제로');
  await test('home-result-죠스바-제로').click();
  assert.equal(await test('hero-card-name').innerText(), '죠스바 제로');
  await delay(300);
  if (!(await test('reveal-a').isVisible().catch(() => false))) {
    if ((await test('blank-a').getAttribute('aria-expanded')) !== 'true') await test('blank-a').click();
  }
  assert.match(await test('reveal-a').innerText(), /AI 빠뜨림/);
  assert.doesNotMatch(await test('reveal-a').innerText(), /\d+\s*(g|kcal|mg)\b/);
  assert.equal(await test('pin-b-name').innerText(), '돼지바 저당');
  log('v8.1 — 미매칭 제품 죠스바 제로: AI 빠뜨림 · 지어낸 수치 0 · 짝 돼지바 저당');
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await openTools();
  await test('home-search').fill('불닭볶음면');
  await test('home-result-불닭볶음면').click();
  await delay(600);
  assert.equal(await test('hero-card-name').innerText(), '불닭볶음면');
  assert.equal(await test('pin-b-name').innerText(), '농심 신라면');
  await test('criterion-kcal').click();
  await test('blank-a').click();
  const bulKcal = await test('reveal-a').innerText();
  assert.match(bulKcal, /AI 답변 값\s*530kcal/);
  assert.match(bulKcal, /379kcal/);
  assert.match(bulKcal, /100g 기준/);
  assert.equal(decodeURIComponent(await test('hero-card-cta').getAttribute('href')), '/scan?product=불닭볶음면');
  await test('hero-card-cta').click();
  await test('scan-selection').waitFor();
  assert.match(await test('scan-selection').innerText(), /불닭볶음면/);
  await test('scan-sample-clean').click();
  await test('scan-use-selection').waitFor({ timeout: 90000 });
  assert.equal(await test('scan-compared-product').count(), 0);
  await test('scan-use-selection').click();
  const db = await test('scan-compared-product').innerText();
  assert.match(db, /100g.*379 kcal.*5 g.*914 mg/);
  await page.locator('.scan-checks .product-save button').click();
  await page.locator('.scan-checks .product-save a').click();
  await test('basket-filled').waitFor();
  await page.reload({ waitUntil: 'networkidle' });
  assert.match(await test('basket-filled').innerText(), /불닭볶음면/);
  await test('basket-summary').waitFor();
  await test('basket-reason-불닭볶음면').fill('매운 라면 좋아해서');
  await delay(300);
  await page.reload({ waitUntil: 'networkidle' });
  await test('basket-summary').waitFor();
  assert.equal(await test('basket-reason-불닭볶음면').inputValue(), '매운 라면 좋아해서');
  const basketLink = page.locator('.basket-item .question-source').first();
  assert.equal(await basketLink.getAttribute('href'), 'https://www.genrank.com/ko-kr/q/instant-noodles-ready-meals-ko');
  log('v8.1 — 회귀: 빈 검색 · 죠스바 제로 · 불닭볶음면 100g 379kcal·5g·914mg · 기기 내 OCR · 장바구니 저장·재방문');
  await page.evaluate(() => localStorage.removeItem('back-label:basket:v1'));

  // ---------- 제품 상세 · 질문 화면 ----------
  await page.goto(base + '/p/' + encodeURIComponent('빠삐코'), { waitUntil: 'networkidle' });
  await test('product-live').waitFor({ timeout: 15000 });
  assert.match(await test('product-live').innerText(), /(실시간 조회|최근 정상 조회|스냅샷 기준일) \d{4}-\d{2}-\d{2}/);
  if (process.env.REQUIRE_LIVE === '1') {
    await waitLive(page, 'product-live');
    const liveAttr = await test('product-quote').getAttribute('data-live');
    if (liveAttr !== '1') {
      assert.match(await page.locator('.v7-pd-note').first().innerText(), /직접 언급한 답변이 없어 기준 주\(2026-12-20\) 인용을 유지/);
    }
  }
  assert.match(await test('product-genrank').innerText(), /GenRank 원문 질문 보기/);
  assert.equal(await test('product-genrank').getAttribute('href'), 'https://www.genrank.com/ko-kr/q/food-frozen-best-general');
  await page.goto(base + '/q/food-frozen-best-general', { waitUntil: 'networkidle' });
  await test('discovery-live').waitFor();
  if (process.env.REQUIRE_LIVE === '1') await waitLive(page);
  assert.equal(await page.locator('[data-testid="discovery-tiles"] li').count(), 5);
  assert.match(await test('discovery-headline').innerText(), /AI 6곳 중 — /);
  assert.match(await test('discovery-evidence').innerText(), /(감미료 이름|열량|당류|나트륨|원산지) \d\/6|이 질문의 응답 6개에는/);
  log('v8.1 — 제품 상세(실시간 인용 · GenRank 원문 링크) · 질문 화면(발견 SSR)');

  // ---------- 1280 홈 ----------
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await test('discovery-live').waitFor();
  await delay(400);
  await capture(page, 'v8_1-home-1280');
  // 320 · 430
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await delay(300);
  await capture(page, 'v8_1-home-320');
  await page.setViewportSize({ width: 430, height: 932 });
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await delay(300);
  await capture(page, 'v8_1-home-430');

  // ---------- /scan: 카메라 안내 · 보정 기본 꺼짐 · 손그림자 사진 160kcal · 귀리 ----------
  await page.setViewportSize({ width: FOLD_W, height: FOLD_H });
  await page.goto(base + '/scan', { waitUntil: 'networkidle' });
  assert.match(await test('scan-camera-help').innerText(), /카메라 권한이 거부되었거나 카메라가 없으면/);
  assert.equal(await test('scan-enhance').isChecked(), false);
  await capture(page, 'v8_1-scan-390');
  await test('scan-enhance').check();
  await test('scan-file-input').setInputFiles('docs/screenshots-ocr-stress/s03-hand-shadow.png');
  await test('scan-verdict').waitFor({ timeout: 90000 });
  assert.match(await test('scan-kcal-value').innerText(), /160/);
  assert.match(await test('scan-ingredients').innerText(), /귀리/);
  log('v8.1 — /scan 카메라 권한 안내 · 그림자 보정 기본 꺼짐 · 손그림자 160kcal·귀리');

  // ---------- API 실패 상태(스냅샷 폴백 + 오류 안내) ----------
  const errCtx = await browser.newContext({ locale: 'ko-KR', reducedMotion: 'reduce' });
  const errPage = await errCtx.newPage();
  await errPage.route('**/api/genrank/**', (route) => route.abort());
  await errPage.goto(base + '/', { waitUntil: 'domcontentloaded' });
  await errPage.getByTestId('discovery-note').waitFor({ timeout: 15000 });
  const noteText = await errPage.getByTestId('discovery-note').innerText();
  assert.match(noteText, /불러오지 못해|응답이 늦어|조회 한도/);
  assert.match(noteText, /다시 조회/);
  assert.equal(await errPage.getByTestId('discovery-live').getAttribute('data-source'), 'snapshot');
  assert.match(await errPage.getByTestId('discovery-live').innerText(), /스냅샷 기준일 2026-12-20/);
  assert.match(await errPage.getByTestId('discovery-source-line').innerText(), /^기준 주 2026-12-20 스냅샷 · GenRank\.com API$/);
  assert.match(await errPage.getByTestId('discovery-headline').innerText(), /AI 6곳 중/);
  assert.match(await errPage.getByTestId('discovery-evidence').innerText(), /알룰로스|에리스리톨/);
  // 실패하면 스티커의 이번 주 줄은 '불러오지 못해 기준 주 비교 유지'
  assert.match(await errPage.getByTestId('next-week-note').innerText(), /이번 주 응답을 불러오지 못해 기준 주 비교 유지/);
  await errCtx.close();
  log('v8.1 — API 실패 시 스냅샷 기준일 배지 + 오류 안내 + 다시 조회 + SSR 값 유지 · 스티커 기준 주 유지');

  assert.deepEqual(errors, []);
  log(stats.views.length + '개 화면(7경로×6크기) 가로 넘침 0 · 외부 요청, POST, 콘솔 오류 0');
  stats.ok = true;
  await writeFile(out + '/results.json', JSON.stringify(stats, null, 2) + '\n');
} finally {
  await browser?.close();
  server?.kill('SIGTERM');
}
