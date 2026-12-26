/** v8 「뒤집으면 내 선택이 달라진다」 — Run against a production build or BASE. Capture real viewports, links, OCR, storage and OG images. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import sharp from 'sharp';
import snapshot from '../data/snapshot.json' with { type: 'json' };

const port = process.env.PORT || '3188';
const base = process.env.BASE || 'http://127.0.0.1:' + port;
const out = process.env.VERIFY_OUT || '.cache/v8';
const sizes = [[320, 720], [360, 800], [390, 844], [430, 932], [1280, 800], [1440, 900]];
const paths = ['/', '/scan', '/facts', '/p', '/p/불닭볶음면', '/q/food-frozen-best-general', '/basket'];
const origin = process.env.NEXT_PUBLIC_SITE_URL || 'https://back-label.amplify.app';
const api = '/api/genrank/food-frozen-best-general';
const stats = { base, capturedAt: new Date().toISOString(), views: [], images: [], checks: [] };
const errors = [];
let server, browser;
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const log = msg => { console.log(msg); stats.checks.push(msg); };
async function capture(page, name) {
  await sharp(await page.screenshot({ animations: 'disabled' })).png().toFile(out + '/' + name + '.png');
}
async function ready() {
  if (process.env.BASE) return;
  server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', port],
    { stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw Error('Next server exited');
    if (await fetch(base + '/robots.txt').then(r => r.ok).catch(() => false)) return;
    await delay(200);
  }
  throw Error('Next server startup timed out');
}
try {
  await mkdir(out, { recursive: true });
  await ready();
  browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--disable-dev-shm-usage'] });
  const page = await browser.newPage({ locale: 'ko-KR', reducedMotion: 'reduce' });
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', e => { if (e.type() === 'error') errors.push(e.text().slice(0, 150)); });
  page.on('request', req => {
    if (/^https?:/.test(req.url()) && (new URL(req.url()).origin !== base || req.method() !== 'GET')) errors.push(req.method() + ' ' + req.url().split('?')[0]);
  });
  const test = id => page.getByTestId(id);
  const waitLive = async (pg, id = 'discovery-live') => {
    await pg.waitForFunction((tid) => /실시간 조회|최근 정상 조회/.test(document.querySelector(`[data-testid="${tid}"]`)?.textContent || ''), id, { timeout: 15000 });
  };

  const summary = await (await fetch(base + api)).json();
  assert.equal(summary.slug, 'food-frozen-best-general');
  assert.ok(summary.rows.length > 0);
  assert.ok(summary.week >= snapshot.meta.measuredWeek);
  assert.equal((await fetch(base + '/api/genrank/not-in-catalog')).status, 404);
  assert.doesNotMatch(JSON.stringify(summary), /GENRANK_API_KEY|Bearer |grk_/);
  assert.ok(summary.rows.every(r => r.quotes && typeof r.quotes === 'object' && r.snippets && typeof r.snippets === 'object' && !('text' in r)), 'v7 API row shape 유지');
  assert.ok('kcal' in summary.baseline && 'sweetener' in summary.baseline && 'origin' in summary.baseline, 'baseline 확장 유지');
  log('주간 조회 ' + [summary.source, summary.week, summary.rows.length, summary.reason].filter(Boolean).join(' · '));
  if (process.env.REQUIRE_LIVE === '1') assert.ok(['cache', 'live'].includes(summary.source) && !summary.reason, 'GenRank 인증 및 최신 응답 확인 필요');

  for (const path of paths) {
    const response = await page.goto(base + path, { waitUntil: 'networkidle', timeout: 60000 });
    assert.ok(response.ok(), path);
    const html = await response.text();
    // v8 — 첫 HTML에 '불러오는 중' 0건 (LiveDiscovery SSR 포함)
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
      const originals = await page.locator('.product-table a.question-source').evaluateAll(ls => ls.map(l => [decodeURIComponent(l.closest('tr').querySelector('.pname').pathname.split('/').at(-1)), l.href]));
      const links = new Map(originals);
      for (const p of snapshot.products) assert.equal(links.get(p.slug), 'https://www.genrank.com/ko-kr/q/' + (p.quote?.questionSlug ?? p.questions[0]));
      log('제품별 실제 질문 링크 ' + links.size + '개');
    }
    if (path === '/facts') {
      const links = await page.locator('.question-source').evaluateAll(ls => ls.map(l => l.href));
      for (const q of snapshot.questions) assert.ok(links.includes(q.genrankUrl));
      log('질문 원문 ' + snapshot.questions.length + '개');
    }
    if (path === '/') {
      // v8 — 첫 HTML에 SSR 발견 데이터(실제 값·원문 인용·근거 문장)가 그대로 있다
      for (const needle of ['뒤집으면', '내 선택이 달라진다', '17.69~20g', '4.29g', '123~125kcal', '143kcal', 'AI 6곳 중', '감미료 이름 1/6', '알룰로스', 'data-source="snapshot"', '스냅샷 기준일', 'GenRank 원문 질문 보기']) {
        assert.ok(html.includes(needle), 'SSR 홈에 ' + needle);
      }
      assert.ok(html.includes('2026-12-20'), 'SSR 홈에 측정일');
      assert.match(html, /data-testid="discovery-evidence"/);
      log('홈 첫 HTML SSR — 실제 값(17.69~20g · 4.29g · 123~125kcal · 143kcal), 원문 인용(알룰로스), 근거 문장, 스냅샷 기준일 2026-12-20');

      // v8 — 기준 탭 3개
      assert.equal(await test('criterion-sugar').innerText(), '당류 표기 확인');
      assert.equal(await test('criterion-kcal').innerText(), '열량 확인');
      assert.equal(await test('criterion-sweetener').innerText(), '감미료 확인');
      assert.equal(await test('criterion-sugar').getAttribute('aria-checked'), 'true');

      // v8 — 검증된 실제 간식 두 개 + 같은 질문·측정 주·정확 일치 문구
      assert.equal(await test('hero-card-name').innerText(), '빠삐코');
      assert.equal(await test('pin-b-name').innerText(), '라라스윗 저당 멜론바');
      const rootQ = snapshot.questions.find(q => q.slug === 'food-frozen-best-general');
      for (const id of ['hero-genrank', 'pair-genrank-a', 'pair-genrank-b', 'discovery-genrank']) {
        assert.equal(await test(id).getAttribute('href'), rootQ.genrankUrl, id + ' href');
      }
      assert.match(await test('hero-week').innerText(), /2026-12-20/);
      assert.match(await test('comparable-line').innerText(), /같은 질문 · GenRank\.com 2026-12-20 측정 · 식약처 공개 DB 정확 일치 · 100ml 기준/);
      // 빈칸 — 뒤집기 전에는 뒷면 값이 보이지 않는다 (HTML에는 숨겨져 있음)
      assert.equal(await test('blank-a').isVisible(), true);
      assert.equal(await test('reveal-a').isVisible(), false);
      assert.equal(await test('reveal-b').isVisible(), false);
      assert.equal(await test('decision-change').isDisabled(), true, '뒤집기 전 결정 버튼 잠금');

      // 빈칸 탭 → 같은 질문·측정 주 GenRank 원문 인용 + 식약처 값
      await test('blank-a').click();
      await test('blank-b').click();
      assert.equal(await test('reveal-a').isVisible(), true);
      assert.equal(await test('reveal-b').isVisible(), true);
      const ra = await test('reveal-a').innerText();
      const rb = await test('reveal-b').innerText();
      assert.match(ra, /17\.69~20g/);
      assert.match(ra, /식약처 확인됨/);
      assert.match(ra, /100ml 기준 · 식약처 공개 DB 3건 · 값이 달라 범위로 표시/);
      assert.match(ra, /“쭈쭈바 형태 \(뽕따, 빠삐코 등\)/);
      assert.match(ra, /Gemini 3\.5 Flash-Lite · GenRank\.com 2026-12-20 측정/);
      assert.match(rb, /4\.29g/);
      assert.match(rb, /식약처 확인됨/);
      assert.match(rb, /라라스윗 저당 멜론바: 한 조사에서 조사한 12개 제품 중/);
      assert.match(rb, /Claude Haiku 5\.5 · GenRank\.com 2026-12-20 측정/);
      log('v8 — 빈칸 탭 뒤집기: 빠삐코 17.69~20g · 라라스윗 저당 멜론바 4.29g (100ml 기준 정확 일치) + 같은 질문 GenRank 원문 인용');

      // 스티커 하단 한 줄 — 아직 확인해야 할 질문 + 복사(보조)
      const oq = await test('open-question').innerText();
      assert.match(oq, /아직 확인해야 할 질문/);
      assert.match(oq, /빠삐코는 식약처 공개 DB 3건의 당류 값이 달라 17\.69~20g\(100ml\)/);
      assert.match(oq, /알레르기 표시와 감미료 이름은 공개 DB에 없어 라벨에서 확인해야 합니다/);
      await test('open-question-copy').click();
      await delay(200);
      assert.match(await test('copy-msg').innerText(), /복사/);

      // 기준 바꾸기 — 열량
      await test('criterion-kcal').click();
      assert.equal(await test('reveal-a').isVisible(), false);
      await test('blank-a').click();
      await test('blank-b').click();
      assert.match(await test('reveal-a').innerText(), /123~125kcal/);
      assert.match(await test('reveal-b').innerText(), /143kcal/);
      // 기준 바꾸기 — 감미료 → 직접 촬영 필요 + /scan?product=
      await test('criterion-sweetener').click();
      await test('blank-a').click();
      await test('blank-b').click();
      const swA = await test('reveal-a').innerText();
      const swB = await test('reveal-b').innerText();
      assert.match(swA, /직접 촬영 필요/);
      assert.match(swB, /대체당·감미료/);
      assert.match(swB, /직접 촬영 필요/);
      assert.equal(decodeURIComponent(await test('scan-link-a').getAttribute('href')), '/scan?product=빠삐코');
      assert.equal(decodeURIComponent(await test('scan-link-b').getAttribute('href')), '/scan?product=라라스윗-저당-멜론바');
      log('v8 — 기준 전환(열량 123~125kcal vs 143kcal · 감미료 직접 촬영 필요 → /scan?product=)');

      // 결정 → 이유와 함께 장바구니 저장 → 새로고침 유지
      await test('criterion-sugar').click();
      await test('blank-a').click();
      await test('blank-b').click();
      await test('decision-change').click();
      const reasonVal = await test('decision-reason').inputValue();
      assert.match(reasonVal, /당류 4\.29g\(100ml\) 확인 · 후보 변경 → 라라스윗 저당 멜론바/);
      assert.match(await test('decision-headline').innerText(), /후보 변경 · 당류 표기 확인 후 라라스윗 저당 멜론바/);
      await test('decision-reason').fill('당류 4.29g(100ml) 보고 바꿈');
      await test('decision-save').click();
      await delay(200);
      assert.match(await test('decision-saved').innerText(), /장바구니에 저장됨 — 후보 변경 · 라라스윗 저당 멜론바 · 이유 “당류 4\.29g\(100ml\) 보고 바꿈”/);
      let basket = await page.evaluate(() => JSON.parse(localStorage.getItem('back-label:basket:v1') || '[]'));
      const savedItem = basket.find(x => x.slug === '라라스윗-저당-멜론바');
      assert.ok(savedItem, 'basket에 결정 저장');
      assert.equal(savedItem.decision, 'change');
      assert.equal(savedItem.criterion, 'sugar');
      assert.equal(savedItem.reason, '당류 4.29g(100ml) 보고 바꿈');
      assert.equal(savedItem.savedWeek, '2026-12-20');
      await page.reload({ waitUntil: 'networkidle' });
      await test('decision-saved').waitFor({ timeout: 10000 });
      assert.match(await test('decision-saved').innerText(), /후보 변경 · 라라스윗 저당 멜론바/);
      log('v8 — 후보 변경 · 이유 저장 → 새로고침 뒤에도 장바구니 결정 유지(라라스윗 저당 멜론바 · change · sugar · 2026-12-20)');
      await page.evaluate(() => localStorage.removeItem('back-label:basket:v1'));
      await page.reload({ waitUntil: 'networkidle' });

      // 발견 블록 — 실시간 갱신 배지 + SSR 데이터
      await test('discovery-live').waitFor();
      assert.match(await test('discovery-live').innerText(), /(실시간 조회|최근 정상 조회|스냅샷 기준일) \d{4}-\d{2}-\d{2}/);
      if (process.env.REQUIRE_LIVE === '1') {
        await waitLive(page);
        assert.match(await test('discovery-live').innerText(), /(실시간 조회|최근 정상 조회)/, '발견 실시간 조회');
      }
      const badgeText = await test('discovery-live').innerText();
      const liveWeek = badgeText.match(/\d{4}-\d{2}-\d{2}/)?.[0];
      assert.ok(liveWeek >= '2026-12-20', '측정 주 ' + badgeText);
      assert.equal(await page.locator('[data-testid="discovery-tiles"] li').count(), 5);
      assert.match(await test('discovery-headline').innerText(), /AI 6곳 중 — /);
      const evText = await test('discovery-evidence').innerText();
      if (liveWeek === '2026-12-20') {
        // 기준 주 스냅샷과 같은 주 — SSR과 같은 숫자 (열량·당류·나트륨·원산지 0/6 · 감미료 이름 1/6)
        assert.match(await test('discovery-headline').innerText(), /열량·당류·나트륨·원산지 말한 답변 0\/6 · 감미료 이름 1\/6/);
        assert.match(evText, /감미료 이름 1\/6/);
        assert.match(evText, /알룰로스|에리스리톨/);
      } else {
        // 새 측정 주가 도착 — 실시간 응답에서 다시 센 값 + 새 주차 안내
        assert.match(await test('discovery-newer').innerText(), new RegExp('새 측정 ' + liveWeek));
        assert.match(await test('discovery-headline').innerText(), /\d\/6/);
        assert.match(evText, /\d\/6/);
      }
      await test('discovery-matrix').waitFor({ timeout: 15000 });
      assert.equal(await page.locator('[data-testid="discovery-matrix"] tbody tr').count(), 5);
      const dq = await test('discovery-quotes').innerText();
      assert.match(dq, /GenRank\.com/);
      assert.match(await test('discovery-db').innerText(), /식약처 확인됨/);
      log('v8 — 발견 블록: ' + badgeText + ' · 타일 5개 · 원문 근거 문장 · 매트릭스 · 엇갈린 원문 · 식약처 대조' + (liveWeek !== '2026-12-20' ? ' · 새 측정 주 안내' : ''));
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      await capture(page, 'v8-home-390');
    }
    for (const [w, h] of sizes) {
      await page.setViewportSize({ width: w, height: h });
      await page.evaluate(async () => { await document.fonts.ready; window.scrollTo({ top: 0, behavior: 'instant' }); });
      await delay(100);
      const metrics = await page.evaluate(() => {
        const y = id => Math.round(document.querySelector('[data-testid="' + id + '"]')?.getBoundingClientRect().bottom || 0);
        return {
          overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth),
          searchBottom: y('home-search'),
        };
      });
      stats.views.push({ path, w, h, ...metrics });
      assert.equal(metrics.overflow, 0, path + ' 가로 넘침 ' + w);
      if (path === '/') {
        assert.ok(metrics.searchBottom > 0 && metrics.searchBottom < h, '검색창 첫 화면 ' + w);
      }
    }
  }

  // ---------- 검색 → 비교 → 촬영(기기 내 OCR) → 저장·재방문 (만점 핵심 기능 회귀) ----------
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base, { waitUntil: 'networkidle' });
  await test('discovery-live').waitFor();
  await test('home-search').fill('없는제품xyz');
  assert.match(await test('home-results').innerText(), /일치하는 제품이 없어요/);
  await test('home-search').fill('죠스바 제로');
  await test('home-result-죠스바-제로').click();
  assert.equal(await test('hero-card-name').innerText(), '죠스바 제로');
  assert.doesNotMatch(await test('hero-card').innerText(), /21\s*g/);
  await test('blank-a').click();
  assert.match(await test('reveal-a').innerText(), /AI 빠뜨림/);
  assert.doesNotMatch(await test('reveal-a').innerText(), /\d+\s*(g|kcal|mg)\b/);
  assert.equal(await test('pin-b-name').innerText(), '돼지바 저당');
  log('v8 — 미매칭 제품 죠스바 제로: AI 빠뜨림 · 지어낸 수치 0 · 짝 돼지바 저당');
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await test('home-search').fill('불닭볶음면');
  await test('home-result-불닭볶음면').click();
  await delay(600);
  assert.equal(await test('hero-card-name').innerText(), '불닭볶음면');
  assert.equal(await test('pin-b-name').innerText(), '농심 신라면');
  // 불닭 열량 기준: AI 530kcal [AI 말함] vs 식약처 379kcal (100g)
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
  log('v8 — 회귀: 빈 검색 · 죠스바 제로 · 불닭볶음면 100g 379kcal·5g·914mg · 기기 내 OCR · 장바구니 저장·재방문');
  await page.evaluate(() => localStorage.removeItem('back-label:basket:v1'));

  // ---------- 제품 상세 · 질문 화면 ----------
  await page.goto(base + '/p/' + encodeURIComponent('빠삐코'), { waitUntil: 'networkidle' });
  await test('product-live').waitFor({ timeout: 15000 });
  assert.match(await test('product-live').innerText(), /(실시간 조회|최근 정상 조회|스냅샷 기준일) \d{4}-\d{2}-\d{2}/);
  if (process.env.REQUIRE_LIVE === '1') {
    await waitLive(page, 'product-live');
    const liveAttr = await test('product-quote').getAttribute('data-live');
    if (liveAttr !== '1') {
      // 새 측정 주 응답에 이 제품을 직접 언급한 답변이 없으면 기준 주 인용을 유지하고 그렇다고 밝힌다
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
  log('v8 — 제품 상세(실시간 인용 · GenRank 원문 링크) · 질문 화면(발견 SSR)');

  // ---------- 1280 홈 ----------
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await test('discovery-live').waitFor();
  await delay(400);
  await capture(page, 'v8-home-1280');

  // ---------- /scan: 카메라 안내 · 보정 기본 꺼짐 · 손그림자 사진 160kcal · 귀리 ----------
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base + '/scan', { waitUntil: 'networkidle' });
  assert.match(await test('scan-camera-help').innerText(), /카메라 권한이 거부되었거나 카메라가 없으면/);
  assert.equal(await test('scan-enhance').isChecked(), false);
  await capture(page, 'v8-scan-390');
  await test('scan-enhance').check();
  await test('scan-file-input').setInputFiles('docs/screenshots-ocr-stress/s03-hand-shadow.png');
  await test('scan-verdict').waitFor({ timeout: 90000 });
  assert.match(await test('scan-kcal-value').innerText(), /160/);
  assert.match(await test('scan-ingredients').innerText(), /귀리/);
  log('v8 — /scan 카메라 권한 안내 · 그림자 보정 기본 꺼짐 · 손그림자 160kcal·귀리');

  // ---------- API 실패 상태(스냅샷 폴백 + 오류 안내) — 별도 컨텍스트 ----------
  const errCtx = await browser.newContext({ locale: 'ko-KR', reducedMotion: 'reduce' });
  const errPage = await errCtx.newPage();
  await errPage.route('**/api/genrank/**', route => route.abort());
  await errPage.goto(base + '/', { waitUntil: 'domcontentloaded' });
  await errPage.getByTestId('discovery-note').waitFor({ timeout: 15000 });
  const noteText = await errPage.getByTestId('discovery-note').innerText();
  assert.match(noteText, /불러오지 못해|응답이 늦어|조회 한도/);
  assert.match(noteText, /다시 조회/);
  assert.equal(await errPage.getByTestId('discovery-live').getAttribute('data-source'), 'snapshot');
  assert.match(await errPage.getByTestId('discovery-live').innerText(), /스냅샷 기준일 2026-12-20/);
  // 실패해도 SSR 값은 그대로 보인다
  assert.match(await errPage.getByTestId('discovery-headline').innerText(), /AI 6곳 중/);
  assert.match(await errPage.getByTestId('discovery-evidence').innerText(), /알룰로스|에리스리톨/);
  // 빈 결과(검색 0건) 상태
  await errPage.getByTestId('home-search').fill('없는제품xyz');
  assert.match(await errPage.getByTestId('home-results').innerText(), /일치하는 제품이 없어요/);
  await errCtx.close();
  log('v8 — API 실패 시 스냅샷 기준일 배지 + 오류 안내 + 다시 조회 + SSR 값 유지 · 빈 결과 안내');

  assert.deepEqual(errors, []);
  log(stats.views.length + '개 화면(7경로×6크기) 가로 넘침 0 · 외부 요청, POST, 콘솔 오류 0');
  await writeFile(out + '/results.json', JSON.stringify(stats, null, 2) + '\n');
} finally {
  await browser?.close();
  server?.kill('SIGTERM');
}
