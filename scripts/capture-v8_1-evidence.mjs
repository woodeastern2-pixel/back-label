/**
 * v8.1 증빙 캡처 — 라이브(또는 로컬 프로덕션 빌드) 390×844 첫 화면·뒤집기·열량 역전·결정 카드·
 * 발견 블록(실시간/SSR)과 상태별 개별 캡처(normal·empty·delay·api-error·no-key·camera-denied·ocr-fail).
 *   OUT=../v8_1-evidence BASE=https://back-label.amplify.app node scripts/capture-v8_1-evidence.mjs
 * 표기: 물리폰 미검증 · 390×844 viewport · 합성 라벨
 */
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import sharp from 'sharp';

const out = process.env.OUT || '.cache/v8_1-evidence';
const port = process.env.PORT || '3190';
const noKeyPort = process.env.NOKEY_PORT || '3191';
const base = process.env.BASE || 'http://127.0.0.1:' + port;
const noKeyBase = 'http://127.0.0.1:' + noKeyPort;
const NOTE = '물리폰 미검증 · 390×844 viewport · 합성 라벨';
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
let server, noKeyServer;

async function waitServer(url) {
  for (let i = 0; i < 120; i++) {
    if (await fetch(url + '/robots.txt').then((r) => r.ok).catch(() => false)) return;
    await delay(200);
  }
  throw Error('server timeout ' + url);
}

async function ready() {
  if (process.env.BASE) return;
  server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', port], {
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  await waitServer(base);
}
async function readyNoKey() {
  if (process.env.BASE) return;
  const env = { ...process.env, GENRANK_API_KEY: '' };
  noKeyServer = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', noKeyPort], {
    stdio: ['ignore', 'ignore', 'inherit'], env,
  });
  await waitServer(noKeyBase);
}

