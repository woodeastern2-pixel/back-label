/** Run against a production build or BASE. Capture real viewports, links, OCR, storage and OG images. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import sharp from 'sharp';
import snapshot from '../data/snapshot.json' with { type: 'json' };

const port = process.env.PORT || '3186';
const base = process.env.BASE || 'http://127.0.0.1:' + port;
const out = process.env.VERIFY_OUT || '.cache/v6';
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
  log('주간 조회 ' + [summary.source, summary.week, summary.rows.length, summary.reason].filter(Boolean).join(' · '));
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
  await test('home-search').fill('없는제품xyz');
  assert.match(await test('home-results').innerText(), /일치하는 제품이 없어요/);
  await test('home-search').fill('죠스바 제로');
  await test('home-result-죠스바-제로').click();
  assert.equal(await test('hero-card-name').innerText(),'죠스바 제로');
  assert.doesNotMatch(await test('hero-card').innerText(), /21\s*g/);
  await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
  await test('home-search').fill('불닭볶음면');
  await test('home-result-불닭볶음면').click();
  assert.equal(await test('hero-card-name').innerText(),'불닭볶음면');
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
  log('빈 검색, 제로 오매칭 방지, 제품 선택, 기기 내 OCR, 제품명 불일치 확인, 식약처 숫자, 저장·재방문');
  await page.goto(base+'/scan', {waitUntil:'networkidle'});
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
