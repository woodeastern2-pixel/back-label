/**
 * v8 증빙 캡처 — 실제 화면(라이브 또는 로컬 프로덕션 빌드)에서 390·1280 첫 화면, JS 꺼진 SSR 발견 블록,
 * 결정 저장 화면, 4상태(정상/빈결과/오류/OCR 실패) 합본을 만든다.
 *   OUT=../v8-evidence BASE=https://back-label.amplify.app node scripts/capture-v8-evidence.mjs
 */
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import sharp from 'sharp';

const out = process.env.OUT || '.cache/v8-evidence';
const port = process.env.PORT || '3189';
const base = process.env.BASE || 'http://127.0.0.1:' + port;
const delay = ms => new Promise(r => setTimeout(r, ms));
let server;

async function ready() {
  if (process.env.BASE) return;
  server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', port], { stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 100; i++) {
    if (await fetch(base + '/robots.txt').then(r => r.ok).catch(() => false)) return;
    await delay(200);
  }
  throw Error('server timeout');
}

const browserArgs = ['--disable-dev-shm-usage'];
let browser;
try {
  await mkdir(out, { recursive: true });
  await ready();
  browser = await chromium.launch({ args: browserArgs });
  const report = { base, at: new Date().toISOString(), shots: [] };
  const snap = async (page, name, opts = {}) => {
    const buf = await page.screenshot({ animations: 'disabled', ...opts });
    await sharp(buf).png().toFile(`${out}/${name}.png`);
    report.shots.push(name);
  };

  // ---------- 1) 홈 390 첫 화면 (정상) ----------
  let ctx = await browser.newContext({ locale: 'ko-KR', viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  let page = await ctx.newPage();
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => /(실시간 조회|최근 정상 조회|스냅샷 기준일) \d{4}-\d{2}-\d{2}/.test(document.querySelector('[data-testid="discovery-live"]')?.textContent || ''), null, { timeout: 15000 }).catch(() => {});
  await delay(500);
  await snap(page, 'v8-home-390');
  report.homeBadge = await page.getByTestId('discovery-live').innerText();
  report.homeOverflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

  // ---------- 2) 홈 1280 · 320 · 430 ----------
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await delay(500);
  await snap(page, 'v8-home-1280');
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await delay(400);
  await snap(page, 'v8-home-320');
  report.overflow320 = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  await page.setViewportSize({ width: 430, height: 932 });
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await delay(400);
  await snap(page, 'v8-home-430');
  report.overflow430 = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

  // ---------- 3) SSR 발견 블록 — JavaScript 끈 컨텍스트 ----------
  const ssrCtx = await browser.newContext({ locale: 'ko-KR', viewport: { width: 390, height: 844 }, javaScriptEnabled: false, reducedMotion: 'reduce' });
  const ssrPage = await ssrCtx.newPage();
  const ssrResp = await ssrPage.goto(base + '/', { waitUntil: 'load' });
  const ssrHtml = await ssrResp.text();
  report.ssrHtmlHas = {
    noLoadingText: !ssrHtml.includes('불러오는 중'),
    badge: ssrHtml.includes('스냅샷 기준일'),
    headline: ssrHtml.includes('AI 6곳 중'),
    sweetener1of6: ssrHtml.includes('감미료 이름 1/6'),
    quote: ssrHtml.includes('알룰로스'),
    value: ssrHtml.includes('17.69~20g') && ssrHtml.includes('4.29g'),
  };
  await ssrPage.screenshot({ path: `${out}/_ssr-full.png`, fullPage: true, animations: 'disabled' });
  const discBox = await ssrPage.locator('#discovery').boundingBox();
  if (discBox) {
    await sharp(`${out}/_ssr-full.png`)
      .extract({ left: Math.max(0, Math.floor(discBox.x)), top: Math.max(0, Math.floor(discBox.y)), width: Math.min(390, Math.ceil(discBox.width)), height: Math.ceil(discBox.height) })
      .png()
      .toFile(`${out}/v8-discovery-ssr-390.png`);
  } else {
    await ssrPage.locator('#discovery').screenshot({ path: `${out}/v8-discovery-ssr-390.png`, animations: 'disabled' });
  }
  report.ssrBox = discBox;
  report.shots.push('v8-discovery-ssr-390');
  await ssrCtx.close();

  // ---------- 4) 결정 저장 화면 ----------
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await delay(500);
  await page.getByTestId('blank-a').click();
  await page.getByTestId('blank-b').click();
  await delay(250);
  await snap(page, 'v8-flipped-390');
  await page.getByTestId('decision-change').click();
  await delay(200);
  await page.getByTestId('decision-save').click();
  await delay(400);
  await page.getByTestId('decision-saved').waitFor({ timeout: 10000 });
  await page.evaluate(() => {
    const el = document.querySelector('[data-testid="decision"]');
    const r = el.getBoundingClientRect();
    window.scrollBy({ top: r.top - 150, behavior: 'instant' });
  });
  await delay(200);
  await snap(page, 'v8-decision-saved-390');
  report.decisionSaved = await page.getByTestId('decision-saved').innerText();
  await page.screenshot({ path: `${out}/v8-decision-saved-full-390.png`, fullPage: true, animations: 'disabled' }).catch(() => {});
  // 실제 장바구니에 담긴 모습 (결정 칩 · 이유 · GenRank 링크)
  await page.getByTestId('decision-saved-link').click();
  await page.getByTestId('basket-filled').waitFor({ timeout: 15000 });
  await delay(500);
  await snap(page, 'v8-basket-saved-390');
  report.basketText = (await page.getByTestId('basket-filled').innerText()).replace(/\s+/g, ' ').slice(0, 220);
  await ctx.close();

  // ---------- 5) 4상태: 정상 / 빈 결과 / 오류(API 실패) / OCR 실패 ----------
  const stateShots = {};
  // 정상 — 홈 발견 블록(정상 조회)
  ctx = await browser.newContext({ locale: 'ko-KR', viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  page = await ctx.newPage();
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await delay(900);
  await page.evaluate(() => { const el = document.querySelector('#discovery'); window.scrollBy({ top: el.getBoundingClientRect().top - 60, behavior: 'instant' }); });
  await delay(150);
  stateShots.normal = await page.screenshot({ animations: 'disabled' });
  report.stateNormalBadge = await page.getByTestId('discovery-live').innerText();
  // 빈 결과 — 검색 0건
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.getByTestId('home-search').fill('없는제품xyz');
  await page.getByTestId('home-results').waitFor({ timeout: 5000 });
  await delay(150);
  stateShots.empty = await page.screenshot({ animations: 'disabled' });
  report.stateEmpty = (await page.getByTestId('home-results').innerText()).slice(0, 80);
  await ctx.close();

  // 오류 — GenRank API 실패 → 스냅샷 폴백 + 오류 안내
  ctx = await browser.newContext({ locale: 'ko-KR', viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  page = await ctx.newPage();
  await page.route('**/api/genrank/**', route => route.abort());
  await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
  await page.getByTestId('discovery-note').waitFor({ timeout: 15000 });
  await delay(400);
  await page.evaluate(() => { const el = document.querySelector('#discovery'); window.scrollBy({ top: el.getBoundingClientRect().top - 60, behavior: 'instant' }); });
  await delay(150);
  stateShots.error = await page.screenshot({ animations: 'disabled' });
  report.stateError = (await page.getByTestId('discovery-note').innerText()).slice(0, 120);
  await ctx.close();

  // OCR 실패 — 이미지가 아닌 파일을 넣으면 인식기가 읽지 못하고 안내 + 다시 시도/대체 경로를 보여 준다
  ctx = await browser.newContext({ locale: 'ko-KR', viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  page = await ctx.newPage();
  await writeFile(`${out}/not-an-image.txt`, 'this is not an image — OCR failure state check\n');
  await page.goto(base + '/scan', { waitUntil: 'networkidle' });
  await page.getByTestId('scan-file-input').setInputFiles(`${out}/not-an-image.txt`);
  await page.getByTestId('scan-error').waitFor({ timeout: 90000 });
  await delay(200);
  await page.evaluate(() => { const el = document.querySelector('[data-testid="scan-error"]'); window.scrollBy({ top: el.getBoundingClientRect().top - 120, behavior: 'instant' }); });
  await delay(150);
  stateShots.ocrfail = await page.screenshot({ animations: 'disabled' });
  report.stateOcrFail = (await page.getByTestId('scan-error').innerText()).replace(/\s+/g, ' ').slice(0, 160);
  await ctx.close();

  // /scan 첫 화면 (카메라 권한 안내 포함)
  ctx = await browser.newContext({ locale: 'ko-KR', viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  page = await ctx.newPage();
  await page.goto(base + '/scan', { waitUntil: 'networkidle' });
  await delay(300);
  await snap(page, 'v8-scan-390');
  await ctx.close();

  // ---------- 4상태 합본 (2×2, 각 390 폭 그대로) ----------
  const W = 390, H = 844, GAP = 14, LABEL = 40;
  const cells = [
    ['normal', '정상 — 스냅샷/실시간 조회 · 발견 블록'],
    ['empty', '빈 결과 — 검색 0건 안내'],
    ['error', '오류 — API 실패 → 스냅샷 기준일 + 다시 조회'],
    ['ocrfail', 'OCR 실패 — 사진을 읽지 못했습니다 + 대체 경로'],
  ];
  const cols = 2, rows = 2;
  const sheetW = cols * W + (cols + 1) * GAP;
  const sheetH = rows * (H + LABEL) + (rows + 1) * GAP;
  const composites = [];
  for (let i = 0; i < cells.length; i++) {
    const [key, label] = cells[i];
    const c = Math.floor(i % cols), r = Math.floor(i / cols);
    const x = GAP + c * (W + GAP);
    const y = GAP + r * (H + LABEL + GAP);
    composites.push({ input: Buffer.from(stateShots[key]), left: x, top: y + LABEL });
    const svg = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${LABEL}"><rect width="100%" height="100%" fill="#17171a"/><text x="12" y="26" font-family="Noto Sans CJK KR, sans-serif" font-size="16" font-weight="700" fill="#f7f1e3">${label.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text></svg>`,
    );
    composites.push({ input: svg, left: x, top: y });
  }
  await sharp({ create: { width: sheetW, height: sheetH, channels: 4, background: '#ffffff' } })
    .composite(composites)
    .png()
    .toFile(`${out}/v8-states-390.png`);
  report.shots.push('v8-states-390');

  await writeFile(`${out}/capture-report.json`, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 1));
} finally {
  await browser?.close();
  server?.kill('SIGTERM');
}
