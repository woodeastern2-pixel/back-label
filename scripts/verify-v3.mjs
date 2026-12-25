#!/usr/bin/env node
/**
 * 「뒷면 스티커」 v3 — 성수동 컨셉 매대(③) × X-Ray 광학 돋보기(②) Playwright 검증·캡처.
 *
 *   PATH=/workspace/.cache/node-v24.24.0-linux-x64/bin:$PATH \
 *   LD_LIBRARY_PATH=/workspace/.cache/pw-libs/usr/lib/x86_64-linux-gnu \
 *   node scripts/verify-v3.mjs
 *
 * 사전: npm run build
 * 산출물: docs/screenshots-v3/01~09 · v3-aisle-xray-demo.gif · v3-verify-log.txt
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire('/workspace/.cache/pw/');
const { chromium } = require('playwright');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT = path.resolve(__dirname, '..');
const OUT = path.join(PROJECT, 'docs', 'screenshots-v3');
const LOG_OUT = path.join(OUT, 'v3-verify-log.txt');
fs.mkdirSync(OUT, { recursive: true });

const PORT = Number(process.env.PORT ?? 3168);
const BASE = process.env.BASE ?? `http://127.0.0.1:${PORT}`;
const EXEC = process.env.CHROME ?? '/workspace/.cache/pw-browsers/chromium_headless_shell-1187/chrome-linux/headless_shell';
const KELLOGG_SLUG = '켈로그';
const KELLOGG_URL = encodeURIComponent(KELLOGG_SLUG);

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

/* --------------------- 브라우저 페이지 공통 도우미 --------------------- */
const consoleErrors = [];
const failedRequests = [];

async function newPage(browser, width, height, opts = {}) {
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
      if (res.request().resourceType() === 'document' && res.status() === 404) return;
      failedRequests.push(`${label} http ${res.status()}: ${res.url()}`);
    }
  });
  return { ctx, page };
}

async function ready(page, wait = 400) {
  await page.evaluate(() => document.fonts.ready).catch(() => {});
  await page.waitForTimeout(wait);
}

/** 가로 넘침(문서) — 0이어야 한다 */
function docOverflow(page) {
  return page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth));
}

/** 잘린 텍스트 — overflow가 hidden/auto인 요소에서 실제 텍스트가 넘치는 경우만.
 *  패키지 일러스트(.pk)·투시판(.xr-zone/.xr-plate)·장식용 가로 스크롤 탭(.as-tabs)·스크롤 가능한 패널 자체는 제외. */
function clipScan() {
  const out = [];
  const sel = 'h1,h2,h3,h4,p,span,em,b,strong,small,li,button,a,div';
  document.querySelectorAll(sel).forEach((el) => {
    if (el.classList.contains('visually-hidden')) return;
    if (el.closest('.pk') || el.closest('.xr-plate') || el.closest('.xr-zone') || el.closest('.xr-lens')) return;
    if (el.closest('.as-tabs')) return;
    if (el.classList.contains('as-panel')) return;
    if (el.classList.contains('as-hint')) return; // 한 줄 말줄임 허용 (title/전체 내용은 별도 확인)
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none') return;
    if (el.offsetParent === null && cs.position !== 'fixed') return;
    const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 0);
    if (!hasText) return;
    const clipX = cs.overflowX !== 'visible' || cs.overflow === 'hidden' || cs.overflow === 'auto' || cs.overflow === 'scroll';
    const clipY = cs.overflowY !== 'visible' || cs.overflow === 'hidden' || cs.overflow === 'auto' || cs.overflow === 'scroll';
    if ((clipX && el.scrollWidth > el.clientWidth + 1) || (clipY && el.scrollHeight > el.clientHeight + 1)) {
      out.push({ tag: el.tagName, cls: String(el.className).slice(0, 44), txt: el.textContent.trim().slice(0, 36), sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight });
    }
  });
  return out;
}

async function clips(page) {
  return page.evaluate(clipScan);
}

function rectOf(page, selector) {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) };
  }, selector);
}

async function zoneBox(page) {
  return page.evaluate(() => {
    const z = document.querySelector('.xr-zone');
    if (!z) return null;
    const r = z.getBoundingClientRect();
    return {
      l: r.left,
      t: r.top,
      w: r.width,
      h: r.height,
      lx: parseFloat(z.style.getPropertyValue('--lx')),
      ly: parseFloat(z.style.getPropertyValue('--ly')),
      clip: getComputedStyle(document.querySelector('.xr-xray')).clipPath || getComputedStyle(document.querySelector('.xr-xray')).webkitClipPath,
    };
  });
}

