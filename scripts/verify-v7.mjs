/** Run against a production build or BASE. Capture real viewports, links, OCR, storage and OG images. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import sharp from 'sharp';
import snapshot from '../data/snapshot.json' with { type: 'json' };

const port = process.env.PORT || '3186';
const base = process.env.BASE || 'http://127.0.0.1:' + port;
const out = process.env.VERIFY_OUT || '.cache/v7';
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
  await sharp(await page.screenshot({animations: 'disabled'})).webp({ quality: 90 }).toFile(out + '/' + name + '.webp');
}
async function ready() {
  if (process.env.BASE) return;
  server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', port],
    { stdio: ['ignore','ignore','inherit'] });
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw Error('Next server exited');
    if (await fetch(base + '/robots.txt').then(r => r.ok).catch(() => false)) return;
    await delay(200);
  }
  throw Error('Next server startup timed out');
}
try {
  await mkdir(out, {recursive:true});
  await ready();
  browser = await chromium.launch({executablePath:process.env.CHROME || undefined, args:['--disable-dev-shm-usage']});
  const page = await browser.newPage({locale:'ko-KR', reducedMotion:'reduce'});
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', e => { if (e.type() === 'error') errors.push(e.text().slice(0,150)); });
  page.on('request', req => {
    if (/^https?:/.test(req.url()) && (new URL(req.url()).origin !== base || req.method() !== 'GET')) errors.push(req.method() + ' ' + req.url().split('?')[0]);
  });
  const test = id => page.getByTestId(id);
  const summary = await (await fetch(base + api)).json();
  assert.equal(summary.slug, 'food-frozen-best-general');
  assert.ok(summary.rows.length > 0);
  assert.ok(summary.week >= snapshot.meta.measuredWeek);
  assert.equal((await fetch(base+'/api/genrank/not-in-catalog')).status,404);
  assert.doesNotMatch(JSON.stringify(summary), /GENRANK_API_KEY|Bearer |grk_/);
  // v7 — API 응답이 제품 카드용 실시간 데이터(제품별 인용 quotes · 항목별 근거 문장 snippets)를 싣고 원문 전체(text)는 내보내지 않는다
  assert.ok(summary.rows.every(r => r.quotes && typeof r.quotes === 'object' && r.snippets && typeof r.snippets === 'object' && !('text' in r)), 'v7 API row shape');
  assert.ok('kcal' in summary.baseline && 'sweetener' in summary.baseline && 'origin' in summary.baseline, 'v7 baseline 확장');
  const quoted = summary.rows.flatMap(r => Object.keys(r.quotes ?? {}));
  log('주간 조회 ' + [summary.source, summary.week, summary.rows.length, summary.reason].filter(Boolean).join(' · ') + ' · 제품 인용 ' + quoted.length + '개 · 근거 문장 ' + summary.rows.filter(r => Object.keys(r.snippets ?? {}).length).length + '답변');
  if (process.env.REQUIRE_LIVE === '1') assert.ok(['cache','live'].includes(summary.source) && !summary.reason, 'GenRank 인증 및 최신 응답 확인 필요');
  for (const path of paths) {
    const response = await page.goto(base + path, { waitUntil: 'networkidle', timeout: 60000 });
    assert.ok(response.ok(),path);
    const html = await response.text();
    assert.ok(html.includes('출처: GenRank.com'), 'SSR 출처 '+path);
    assert.doesNotMatch(html, /GENRANK_API_KEY|grk_|back-label\.amplifyapp\.com/);
    assert.equal(await page.locator('header.site-header .site-source').innerText(), '출처: GenRank.com');
    assert.ok(await page.locator('header.site-header .site-source').isVisible());
    const canonical = await page.locator('link[rel=canonical]').getAttribute('href');
    assert.equal(decodeURI(new URL(canonical).href),origin + path);
    const og = new URL(await page.locator('meta[property="og:image"]').first().getAttribute('content'));
    assert.equal(og.origin,origin);
    const png = await fetch(base + og.pathname + og.search);
    assert.equal(png.status,200);
    assert.match(png.headers.get('content-type'),/^image\/png/);
    const bytes = Buffer.from(await png.arrayBuffer());
    const {width,height}=await sharp(bytes).metadata();
    assert.deepEqual([width,height],[1200,630]);
    stats.images.push({path, image:og.pathname+og.search, width,height});
    log(path+' · SSR 출처, canonical, 1200×630 PNG');
    if (path === '/p') {
      const originals = await page.locator('.product-table a.question-source').evaluateAll(ls => ls.map(l => [decodeURIComponent(l.closest('tr').querySelector('.pname').pathname.split('/').at(-1)), l.href]));
      const links = new Map(originals);
      for (const p of snapshot.products) assert.equal(links.get(p.slug),'https://www.genrank.com/ko-kr/q/'+(p.quote?.questionSlug ?? p.questions[0]));
      log('제품별 실제 질문 링크 ' + links.size + '개');
    }
    if (path === '/facts') {
      const links = await page.locator('.question-source').evaluateAll(ls => ls.map(l => l.href));
      for (const q of snapshot.questions) assert.ok(links.includes(q.genrankUrl));
      log('질문 원문 ' + snapshot.questions.length + '개');
    }
    if (path === '/') {
      // v7 — 첫 화면: 실시간 배지 + A vs B 확인 스티커 + GenRank 원문 질문 링크 + 4상태 배지 + 발견 블록
      const rootQ = snapshot.questions.find(q => q.slug === 'food-frozen-best-general');
      assert.match(await test('hero-live').innerText(), /(실시간 조회|최근 정상 조회|스냅샷 기준일) \d{4}-\d{2}-\d{2}/, 'hero live badge');
      if (process.env.REQUIRE_LIVE === '1') assert.match(await test('hero-live').innerText(), /(실시간 조회|최근 정상 조회)/, 'hero 실시간 조회');
      for (const id of ['hero-genrank', 'pin-genrank-a', 'pin-genrank-b', 'discovery-genrank']) {
        assert.equal(await test(id).getAttribute('href'), rootQ.genrankUrl, id + ' href');
      }
      assert.match(await test('pin-genrank-a').innerText(), /GenRank 원문 질문 보기/);
      assert.match(await test('pin-genrank-b').innerText(), /GenRank 원문 질문 보기/);
      assert.equal(await test('hero-card-name').innerText(), '빠삐코');
      assert.equal(await test('pin-b-name').innerText(), '라라스윗 저당 멜론바');
      const states = await page.locator('.v7-pin-table .v7-state').evaluateAll(es => [...new Set(es.map(e => e.dataset.state))]);
      assert.ok(states.includes('db-verified') && states.includes('scan-needed'), 'v7 4상태 배지 ' + states.join(','));
      assert.equal(await test('pin-share-link').count(), 1);
      assert.equal(await test('pin-share-text').count(), 1);
      assert.equal(await test('pin-swap').count(), 1);
      await test('discovery-matrix').waitFor({ timeout: 15000 });
      assert.equal(await page.locator('[data-testid="discovery-tiles"] li').count(), 5);
      assert.match(await test('discovery-headline').innerText(), /AI 6곳 중/);
      assert.match(await test('discovery-quotes').innerText(), /GenRank\.com/);
      assert.match(await test('discovery-db').innerText(), /식약처 확인됨/);
      log('홈 첫 화면 v7 — 실시간 배지·A vs B 스티커·GenRank 원문 링크 4개·4상태 배지(' + states.join('/') + ')·발견 블록');
      await capture(page, 'v7-home-390');
    }
    for (const [w,h] of sizes) {
      await page.setViewportSize({width:w,height:h});
      await page.evaluate(async () => { await document.fonts.ready; window.scrollTo({top:0, behavior:'instant'}); });
      await delay(100);
      const metrics=await page.evaluate(() => {
        const y = id => Math.round(document.querySelector('[data-testid="'+id+'"]')?.getBoundingClientRect().bottom || 0);
        return { overflow:Math.max(0,document.documentElement.scrollWidth-innerWidth),
          searchBottom:y('home-search'), sodiumBottom:y('hero-sodium') };
      });
      stats.views.push({path,w,h,...metrics});
      assert.equal(metrics.overflow,0,path+' 가로 넘침 '+w);
      if (path === '/') {
        assert.ok(metrics.searchBottom>0 && metrics.searchBottom<h);
        if (w===390) assert.ok(metrics.sodiumBottom>0 && metrics.sodiumBottom<=h);
        await capture(page,'home-'+w);
      }
    }
  }
  await page.setViewportSize({width:390,height:844});
  await page.goto(base, {waitUntil:'networkidle'});
  await test('discovery-matrix').waitFor({ timeout: 15000 });
  // v7 — 돼지바 저당: 감미료 말티톨 [AI 말함] 이 표에 보인다
  await test('hero-pick-돼지바-저당').click();
  await test('hero-live').waitFor();
  await delay(600);
  assert.equal(await test('hero-card-name').innerText(), '돼지바 저당');
  assert.ok((await page.locator('.v7-pin-table .v7-state[data-state="ai-stated"]').count()) > 0, 'AI 말함 배지');
  assert.match(await test('hero-card').innerText(), /말티톨/);
  // A ↔ B 맞바꾸기
  const beforeSwapA = await test('hero-card-name').innerText();
  const beforeSwapB = await test('pin-b-name').innerText();
  await test('pin-swap').click();
  await delay(300);
  assert.equal(await test('hero-card-name').innerText(), beforeSwapB);
  assert.equal(await test('pin-b-name').innerText(), beforeSwapA);
  // 빠진 칸(직접 촬영 필요)은 /scan?product= 로 직결
  await test('hero-pick-빠삐코').click();
  await delay(600);
  assert.equal(decodeURIComponent(await page.locator('.v7-td--scan a').first().getAttribute('href')), '/scan?product=빠삐코');
  // 원클릭 공유 — 링크 복사 / 요약 복사
  await test('pin-share-link').click();
  await delay(300);
  assert.match(await page.locator('.v7-share-msg').innerText(), /복사/);
  await test('pin-share-text').click();
  await delay(300);
  assert.match(await page.locator('.v7-share-msg').innerText(), /요약을 복사했어요/);
  // 공유 링크(?a=&b=)로 열면 그 짝이 그대로 열린다
  await page.goto(base + '/?a=' + encodeURIComponent('구구콘') + '&b=' + encodeURIComponent('라라스윗-저당-멜론바'), { waitUntil: 'networkidle' });
  await delay(600);
  assert.equal(await test('hero-card-name').innerText(), '구구콘');
  assert.equal(await test('pin-b-name').innerText(), '라라스윗 저당 멜론바');
  log('v7 — 돼지바 저당 AI 말함 배지, A↔B 맞바꾸기, 촬영 칸 → /scan, 링크·요약 복사, ?a=&b= 공유 링크');
  await page.goto(base, {waitUntil:'networkidle'});
  await test('discovery-matrix').waitFor({ timeout: 15000 });
  await test('home-search').fill('없는제품xyz');
  assert.match(await test('home-results').innerText(), /일치하는 제품이 없어요/);
  await test('home-search').fill('죠스바 제로');
  await test('home-result-죠스바-제로').click();
  assert.equal(await test('hero-card-name').innerText(),'죠스바 제로');
  assert.doesNotMatch(await test('hero-card').innerText(), /21\s*g/);
  assert.ok((await page.locator('.v7-pin-table .v7-state[data-state="ai-omitted"]').count()) > 0, 'AI 빠뜨림 배지');
  log('v7 — 미매칭 제품 죠스바 제로: AI 빠뜨림 4칸 · 지어낸 수치 0 · B=돼지바 저당');
  await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
  await test('home-search').fill('불닭볶음면');
  await test('home-result-불닭볶음면').click();
  await delay(600);
  assert.equal(await test('hero-card-name').innerText(),'불닭볶음면');
  assert.equal(await test('pin-b-name').innerText(),'농심 신라면');
  assert.equal(decodeURIComponent(await test('hero-card-cta').getAttribute('href')),'/scan?product=불닭볶음면');
  await test('hero-card-cta').click();
  await test('scan-selection').waitFor();
  assert.match(await test('scan-selection').innerText(),/불닭볶음면/);
  await test('scan-sample-clean').click();
  await test('scan-use-selection').waitFor({timeout:90000});
  assert.equal(await test('scan-compared-product').count(),0);
  await test('scan-use-selection').click();
  const db = await test('scan-compared-product').innerText();
  assert.match(db,/100g.*379 kcal.*5 g.*914 mg/);
  await page.locator('.scan-checks .product-save button').click();
  await page.locator('.scan-checks .product-save a').click();
  await test('basket-filled').waitFor();
  await page.reload({waitUntil:'networkidle'});
  assert.match(await test('basket-filled').innerText(), /불닭볶음면/);
  // v7 — 장바구니: 확인 상태 · 매주 재확인 배지 · 내가 고른 이유 저장 · GenRank 원문 링크
  await test('basket-summary').waitFor();
  assert.match(await test('basket-summary').innerText(), /확인 완료 \d+칸/);
  assert.match(await test('basket-summary').innerText(), /직접 촬영 필요 \d+칸/);
  assert.match(await test('basket-summary').innerText(), /매주 GenRank 새 측정일\(\d{4}-\d{2}-\d{2}\) 기준 재확인/);
  await test('basket-reason-불닭볶음면').fill('매운 라면 좋아해서');
  await delay(300);
  await page.reload({waitUntil:'networkidle'});
  await test('basket-summary').waitFor();
  assert.equal(await test('basket-reason-불닭볶음면').inputValue(), '매운 라면 좋아해서');
  const basketLink = page.locator('.basket-item .question-source').first();
  assert.equal(await basketLink.getAttribute('href'), 'https://www.genrank.com/ko-kr/q/instant-noodles-ready-meals-ko');
  await capture(page, 'v7-basket-390');
  log('v7 — 장바구니: 확인 완료/직접 촬영 필요 칸, 매주 재확인 배지, 고른 이유 저장·재방문 유지, GenRank 원문 링크');
  // v7 — 제품 상세: 실시간 응답으로 인용 갱신 · GenRank 원문 질문 보기 링크
  await page.goto(base + '/p/' + encodeURIComponent('빠삐코'), { waitUntil: 'networkidle' });
  await test('product-live').waitFor({ timeout: 15000 });
  assert.match(await test('product-live').innerText(), /(실시간 조회|최근 정상 조회|스냅샷 기준일) \d{4}-\d{2}-\d{2}/);
  if (process.env.REQUIRE_LIVE === '1') assert.equal(await test('product-quote').getAttribute('data-live'), '1');
  assert.match(await test('product-genrank').innerText(), /GenRank 원문 질문 보기/);
  assert.equal(await test('product-genrank').getAttribute('href'), 'https://www.genrank.com/ko-kr/q/food-frozen-best-general');
  assert.equal(await test('product-quote').getAttribute('data-live'), '1', '실시간 인용 갱신');
  await capture(page, 'v7-product-390');
  log('v7 — 제품 상세: 실시간 인용 갱신(data-live=1) · GenRank 원문 질문 보기 링크');
  await page.goto(base + '/q/food-frozen-best-general', { waitUntil: 'networkidle' });
  await test('discovery-matrix').waitFor({ timeout: 15000 });
  assert.equal(await page.locator('[data-testid="discovery-tiles"] li').count(), 5);
  await capture(page, 'v7-q-390');
  log('v7 — 질문 화면: 발견 블록 타일 5 · 모델별 매트릭스');
  log('빈 검색, 제로 오매칭 방지, 제품 선택, 기기 내 OCR, 제품명 불일치 확인, 식약처 숫자, 저장·재방문');
  await page.setViewportSize({width:1280,height:800});
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await test('discovery-matrix').waitFor({ timeout: 15000 });
  await delay(400);
  await capture(page, 'v7-home-1280');
  await page.setViewportSize({width:390,height:844});
  await page.goto(base + '/scan', { waitUntil: 'networkidle' });
  await capture(page, 'v7-scan-390');
  assert.equal(await test('scan-enhance').isChecked(),false);
  await test('scan-enhance').check();
  await test('scan-file-input').setInputFiles('docs/screenshots-ocr-stress/s03-hand-shadow.png');
  await test('scan-verdict').waitFor({timeout:90000});
  assert.match(await test('scan-kcal-value').innerText(),/160/);
  assert.match(await test('scan-ingredients').innerText(),/귀리/);
  log('그림자 보정 기본 꺼짐 · 손그림자 사진에서 160 kcal 및 귀리 확인');
  assert.deepEqual(errors,[]);
  log(stats.views.length+'개 화면 가로 넘침 0 · 외부 요청, POST, 콘솔 오류 0');
  await writeFile(out + '/results.json', JSON.stringify(stats,null,2)+'\n');
} finally {
  await browser?.close();
  server?.kill('SIGTERM');
}