let browser;
try {
  await mkdir(out, { recursive: true });
  await ready();
  await readyNoKey();
  browser = await chromium.launch({ args: ['--disable-dev-shm-usage'] });
  const report = { base, noKeyBase, note: NOTE, at: new Date().toISOString(), shots: [], states: {} };

  const newCtx = (extra = {}) => browser.newContext({ locale: 'ko-KR', viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', ...extra });
  const snap = async (page, name) => {
    await sharp(await page.screenshot({ animations: 'disabled' })).png().toFile(`${out}/${name}.png`);
    report.shots.push(name);
  };

  // ---------- 1) 홈 390 첫 화면 → 뒤집기 → 열량 역전 → 저장 → 새로고침 ----------
  let ctx = await newCtx();
  let page = await ctx.newPage();
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => /(실시간 조회|최근 정상 조회|스냅샷 기준일) \d{4}-\d{2}-\d{2}/.test(document.querySelector('[data-testid="discovery-live"]')?.textContent || ''), null, { timeout: 15000 }).catch(() => {});
  await delay(500);
  await snap(page, 'v8_1-home-390');
  report.home = {
    badge: await page.getByTestId('discovery-live').innerText(),
    sourceLine: await page.getByTestId('discovery-source-line').innerText(),
    nextWeek: await page.getByTestId('next-week-note').innerText(),
    overflow: await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  };

  await page.getByTestId('blank-a').click();
  await page.getByTestId('blank-b').click();
  await delay(250);
  await snap(page, 'v8_1-flipped-390');
  report.flipped = await page.getByTestId('lower-banner').innerText();

  await page.getByTestId('criterion-kcal').click();
  await delay(250);
  await snap(page, 'v8_1-kcal-reversal-390');
  report.kcal = await page.getByTestId('lower-banner').innerText();

  await page.getByTestId('criterion-sugar').click();
  await delay(150);
  await page.getByTestId('decision-change').click();
  await delay(150);
  await page.getByTestId('decision-reason').fill('당류 4.29g(100ml) 보고 바꿈');
  await page.getByTestId('decision-save').click();
  await delay(300);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await delay(150);
  await snap(page, 'v8_1-saved-card-390');
  report.savedCard = await page.getByTestId('my-decision-card').innerText();
  // 저장 직후 화면 (결정 영역까지 스크롤)
  await page.evaluate(() => {
    const el = document.querySelector('[data-testid="decision"]');
    const r = el.getBoundingClientRect();
    window.scrollBy({ top: r.top - 90, behavior: 'instant' });
  });
  await delay(150);
  await snap(page, 'v8_1-decision-saved-390');
  await page.getByTestId('decision-saved-link').click();
  await page.getByTestId('basket-filled').waitFor({ timeout: 15000 });
  await delay(400);
  await snap(page, 'v8_1-basket-saved-390');
  report.basket = (await page.getByTestId('basket-filled').innerText()).replace(/\s+/g, ' ').slice(0, 200);
  await ctx.close();

  // ---------- 2) 발견 블록(실시간) ----------
  ctx = await newCtx();
  page = await ctx.newPage();
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => /(실시간 조회|최근 정상 조회)/.test(document.querySelector('[data-testid="discovery-live"]')?.textContent || ''), null, { timeout: 15000 }).catch(() => {});
  await delay(400);
  await page.locator('#discovery').screenshot({ path: `${out}/v8_1-discovery-live-390.png`, animations: 'disabled' }).catch(() => {});
  report.shots.push('v8_1-discovery-live-390');
  // 변화 블록 화면
  await page.evaluate(() => { const el = document.querySelector('#discovery'); window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top - 55, behavior: 'instant' }); });
  await delay(150);
  await snap(page, 'v8_1-discovery-top-390');
  report.discoverySourceLine = await page.getByTestId('discovery-source-line').innerText().catch(() => '');
  report.discoveryChange = await page.getByTestId('discovery-change').innerText().catch(() => '');
  report.discoveryHonest = await page.getByTestId('discovery-honest').innerText().catch(() => '');
  await ctx.close();

  // ---------- 3) JS 끈 SSR 첫 HTML ----------
  const ssrCtx = await browser.newContext({ locale: 'ko-KR', viewport: { width: 390, height: 844 }, javaScriptEnabled: false, reducedMotion: 'reduce' });
  const ssrPage = await ssrCtx.newPage();
  const ssrResp = await ssrPage.goto(base + '/', { waitUntil: 'load' });
  const ssrHtml = await ssrResp.text();
  report.ssrHtmlHas = {
    noLoadingText: !ssrHtml.includes('불러오는 중'),
    snapshotLine: ssrHtml.includes('기준 주 2026-12-20 스냅샷 · GenRank.com API'),
    dbDate: ssrHtml.includes('식약처 DB 기준일 2026-12-23'),
    value: ssrHtml.includes('17.69~20g') && ssrHtml.includes('4.29g'),
    headline: ssrHtml.includes('AI 6곳 중'),
    noDecisionCard: !ssrHtml.includes('data-testid="my-decision-card"'),
  };
  await ssrPage.screenshot({ path: `${out}/v8_1-firstfold-ssr-390.png`, animations: 'disabled' });
  report.shots.push('v8_1-firstfold-ssr-390');
  await ssrPage.locator('#discovery').screenshot({ path: `${out}/v8_1-discovery-ssr-390.png`, animations: 'disabled' }).catch(() => {});
  report.shots.push('v8_1-discovery-ssr-390');
  await ssrCtx.close();

  // ---------- 4) 1280 · 320 · 430 ----------
  ctx = await newCtx({ viewport: { width: 1280, height: 800 } });
  page = await ctx.newPage();
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await delay(500);
  await snap(page, 'v8_1-home-1280');
  await ctx.close();
  ctx = await newCtx({ viewport: { width: 320, height: 720 } });
  page = await ctx.newPage();
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await delay(400);
  await snap(page, 'v8_1-home-320');
  report.overflow320 = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  await ctx.close();
  ctx = await newCtx({ viewport: { width: 430, height: 932 } });
  page = await ctx.newPage();
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await delay(400);
  await snap(page, 'v8_1-home-430');
  report.overflow430 = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  await ctx.close();

  // ---------- 5) 상태별 개별 캡처 (7종) ----------
  // normal — 발견 블록 정상(실시간/최근 정상 조회)
  ctx = await newCtx();
  page = await ctx.newPage();
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => /(실시간 조회|최근 정상 조회)/.test(document.querySelector('[data-testid="discovery-live"]')?.textContent || ''), null, { timeout: 15000 }).catch(() => {});
  await delay(500);
  await page.evaluate(() => { const el = document.querySelector('#discovery'); window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top - 55, behavior: 'instant' }); });
  await delay(150);
  await snap(page, 'state-normal');
  report.states.normal = await page.getByTestId('discovery-live').innerText();
  // empty — 검색 0건 (검색 토글을 연 뒤)
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  if (!(await page.evaluate(() => document.querySelector('[data-testid="more-tools"]')?.hasAttribute('open')))) await page.getByTestId('more-toggle').click();
  await page.getByTestId('home-search').fill('없는제품xyz');
  await page.getByTestId('home-results').waitFor({ timeout: 5000 });
  await delay(150);
  await snap(page, 'state-empty');
  report.states.empty = (await page.getByTestId('home-results').innerText()).replace(/\s+/g, ' ').slice(0, 120);
  await ctx.close();

  // delay — 응답 7초 지연 → 타임아웃 안내 + 다시 조회
  ctx = await newCtx();
  page = await ctx.newPage();
  await page.route('**/api/genrank/**', () => { /* 응답을 보내지 않는다 — 7초 뒤 클라이언트가 중단 */ });
  await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
  await page.getByTestId('discovery-note').waitFor({ timeout: 20000 });
  await page.waitForFunction(() => /응답이 늦어/.test(document.querySelector('[data-testid="discovery-note"]')?.textContent || ''), null, { timeout: 15000 });
  await delay(200);
  await page.evaluate(() => { const el = document.querySelector('#discovery'); window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top - 55, behavior: 'instant' }); });
  await delay(150);
  await snap(page, 'state-delay');
  report.states.delay = (await page.getByTestId('discovery-note').innerText()).replace(/\s+/g, ' ').slice(0, 140);
  await ctx.close();

  // api-error — GenRank API 실패(요청 중단) → 스냅샷 폴백 + 사유 + 다시 조회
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

  // no-key — 서버에 GENRANK_API_KEY 없음(로컬 서버 3191) → 스냅샷 기준일 + 키 없음 안내
  if (!process.env.BASE) {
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
  }

  // camera-denied — 카메라 없는 환경(헤드리스)의 /scan 카메라 안내 + 대체 경로
  ctx = await newCtx();
  page = await ctx.newPage();
  await page.goto(base + '/scan', { waitUntil: 'networkidle' });
  await delay(300);
  await snap(page, 'state-camera-denied');
  report.states.cameraDenied = (await page.getByTestId('scan-camera-help').innerText()).replace(/\s+/g, ' ').slice(0, 140);
  await ctx.close();

  // ocr-fail — 이미지가 아닌 파일 → '사진을 읽지 못했습니다' + 다시 시도/대체 경로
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

  // ---------- 6) 7상태 합본 (390×844 그대로, 상단 캡션에 물리폰 미검증 표기) ----------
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
    { input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${sheetW}" height="${HEAD}"><rect width="100%" height="100%" fill="#17171a"/><text x="16" y="30" font-family="Noto Sans CJK KR, sans-serif" font-size="17" font-weight="700" fill="#f7f1e3">뒷면 스티커 v8.1 상태별 캡처 — ${NOTE}</text></svg>`), left: 0, top: 0 },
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
  await sharp({ create: { width: sheetW, height: sheetH, channels: 4, background: '#ffffff' } })
    .composite(composites)
    .png()
    .toFile(`${out}/v8_1-states-390.png`);
  report.shots.push('v8_1-states-390');
  report.sheetNote = NOTE;

  await writeFile(`${out}/capture-report.json`, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 1));
} finally {
  await browser?.close();
  server?.kill('SIGTERM');
  noKeyServer?.kill('SIGTERM');
}
