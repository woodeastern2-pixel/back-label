/**
 * v8.2 증빙 캡처 — 로컬 프로덕션 빌드(또는 BASE)에서 390×844 캡처.
 *  - 홈(가시 절대 URL)·뒤집기·열량 역전·결정 카드
 *  - /basket 「이번 주 다시 확인」: 재확인 필요 · 변경 없음 · 비교 불가 (route 고정 payload)
 *  - /states · /verify · footer 접기
 *  - 상태별 개별 캡처 7종(normal·empty·delay·api-error·no-key·camera-denied·ocr-fail) + 7상태 합본
 *   OUT=docs/screenshots-v8_2 node scripts/capture-v8_2-evidence.mjs
 * 표기: 물리폰 미검증 · 390×844 viewport · 합성 라벨
 */
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import sharp from 'sharp';
import snapshot from '../data/snapshot.json' with { type: 'json' };

const out = process.env.OUT || 'docs/screenshots-v8_2';
const port = process.env.PORT || '3190';
const noKeyPort = process.env.NOKEY_PORT || '3191';
const base = process.env.BASE || 'http://127.0.0.1:' + port;
const noKeyBase = 'http://127.0.0.1:' + noKeyPort;
const NOTE = '물리폰 미검증 · 390×844 viewport · 합성 라벨';
const BASKET_KEY = 'back-label:basket:v1';
const Q = 'food-frozen-best-general';
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
let server, noKeyServer, browser;

const q0 = snapshot.questions.find((q) => q.slug === Q);
const baseline0 = { week: q0.weekStart, answers: q0.stats.answers, sugar: q0.stats.sugarStated, kcal: q0.stats.kcalStated, sodium: q0.stats.sodiumStated, sweetener: q0.stats.sweetenerSpecific, origin: q0.stats.originStated };
const baselineRows0 = q0.answers.map((a) => ({
  model: a.modelName,
  stated: [a.analysis.statedSugar && '당류', a.analysis.statedKcal && '열량', a.analysis.statedSodium && '나트륨', a.analysis.sweeteners.length > 0 && '감미료 이름', a.analysis.origin && '원산지'].filter(Boolean),
  entities: a.entities.map((e) => e.slug),
  excerpt: '', quotes: {}, snippets: {},
}));
const payload = (source, reason, week = q0.weekStart) => ({ slug: Q, week, source, ...(reason ? { reason } : {}), question: q0.text, baseline: baseline0, rows: baselineRows0, omitted: 0 });

async function waitServer(url) {
  for (let i = 0; i < 120; i++) {
    if (await fetch(url + '/robots.txt').then((r) => r.ok).catch(() => false)) return;
    await delay(200);
  }
  throw Error('server timeout ' + url);
}
async function ready() {
  if (process.env.BASE) return;
  server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', port], { stdio: ['ignore', 'ignore', 'inherit'] });
  await waitServer(base);
}
async function readyNoKey() {
  if (process.env.BASE) return;
  noKeyServer = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', noKeyPort], { stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, GENRANK_API_KEY: '' } });
  await waitServer(noKeyBase);
}