function designPoint(zb, dx, dy) {
  return { x: zb.l + (dx / 560) * zb.w, y: zb.t + (dy / 690) * zb.h };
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
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none', '--force-color-profile=srgb'],
  });

  /* ============ 1) 5개 뷰포트 × 주요 페이지: 가로 넘침 0 · 잘린 텍스트 0 ============ */
  log('\n[1] 320·390·430·1280·1440 뷰포트 — 가로 넘침 · 잘린 텍스트');
  const viewports = [
    [320, 568],
    [390, 844],
    [430, 932],
    [1280, 800],
    [1440, 900],
  ];
  const pageRoutes = ['/', '/facts', '/basket', '/p', `/p/${KELLOGG_URL}`, '/q/food-breakfast-best-general'];
  let overflowTotal = 0;
  let clipTotal = 0;
  for (const [w, h] of viewports) {
    const { ctx, page } = await newPage(browser, w, h, w <= 430 ? { hasTouch: true, isMobile: true } : {});
    for (const route of pageRoutes) {
      const res = await page.goto(`${BASE}${route}`, { waitUntil: 'networkidle', timeout: 45000 });
      await ready(page, 150);
      const ov = await docOverflow(page);
      const cl = await clips(page);
      if (ov > 0) overflowTotal += 1;
      clipTotal += cl.length;
      check(`${w}x${h} ${route}`, res.status() === 200 && ov === 0 && cl.length === 0, `status ${res.status()} · overflow ${ov}px · clipped ${cl.length}${cl.length ? ` (${cl.slice(0, 2).map((c) => `${c.tag}.${c.cls}`).join(', ')})` : ''}`);
    }
    await ctx.close();
  }
  // 404
  {
    const { ctx, page } = await newPage(browser, 390, 844, { hasTouch: true, isMobile: true });
    const res = await page.goto(`${BASE}/p/${encodeURIComponent('없는-제품')}`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="not-found"]', { timeout: 10000 });
    const ov = await docOverflow(page);
    const txt = await page.locator('[data-testid="not-found"]').innerText();
    check('빈 결과 404 화면', res.status() === 404 && ov === 0 && txt.includes('찾는 스티커가 스냅샷에 없습니다'), `status ${res.status()} · overflow ${ov}`);
    await ctx.close();
  }
  const realConsoleErrors = consoleErrors.filter((e) => !e.includes('Failed to load resource: the server responded with a status of 404'));
  check('콘솔·페이지 오류 0건', realConsoleErrors.length === 0, realConsoleErrors.slice(0, 4).join(' / '));
  check('요청 오류 0건', failedRequests.length === 0, failedRequests.slice(0, 4).join(' / '));

  /* ============ 2) 홈 1440×900 — 기본 매대 ============ */
  log('\n[2] 홈 1440×900 — 성수동 컨셉 매대 (시그니처 10종)');
  const desktop = await newPage(browser, 1440, 900);
  const page = desktop.page;
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await ready(page, 500);
  await page.screenshot({ path: path.join(OUT, '01-v3-shelf-desktop.png') });

  const home = await page.evaluate(() => {
    const vis = [...document.querySelectorAll('.as-slot')].filter((el) => el.getBoundingClientRect().width > 0 && getComputedStyle(el).display !== 'none' && el.offsetParent !== null);
    const sigTiers = [...document.querySelectorAll('.as-tiers--sig .as-tier')].map((t) => ({ cls: t.className, items: t.querySelectorAll('.as-slot').length, h: Math.round(t.getBoundingClientRect().height) }));
    const families = new Set([...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/['"]/g, '')));
    return {
      visibleSlots: vis.length,
      sigSlugs: vis.map((el) => el.dataset.slug),
      sigTiers,
      hudText: document.querySelector('.as-hud')?.innerText.replace(/\s+/g, ' '),
      tabs: [...document.querySelectorAll('.as-tab')].map((b) => b.innerText.replace(/\s+/g, ' ')),
      searchPlaceholder: document.querySelector('[data-testid="shelf-search"]')?.getAttribute('placeholder'),
      hint: document.querySelector('.as-hint')?.innerText,
      boards: document.querySelectorAll('.as-tiers--sig .as-board').length,
      fonts: [...families],
      boardsOak: [...document.querySelectorAll('.as-tiers--sig .as-board')].map((b) => getComputedStyle(b).backgroundImage.includes('linear-gradient')),
      firstBoardH: Math.round(document.querySelector('.as-tiers--sig .as-board')?.getBoundingClientRect().height ?? 0),
      hasMobileCopyVisible: [...document.querySelectorAll('.as-mobile .as-slot')].some((el) => el.getBoundingClientRect().width > 0),
    };
  });
  check('기본 화면 시그니처 10종 진열', home.visibleSlots === 10 && home.sigSlugs.includes('켈로그') && home.sigSlugs.includes('빙그레-딥앤로우'), `${home.visibleSlots}개`);
  check('3단 오크 선반(물리적 두께 24px + 밑그림자)', home.sigTiers.length === 3 && home.sigTiers.map((t) => t.items).join(',') === '3,4,3' && home.boards === 3 && home.firstBoardH >= 20 && home.boardsOak.every(Boolean), JSON.stringify(home.sigTiers.map((t) => `${t.cls}:${t.items}`)));
  check('상단 슬림 바 1줄 — BL 뒷면 스티커 · 카테고리 · 검색 · 측정·/facts·/basket', home.hudText.includes('뒷면 스티커') && home.hudText.includes('측정 2026-12-20') && home.hudText.includes('/facts') && home.hudText.includes('/basket') && home.searchPlaceholder.includes('502개 제품 검색'), home.hudText.slice(0, 90));
  check('카테고리/컬렉션 전환 — 추천 10 · 아이 먹거리 173 · 제로·저당 294 · 수입 과자 39', home.tabs.join('|') === '추천 10|아이 먹거리 173|제로·저당 294|수입 과자 39', home.tabs.join(' | '));
  check('첫 화면 힌트 문구', home.hint.includes('제품을 눌러 뒷면을 확인하세요'), home.hint);
  check('로컬 폰트 로드 — Pretendard Variable · IBM Plex Mono', home.fonts.some((f) => f.includes('Pretendard')) && home.fonts.some((f) => f.includes('IBM Plex Mono')), home.fonts.join(', '));
  check('데스크톱 기본 화면 잘린 텍스트 0', (await clips(page)).length === 0, JSON.stringify((await clips(page)).slice(0, 2)));

  /* ============ 3) 홈 포커스 + X-Ray ============ */
  log('\n[3] 홈 포커스 — 피사계 심도 블러 · 중앙 왼쪽 줌인 · 우측 명세 · X-Ray 렌즈');
  await page.locator('.as-tiers--sig [data-testid="shelf-item-켈로그"]').click();
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(OUT, '02-v3-focus-xray-desktop.png') });

  const focus = await page.evaluate(() => {
    const panel = document.querySelector('[data-testid="spec-panel"]');
    const pr = panel.getBoundingClientRect();
    const fl = document.querySelector('.as-focus-left').getBoundingClientRect();
    const other = document.querySelector('.as-tiers .as-slot[data-slug="몬스터-에너지-울트라"]');
    const zone = document.querySelector('.xr-zone');
    const zr = zone.getBoundingClientRect();
    const lens = document.querySelector('.xr-lens').getBoundingClientRect();
    const handle = document.querySelector('.xr-handle');
    const hr = handle.getBoundingClientRect();
    const xray = document.querySelector('.xr-xray');
    return {
      focused: document.querySelector('.as-scene').dataset.focused,
      focusedClass: document.querySelector('.as-scene').classList.contains('is-focused'),
      url: location.href,
      panel: { l: Math.round(pr.left), t: Math.round(pr.top), r: Math.round(pr.right), b: Math.round(pr.bottom), h: Math.round(pr.height) },
      panelText: panel.innerText,
      focusLeft: { l: Math.round(fl.left), t: Math.round(fl.top), r: Math.round(fl.right), b: Math.round(fl.bottom) },
      zone: { l: Math.round(zr.left), t: Math.round(zr.top), w: Math.round(zr.width), h: Math.round(zr.height), lx: parseFloat(zone.style.getPropertyValue('--lx')), ly: parseFloat(zone.style.getPropertyValue('--ly')) },
      lens: { w: Math.round(lens.width), h: Math.round(lens.height), l: Math.round(lens.left), t: Math.round(lens.top) },
      handle: { w: Math.round(hr.width), h: Math.round(hr.height), touchAction: getComputedStyle(handle).touchAction },
      otherFilter: getComputedStyle(other).filter,
      lensState: document.querySelector('.xr-stage--focus').dataset.lens,
      readout: document.querySelector('.xr-ro-main')?.textContent,
      readoutSub: document.querySelector('.xr-ro-sub')?.textContent,
      warnings: [...document.querySelectorAll('.xr-w')].map((x) => x.textContent.trim()),
      big: document.querySelector('.xr-big')?.textContent,
      sub: document.querySelector('.xr-sub')?.textContent,
      quote: document.querySelector('.xr-quote-t')?.textContent,
      stat: document.querySelector('.xr-stat')?.textContent,
      clip: getComputedStyle(xray).clipPath || getComputedStyle(xray).webkitClipPath,
      lensTag: document.querySelector('.xr-lg-tag')?.textContent,
      togglePressed: document.querySelector('[data-testid="xray-toggle"]')?.getAttribute('aria-pressed'),
      fullLabelHref: document.querySelector('[data-testid="xray-full-label"]')?.getAttribute('href'),
      pageLinkHref: document.querySelector('.as-panel .pa-page')?.getAttribute('href'),
      lensTitleGone: true,
    };
  });

  check('켈로그 클릭 → 포커스(선택 1개)', focus.focused === KELLOGG_SLUG && focus.focusedClass);
  check('URL ?p= 동기화', focus.url.includes('?p=') && decodeURIComponent(focus.url).includes('p=켈로그'), focus.url);
  check('명세 패널이 뷰포트 안 (1440×900)', focus.panel.l >= 0 && focus.panel.r <= 1440 && focus.panel.t >= 0 && focus.panel.b <= 900, JSON.stringify(focus.panel));
  check('선택 제품이 중앙 왼쪽으로 줌인', focus.focusLeft.l >= 100 && focus.focusLeft.r < 760 && focus.focusLeft.t > 0 && focus.focusLeft.b < 900, JSON.stringify(focus.focusLeft));
  check('나머지 매대 피사계 심도 블러 blur(11px)+채도 저하', focus.otherFilter.includes('blur(11px)') && focus.otherFilter.includes('saturate(0.78)'), focus.otherFilter);
  check('X-Ray 렌즈 ON · Ø 300px 이상 메탈 베젤', focus.lensState === 'on' && focus.lens.w >= 300 && focus.lens.w <= 340 && Math.abs(focus.lens.w - focus.lens.h) <= 2, `Ø ${focus.lens.w}px`);
  check('렌즈 손잡이만 touch-action: none', focus.handle.touchAction === 'none', focus.handle.touchAction);
  check('clip-path: circle() 안쪽에서만 투시', String(focus.clip).includes('circle(160px') && String(focus.clip).includes('280px') && String(focus.clip).includes('335px'), String(focus.clip));
  check('렌즈 안 — 당류 21g = 각설탕 7개 (1개 3g) · 1일 기준치 42%', focus.big.replace(/\s/g, '') === '21g' && focus.sub.includes('각설탕 7개') && focus.sub.includes('1개 3g') && focus.sub.includes('42%'), `${focus.big.trim()} · ${focus.sub.trim()}`);
  check('렌즈 안 — 빨간 경고 3종 (열량·원산지·감미료 미기재)', focus.warnings.join(',') === '열량 미기재,원산지 미기재,감미료 미기재', focus.warnings.join(' · '));
  check('렌즈 안 — AI 원문 인용 (켈로그 콘푸로스트 라이트슈거 · 당류가 21g)', focus.quote.includes('켈로그 콘푸로스트 라이트슈거') && focus.quote.includes('당류가 21g'), focus.quote.slice(0, 50));
  check('렌즈 안 — FACT A 실데이터', focus.stat.includes('아이 먹거리 54답변') && focus.stat.includes('열량 0 · 원산지 0 · 감미료 이름 1'), focus.stat.slice(0, 70));
  check('실시간 LENS X/Y 리드아웃', focus.readout === '당류 21g = 각설탕 7개 분량' && focus.readoutSub.includes('LENS X 280 · Y 335') && focus.lensTag.includes('X 280 Y 335'), `${focus.readout} / ${focus.lensTag}`);
  check('플로팅 명세 패널 — 실데이터 21g·각설탕 7개·누락 3·기재 1', focus.panelText.includes('당류') && focus.panelText.includes('21g') && focus.panelText.includes('각설탕 7개') && (focus.panelText.match(/누락/g) ?? []).length === 3 && focus.panelText.includes('기재'), `panel ${focus.panel.w}×${focus.panel.h}`);
  check('명세 패널 — FACT A + 공개 공식 DB 전수 대조 고지(350,238행·영양 76)', focus.panelText.includes('아이 먹거리 54답변') && focus.panelText.includes('열량 0 · 원산지 0 · 감미료 이름 1') && focus.panelText.includes('공개 공식 DB 4종 350,238행') && focus.panelText.includes('영양성분 76/502') && focus.panelText.includes('안전 보증이 아닙니다'));
  check('명세 패널 — GenRank 원문 링크 + 측정 주', focus.panelText.includes('GenRank 원문 보기') && focus.panelText.includes('측정 주 2026-12-20'), '');
  check('뒷면 전체 라벨 보기 링크 → /p/켈로그', decodeURIComponent(focus.fullLabelHref ?? '').includes('/p/켈로그') && decodeURIComponent(focus.pageLinkHref ?? '').includes('/p/켈로그'), focus.fullLabelHref);
  check('포커스 상태 잘린 텍스트 0', (await clips(page)).length === 0, JSON.stringify((await clips(page)).slice(0, 2)));

  // 실제 마우스 드래그: 히어로(280,335) → 인용(280,520)
  let zb = await zoneBox(page);
  let p0 = designPoint(zb, 280, 335);
  let p1 = designPoint(zb, 280, 520);
  await page.mouse.move(p0.x, p0.y);
  await page.mouse.down();
  for (let i = 1; i <= 14; i += 1) {
    await page.mouse.move(p0.x + ((p1.x - p0.x) * i) / 14, p0.y + ((p1.y - p0.y) * i) / 14);
    await page.waitForTimeout(16);
  }
  await page.mouse.up();
  await page.waitForTimeout(800);
  let zb2 = await zoneBox(page);
  const readoutMoved = await page.evaluate(() => document.querySelector('.xr-ro-main')?.textContent);
  check('마우스 드래그 → 렌즈가 인용 구역(280,520)으로 이동', Math.abs(zb2.lx - 280) < 6 && Math.abs(zb2.ly - 520) < 6, `(${zb2.lx.toFixed(1)}, ${zb2.ly.toFixed(1)})`);
  check('드래그 후 리드아웃이 AI 원문으로 바뀜', (readoutMoved ?? '').includes('AI 답변 원문'), readoutMoved);
  await page.screenshot({ path: path.join(OUT, '02b-v3-focus-xray-lens-quote.png') });

  // 렌즈 리셋
  await page.getByTestId('xray-reset').click();
  await page.waitForTimeout(800);
  const zbReset = await zoneBox(page);
  const readoutReset = await page.evaluate(() => document.querySelector('.xr-ro-main')?.textContent);
  check('렌즈 리셋 → 히어로(280,335)로 복귀', Math.abs(zbReset.lx - 280) < 5 && Math.abs(zbReset.ly - 335) < 5 && (readoutReset ?? '').includes('당류 21g'), `(${zbReset.lx.toFixed(1)}, ${zbReset.ly.toFixed(1)}) · ${readoutReset}`);

  // 투시 ON/OFF
  await page.getByTestId('xray-toggle').click();
  await page.waitForTimeout(200);
  const offState = await page.evaluate(() => ({
    lens: document.querySelector('.xr-stage--focus').dataset.lens,
    pressed: document.querySelector('[data-testid="xray-toggle"]').getAttribute('aria-pressed'),
    vis: getComputedStyle(document.querySelector('.xr-xray')).visibility,
    lensVis: getComputedStyle(document.querySelector('.xr-lens')).visibility,
  }));
  check('투시 OFF → 렌즈·투시층 숨김', offState.lens === 'off' && offState.pressed === 'false' && offState.vis === 'hidden' && offState.lensVis === 'hidden', JSON.stringify(offState));
  await page.getByTestId('xray-toggle').click();
  await page.waitForTimeout(200);
  const onState = await page.evaluate(() => document.querySelector('.xr-stage--focus').dataset.lens);
  check('투시 ON 복귀', onState === 'on');

  // 장바구니 연동
  await page.evaluate(() => localStorage.removeItem('back-label:basket:v1'));
  await page.reload({ waitUntil: 'networkidle' });
  await ready(page, 500);
  // ?p=켈로그 로 새로고침해도 포커스가 그대로 열린다
  check('?p= 새로고침 — 포커스 유지', (await page.evaluate(() => document.querySelector('.as-scene').dataset.focused)) === KELLOGG_SLUG);
  await page.getByTestId('panel-basket-btn').click();
  await page.waitForTimeout(250);
  const basket = await page.evaluate(() => ({
    raw: localStorage.getItem('back-label:basket:v1'),
    count: document.querySelector('[data-testid="hud-basket"]')?.textContent,
    label: document.querySelector('[data-testid="panel-basket-btn"]')?.textContent,
  }));
  check('장바구니 담기 연동 — localStorage + HUD 개수 + 버튼 상태', (basket.raw ?? '').includes('켈로그') && (basket.count ?? '').includes('1') && (basket.label ?? '').includes('장바구니에 담김'), `${basket.count} · ${basket.label}`);
  await page.getByTestId('panel-basket-btn').click();
  await page.waitForTimeout(200);
  const basketRemoved = await page.evaluate(() => localStorage.getItem('back-label:basket:v1'));
  check('장바구니 빼기 연동', basketRemoved === '[]', basketRemoved);

  // ESC 닫기
  await page.keyboard.press('Escape');
  await page.waitForTimeout(850);
  const closed = await page.evaluate(() => ({
    focused: document.querySelector('.as-scene').dataset.focused,
    panel: !!document.querySelector('[data-testid="spec-panel"]'),
    url: location.href,
    blurCleared: getComputedStyle(document.querySelector('.as-tiers .as-slot')).filter,
  }));
  check('ESC → 매대로 즉시 복귀 (?p= 제거 · 블러 해제)', closed.focused === '' && !closed.panel && !closed.url.includes('?p=') && closed.blurCleared === 'none', JSON.stringify(closed));

  // 바깥 클릭 닫기
  await page.locator('.as-tiers--sig [data-testid="shelf-item-켈로그"]').click();
  await page.waitForTimeout(500);
  await page.mouse.click(60, 820);
  await page.waitForTimeout(300);
  const closedByClick = await page.evaluate(() => document.querySelector('.as-scene').dataset.focused);
  check('바깥 클릭 → 매대로 복귀', closedByClick === '');

  // 닫기(×) 버튼
  await page.locator('.as-tiers--sig [data-testid="shelf-item-켈로그"]').click();
  await page.waitForTimeout(400);
  await page.getByTestId('panel-close').click();
  await page.waitForTimeout(300);
  check('닫기(×) 버튼 → 매대로 복귀', (await page.evaluate(() => document.querySelector('.as-scene').dataset.focused)) === '');

  // ?p= 딥링크
  await page.goto(`${BASE}/?p=${encodeURIComponent('하리보-골드베렌')}`, { waitUntil: 'networkidle' });
  await ready(page, 600);
  const deep = await page.evaluate(() => ({ focused: document.querySelector('.as-scene').dataset.focused, title: document.querySelector('.as-panel .pa-title')?.textContent, tab: document.querySelector('.as-tab.is-on')?.textContent }));
  check('?p= 딥링크 → 해당 제품 포커스로 진입', deep.focused === '하리보-골드베렌', JSON.stringify(deep));
  check('?p= 딥링크 제목 = 하리보 골드베렌', (deep.title ?? '').includes('하리보 골드베렌'), deep.title ?? '');
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await ready(page, 400);

  /* ============ 4) 카테고리 전환 · 검색(502개 즉시 필터) · 페이지 ============ */
  log('\n[4] 카테고리 전환 · 검색 · 12개/페이지 · 자동 생성 패키지');
  await page.getByTestId('tab-kids').click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(OUT, '03-v3-category-desktop.png') });
  const kids = await page.evaluate(() => {
    const vis = [...document.querySelectorAll('.as-tiers--grid .as-slot')].filter((el) => el.offsetParent !== null);
    return {
      count: vis.length,
      slugs: vis.map((el) => el.dataset.slug),
      pager: document.querySelector('[data-testid="shelf-pager"]')?.innerText.replace(/\s+/g, ' '),
      hint: document.querySelector('.as-hint')?.innerText,
      boards: document.querySelectorAll('.as-tier--grid .as-board').length,
      selected: document.querySelector('.as-tab.is-on')?.textContent.replace(/\s+/g, ' '),
      generated: vis.filter((el) => el.dataset.sig === 'tpl').length,
      hasSvg: vis.filter((el) => el.querySelector('.pk-tpl svg')).length,
      tierScaleVar: vis.slice(0, 1).map((el) => el.style.getPropertyValue('--ps'))[0],
    };
  });
  check('아이 먹거리 탭 — 오크 선반 위 12개 (1페이지)', kids.count === 12 && kids.boards === 3, `${kids.count}개 · boards ${kids.boards}`);
  check('아이 먹거리 탭 — 대표 제품부터(켈로그·베베쿡·비비고…)', kids.slugs[0] === '켈로그' && kids.slugs[1] === '베베쿡' && kids.slugs.includes('비비고-우리아이-한입-백김치'), kids.slugs.slice(0, 3).join(', '));
  check('페이지 정보 — 173개 · 1–12 · 1 / 15', (kids.pager ?? '').includes('아이 먹거리 173개') && (kids.pager ?? '').includes('1–12') && (kids.pager ?? '').includes('1 / 15'), kids.pager);
  check('아이 먹거리 — 자동 생성 패키지(템플릿 SVG) 10종 이상 진열', kids.generated >= 10 && kids.hasSvg === kids.generated, `generated ${kids.generated}`);
  check('카테고리 화면 잘린 텍스트 0 · 가로 넘침 0', (await clips(page)).length === 0 && (await docOverflow(page)) === 0, JSON.stringify((await clips(page)).slice(0, 2)));

  await page.getByTestId('pager-next').click();
  await page.waitForTimeout(400);
  const kids2 = await page.evaluate(() => ({
    count: [...document.querySelectorAll('.as-tiers--grid .as-slot')].filter((el) => el.offsetParent !== null).length,
    pager: document.querySelector('[data-testid="shelf-pager"]')?.innerText.replace(/\s+/g, ' '),
    first: [...document.querySelectorAll('.as-tiers--grid .as-slot')].find((el) => el.offsetParent !== null)?.dataset.slug,
  }));
  check('다음 페이지 → 2 / 15 · 다른 제품 12개', kids2.count === 12 && (kids2.pager ?? '').includes('2 / 15') && kids2.first !== '켈로그', `${kids2.pager} · first ${kids2.first}`);
  await page.getByTestId('pager-prev').click();
  await page.waitForTimeout(300);

  await page.getByTestId('tab-zero').click();
  await page.waitForTimeout(500);
  const zero = await page.evaluate(() => ({
    count: [...document.querySelectorAll('.as-tiers--grid .as-slot')].filter((el) => el.offsetParent !== null).length,
    pager: document.querySelector('[data-testid="shelf-pager"]')?.innerText.replace(/\s+/g, ' '),
    first: [...document.querySelectorAll('.as-tiers--grid .as-slot')].find((el) => el.offsetParent !== null)?.dataset.slug,
  }));
  check('제로·저당 탭 — 294개 · 1 / 25 · 첫 제품 몬스터', zero.count === 12 && (zero.pager ?? '').includes('294개') && (zero.pager ?? '').includes('1 / 25') && zero.first === '몬스터-에너지-울트라', `${zero.pager} · ${zero.first}`);

  // 제로 탭에서 실제 수치 제품(포스트 그래놀라 저당 렌틸 오트) 포커스 → 4.5g 각설탕 1.5개 · 감미료 이름 2
  await page.locator('.as-tiers--grid [data-testid="shelf-item-포스트-그래놀라-저당-렌틸-오트"]').click();
  await page.waitForTimeout(700);
  const zeroFocus = await page.evaluate(() => ({
    big: document.querySelector('.xr-big')?.textContent.replace(/\s/g, ''),
    sub: document.querySelector('.xr-sub')?.textContent,
    warnings: [...document.querySelectorAll('.xr-w')].map((x) => x.textContent.trim()),
    panel: document.querySelector('.as-panel')?.innerText,
    side: document.querySelector('.xr-side')?.innerText.replace(/\s+/g, ' '),
  }));
  check('제로 탭 포커스 — 포스트 그래놀라 4.5g = 각설탕 1.5개', zeroFocus.big === '4.5g' && (zeroFocus.sub ?? '').includes('각설탕 1.5개'), `${zeroFocus.big} · ${zeroFocus.sub}`);
  check('제로 탭 포커스 — 감미료 알룰로스·스테비아 + 경고 2종(열량·원산지)', (zeroFocus.side ?? '').includes('알룰로스·스테비아') && zeroFocus.warnings.join(',') === '열량 미기재,원산지 미기재', `${zeroFocus.warnings.join(' · ')} / ${zeroFocus.side?.slice(0, 80)}`);
  check('제로 탭 포커스 — FACT B (감미료 이름 16 · 언급 없음 42 (64%))', (zeroFocus.panel ?? '').includes('제로·저당 66답변') && (zeroFocus.panel ?? '').includes('감미료 이름 16 · 언급 없음 42 (64%)'));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);

  await page.getByTestId('tab-import').click();
  await page.waitForTimeout(400);
  const imp = await page.evaluate(() => ({
    count: [...document.querySelectorAll('.as-tiers--grid .as-slot')].filter((el) => el.offsetParent !== null).length,
    pager: document.querySelector('[data-testid="shelf-pager"]')?.innerText.replace(/\s+/g, ' '),
    first: [...document.querySelectorAll('.as-tiers--grid .as-slot')].find((el) => el.offsetParent !== null)?.dataset.slug,
  }));
  check('수입 과자 탭 — 39개 · 1 / 4 · 첫 제품 로아커 웨하스', imp.count === 12 && (imp.pager ?? '').includes('39개') && (imp.pager ?? '').includes('1 / 4') && imp.first === '로아커-웨하스', `${imp.pager} · ${imp.first}`);

  // 검색: 502개 즉시 필터
  await page.getByTestId('shelf-search').fill('하리보');
  await page.waitForTimeout(400);
  const s1 = await page.evaluate(() => ({
    count: [...document.querySelectorAll('.as-tiers--grid .as-slot')].filter((el) => el.offsetParent !== null).length,
    slugs: [...document.querySelectorAll('.as-tiers--grid .as-slot')].filter((el) => el.offsetParent !== null).map((el) => el.dataset.slug),
    hint: document.querySelector('.as-hint')?.innerText,
    pager: document.querySelector('[data-testid="shelf-pager"]')?.innerText.replace(/\s+/g, ' '),
    tabOn: document.querySelector('.as-tab.is-on'),
  }));
  check('검색 "하리보" → 502개 전체에서 1개 즉시 필터', s1.count === 1 && s1.slugs[0] === '하리보-골드베렌' && (s1.hint ?? '').includes('검색 결과 1개') && !s1.tabOn, `${s1.slugs.join(',')} · ${s1.hint}`);

  await page.getByTestId('shelf-search').fill('켈로그');
  await page.waitForTimeout(400);
  const s2 = await page.evaluate(() => ({
    count: [...document.querySelectorAll('.as-tiers--grid .as-slot')].filter((el) => el.offsetParent !== null).length,
    hint: document.querySelector('.as-hint')?.innerText,
    pager: document.querySelector('[data-testid="shelf-pager"]')?.innerText.replace(/\s+/g, ' '),
  }));
  check('검색 "켈로그" → 4개 (켈로그·저당 그래놀라 2·프로틴)', s2.count === 4 && (s2.pager ?? '').includes('검색 결과 4개'), `${s2.count}개 · ${s2.pager}`);

  await page.getByTestId('shelf-search').fill('zzzz없는제품');
  await page.waitForTimeout(400);
  const empty = await page.evaluate(() => ({ text: document.querySelector('[data-testid="shelf-empty"]')?.innerText, slots: [...document.querySelectorAll('.as-tiers--grid .as-slot')].filter((el) => el.offsetParent !== null).length }));
  check('검색 결과 0 → 빈 결과 안내 + 돌아가기 버튼', empty.slots === 0 && (empty.text ?? '').includes('맞는 제품이 없습니다') && (empty.text ?? '').includes('추천 10으로 돌아가기'), (empty.text ?? '').slice(0, 60));
  await page.locator('.as-empty-btn').click();
  await page.waitForTimeout(400);
  const backHome = await page.evaluate(() => ({
    slots: [...document.querySelectorAll('.as-tiers--sig .as-slot')].filter((el) => el.offsetParent !== null).length,
    query: document.querySelector('[data-testid="shelf-search"]')?.value,
    tab: document.querySelector('.as-tab.is-on')?.textContent.replace(/\s+/g, ' '),
  }));
  check('빈 결과에서 돌아가기 → 추천 10 · 검색어 비움', backHome.slots === 10 && backHome.query === '' && backHome.tab.replace(/\s/g, '') === '추천10', JSON.stringify(backHome));

  // 검색어 지우기 버튼
  await page.getByTestId('shelf-search').fill('하리보');
  await page.waitForTimeout(300);
  await page.getByTestId('search-clear').click();
  await page.waitForTimeout(300);
  check('검색어 지우기 → 추천 10 복귀', (await page.evaluate(() => [...document.querySelectorAll('.as-tiers--sig .as-slot')].filter((el) => el.offsetParent !== null).length)) === 10);

  await desktop.ctx.close();

  /* ============ 5) 제품 상세 /p/켈로그 — X-Ray + 기존 기능 보존 ============ */
  log('\n[5] 제품 상세 /p/켈로그 — X-Ray 돋보기 · 전체 라벨 카드 · 공유 PNG');
  const detail = await newPage(browser, 1440, 900);
  const dp = detail.page;
  await dp.goto(`${BASE}/p/${KELLOGG_URL}`, { waitUntil: 'networkidle' });
  await ready(dp, 700);
  await dp.screenshot({ path: path.join(OUT, '04-v3-product-detail.png') });

  const d0 = await dp.evaluate(() => {
    const zone = document.querySelector('.xr-zone');
    const zr = zone.getBoundingClientRect();
    return {
      title: document.title,
      stageH: Math.round(document.querySelector('.xr-stage--detail').getBoundingClientRect().height),
      zone: { l: Math.round(zr.left), t: Math.round(zr.top), w: Math.round(zr.width), h: Math.round(zr.height), lx: parseFloat(zone.style.getPropertyValue('--lx')), ly: parseFloat(zone.style.getPropertyValue('--ly')) },
      lens: document.querySelector('.xr-stage--detail').dataset.lens,
      big: document.querySelector('.xr-big')?.textContent.replace(/\s/g, ''),
      sub: document.querySelector('.xr-sub')?.textContent,
      warnings: [...document.querySelectorAll('.xr-w')].map((x) => x.textContent.trim()),
      quote: document.querySelector('.xr-quote-t')?.textContent,
      stat: document.querySelector('.xr-stat')?.textContent,
      readout: document.querySelector('.xr-ro-main')?.textContent,
      readoutSub: document.querySelector('.xr-ro-sub')?.textContent,
      lensTag: document.querySelector('.xr-lg-tag')?.textContent,
      plateName: document.querySelector('.xr-plate-name')?.textContent,
      legend: document.querySelector('.xr-legend')?.innerText.replace(/\s+/g, ' '),
      hint: document.querySelector('.xr-hint')?.innerText,
      controls: [...document.querySelectorAll('.xr-stage--detail .xr-ctl-btn')].map((b) => b.textContent.trim()),
      fullLabelHref: document.querySelector('[data-testid="xray-full-label"]')?.getAttribute('href'),
      fullLabelExists: !!document.querySelector('#full-label'),
      mentions: document.querySelectorAll('[data-testid="mentions"] .mention').length,
      flipBtn: !!document.querySelector('[data-testid="flip-btn"]'),
      fonts: [...new Set([...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/["']/g, '')))],
    };
  });
  check('제품 상세 title · 헤더', d0.title.includes('켈로그 뒷면 스티커'), d0.title);
  check('상세 상단 X-Ray 스테이지 (1440×900 첫 화면을 채움)', d0.stageH >= 800 && d0.zone.lx === 280 && d0.zone.ly === 335 && d0.lens === 'on', `stage ${d0.stageH}px`);
  check('상세 렌즈 안 — 21g = 각설탕 7개 · 경고 3종 · 원문', d0.big === '21g' && d0.sub.includes('각설탕 7개') && d0.warnings.join(',') === '열량 미기재,원산지 미기재,감미료 미기재' && d0.quote.includes('당류가 21g'), `${d0.big} · ${d0.warnings.join(' / ')}`);
  check('상세 — LENS READOUT + 리드아웃 서브 LENS X/Y', d0.readout === '당류 21g = 각설탕 7개 분량' && d0.readoutSub.includes('LENS X 280 · Y 335') && d0.lensTag.includes('X 280 Y 335'), `${d0.readout} · ${d0.lensTag}`);
  check('상세 — 계기판 라벨(SPECIMEN·LEGEND·힌트) + 조작 버튼 3개', d0.plateName === '켈로그' && d0.legend.includes('SHELL') && d0.legend.includes('LENS') && d0.hint.includes('렌즈를 움직여 보세요') && d0.controls.join('|') === '투시 ON|렌즈 리셋|뒷면 전체 라벨 보기 →', `${d0.controls.join(' | ')}`);
  check('상세 — 뒷면 전체 라벨 링크(#full-label) + 멘션 + 뒤집기 카드 보존', d0.fullLabelHref === '#full-label' && d0.fullLabelExists && d0.mentions >= 1 && d0.flipBtn, `mentions ${d0.mentions}`);
  check('상세 — 잘린 텍스트 0 · 가로 넘침 0', (await clips(dp)).length === 0 && (await docOverflow(dp)) === 0, JSON.stringify((await clips(dp)).slice(0, 2)));

  // 상세 렌즈 드래그 → 인용 구역
  let dzb = await zoneBox(dp);
  const dh = designPoint(dzb, 280, 335);
  const dq = designPoint(dzb, 280, 520);
  await dp.mouse.move(dh.x, dh.y);
  await dp.mouse.down();
  for (let i = 1; i <= 14; i += 1) {
    await dp.mouse.move(dh.x + ((dq.x - dh.x) * i) / 14, dh.y + ((dq.y - dh.y) * i) / 14);
    await dp.waitForTimeout(16);
  }
  await dp.mouse.up();
  await dp.waitForTimeout(800);
  const dzb2 = await zoneBox(dp);
  const dReadout = await dp.evaluate(() => document.querySelector('.xr-ro-main')?.textContent);
  check('상세 렌즈 드래그 → Y 520 인용 구역 · 리드아웃 변경', Math.abs(dzb2.lx - 280) < 6 && Math.abs(dzb2.ly - 520) < 6 && (dReadout ?? '').includes('AI 답변 원문'), `(${dzb2.lx.toFixed(1)}, ${dzb2.ly.toFixed(1)}) · ${dReadout}`);
  await dp.screenshot({ path: path.join(OUT, '04b-v3-product-detail-lens-quote.png') });
  await dp.getByTestId('xray-reset').click();
  await dp.waitForTimeout(700);
  await dp.getByTestId('xray-toggle').click();
  await dp.waitForTimeout(200);
  check('상세 투시 OFF', (await dp.evaluate(() => document.querySelector('.xr-stage--detail').dataset.lens)) === 'off');
  await dp.getByTestId('xray-toggle').click();

  // 아래로 스크롤 → 전체 라벨 카드(뒤집기) · 각설탕 · 공유 PNG 실제 다운로드
  await dp.locator('#full-label').scrollIntoViewIfNeeded();
  await dp.waitForTimeout(400);
  await dp.getByTestId('flip-btn').click();
  await dp.waitForTimeout(1000);
  const back = await dp.evaluate(() => {
    const row = document.querySelector('[data-testid="sugar-row"]');
    const markTexts = [...document.querySelectorAll('[data-testid="label-back"] .mark')].map((m) => m.textContent);
    const warn = document.querySelector('.lb-warn')?.textContent ?? '';
    return {
      flipped: document.querySelector('[data-testid="stage"]').getAttribute('data-flipped'),
      cubes: row?.querySelectorAll('.cube').length ?? 0,
      rowText: row?.innerText.replace(/\s+/g, ' ').trim() ?? '',
      marks: markTexts,
      warn,
      rows: document.querySelectorAll('[data-testid="label-back"] tr.lb-row').length,
    };
  });
  check('뒷면 전체 라벨 — 뒤집기 + 각설탕 7개 + 정직한 마크(기재·누락·이름 일치 없음)', back.flipped === 'true' && back.cubes === 7 && back.rowText.includes('각설탕 7개 분량') && back.marks.includes('기재됨') && back.marks.includes('누락') && back.marks.includes('이름 일치 없음') && back.marks.includes('대조 불가'), `${back.cubes} cubes · ${back.rows} rows`);
  check('뒷면 고지 문구 보존', back.warn.includes('조회 결과 없음') && back.warn.includes('안전 보증이 아닙니다') && back.warn.includes('특정 국가를 단정하지 않고'));

  const dl = dp.waitForEvent('download', { timeout: 20000 });
  await dp.getByTestId('png-btn').click();
  const download = await dl;
  const sharePath = path.join(OUT, '07-v3-share-card.png');
  await download.saveAs(sharePath);
  const shareBuf = fs.readFileSync(sharePath);
  const shareSize = pngSize(shareBuf);
  check('공유 PNG 저장 보존 — 1080×1350 실제 다운로드', download.suggestedFilename().includes('뒷면스티커') && shareSize?.width === 1080 && shareSize?.height === 1350 && shareBuf.length > 20000, `${download.suggestedFilename()} · ${shareSize?.width}×${shareSize?.height} · ${(shareBuf.length / 1024).toFixed(0)}KB`);

  // 인용 없는 제품(농심 백산수) 상세
  await dp.goto(`${BASE}/p/${encodeURIComponent('농심-백산수')}`, { waitUntil: 'networkidle' });
  await ready(dp, 600);
  const nq = await dp.evaluate(() => ({
    big: document.querySelector('.xr-big')?.textContent.trim(),
    warnings: [...document.querySelectorAll('.xr-w')].map((x) => x.textContent.trim()),
    quote: document.querySelector('.xr-quote-t')?.textContent,
    readout: document.querySelector('.xr-ro-main')?.textContent,
    hint: document.querySelector('.xr-hint')?.innerText,
  }));
  check('인용 없는 제품 상세 — 당류 수치 미기재 · 지어낸 인용 금지', nq.big === '수치 미기재' && nq.readout.includes('당류 수치 미기재') && nq.quote.includes('설명한 문장은 찾지 못했습니다') && nq.warnings.length === 3, `${nq.big} · ${nq.readout}`);
  await detail.ctx.close();

  // 모바일 제품 상세 (390)
  {
    const md = await newPage(browser, 390, 844, { hasTouch: true, isMobile: true });
    await md.page.goto(`${BASE}/p/${KELLOGG_URL}`, { waitUntil: 'networkidle' });
    await ready(md.page, 600);
    await md.page.screenshot({ path: path.join(OUT, '09-v3-product-detail-mobile.png') });
    const mdInfo = await md.page.evaluate(() => {
      const ctrl = document.querySelector('.xr-stage--detail .xr-controls').getBoundingClientRect();
      const ro = document.querySelector('.xr-stage--detail .xr-readout').getBoundingClientRect();
      const fit = document.querySelector('.xr-stage--detail .xr-fit').getBoundingClientRect();
      return { overflow: document.documentElement.scrollWidth - window.innerWidth, ctrl: { t: Math.round(ctrl.top), b: Math.round(ctrl.bottom), l: Math.round(ctrl.left), r: Math.round(ctrl.right), h: Math.round(ctrl.height) }, ro: { t: Math.round(ro.top), b: Math.round(ro.bottom) }, fit: { t: Math.round(fit.top), b: Math.round(fit.bottom) } };
    });
    const mdClips = await clips(md.page);
    check('모바일 상세 390 — 컨트롤 1줄 · 리드아웃과 겹침 없음 · 넘침 0', mdInfo.overflow === 0 && mdClips.length === 0 && mdInfo.ctrl.r <= 390 && mdInfo.ctrl.l >= 0 && mdInfo.ctrl.t >= mdInfo.ro.b - 2 && mdInfo.ctrl.h <= 36, JSON.stringify({ ctrl: mdInfo.ctrl, ro: mdInfo.ro }));
    await md.ctx.close();
  }

  /* ============ 6) 모바일 390×844 — 2열 컴팩트 선반 + 바텀시트 + 터치 드래그 ============ */
  log('\n[6] 모바일 390×844 — 2열 컴팩트 선반 · 바텀시트 · 렌즈 터치 드래그');
  const mobile = await newPage(browser, 390, 844, { hasTouch: true, isMobile: true });
  const mp = mobile.page;
  await mp.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await ready(mp, 500);
  await mp.screenshot({ path: path.join(OUT, '05-v3-shelf-mobile.png') });
  const m0 = await mp.evaluate(() => {
    const rows = [...document.querySelectorAll('.as-m-row')];
    const mSlots = [...document.querySelectorAll('.as-mobile .as-slot')].filter((el) => el.offsetParent !== null);
    const desk = [...document.querySelectorAll('.as-tiers--sig .as-slot')].filter((el) => el.offsetParent !== null);
    return {
      mSlots: mSlots.length,
      rows: rows.length,
      deskVisible: desk.length,
      boards: document.querySelectorAll('.as-m-board').length,
      hudH: Math.round(document.querySelector('.as-hud').getBoundingClientRect().height),
      scrollH: document.querySelector('.as-scene').scrollHeight,
      sceneH: Math.round(document.querySelector('.as-scene').getBoundingClientRect().height),
      firstRow: rows[0] ? { w: Math.round(rows[0].getBoundingClientRect().width), h: Math.round(rows[0].getBoundingClientRect().height) } : null,
      tabCount: document.querySelectorAll('.as-tab').length,
      searchVisible: document.querySelector('[data-testid="shelf-search"]').getBoundingClientRect().width > 50,
    };
  });
  check('모바일 390 — 2열 컴팩트 선반 10제품 (5줄 · 오크 보드 5개)', m0.mSlots === 10 && m0.rows === 5 && m0.boards === 5 && m0.deskVisible === 0, `rows ${m0.rows} · slots ${m0.mSlots}`);
  check('모바일 — HUD 3줄(브랜드·탭·검색) + 탭 4개 + 검색 노출', m0.hudH <= 120 && m0.tabCount === 4 && m0.searchVisible, `hud ${m0.hudH}px · tabs ${m0.tabCount}`);
  await mp.locator('.as-mobile [data-testid="m-item-켈로그"]').tap();
  await mp.waitForTimeout(1000);
  await mp.screenshot({ path: path.join(OUT, '06-v3-focus-mobile.png') });
  const m1 = await mp.evaluate(() => {
    const panel = document.querySelector('[data-testid="spec-panel"]').getBoundingClientRect();
    const fl = document.querySelector('.as-focus-left').getBoundingClientRect();
    const zone = document.querySelector('.xr-zone');
    const zr = zone.getBoundingClientRect();
    const handle = document.querySelector('.xr-handle').getBoundingClientRect();
    return {
      focused: document.querySelector('.as-scene').dataset.focused,
      panel: { l: Math.round(panel.left), t: Math.round(panel.top), r: Math.round(panel.right), b: Math.round(panel.bottom), h: Math.round(panel.height) },
      focus: { l: Math.round(fl.left), t: Math.round(fl.top), r: Math.round(fl.right), b: Math.round(fl.bottom), h: Math.round(fl.height) },
      zone: { l: zr.left, t: zr.top, w: zr.width, h: zr.height, lx: parseFloat(zone.style.getPropertyValue('--lx')), ly: parseFloat(zone.style.getPropertyValue('--ly')) },
      handle: { l: handle.left, t: handle.top, w: handle.width, h: handle.height, touchAction: getComputedStyle(document.querySelector('.xr-handle')).touchAction },
      panelText: document.querySelector('[data-testid="spec-panel"]').innerText,
      lens: document.querySelector('.xr-stage--focus').dataset.lens,
      warnings: [...document.querySelectorAll('.xr-w')].map((x) => x.textContent.trim()),
      readout: document.querySelector('.xr-ro-main')?.textContent,
      closeBtn: !!document.querySelector('[data-testid="panel-close"]'),
    };
  });
  check('모바일 탭 → 포커스 · 스펙시먼 + 바텀시트 모두 뷰포트 안', m1.focused === KELLOGG_SLUG && m1.panel.l >= 0 && m1.panel.r <= 390 && m1.panel.b <= 844 && m1.focus.t >= 0 && m1.focus.b < m1.panel.t, JSON.stringify({ focus: m1.focus, panel: m1.panel }));
  check('모바일 바텀시트 — 실데이터 21g·각설탕 7개·누락 3·닫기 버튼', m1.panelText.includes('21g') && m1.panelText.includes('각설탕 7개') && (m1.panelText.match(/누락/g) ?? []).length === 3 && m1.closeBtn);
  check('모바일 포커스 — X-Ray 렌즈 ON · 경고 3종 · 손잡이 touch-action none', m1.lens === 'on' && m1.warnings.join(',') === '열량 미기재,원산지 미기재,감미료 미기재' && m1.handle.touchAction === 'none', `handle ${Math.round(m1.handle.w)}px`);
  check('모바일 포커스 잘린 텍스트 0 · 가로 넘침 0', (await clips(mp)).length === 0 && (await docOverflow(mp)) === 0, JSON.stringify((await clips(mp)).slice(0, 2)));

  // CDP 터치 드래그: 렌즈 손잡이를 잡고 인용 구역(280,520)으로
  const mzb = await zoneBox(mp);
  const mHero = designPoint(mzb, 280, 335);
  const mQuote = designPoint(mzb, 280, 520);
  const cdp = await mp.context().newCDPSession(mp);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: mHero.x, y: mHero.y }] });
  for (let i = 1; i <= 10; i += 1) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: mHero.x + ((mQuote.x - mHero.x) * i) / 10, y: mHero.y + ((mQuote.y - mHero.y) * i) / 10 }] });
    await mp.waitForTimeout(20);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await mp.waitForTimeout(800);
  const mzb2 = await zoneBox(mp);
  const mReadout = await mp.evaluate(() => document.querySelector('.xr-ro-main')?.textContent);
  check('모바일 터치 드래그 → 렌즈가 인용 구역으로 이동 · 리드아웃 변경', Math.abs(mzb2.ly - 520) < 8 && (mReadout ?? '').includes('AI 답변 원문'), `(${mzb2.lx.toFixed(1)}, ${mzb2.ly.toFixed(1)}) · ${mReadout}`);
  await mp.getByTestId('xray-toggle').tap();
  await mp.waitForTimeout(200);
  check('모바일 투시 OFF 탭 동작', (await mp.evaluate(() => document.querySelector('.xr-stage--focus').dataset.lens)) === 'off');
  await mp.getByTestId('xray-reset').tap();
  await mp.waitForTimeout(700);
  const mzr = await zoneBox(mp);
  check('모바일 렌즈 리셋 → 히어로 복귀 + 투시 ON', Math.abs(mzr.ly - 335) < 6 && (await mp.evaluate(() => document.querySelector('.xr-stage--focus').dataset.lens)) === 'on', `(${mzr.lx.toFixed(1)}, ${mzr.ly.toFixed(1)})`);
  await mp.getByTestId('panel-close').tap();
  await mp.waitForTimeout(400);
  check('모바일 닫기 → 매대 복귀', (await mp.evaluate(() => document.querySelector('.as-scene').dataset.focused)) === '');

  // 320에서도 포커스/시트가 뷰포트 안
  await mp.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await ready(mp, 300);
  await mp.setViewportSize({ width: 320, height: 568 });
  await mp.waitForTimeout(300);
  await mp.locator('.as-mobile [data-testid="m-item-켈로그"]').tap();
  await mp.waitForTimeout(800);
  const s320 = await mp.evaluate(() => {
    const panel = document.querySelector('[data-testid="spec-panel"]').getBoundingClientRect();
    const fl = document.querySelector('.as-focus-left').getBoundingClientRect();
    return { overflow: document.documentElement.scrollWidth - window.innerWidth, panel: { l: Math.round(panel.left), t: Math.round(panel.top), r: Math.round(panel.right), b: Math.round(panel.bottom) }, focus: { l: Math.round(fl.left), t: Math.round(fl.top), r: Math.round(fl.right), b: Math.round(fl.bottom) } };
  });
  const s320clips = await clips(mp);
  check('320×568 포커스 — 카드·바텀시트가 뷰포트 안 · 넘침 0 · 잘림 0', s320.overflow === 0 && s320clips.length === 0 && s320.panel.l >= 0 && s320.panel.r <= 320 && s320.panel.b <= 568 && s320.focus.l >= 0 && s320.focus.r <= 320 && s320.focus.b <= s320.panel.t, JSON.stringify(s320));
  await mobile.ctx.close();

  /* ============ 7) GIF — 매대 클릭 → 줌인/보케 → X-Ray 렌즈 드래그 ============ */
  log('\n[7] v3-aisle-xray-demo.gif — 매대 클릭 → 포커스/보케 → 렌즈 드래그');
  {
    const RAW = '/workspace/.cache/v3-gif-raw';
    fs.rmSync(RAW, { recursive: true, force: true });
    fs.mkdirSync(RAW, { recursive: true });
    const { ctx, page: gp } = await newPage(browser, 1440, 900);
    await gp.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await ready(gp, 500);
    const clip = { x: 120, y: 54, width: 1290, height: 846 };
    let frame = 0;
    const snap = async (n = 1) => {
      for (let i = 0; i < n; i += 1) {
        await gp.screenshot({ path: path.join(RAW, `f${String(frame).padStart(3, '0')}.png`), clip });
        frame += 1;
      }
    };
    // 0~5: 기본 매대 (잠깐 보여 주기)
    await snap(6);
    // 클릭 → 포커스(줌인/보케/패널)
    await gp.locator('.as-tiers--sig [data-testid="shelf-item-켈로그"]').click();
    await gp.waitForTimeout(650);
    await snap(5);
    // 렌즈 드래그: 히어로 → 인용 → 히어로 (부드러운 왕복)
    const zbG = await zoneBox(gp);
    const gHero = designPoint(zbG, 280, 335);
    const gQuote = designPoint(zbG, 280, 520);
    await gp.mouse.move(gHero.x, gHero.y);
    await gp.mouse.down();
    const STEPS = 26;
    for (let i = 1; i <= STEPS; i += 1) {
      const t = i / STEPS;
      const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const x = gHero.x + (gQuote.x - gHero.x) * ease;
      const y = gHero.y + (gQuote.y - gHero.y) * ease;
      await gp.mouse.move(x, y);
      await gp.waitForTimeout(48);
      await snap(1);
    }
    await gp.waitForTimeout(300);
    await snap(3);
    // 다시 위로 쓱
    for (let i = 1; i <= 14; i += 1) {
      const t = i / 14;
      await gp.mouse.move(gQuote.x, gQuote.y + (gHero.y - gQuote.y) * t);
      await gp.waitForTimeout(48);
      await snap(1);
    }
    await gp.mouse.up();
    await gp.waitForTimeout(250);
    await snap(4);
    await ctx.close();

    const palette = path.join(RAW, 'palette.png');
    const gif = path.join(OUT, 'v3-aisle-xray-demo.gif');
    const vf = 'scale=680:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=170:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle';
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '18', '-i', path.join(RAW, 'f%03d.png'), '-vf', vf, '-loop', '0', gif]);
    const sz = fs.statSync(gif).size;
    let probe = '';
    try {
      probe = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,nb_frames,avg_frame_rate', '-of', 'default=nw=1:nk=0', gif], { encoding: 'utf8' }).replace(/\n/g, ' ');
    } catch {
      probe = 'ffprobe 없음';
    }
    check('v3-aisle-xray-demo.gif 생성 (18fps · 680px 폭)', sz > 150000 && frame >= 40, `${(sz / 1024 / 1024).toFixed(2)} MB · ${frame} frames · ${probe.trim()}`);
  }

  /* ============ 8) 기타 페이지 캡처 + SEO/OG 회귀 ============ */
  log('\n[8] 찾아낸 사실 캡처 · 동적 OG · 사이트맵 · API 키 노출 회귀');
  {
    const f = await newPage(browser, 1440, 900);
    await f.page.goto(`${BASE}/facts`, { waitUntil: 'networkidle' });
    await ready(f.page, 300);
    await f.page.screenshot({ path: path.join(OUT, '08-v3-facts-desktop.png') });
    const factsText = await f.page.evaluate(() => document.body.innerText);
    check('FACT A/B/C 문구 보존 (0/54 · 1/54 · 91% · 16/66 · 0/6 · 6/6)', factsText.includes('0/54') && factsText.includes('1/54') && factsText.includes('91%') && factsText.includes('16/66') && factsText.includes('0/6') && factsText.includes('6/6'));
    check('공개 공식 DB 대조 표 NUTRI/I0490/I0080/I2715 + 매칭률 15.1%', factsText.includes('NUTRI') && factsText.includes('I0490') && factsText.includes('I0080') && factsText.includes('I2715') && factsText.includes('15.1%') && factsText.includes('350,238'));
    check('오류 5상태 안내 카드 5개 보존', (await f.page.locator('[data-testid="error-states"] .state-card').count()) === 5);
    await f.ctx.close();

    const ogProduct = await fetch(`${BASE}/api/og?type=product&slug=${KELLOGG_URL}`);
    const ogProductBuf = Buffer.from(await ogProduct.arrayBuffer());
    const ogProductSize = pngSize(ogProductBuf);
    check('동적 OG (제품 켈로그) 200 · 1200×630', ogProduct.status === 200 && ogProductSize?.width === 1200 && ogProductSize?.height === 630, JSON.stringify(ogProductSize));
    const ogQuestion = await fetch(`${BASE}/api/og?type=question&slug=food-breakfast-best-general`);
    const ogQuestionBuf = Buffer.from(await ogQuestion.arrayBuffer());
    check('동적 OG (질문) 200 · 1200×630', ogQuestion.status === 200 && pngSize(ogQuestionBuf)?.width === 1200 && pngSize(ogQuestionBuf)?.height === 630);
    const ogFacts = await fetch(`${BASE}/api/og?type=facts`);
    const ogFactsBuf = Buffer.from(await ogFacts.arrayBuffer());
    check('동적 OG (facts) 200 PNG', ogFacts.status === 200 && pngSize(ogFactsBuf)?.width === 1200);
    const ogHome = await fetch(`${BASE}/opengraph-image`);
    const ogHomeBuf = Buffer.from(await ogHome.arrayBuffer());
    check('홈 opengraph-image 200 · 1200×630', ogHome.status === 200 && pngSize(ogHomeBuf)?.width === 1200 && pngSize(ogHomeBuf)?.height === 630);

    const homeHtml = await (await fetch(`${BASE}/`)).text();
    const prodHtml = await (await fetch(`${BASE}/p/${KELLOGG_URL}`)).text();
    check('홈 title · description · og:image', homeHtml.includes('<title>뒷면 스티커') && /<meta name="description" content="[^"]{40,}"/.test(homeHtml) && homeHtml.includes('opengraph-image'));
    check('제품 페이지 고유 title · og:image', prodHtml.includes('<title>켈로그 뒷면 스티커') && (prodHtml.includes('/api/og?type=product&amp;slug=') || prodHtml.includes('/api/og?type=product&slug=')));
    const sitemap = await (await fetch(`${BASE}/sitemap.xml`)).text();
    const locCount = (sitemap.match(/<loc>/g) ?? []).length;
    check('sitemap.xml — 질문 21 + 제품 502 (527 URL 이상)', sitemap.includes('/q/food-breakfast-best-general') && sitemap.includes(encodeURIComponent('켈로그')) && locCount >= 527, `${locCount} URLs`);
    const robots = await (await fetch(`${BASE}/robots.txt`)).text();
    check('robots.txt — sitemap · /api/ 차단', robots.includes('Sitemap:') && robots.includes('/sitemap.xml') && robots.includes('Disallow: /api/'));
    const htmlAll = homeHtml + prodHtml + (await (await fetch(`${BASE}/facts`)).text());
    check('API 키 이름/값 클라이언트 노출 0건', !/GENRANK_API_KEY|MFDS_API_KEY|serviceKey|apiKey|api_key=/i.test(htmlAll));
  }

  await browser.close();

  /* ============ 결과 ============ */
  const summary = [
    '',
    '================ v3 검증 요약 ================',
    `통과 ${passCount}건 · 실패 ${fail.length}건 · 가로 넘침 발생 ${overflowTotal}건 · 잘린 텍스트 ${clipTotal}건`,
    `콘솔/페이지 오류 ${realConsoleErrors.length}건 · 요청 오류 ${failedRequests.length}건`,
    `스크린샷: ${path.relative(PROJECT, OUT)}/`,
  ];
  for (const s of summary) log(s);
  if (fail.length > 0) {
    log('\n실패 목록:');
    for (const f of fail) log(` - ${f}`);
  }
  if (realConsoleErrors.length) {
    log('\n(참고) 콘솔 로그 원문:');
    for (const e of realConsoleErrors.slice(0, 8)) log(` - ${e}`);
  }
  fs.writeFileSync(LOG_OUT, `${lines.join('\n')}\n`);
  if (server) server.kill();
  if (fail.length > 0) process.exitCode = 1;
}

main()
  .catch((err) => {
    console.error('verify-v3 실패:', err);
    if (server) server.kill();
    process.exitCode = 1;
  })
  .finally(() => {
    setTimeout(() => process.exit(process.exitCode ?? 0), 300);
  });
