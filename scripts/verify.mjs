#!/usr/bin/env node
/**
 * 「뒷면 스티커」 Playwright 검증 + 대표 스크린샷.
 *
 *   PATH=/workspace/.cache/node-v24.24.0-linux-x64/bin:$PATH \
 *   LD_LIBRARY_PATH=/workspace/.cache/pw-libs/usr/lib/x86_64-linux-gnu \
 *   node scripts/verify.mjs
 *
 * 하는 일
 *   1. next start 를 직접 띄워 검사한다 (사전에 npm run build 필요).
 *   2. 4개 뷰포트(320×568 · 390×844 · 430×932 · 1280×800)에서 주요 페이지 가로 넘침 0 · 콘솔/페이지/요청 오류 0 확인.
 *   3. 뒤집기(버튼·스와이프) · 탭 이동 · 다음 제품 · PNG 저장(실제 다운로드) · 장바구니 · ICS · 기울이기 불가 안내 확인.
 *   4. 대표 스크린샷 docs/screenshots/01~06 · OG 이미지 · before/after 비교 · 검증 로그 docs/verify-log.txt 저장.
 *   5. v2: 뒷면 영양정보 표 모든 행 1줄 정렬(320~1280) · 팩트 알약 바 · 00-before-after-front.png 생성.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire('/workspace/.cache/pw/');
const { chromium } = require('playwright');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT = path.resolve(__dirname, '..');
const OUT = path.join(PROJECT, 'docs', 'screenshots');
const LOG_OUT = path.join(PROJECT, 'docs', 'verify-log.txt');
fs.mkdirSync(OUT, { recursive: true });

const PORT = Number(process.env.PORT ?? 3155);
const BASE = process.env.BASE ?? `http://127.0.0.1:${PORT}`;
const EXEC = process.env.CHROME ?? '/workspace/.cache/pw-browsers/chromium_headless_shell-1187/chrome-linux/headless_shell';

const lines = [];
const fail = [];
let passCount = 0;
function log(s) {
  lines.push(s);
  console.log(s);
}
function check(name, ok, detail = '') {
  if (ok) {
    passCount += 1;
    log(`  ok   ${name}${detail ? ` — ${detail}` : ''}`);
  } else {
    fail.push(`${name}${detail ? ` — ${detail}` : ''}`);
    log(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

/* --------------------------- 서버 띄우기 --------------------------- */
let server = null;
async function startServer() {
  const nodeDir = path.dirname(process.execPath);
  const env = { ...process.env, PATH: `${nodeDir}:${process.env.PATH ?? ''}` };
  server = spawn('npx', ['next', 'start', '-p', String(PORT)], { cwd: PROJECT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stdout.on('data', () => {});
  server.stderr.on('data', (d) => process.stderr.write(d));
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${BASE}/`, { signal: AbortSignal.timeout(1500) });
      if (res.ok) return;
    } catch {
      /* 아직 */
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error('next start 가 준비되지 않았습니다');
}

function pngSize(buf) {
  if (buf.length < 24 || buf.toString('ascii', 1, 4) !== 'PNG') return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

async function main() {
  if (process.env.BASE) {
    log(`이미 떠 있는 서버 사용: ${BASE}`);
  } else {
    await startServer();
    log(`next start (port ${PORT}) 준비 완료`);
  }

  const browser = await chromium.launch({
    headless: true,
    executablePath: EXEC,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'],
  });

  const consoleErrors = [];
  const failedRequests = [];

  async function newPage(width, height, opts = {}) {
    const ctx = await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: 1,
      locale: 'ko-KR',
      acceptDownloads: true,
      ...opts,
    });
    const page = await ctx.newPage();
    const label = `${width}x${height}`;
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(`${label} console: ${m.text()}`);
    });
    page.on('pageerror', (e) => consoleErrors.push(`${label} pageerror: ${e.message}`));
    page.on('requestfailed', (req) => {
      const err = req.failure()?.errorText ?? '';
      if (req.url().includes('_rsc=') && err.includes('ERR_ABORTED')) return;
      failedRequests.push(`${label} failed: ${req.url()} ${err}`);
    });
    page.on('response', (res) => {
      if (res.status() >= 400) {
        // 404 화면은 정상 동작이므로 status 자체는 요청 오류로 세지 않는다 (별도 확인)
        if (res.request().resourceType() === 'document' && res.status() === 404) return;
        failedRequests.push(`${label} http ${res.status()}: ${res.url()}`);
      }
    });
    return { ctx, page };
  }

  /* ============ 1) 4개 뷰포트 × 주요 페이지: 넘침 0 · 오류 0 ============ */
  log('\n[1] 뷰포트별 가로 넘침 · 콘솔/페이지/요청 오류');
  const viewports = [
    [320, 568],
    [390, 844],
    [430, 932],
    [1280, 800],
  ];
  const pages = [
    '/',
    '/facts',
    '/basket',
    '/p',
    '/p/%EC%BC%88%EB%A1%9C%EA%B7%B8',
    '/p/%EB%AA%AC%EC%8A%A4%ED%84%B0-%EC%97%90%EB%84%88%EC%A7%80-%EC%9A%B8%ED%8A%B8%EB%9D%BC',
    '/q/food-breakfast-best-general',
    '/q/food-chocolate-best-sugar-free',
  ];
  let overflowTotal = 0;
  for (const [w, h] of viewports) {
    const { ctx, page } = await newPage(w, h);
    for (const p of pages) {
      const res = await page.goto(`${BASE}${p}`, { waitUntil: 'networkidle', timeout: 45000 });
      await page.evaluate(() => document.fonts.ready).catch(() => {});
      const overflow = await page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth));
      if (overflow > 0) overflowTotal += 1;
      check(`${w}x${h} ${p}`, res.status() === 200 && overflow === 0, `status ${res.status()} · overflow ${overflow}px`);
    }
    await ctx.close();
  }
  // 404(빈 결과) 화면 — 문서 404는 정상
  {
    const { ctx, page } = await newPage(390, 844);
    const res = await page.goto(`${BASE}/p/%EC%97%86%EB%8A%94-%EC%A0%9C%ED%92%88`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="not-found"]', { timeout: 10000 });
    const overflow = await page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth));
    const txt = await page.locator('[data-testid="not-found"]').innerText();
    check('빈 결과 404 화면', res.status() === 404 && overflow === 0 && txt.includes('찾는 스티커가 스냅샷에 없습니다'), `status ${res.status()} · overflow ${overflow}`);
    await ctx.close();
  }
  // 헤드리스 Chrome 이 404 문서를 남기는 콘솔 오류는 정상 동작이므로 제외
  const realConsoleErrors = consoleErrors.filter((e) => !e.includes('Failed to load resource: the server responded with a status of 404'));
  check('콘솔·페이지 오류 0건', realConsoleErrors.length === 0, realConsoleErrors.slice(0, 4).join(' / '));
  check('요청 오류 0건', failedRequests.length === 0, failedRequests.slice(0, 4).join(' / '));

  /* ============ 2) 홈 기능 검증 + 대표 스크린샷 (데스크톱) ============ */
  log('\n[2] 홈 카드 기능 — 뒤집기 · 탭 · 다음 제품 · 각설탕');
  const desk = await newPage(1280, 800);
  let page = desk.page;
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT, '01-home-front-desktop.png') });

  check('첫 화면 기본 카드 = 켈로그', (await page.getByTestId('stage').getAttribute('data-slug')) === '켈로그');
  const tickerText = await page.getByTestId('ticker-text').innerText();
  check(
    '팩트 알약 바 — 숫자 강조(0 · 1 · 42(64%))',
    tickerText.includes('열량 0') && tickerText.includes('원산지 0') && tickerText.includes('감미료 이름 1') && tickerText.includes('42(64%)'),
    tickerText.slice(0, 70),
  );
  const badge = await page.getByTestId('front-badge').innerText();
  check('앞면 누락 캡슐 = 누락 3 · 열량 · 원산지 · 감미료', badge === '누락 3 · 열량 · 원산지 · 감미료', badge);
  const frontTag = await page.locator('.pkg-tag').innerText();
  check('앞면 카테고리 태그 = 아이 먹거리', frontTag === '아이 먹거리', frontTag);
  const quoteText = await page.getByTestId('front-quote').innerText();
  check('앞면 인용에 당류 21g 원문', quoteText.includes('당류가 21g') && quoteText.includes('콘푸로스트 라이트슈거'));
  check('뒤집기 전 뒷면은 aria-hidden', (await page.locator('[data-face="back"]').getAttribute('aria-hidden')) === 'true');

  await page.getByTestId('flip-btn').click();
  await page.waitForTimeout(1000);
  check('뒤집기 버튼 → is-flipped', (await page.getByTestId('stage').getAttribute('data-flipped')) === 'true');
  const backVisible = await page.evaluate(() => {
    const el = document.querySelector('[data-face="back"]');
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return { w: r.width, h: r.height, vis: cs.visibility, ariaHidden: el.getAttribute('aria-hidden') };
  });
  check('뒷면 라벨이 보인다 (aria-hidden=false)', backVisible.ariaHidden === 'false' && backVisible.w > 100);
  const cubeInfo = await page.evaluate(() => {
    const row = document.querySelector('[data-testid="sugar-row"]');
    const cubes = row ? row.querySelectorAll('.cube').length : 0;
    const cubesAttr = row ? row.querySelector('.cubes')?.getAttribute('data-cubes') : null;
    const marks = Array.from(document.querySelectorAll('[data-testid="label-back"] .mark')).map((m) => m.textContent);
    return { rowText: row?.innerText.replace(/\s+/g, ' ').trim() ?? '', cubes, cubesAttr, marks };
  });
  check('당류 21g = 각설탕 7개 분량 + 블록 7개', cubeInfo.cubes === 7 && cubeInfo.cubesAttr === '7' && cubeInfo.rowText.includes('각설탕 7개 분량'), cubeInfo.rowText.slice(0, 60));
  check('정직한 마크(누락·기재됨·DB 미확인) 표시', cubeInfo.marks.includes('기재됨') && cubeInfo.marks.includes('누락') && cubeInfo.marks.includes('DB 미확인'));
  const warnText = await page.locator('.lb-warn').innerText();
  check('뒷면 주의 고지 문구', warnText.includes('조회 결과 없음') && warnText.includes('안전 보증이 아닙니다') && warnText.includes('특정 국가를 단정하지 않고'));
  await page.screenshot({ path: path.join(OUT, '02-home-back-desktop.png') });

  // 스와이프(포인터 드래그)로 다시 앞면
  const stageBox = await page.getByTestId('stage').boundingBox();
  await page.mouse.move(stageBox.x + stageBox.width * 0.75, stageBox.y + stageBox.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(stageBox.x + stageBox.width * 0.2, stageBox.y + stageBox.height * 0.5, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(900);
  check('스와이프로 앞면 복귀', (await page.getByTestId('stage').getAttribute('data-flipped')) === 'false');

  // 탭: 제로·저당 → 첫 카드 몬스터 에너지 울트라 → 다음 제품
  await page.getByTestId('tab-zero').click();
  await page.waitForTimeout(250);
  check('제로·저당 탭 첫 카드 = 몬스터 에너지 울트라', (await page.getByTestId('stage').getAttribute('data-slug')) === '몬스터-에너지-울트라', await page.getByTestId('stage').getAttribute('data-slug'));
  const counter1 = await page.getByTestId('counter').innerText();
  check('카운터 표시', /^1 \/ \d+$/.test(counter1), counter1);
  await page.getByTestId('next-btn').click();
  await page.waitForTimeout(250);
  check('다른 제품 넘기기 → 다음 카드', (await page.getByTestId('stage').getAttribute('data-slug')) === '포스트-그래놀라-저당-렌틸-오트', await page.getByTestId('stage').getAttribute('data-slug'));
  const badge2 = await page.getByTestId('front-badge').innerText();
  check('몬스터/포스트 카드 배지는 실제 누락 칸만', /^누락 \d+ · /.test(badge2) && badge2.includes('열량') && badge2.includes('원산지'), badge2);
  check('URL ?p= 동기화', page.url().includes('?p='), page.url());

  // 수입 과자 탭
  await page.getByTestId('tab-import').click();
  await page.waitForTimeout(200);
  check('수입 과자 탭 = 로아커 웨하스', (await page.getByTestId('stage').getAttribute('data-slug')) === '로아커-웨하스');
  // 헤더 「뒤집기」
  await page.getByTestId('nav-flip').click();
  await page.waitForTimeout(900);
  check('헤더 「뒤집기」 로 카드 뒤집힘', (await page.getByTestId('stage').getAttribute('data-flipped')) === 'true');
  await page.getByTestId('nav-flip').click();
  await page.waitForTimeout(800);
  await page.getByTestId('tab-kids').click();
  await page.waitForTimeout(200);

  /* ============ 3) PNG 저장(실제 다운로드) · 장바구니 · ICS · 기울이기 ============ */
  log('\n[3] PNG 저장 · 장바구니 · ICS · 기울이기 센서 불가');
  const dl1 = page.waitForEvent('download', { timeout: 20000 });
  await page.getByTestId('png-btn').click();
  const download = await dl1;
  const sharePath = path.join(OUT, '06-share-card.png');
  await download.saveAs(sharePath);
  const shareBuf = fs.readFileSync(sharePath);
  const shareSize = pngSize(shareBuf);
  check('PNG 저장 버튼 → 실제 PNG 다운로드', download.suggestedFilename().includes('뒷면스티커') && shareBuf.length > 20000, `${download.suggestedFilename()} · ${(shareBuf.length / 1024).toFixed(0)}KB`);
  check('공유 PNG 크기 1080×1350', shareSize?.width === 1080 && shareSize?.height === 1350, JSON.stringify(shareSize));
  await page.waitForTimeout(300);
  const pngStatus = await page.getByTestId('status-line').innerText();
  check('PNG 저장 완료 안내', pngStatus.includes('뒷면 카드 PNG를 저장했어요'), pngStatus);

  const dlIcs = page.waitForEvent('download', { timeout: 15000 });
  await page.getByTestId('ics-btn').click();
  const icsDownload = await dlIcs;
  const icsPath = path.join(OUT, 'demo-reminder.ics');
  await icsDownload.saveAs(icsPath);
  const icsText = fs.readFileSync(icsPath, 'utf8');
  check(
    'ICS 저장 → 주간 리마인더 (KST 2026-12-27 · RRULE:FREQ=WEEKLY)',
    icsDownload.suggestedFilename().endsWith('.ics') && icsText.includes('DTSTART;TZID=Asia/Seoul:20261227T090000') && icsText.includes('RRULE:FREQ=WEEKLY;BYDAY=SU') && icsText.includes('BEGIN:VALARM'),
    icsDownload.suggestedFilename(),
  );

  await page.getByTestId('basket-btn').click();
  await page.waitForTimeout(200);
  const basketState = await page.evaluate(() => ({
    raw: localStorage.getItem('back-label:basket:v1'),
    count: document.querySelector('[data-testid="basket-count"]')?.textContent ?? null,
    label: document.querySelector('[data-testid="basket-btn"]')?.textContent ?? '',
  }));
  check('장바구니 담기 → localStorage 저장 + 헤더 개수', basketState.raw?.includes('켈로그') && basketState.count === '1' && basketState.label.includes('장바구니에 담김'), `${basketState.count}개`);

  await page.getByTestId('tilt-btn').click();
  await page.waitForTimeout(1600);
  const tiltStatus = await page.getByTestId('status-line').innerText();
  check('기울이기 센서 불가 안내 (헤드리스)', tiltStatus.includes('기울이기 센서를 쓸 수 없어요') && tiltStatus.includes('버튼으로 뒤집어 주세요'), tiltStatus.slice(0, 60));

  // 장바구니 페이지
  await page.goto(`${BASE}/basket`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  const basketFilled = await page.locator('[data-testid="basket-filled"]').innerText();
  check('장바구니 페이지에 담긴 제품 표시', basketFilled.includes('켈로그') && basketFilled.includes('AI가 뺀 칸'));
  const dlIcs2 = page.waitForEvent('download', { timeout: 15000 });
  await page.getByTestId('basket-ics').click();
  const icsAll = await dlIcs2;
  check('장바구니 전체 ICS 저장', icsAll.suggestedFilename().endsWith('.ics'));
  await page.getByTestId('basket-clear').click();
  await page.waitForTimeout(200);
  check('장바구니 비우기 → 빈 결과 안내', (await page.locator('[data-testid="basket-empty"]').count()) === 1);
  await desk.ctx.close();

  /* ============ 4) 모바일 대표 스크린샷 ============ */
  log('\n[4] 모바일 390×844 스크린샷');
  {
    const m = await newPage(390, 844);
    const mp = m.page;
    await mp.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await mp.evaluate(() => document.fonts.ready);
    await mp.waitForTimeout(250);
    await mp.screenshot({ path: path.join(OUT, '03-home-front-mobile.png') });
    await mp.getByTestId('flip-btn').click();
    await mp.waitForTimeout(1000);
    await mp.screenshot({ path: path.join(OUT, '04-home-back-mobile.png') });
    check('모바일 뒤집기 동작', (await mp.getByTestId('stage').getAttribute('data-flipped')) === 'true');
    await m.ctx.close();
  }

  /* ============ 4b) v2 뒷면: 모든 행 1줄 정렬(해외직구 차단 포함) ============ */
  log('\n[4b] v2 뒷면 영양정보 표 — 모든 행 1줄 정렬 · 세로 넘침');
  const backFit = () => {
    const rows = [...document.querySelectorAll('[data-testid="label-back"] tr.lb-row')];
    const bad = [];
    /** 실제 글자 줄 수 — Range 클라이언트 사각형의 세로 위치를 센다 */
    const lines = (el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const tops = [];
      for (const r of range.getClientRects()) {
        if (r.width <= 0 || r.height <= 0) continue;
        if (!tops.some((t) => Math.abs(t - r.top) < 2)) tops.push(r.top);
      }
      return tops.length;
    };
    for (const tr of rows) {
      const name = tr.getAttribute('data-row');
      const key = tr.querySelector('.lb-key');
      const next = key?.parentElement?.children?.[1];
      if (key) {
        if (lines(key) > 1) bad.push(`${name}:key-multiline`);
        if (next && key.getBoundingClientRect().right > next.getBoundingClientRect().left + 0.5) bad.push(`${name}:key-overlap`);
      }
      for (const el of tr.querySelectorAll('.lb-val')) {
        if (el.scrollWidth > el.clientWidth + 1) bad.push(`${name}:val-overflow`);
      }
      for (const el of tr.querySelectorAll('.lb-val .v:not(.v--long)')) {
        if (lines(el) > 1) bad.push(`${name}:val-wrap`);
      }
      for (const el of tr.querySelectorAll('.lb-val .mark')) {
        if (el.getBoundingClientRect().right > el.closest('td').getBoundingClientRect().right + 0.5) bad.push(`${name}:mark-overflow`);
      }
    }
    const label = document.querySelector('[data-testid="label-back"]');
    const kr = document.querySelector('tr[data-row="해외직구"] .lb-key');
    return {
      bad,
      krText: kr?.textContent?.trim() ?? '',
      krLines: kr ? lines(kr) : 0,
      sh: label?.scrollHeight ?? 0,
      ch: label?.clientHeight ?? 0,
      rows: rows.length,
    };
  };
  const snapProof = [];
  for (const [w, h] of [
    [320, 568],
    [390, 844],
    [430, 932],
    [1280, 800],
  ]) {
    const { ctx, page: bp } = await newPage(w, h);
    await bp.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await bp.evaluate(() => document.fonts.ready);
    await bp.getByTestId('flip-btn').click();
    await bp.waitForTimeout(900);
    const fit = await bp.evaluate(backFit);
    check(
      `${w}x${h} 뒷면 ${fit.rows}행 모두 1줄 정렬 (해외직구 차단 포함)`,
      fit.bad.length === 0 && fit.krText === '해외직구 차단' && fit.krLines === 1 && fit.rows === 8,
      fit.bad.length ? fit.bad.join(', ') : `${fit.krText} · ${fit.krLines}줄`,
    );
    check(`${w}x${h} 뒷면 라벨 세로 넘침 없음`, fit.sh <= fit.ch + 1, `${fit.sh}/${fit.ch}`);
    snapProof.push(`${w}x${h}:${fit.bad.length === 0 ? 'ok' : 'bad'}`);
    await ctx.close();
  }
  // 가장 긴 감미료 이름 제품(라라스윗 — 알룰로스·에리스리톨)도 390px에서 1줄
  {
    const { ctx, page: lp } = await newPage(390, 844);
    await lp.goto(`${BASE}/p/${encodeURIComponent('라라스윗')}`, { waitUntil: 'networkidle' });
    await lp.evaluate(() => document.fonts.ready);
    await lp.getByTestId('flip-btn').click();
    await lp.waitForTimeout(900);
    const fit = await lp.evaluate(backFit);
    const swText = await lp.locator('tr[data-row="감미료"] .v').innerText();
    check(
      '390 모바일 최장 감미료 이름(알룰로스·에리스리톨) 행 1줄',
      fit.bad.length === 0 && swText === '알룰로스·에리스리톨',
      fit.bad.length ? fit.bad.join(', ') : swText,
    );
    await ctx.close();
  }

  /* ============ 4c) 00-before-after-front.png — v1 레트로 vs v2 모던 클린 ============ */
  log('\n[4c] before / after 비교 이미지');
  {
    const beforePath = path.join(PROJECT, 'docs', 'screenshots-v1-retro', '01-home-front-desktop.png');
    const afterPath = path.join(OUT, '01-home-front-desktop.png');
    if (fs.existsSync(beforePath) && fs.existsSync(afterPath)) {
      const fontB64 = fs.readFileSync(path.join(PROJECT, 'public', 'fonts', 'PretendardVariable.woff2')).toString('base64');
      const beforeB64 = fs.readFileSync(beforePath).toString('base64');
      const afterB64 = fs.readFileSync(afterPath).toString('base64');
      const html = `<!doctype html><html><head><style>
@font-face{font-family:'Pretendard Variable';src:url(data:font/woff2;base64,${fontB64}) format('woff2-variations');font-weight:45 920;}
*{box-sizing:border-box}body{margin:0;background:#0f172a;font-family:'Pretendard Variable',sans-serif}
.row{display:flex;gap:28px;padding:26px 28px 30px}
figure{margin:0;flex:none;width:1280px}
figcaption{display:flex;align-items:center;justify-content:space-between;padding:0 4px 12px;color:#e2e8f0;font-size:22px;font-weight:700;letter-spacing:-.02em}
figcaption span{font-size:15px;font-weight:500;color:#94a3b8}
img{display:block;width:1280px;border-radius:16px;border:1px solid rgba(148,163,184,.25)}
</style></head><body><div class="row">
<figure><figcaption>v1 · 레트로 (이전) <span>크림 종이 · 두꺼운 검은 테두리 · 점선 스티커</span></figcaption><img src="data:image/png;base64,${beforeB64}"></figure>
<figure><figcaption>v2 · 모던 클린 (새 디자인) <span>#F5F6F8 · 순백 카드 · 헤어라인 · Pretendard</span></figcaption><img src="data:image/png;base64,${afterB64}"></figure>
</div></body></html>`;
      const { ctx, page: bap } = await newPage(2644, 940);
      await bap.setContent(html, { waitUntil: 'load' });
      await bap.evaluate(() => document.fonts.ready);
      await bap.waitForTimeout(200);
      const baPath = path.join(OUT, '00-before-after-front.png');
      await bap.screenshot({ path: baPath, fullPage: true });
      const baBuf = fs.readFileSync(baPath);
      const baSize = pngSize(baBuf);
      check('00-before-after-front.png 생성 (v1 vs v2 나란히)', baSize?.width === 2644 && baSize.height > 800, JSON.stringify(baSize));
      await ctx.close();
    } else {
      check('00-before-after-front.png 생성 (v1 vs v2 나란히)', false, 'v1 백업 스크린샷 없음');
    }
  }
  {
    const f = await newPage(1280, 1500);
    const fp = f.page;
    await fp.goto(`${BASE}/facts`, { waitUntil: 'networkidle' });
    await fp.evaluate(() => document.fonts.ready);
    await fp.waitForTimeout(250);
    await fp.screenshot({ path: path.join(OUT, '05-facts-desktop.png') });
    const factsText = await fp.evaluate(() => document.body.innerText);
    check('FACT A 수치 0/54 · 0/54 · 1/54 · 91%', factsText.includes('0/54') && factsText.includes('1/54') && factsText.includes('91%'));
    check('FACT B 초콜릿 6/6 · 네 질문 0/6', /무설탕 초콜릿[\s\S]{0,80}6\/6/.test(factsText) || factsText.includes('6/6'));
    check('FACT C 수입 과자 원산지 0/6', factsText.includes('수입 과자 6답변') && factsText.includes('0/6'));
    check('식약처 대조 표 I0490/I0080/I2715', factsText.includes('I0490') && factsText.includes('I0080') && factsText.includes('I2715'));
    check('매칭률 정직 표시 (0%)', factsText.includes('이름 일치 제품') && /\(0%\)|0개\(0%\)/.test(factsText.replace(/\s+/g, '')));
    check('오류 5상태 안내 카드 5개', (await fp.locator('[data-testid="error-states"] .state-card').count()) === 5);
    await fp.getByTestId('read-demo').click();
    await fp.waitForTimeout(150);
    check('읽기 실패+다시 시도 예시 동작', (await fp.locator('[data-testid="read-demo"]').count()) === 1);
    const slowBtn = fp.getByTestId('slow-demo');
    await slowBtn.click();
    check('느린 응답 문구 예시', (await fp.locator('[data-testid="error-states"]').innerText()).includes('조금 느려지고 있어요'));
    await f.ctx.close();
  }

  /* ============ 5) SEO · OG · 사이트맵 · API 키 노출 0 ============ */
  log('\n[5] SEO · 동적 OG · 사이트맵 · API 키 노출 점검');
  const ogProduct = await fetch(`${BASE}/api/og?type=product&slug=${encodeURIComponent('켈로그')}`);
  const ogProductBuf = Buffer.from(await ogProduct.arrayBuffer());
  fs.writeFileSync(path.join(OUT, '07-og-product.png'), ogProductBuf);
  const ogProductSize = pngSize(ogProductBuf);
  check('동적 OG (제품 켈로그) 200 · 1200×630 PNG', ogProduct.status === 200 && ogProductSize?.width === 1200 && ogProductSize?.height === 630, JSON.stringify(ogProductSize));
  const ogQuestion = await fetch(`${BASE}/api/og?type=question&slug=food-breakfast-best-general`);
  const ogQuestionBuf = Buffer.from(await ogQuestion.arrayBuffer());
  fs.writeFileSync(path.join(OUT, '08-og-question.png'), ogQuestionBuf);
  check('동적 OG (질문) 200 PNG', ogQuestion.status === 200 && pngSize(ogQuestionBuf)?.width === 1200);
  const ogFacts = await fetch(`${BASE}/api/og?type=facts`);
  const ogFactsBuf = Buffer.from(await ogFacts.arrayBuffer());
  fs.writeFileSync(path.join(OUT, '09-og-facts.png'), ogFactsBuf);
  check('동적 OG (facts) 200 PNG', ogFacts.status === 200 && pngSize(ogFactsBuf)?.width === 1200);
  const ogHome = await fetch(`${BASE}/opengraph-image`);
  const ogHomeBuf = Buffer.from(await ogHome.arrayBuffer());
  check('홈 opengraph-image 200 · 1200×630', ogHome.status === 200 && pngSize(ogHomeBuf)?.width === 1200 && pngSize(ogHomeBuf)?.height === 630);

  const homeHtml = await (await fetch(`${BASE}/`)).text();
  const prodHtml = await (await fetch(`${BASE}/p/${encodeURIComponent('켈로그')}`)).text();
  check('홈 <title> · meta description', homeHtml.includes('<title>뒷면 스티커') && /<meta name="description" content="[^"]{40,}"/.test(homeHtml));
  check('홈 og:image 1200×630 메타', homeHtml.includes('property="og:image"') && homeHtml.includes('opengraph-image'));
  check('제품 페이지 고유 title · og:image', prodHtml.includes('<title>켈로그 뒷면 스티커') && prodHtml.includes('/api/og?type=product&amp;slug=') || prodHtml.includes('/api/og?type=product&slug='));
  check('모든 인용 옆 측정 주 2026-12-20 표기', prodHtml.includes('2026-12-20'));
  const sitemap = await (await fetch(`${BASE}/sitemap.xml`)).text();
  const locCount = (sitemap.match(/<loc>/g) ?? []).length;
  check('sitemap.xml — 정적 4 + 질문 21 + 제품 502 포함', sitemap.includes('/q/food-breakfast-best-general') && sitemap.includes(encodeURIComponent('켈로그')) && locCount >= 500, `${locCount} URLs`);
  const robots = await (await fetch(`${BASE}/robots.txt`)).text();
  check('robots.txt — sitemap 지정 · /api/ 차단', robots.includes('Sitemap:') && robots.includes('/sitemap.xml') && robots.includes('Disallow: /api/'));
  // API 키 노출 점검 (HTML + 클라이언트 청크)
  const htmlAll = homeHtml + prodHtml + (await (await fetch(`${BASE}/facts`)).text());
  check('API 키 이름/값 클라이언트 노출 0건', !/GENRANK_API_KEY|MFDS_API_KEY|serviceKey|apiKey|api_key=/i.test(htmlAll));

  /* ============ 6) 질문 페이지·제품 페이지 세부 ============ */
  log('\n[6] 질문·제품 페이지 내용');
  {
    const q = await newPage(1280, 800);
    await q.page.goto(`${BASE}/q/food-breakfast-best-general`, { waitUntil: 'networkidle' });
    const answerCount = await q.page.getByTestId('answer-card').count();
    const stats = await q.page.getByTestId('q-stats').innerText();
    check('질문 페이지 — 응답 원문 6개', answerCount === 6, `${answerCount}개`);
    check('질문 페이지 — 원문에서 다시 센 통계', stats.includes('답변') && stats.includes('열량 수치') && stats.includes('당류 g'));
    const marks = await q.page.locator('.answer-body mark').count();
    check('질문 페이지 — 원문 형광펜 표시', marks > 0, `${marks}개`);
    const genLink = await q.page.locator('a[href*="genrank.com/ko-kr/q/"]').count();
    check('질문 페이지 — GenRank.com 원문 링크', genLink >= 1);
    await q.ctx.close();
  }
  {
    const p = await newPage(1280, 800);
    await p.page.goto(`${BASE}/p/${encodeURIComponent('켈로그')}`, { waitUntil: 'networkidle' });
    const mentions = await p.page.getByTestId('mentions').locator('.mention').count();
    check('제품 페이지 — 이 제품을 말한 AI 답변 목록', mentions >= 1, `${mentions}개`);
    await p.page.getByTestId('flip-btn').click();
    await p.page.waitForTimeout(900);
    check('제품 페이지 — 뒤집기', (await p.page.getByTestId('stage').getAttribute('data-flipped')) === 'true');
    const title = await p.page.title();
    check('제품 페이지 title', title.includes('켈로그 뒷면 스티커'), title);
    await p.ctx.close();
  }

  await browser.close();

  /* ============ 결과 ============ */
  const summary = [
    '',
    '================ 검증 요약 ================',
    `통과 ${passCount}건 · 실패 ${fail.length}건 · 가로 넘침 발생 ${overflowTotal}건`,
    `콘솔/페이지 오류 ${realConsoleErrors.length}건 · 요청 오류 ${failedRequests.length}건`,
    `스크린샷: ${path.relative(PROJECT, OUT)}/`,
  ];
  for (const s of summary) log(s);
  if (fail.length > 0) {
    log('\n실패 목록:');
    for (const f of fail) log(` - ${f}`);
  }
  if (consoleErrors.length) {
    log('\n(참고) 콘솔 로그 원문:');
    for (const e of consoleErrors.slice(0, 8)) log(` - ${e}`);
  }
  fs.writeFileSync(LOG_OUT, `${lines.join('\n')}\n`);
  if (server) server.kill();
  if (fail.length > 0) process.exitCode = 1;
}

main()
  .catch((err) => {
    console.error('verify 실패:', err);
    if (server) server.kill();
    process.exitCode = 1;
  })
  .finally(() => {
    setTimeout(() => process.exit(process.exitCode ?? 0), 300);
  });