try {
  await mkdir(out, { recursive: true });
  await ready();
  await readyNoKey();
  browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--disable-dev-shm-usage', '--no-sandbox'] });
  const report = { base, noKeyBase, note: NOTE, at: new Date().toISOString(), shots: [], states: {} };
  const newCtx = (extra = {}) => browser.newContext({ locale: 'ko-KR', viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', ...extra });
  const snap = async (page, name) => {
    await sharp(await page.screenshot({ animations: 'disabled' })).png().toFile(`${out}/${name}.png`);
    report.shots.push(name);
  };
  const scrollToResult = async (page, slug) => {
    await page.evaluate((s) => {
      const el = document.querySelector(`[data-testid="recheck-result-${s}"]`);
      if (el) window.scrollBy({ top: el.getBoundingClientRect().top - 150, behavior: 'instant' });
    }, slug);
    await delay(150);
  };
  const waitLive = async (page) => {
    await page.waitForFunction(() => /(실시간 조회|최근 정상 조회)/.test(document.querySelector('[data-testid="discovery-live"]')?.textContent || ''), null, { timeout: 15000 }).catch(() => {});
  };

  // ---------- 1) 홈 390 첫 화면 → 뒤집기(가시 URL) → 열량 역전 → 저장 → 장바구니 ----------
  let ctx = await newCtx();
  let page = await ctx.newPage();
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await waitLive(page);
  await delay(500);
  await snap(page, 'v8_2-home-390');
  report.home = { overflow: await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), urlLine: await page.getByTestId('hero-genrank-url').innerText() };
  await page.getByTestId('blank-a').click();
  await page.getByTestId('blank-b').click();
  await delay(250);
  await snap(page, 'v8_2-flipped-390');
  await page.getByTestId('criterion-kcal').click();
  await delay(250);
  await snap(page, 'v8_2-kcal-reversal-390');
  await page.getByTestId('criterion-sugar').click();
  await delay(150);
  await page.getByTestId('decision-change').click();
  await page.getByTestId('decision-reason').fill('당류 4.29g(100ml) 보고 바꿈');
  await page.getByTestId('decision-save').click();
  await delay(300);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await delay(150);
  await snap(page, 'v8_2-saved-card-390');
  // /basket → 이번 주 다시 확인(실 API) → 재확인 필요 결과로 스크롤 캡처
  await page.getByTestId('my-decision-card-link').click();
  await page.getByTestId('basket-filled').waitFor({ timeout: 15000 });
  await delay(400);
  await snap(page, 'v8_2-basket-saved-390');
  await page.getByTestId('recheck-라라스윗-저당-멜론바').click();
  await page.getByTestId('recheck-result-라라스윗-저당-멜론바').waitFor({ timeout: 20000 });
  await delay(250);
  await scrollToResult(page, '라라스윗-저당-멜론바');
  await snap(page, 'v8_2-recheck-changed-390');
  report.recheckChanged = { headline: await page.getByTestId('recheck-headline-라라스윗-저당-멜론바').innerText(), detail: (await page.getByTestId('recheck-detail-라라스윗-저당-멜론바').innerText()).slice(0, 500) };
  await page.getByTestId('recheck-keep-라라스윗-저당-멜론바').click();
  await delay(250);
  await scrollToResult(page, '라라스윗-저당-멜론바');
  await snap(page, 'v8_2-recheck-after-keep-390');
  const savedItem = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]')[0], BASKET_KEY);
  report.savedItem = savedItem;
  await ctx.close();

  // ---------- 2) 재확인 — 같은 주(변경 없음) · 429(비교 불가) : route 고정 payload ----------
  for (const [name, body] of [
    ['v8_2-recheck-same-390', payload('live', null, '2026-12-20')],
    ['v8_2-recheck-incomparable-390', payload('snapshot', 'limited', '2026-12-20')],
  ]) {
    ctx = await newCtx();
    page = await ctx.newPage();
    await page.addInitScript(([k, v]) => { try { localStorage.setItem(k, v); } catch {} }, [BASKET_KEY, JSON.stringify([savedItem])]);
    await page.route('**/api/genrank/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) }));
    await page.goto(base + '/basket', { waitUntil: 'networkidle' });
    await page.getByTestId('basket-filled').waitFor({ timeout: 15000 });
    await page.getByTestId('recheck-라라스윗-저당-멜론바').click();
    await page.getByTestId('recheck-result-라라스윗-저당-멜론바').waitFor({ timeout: 15000 });
    await delay(200);
    await scrollToResult(page, '라라스윗-저당-멜론바');
    await snap(page, name);
    report[name] = { headline: await page.getByTestId('recheck-headline-라라스윗-저당-멜론바').innerText(), outcome: await page.getByTestId('recheck-result-라라스윗-저당-멜론바').getAttribute('data-outcome') };
    await ctx.close();
  }

  // ---------- 3) SSR 문서 · footer ----------
  ctx = await newCtx();
  page = await ctx.newPage();
  await page.goto(base + '/states', { waitUntil: 'networkidle' });
  await snap(page, 'v8_2-states-page-390');
  await page.goto(base + '/verify', { waitUntil: 'networkidle' });
  await snap(page, 'v8_2-verify-page-390');
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await page.getByTestId('footer-states-toggle').scrollIntoViewIfNeeded();
  await page.getByTestId('footer-states-toggle').click();
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
  await delay(150);
  await snap(page, 'v8_2-footer-390');
  await ctx.close();

  // ---------- 4) JS 끈 SSR 첫 HTML ----------
  const ssrCtx = await browser.newContext({ locale: 'ko-KR', viewport: { width: 390, height: 844 }, javaScriptEnabled: false, reducedMotion: 'reduce' });
  const ssrPage = await ssrCtx.newPage();
  const ssrResp = await ssrPage.goto(base + '/', { waitUntil: 'load' });
  const ssrHtml = await ssrResp.text();
  report.ssrHtmlHas = {
    noLoadingText: !ssrHtml.includes('불러오는 중'),
    visibleUrl: /data-testid="hero-genrank-url"[\s\S]{0,300}https:\/\/www\.genrank\.com\/ko-kr\/q\/food-frozen-best-general/.test(ssrHtml),
    snapshotLine: ssrHtml.includes('기준 주 2026-12-20 스냅샷 · GenRank.com API'),
    dbDate: ssrHtml.includes('식약처 DB 기준일 2026-12-23'),
    value: ssrHtml.includes('17.69~20g') && ssrHtml.includes('4.29g'),
    headline: ssrHtml.includes('AI 6곳 중'),
    footerVerify: ssrHtml.includes('data-testid="footer-verify"'),
    footerStates: ssrHtml.includes('data-testid="footer-states"'),
  };
  await ssrPage.screenshot({ path: `${out}/v8_2-firstfold-ssr-390.png`, animations: 'disabled' });
  report.shots.push('v8_2-firstfold-ssr-390');
  await ssrCtx.close();

  // ---------- 5) 1280 · 320 · 430 ----------
  for (const [w, h, name] of [[1280, 800, 'v8_2-home-1280'], [320, 720, 'v8_2-home-320'], [430, 932, 'v8_2-home-430']]) {
    ctx = await newCtx({ viewport: { width: w, height: h } });
    page = await ctx.newPage();
    await page.goto(base + '/', { waitUntil: 'networkidle' });
    await delay(400);
    await snap(page, name);
    await ctx.close();
  }

  // ---------- 6) 상태별 개별 캡처 7종 ----------
  ctx = await newCtx();
  page = await ctx.newPage();
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await waitLive(page);
  await delay(500);
  await page.evaluate(() => { const el = document.querySelector('#discovery'); window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top - 55, behavior: 'instant' }); });
  await delay(150);
  await snap(page, 'state-normal');
  report.states.normal = await page.getByTestId('discovery-live').innerText();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  if (!(await page.evaluate(() => document.querySelector('[data-testid="more-tools"]')?.hasAttribute('open')))) await page.getByTestId('more-toggle').click();
  await page.getByTestId('home-search').fill('없는제품xyz');
  await page.getByTestId('home-results').waitFor({ timeout: 5000 });
  await delay(150);
  await snap(page, 'state-empty');
  report.states.empty = (await page.getByTestId('home-results').innerText()).replace(/\s+/g, ' ').slice(0, 120);
  await ctx.close();

  ctx = await newCtx();
  page = await ctx.newPage();
  await page.route('**/api/genrank/**', () => {});
  await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
  await page.getByTestId('discovery-note').waitFor({ timeout: 20000 });
  await page.waitForFunction(() => /응답이 늦어/.test(document.querySelector('[data-testid="discovery-note"]')?.textContent || ''), null, { timeout: 15000 });
  await delay(200);
  await page.evaluate(() => { const el = document.querySelector('#discovery'); window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top - 55, behavior: 'instant' }); });
  await delay(150);
  await snap(page, 'state-delay');
  report.states.delay = (await page.getByTestId('discovery-note').innerText()).replace(/\s+/g, ' ').slice(0, 140);
  await ctx.close();

  ctx = await newCtx();
  page = await ctx.newPage();
  await page.route('**/api/genrank/**', (route) => route.abort());
  await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
  await page.getByTestId('discovery-note').waitFor({ timeout: 15000 });
  await delay(300);
  await page.evaluate(() => { const el = document.querySelector('#discovery'); window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top - 55, behavior: 'instant' }); });
  await delay(150);
  await snap(page, 'state-api-error');
  report.states.apiError = (await page.getByTestId('discovery-note').innerText()).replace(/\s+/g, ' ').slice(0, 140);
  await ctx.close();

  ctx = await newCtx();
  page = await ctx.newPage();
  await page.goto(noKeyBase + '/', { waitUntil: 'networkidle' });
  await page.getByTestId('discovery-note').waitFor({ timeout: 15000 });
  await delay(300);
  await page.evaluate(() => { const el = document.querySelector('#discovery'); window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top - 55, behavior: 'instant' }); });
  await delay(150);
  await snap(page, 'state-no-key');
  report.states.noKey = (await page.getByTestId('discovery-note').innerText()).replace(/\s+/g, ' ').slice(0, 140);
  await ctx.close();

  ctx = await newCtx();
  page = await ctx.newPage();
  await page.goto(base + '/scan', { waitUntil: 'networkidle' });
  await delay(300);
  await snap(page, 'state-camera-denied');
  report.states.cameraDenied = (await page.getByTestId('scan-camera-help').innerText()).replace(/\s+/g, ' ').slice(0, 140);
  await ctx.close();

  ctx = await newCtx();
  page = await ctx.newPage();
  await writeFile(`${out}/not-an-image.txt`, 'this is not an image — OCR failure state check\n');
  await page.goto(base + '/scan', { waitUntil: 'networkidle' });
  await page.getByTestId('scan-file-input').setInputFiles(`${out}/not-an-image.txt`);
  await page.getByTestId('scan-error').waitFor({ timeout: 90000 });
  await delay(200);
  await page.evaluate(() => { const el = document.querySelector('[data-testid="scan-error"]'); window.scrollBy({ top: el.getBoundingClientRect().top - 120, behavior: 'instant' }); });
  await delay(150);
  await snap(page, 'state-ocr-fail');
  report.states.ocrFail = (await page.getByTestId('scan-error').innerText()).replace(/\s+/g, ' ').slice(0, 160);
  await ctx.close();

  // ---------- 7) 7상태 합본 ----------
  const W = 390, H = 844, GAP = 14, LABEL = 40, HEAD = 46;
  const cells = [
    ['state-normal', 'normal — 정상: 이번 주 2026-12-27 실시간/최근 정상 조회'],
    ['state-empty', 'empty — 빈 결과: 검색 0건 안내 + 뒷면 사진으로 확인하기'],
    ['state-delay', 'delay — 7초 지연: 기준 주 스냅샷 + 다시 조회'],
    ['state-api-error', 'api-error — API 실패: 스냅샷 기준일 + 사유 + 다시 조회'],
    ['state-no-key', 'no-key — 서버 키 없음: 기준 주 스냅샷 안내'],
    ['state-camera-denied', 'camera-denied — /scan 카메라 권한 거부·없음 안내'],
    ['state-ocr-fail', 'ocr-fail — OCR 실패: 사진을 읽지 못했습니다 + 대체 경로'],
  ];
  const cols = 4, rows = 2;
  const sheetW = cols * W + (cols + 1) * GAP;
  const sheetH = HEAD + rows * (H + LABEL + GAP) + GAP;
  const composites = [
    { input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${sheetW}" height="${HEAD}"><rect width="100%" height="100%" fill="#17171a"/><text x="16" y="30" font-family="Noto Sans CJK KR, sans-serif" font-size="17" font-weight="700" fill="#f7f1e3">뒷면 스티커 v8.2 상태별 캡처 — ${NOTE}</text></svg>`), left: 0, top: 0 },
  ];
  for (let i = 0; i < cells.length; i++) {
    const [key, label] = cells[i];
    const c = i % cols, r = Math.floor(i / cols);
    const x = GAP + c * (W + GAP);
    const y = HEAD + GAP + r * (H + LABEL + GAP);
    composites.push({ input: `${out}/${key}.png`, left: x, top: y + LABEL });
    composites.push({
      input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${LABEL}"><rect width="100%" height="100%" fill="#17171a"/><text x="10" y="26" font-family="Noto Sans CJK KR, sans-serif" font-size="13" font-weight="700" fill="#f7f1e3">${label.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text></svg>`),
      left: x, top: y,
    });
  }
  await sharp({ create: { width: sheetW, height: sheetH, channels: 4, background: '#ffffff' } }).composite(composites).png().toFile(`${out}/v8_2-states-390.png`);
  report.shots.push('v8_2-states-390');
  report.sheetNote = NOTE;
  await writeFile(`${out}/capture-report.json`, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ ok: true, shots: report.shots.length, recheck: { changed: report.recheckChanged?.headline, same: report['v8_2-recheck-same-390'], incomparable: report['v8_2-recheck-incomparable-390'] }, states: report.states }, null, 1));
} finally {
  await browser?.close();
  server?.kill('SIGTERM');
  noKeyServer?.kill('SIGTERM');
}
