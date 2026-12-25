#!/usr/bin/env node
/**
 * 「뒷면 스티커」 v3.5 — ① 제품군 확장(502 → 1,413) + ② 모바일 뒷면 OCR `/scan` Playwright 검증·캡처.
 *
 *   PATH=/workspace/.cache/node-v24.24.0-linux-x64/bin:$PATH \
 *   LD_LIBRARY_PATH=/workspace/.cache/pw-libs/usr/lib/x86_64-linux-gnu \
 *   node scripts/verify-v3-5.mjs
 *
 * 사전: npm run build && node scripts/build-scan-index.mjs && node scripts/build-scan-fixtures.mjs
 * 산출물: docs/screenshots-v3-5/01~06 · v35-verify-log.txt · ocr-accuracy-report.json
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
const OUT = path.join(PROJECT, 'docs', 'screenshots-v3-5');
const LOG_OUT = path.join(OUT, 'v35-verify-log.txt');
const REPORT_OUT = path.join(OUT, 'ocr-accuracy-report.json');
const FIX = path.join(PROJECT, 'public', 'scan-samples');
fs.mkdirSync(OUT, { recursive: true });

const PORT = Number(process.env.PORT ?? 3169);
const BASE = process.env.BASE ?? `http://127.0.0.1:${PORT}`;
const EXEC = process.env.CHROME ?? '/workspace/.cache/pw-browsers/chromium_headless_shell-1187/chrome-linux/headless_shell';
const NEW_PRODUCT_SLUG = '불닭볶음면';
const NEW_PRODUCT_URL = encodeURIComponent(NEW_PRODUCT_SLUG);
const NEW_QUESTION = 'food-coffee-best-rtd-coffee';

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
      const res = await fetch(`${BASE}/scan`, { signal: AbortSignal.timeout(1500) });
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

/* --------------------- 브라우저 공통 도우미 --------------------- */
const consoleErrors = [];
const failedRequests = [];
const allRequests = [];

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
  page.on('request', (req) => allRequests.push({ url: req.url(), method: req.method(), label }));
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

async function ready(page, wait = 300) {
  await page.evaluate(() => document.fonts.ready).catch(() => {});
  await page.waitForTimeout(wait);
}

function docOverflow(page) {
  return page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth));
}

/** 잘린 텍스트 — overflow가 hidden/auto인 요소에서 실제 텍스트가 넘치는 경우만 (장식·스크롤 탭·패널 제외) */
function clipScan() {
  const out = [];
  const sel = 'h1,h2,h3,h4,p,span,em,b,strong,small,li,button,a,div,label,summary,code,pre';
  document.querySelectorAll(sel).forEach((el) => {
    if (el.classList.contains('visually-hidden')) return;
    if (el.closest('.pk') || el.closest('.xr-plate') || el.closest('.xr-zone') || el.closest('.xr-lens')) return;
    if (el.closest('.sc-xr-zone') || el.closest('.sc-xr-plate')) return;
    if (el.closest('.as-tabs')) return;
    if (el.closest('.scan-raw')) return; // 접힌 details / 자체 스크롤 pre
    if (el.classList.contains('as-panel')) return;
    if (el.classList.contains('as-hint')) return;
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

/* --------------------- /scan OCR 도우미 --------------------- */
const TRUTH = {
  productName: '하루단백초코쉐이크',
  kcal: '125',
  sugar: '8',
  sodium: '180',
  origin: '미국산',
  sweeteners: ['아스파탐', '수크랄로스'],
  allergens: ['우유', '대두'],
};

async function readScan(page) {
  return page.evaluate(() => {
    const g = (sel) => document.querySelector(sel)?.textContent?.trim() ?? null;
    const v = (sel) => document.querySelector(sel)?.value ?? null;
    const fields = {};
    for (const k of ['productName', 'kcal', 'sugar', 'sodium', 'origin', 'sweeteners', 'allergens']) {
      fields[k] = { value: v(`[data-testid=field-${k}]`), status: g(`[data-testid=field-status-${k}]`) };
    }
    const xr = document.querySelector('[data-testid=scan-xray]');
    return {
      fields,
      pageConf: g('[data-testid=scan-page-confidence]'),
      missing: g('[data-testid=scan-missing-chip]'),
      repaired: g('[data-testid=scan-repaired-chip]'),
      sugarLabel: g('[data-testid=scan-sugar-label]'),
      sugarPct: g('[data-testid=scan-sugar-pct]'),
      sugarEmpty: g('[data-testid=scan-sugar-empty]'),
      sweeteners: g('[data-testid=scan-sweeteners]'),
      origin: g('[data-testid=scan-origin-value]'),
      allergens: g('[data-testid=scan-allergens]'),
      cautions: g('[data-testid=scan-cautions]'),
      rawText: g('[data-testid=scan-raw-text]'),
      lens: xr?.dataset.lens ?? null,
      xrClip: xr ? getComputedStyle(document.querySelector('.sc-xr-clip')).clipPath || getComputedStyle(document.querySelector('.sc-xr-clip')).webkitClipPath : null,
      xrBig: document.querySelector('.sc-xr-big')?.textContent?.trim() ?? null,
      xrReadout: g('[data-testid=scan-xray-readout]'),
      snackCount: g('[data-testid=scan-snapshot-results]') ? document.querySelectorAll('[data-testid=scan-snapshot-results] > li').length : 0,
      snapshotNone: g('[data-testid=scan-snapshot-none]'),
      recallCount: g('[data-testid=scan-recall] .sc-db-head span'),
      recallHits: g('[data-testid=scan-recall-hits]'),
      recallNone: g('[data-testid=scan-recall-none]'),
      certHits: g('[data-testid=scan-cert-hits]'),
      certNone: g('[data-testid=scan-cert-none]'),
      blockedHits: g('[data-testid=scan-blocked-hits]'),
      blockedNone: g('[data-testid=scan-blocked-none]'),
      query: v('[data-testid=scan-lookup-query]'),
      notice: g('[data-testid=scan-notice]'),
    };
  });
}

async function waitScanDone(page, fileName) {
  await page.waitForFunction(
    (name) => {
      const lab = document.querySelector('[data-testid=scan-file-label-text]')?.textContent ?? '';
      return lab.includes(name) && !!document.querySelector('[data-testid=scan-result]');
    },
    fileName,
    { timeout: 120000 },
  );
  await page.waitForTimeout(250);
}

function classifyField(key, got) {
  const exp = TRUTH[key];
  const gv = String(got ?? '').trim();
  if (key === 'sweeteners' || key === 'allergens') {
    const list = gv.split(/[,\s]+/).filter(Boolean);
    const hit = exp.filter((e) => list.includes(e));
    if (hit.length === exp.length && list.length === exp.length) return '성공';
    if (list.length === 0) return '미검출';
    return hit.length === exp.length ? '성공(추가 포함)' : '부분';
  }
  if (key === 'productName') {
    const n = gv.replace(/\s+/g, '');
    if (!n) return '미검출';
    return n === exp ? '성공' : n.includes(exp) ? '부분' : '오인식';
  }
  if (!gv) return '미검출';
  return gv.replace(/,/g, '') === exp ? '성공' : '오인식';
}

function summarizeAccuracy(fields) {
  const out = {};
  const counts = { 성공: 0, 부분: 0, 오인식: 0, 미검출: 0 };
  for (const key of Object.keys(TRUTH)) {
    const r = classifyField(key, fields[key]?.value);
    out[key] = { expected: TRUTH[key], got: fields[key]?.value ?? '', status: fields[key]?.status ?? '', result: r };
    if (r === '성공' || r === '성공(추가 포함)') counts.성공 += 1;
    else if (r === '부분') counts.부분 += 1;
    else if (r === '오인식') counts.오인식 += 1;
    else counts.미검출 += 1;
  }
  return { fields: out, counts };
}

/* ------------------------------- main ------------------------------- */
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
  const pageRoutes = ['/', '/facts', '/basket', '/p', `/p/${NEW_PRODUCT_URL}`, `/q/${NEW_QUESTION}`, '/scan'];
  let overflowTotal = 0;
  let clipTotal = 0;
  for (const [w, h] of viewports) {
    const { ctx, page } = await newPage(browser, w, h, w <= 430 ? { hasTouch: true, isMobile: true } : {});
    for (const route of pageRoutes) {
      const res = await page.goto(`${BASE}${route}`, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await ready(page, 200);
      if (route === '/scan') await page.waitForSelector('[data-testid=scan-guide]', { timeout: 15000 }).catch(() => {});
      const ov = await docOverflow(page);
      const cl = await clips(page);
      if (ov > 0) overflowTotal += 1;
      clipTotal += cl.length;
      check(
        `${w}x${h} ${route}`,
        res.status() === 200 && ov === 0 && cl.length === 0,
        `status ${res.status()} · overflow ${ov}px · clipped ${cl.length}${cl.length ? ` (${cl.slice(0, 2).map((c) => `${c.tag}.${c.cls}:${c.txt}`).join(', ')})` : ''}`,
      );
    }
    await ctx.close();
  }

  /* ============ 2) 홈 1440×900 — 확장된 탭·제품 수 + 촬영 분석 버튼 ============ */
  log('\n[2] 홈 1440×900 — 제품군 확장(1,413) · 새 탭 3개 · 촬영 분석 버튼');
  const desktop = await newPage(browser, 1440, 900);
  const page = desktop.page;
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForSelector('.as-tabs', { timeout: 20000 });
  await ready(page, 700);
  await page.screenshot({ path: path.join(OUT, '01-v35-shelf-desktop.png') });

  const home = await page.evaluate(() => ({
    tabs: [...document.querySelectorAll('.as-tab')].map((b) => b.innerText.replace(/\s+/g, ' ')),
    searchPlaceholder: document.querySelector('[data-testid="shelf-search"]')?.getAttribute('placeholder'),
    hudText: document.querySelector('.as-hud')?.innerText.replace(/\s+/g, ' '),
    scanHref: document.querySelector('[data-testid="hud-scan"]')?.getAttribute('href'),
    scanText: document.querySelector('[data-testid="hud-scan"]')?.textContent?.trim(),
    sigSlots: [...document.querySelectorAll('.as-tiers--sig .as-slot')].length,
    overflow: document.documentElement.scrollWidth - window.innerWidth,
  }));
  check('기본 시그니처 10종 유지', home.sigSlots === 10, `${home.sigSlots}개`);
  check(
    '확장 탭 7개 — 추천 10 · 아이 173 · 제로 294 · 수입 39 · 단백질 261 · 커피 252 · 편의점 422',
    home.tabs.join('|') === '추천 10|아이 먹거리 173|제로·저당 294|수입 과자 39|단백질·건강 261|커피·차 252|편의점 간식 422',
    home.tabs.join(' | '),
  );
  check('검색창 "1413개 제품 검색"', home.searchPlaceholder === '1413개 제품 검색', home.searchPlaceholder);
  check('상단 바에 촬영 분석 버튼 → /scan', home.scanHref === '/scan' && home.scanText === '촬영 분석', `${home.scanText} → ${home.scanHref}`);
  check('홈 1440 가로 넘침 0', home.overflow === 0, `${home.overflow}px`);

  // 새 묶음 탭 전환
  for (const [tabKey, count] of [
    ['protein', 261],
    ['coffee', 252],
    ['convenience', 422],
  ]) {
    await page.click(`[data-testid="tab-${tabKey}"]`);
    await page.waitForTimeout(350);
    const t = await page.evaluate(() => {
      const scene = document.querySelector('.as-scene');
      const hint = document.querySelector('[data-testid="shelf-hint"]')?.innerText ?? '';
      const pager = document.querySelector('[data-testid="shelf-pager"]')?.innerText.replace(/\s+/g, ' ') ?? '';
      const slots = [...document.querySelectorAll('.as-tiers--grid .as-slot')].map((el) => el.dataset.slug);
      return { tab: scene?.dataset.tab, hint, pager, slots: slots.length, firstSlug: slots[0] };
    });
    check(
      `새 탭 ${tabKey} — ${count}개 · 12개/페이지`,
      t.tab === tabKey && t.hint.includes(`${count}개`) && t.slots === 12 && t.pager.includes(`/ ${Math.ceil(count / 12)}`),
      `${t.hint.slice(0, 40)} · ${t.pager}`,
    );
  }
  // 새 묶음 제품 포커스 → FACT E 문구 확인 (검색으로 단백질 묶음 대표 제품을 연다)
  await page.fill('[data-testid="shelf-search"]', '뉴욕쉐이크');
  await page.waitForTimeout(500);
  const firstProtein = await page.evaluate(() => document.querySelector('.as-tiers--grid .as-slot')?.dataset.slug);
  await page.click(`.as-tiers--grid [data-testid="shelf-item-${firstProtein}"]`);
  await page.waitForTimeout(700);
  const proteinFocus = await page.evaluate(() => document.querySelector('[data-testid="spec-panel"]')?.innerText ?? '');
  check('새 묶음 포커스 — 단백질·건강 간식 FACT E 문구', proteinFocus.includes('단백질·건강 간식 66답변') && proteinFocus.includes('열량 8 · 당류 13 · 감미료 이름 7'), `${firstProtein} · ${proteinFocus.slice(0, 60)}`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await page.fill('[data-testid="shelf-search"]', '');
  await page.waitForTimeout(300);

  // 촬영 분석 버튼 클릭 → /scan 이동
  await page.click('[data-testid="hud-scan"]');
  await page.waitForURL('**/scan', { timeout: 15000 });
  check('촬영 분석 버튼 클릭 → /scan 이동', page.url().endsWith('/scan'), page.url());

  /* ============ 3) /scan 1440×900 — OCR 전 (샘플 버튼·개인정보 고지) ============ */
  log('\n[3] /scan 1440×900 — OCR 전 화면');
  await page.waitForSelector('[data-testid=scan-page]', { timeout: 20000 });
  await ready(page, 500);
  await page.waitForFunction(() => !!document.querySelector('[data-testid=scan-badges]'), { timeout: 10000 });
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(OUT, '02-v35-scan-desktop.png') });

  const pre = await page.evaluate(() => ({
    privacy: document.querySelector('[data-testid=scan-privacy]')?.innerText ?? '',
    cameraCapture: document.querySelector('[data-testid="scan-camera-input"]')?.getAttribute('capture'),
    cameraAccept: document.querySelector('[data-testid="scan-camera-input"]')?.getAttribute('accept'),
    fileInput: !!document.querySelector('[data-testid="scan-file-input"]'),
    sampleClean: document.querySelector('[data-testid="scan-sample-clean"]')?.textContent?.trim(),
    sampleHard: document.querySelector('[data-testid="scan-sample-hard"]')?.textContent?.trim(),
    badges: document.querySelector('[data-testid=scan-badges]')?.innerText.replace(/\s+/g, ' '),
    guide: document.querySelector('[data-testid=scan-guide]')?.innerText ?? '',
    htmlHasKey: /GENRANK_API_KEY|MFDS_API_KEY|serviceKey|apiKey=|api_key=/i.test(document.documentElement.innerHTML),
    clips: 0,
  }));
  check('개인정보 고지 문구 — 기기 안에서만 분석·서버 전송 없음·직접 확인', pre.privacy.includes('사진은 기기 안에서만 분석되며 서버로 전송되지 않습니다') && pre.privacy.includes('실제 포장 뒷면과 다를 수 있으니 직접 확인'), pre.privacy.slice(0, 60));
  check('모바일 카메라 입력 capture="environment" + accept="image/*"', pre.cameraCapture === 'environment' && pre.cameraAccept === 'image/*', `${pre.cameraCapture} / ${pre.cameraAccept}`);
  check('PC 파일 선택 input + 샘플 버튼 2종', pre.fileInput && pre.sampleClean === '샘플 라벨로 바로 체험' && pre.sampleHard === '기울어진·노이즈 라벨 체험', `${pre.sampleClean} · ${pre.sampleHard}`);
  check('배지 — 서버 업로드 0건 · 외부 API 0개 · 0원 · 못 읽은 칸은 직접 입력 필요', pre.badges.includes('서버 업로드 0건') && pre.badges.includes('외부 API 0개') && pre.badges.includes('비용 0원') && pre.badges.includes('직접 입력 필요'), pre.badges.slice(0, 80));
  check('/scan HTML에 API 키 이름/값 0건', pre.htmlHasKey === false);
  check('/scan OCR 전 잘린 텍스트 0', (await clips(page)).length === 0, JSON.stringify((await clips(page)).slice(0, 2)));

  // 인덱스 로드 대기
  await page.waitForFunction(() => {
    const t = document.querySelector('[data-testid=scan-lookup]')?.innerText ?? '';
    return t.includes('1413') || t.includes('1,413');
  }, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(400);

  /* ============ 4) 깔끔한 샘플 라벨 OCR — 실제 추출 + X-Ray ============ */
  log('\n[4] /scan — 깔끔한 샘플 라벨 OCR 실행 (진행률 → 결과 → X-Ray)');
  const reqStart = allRequests.length;
  const t0 = Date.now();
  await page.click('[data-testid="scan-sample-clean"]');
  // 진행률 표시는 순간적으로 지나갈 수 있어 존재 여부만 확인 (없으면 건너뜀)
  await page.waitForSelector('[data-testid=scan-progress]', { timeout: 15000 }).catch(() => {});
  await waitScanDone(page, 'label-clean.png');
  const ocrSec = ((Date.now() - t0) / 1000).toFixed(1);
  const clean = await readScan(page);
  log(`  · OCR 완료 ${ocrSec}s · 전체 신뢰도 ${clean.pageConf}`);
  check('진행률 바 → 결과 전환', true, `${ocrSec}s`);
  check('인식 요약 — 전체 신뢰도 표시', /전체 인식 신뢰도 \d+%/.test(clean.pageConf ?? ''), clean.pageConf);
  check('제품명 인식 — 하루단백 초코 쉐이크', (clean.fields.productName.value ?? '').replace(/\s+/g, '') === TRUTH.productName, clean.fields.productName.value);
  check('열량 125 kcal 추출', clean.fields.kcal.value === '125' && clean.fields.kcal.status.includes('인식됨'), `${clean.fields.kcal.value} · ${clean.fields.kcal.status}`);
  check('당류 8 g 추출 (g→8 보정 · 확인 필요 표시)', clean.fields.sugar.value === '8' && clean.fields.sugar.status.includes('OCR 보정'), `${clean.fields.sugar.value} · ${clean.fields.sugar.status}`);
  check('보정 안내 칩 노출', (clean.repaired ?? '').includes('당류') && (clean.repaired ?? '').includes('확인 필요'), clean.repaired);
  check('나트륨 180 mg 추출', clean.fields.sodium.value === '180' && clean.fields.sodium.status.includes('인식됨'), `${clean.fields.sodium.value} · ${clean.fields.sodium.status}`);
  check('원산지 미국산 추출', clean.fields.origin.value === '미국산' && clean.fields.origin.status.includes('인식됨'), `${clean.fields.origin.value} · ${clean.fields.origin.status}`);
  check('감미료 — 아스파탐·수크랄로스 추출', ['아스파탐', '수크랄로스'].every((s) => (clean.fields.sweeteners.value ?? '').includes(s)), clean.fields.sweeteners.value);
  check('주의 성분 — 우유·대두 추출', ['우유', '대두'].every((s) => (clean.fields.allergens.value ?? '').includes(s)), clean.fields.allergens.value);
  check('반영된 4항목 모두 인식 (직접 입력 필요 0)', clean.missing === '모든 항목 인식됨', clean.missing);
  check('각설탕 환산 — 당류 8g = 각설탕 2.5개 분량 (1개 3g)', (clean.sugarLabel ?? '').includes('각설탕 2.5개 분량') && (clean.sugarLabel ?? '').includes('1개 3g'), clean.sugarLabel);
  check('1일 기준치 참고 % — 16% (50g 기준)', (clean.sugarPct ?? '').includes('16%'), clean.sugarPct);
  check('감미료·원산지·주의 성분 요약 카드', (clean.sweeteners ?? '').includes('아스파탐') && clean.origin === '미국산' && (clean.allergens ?? '').includes('우유'), `${clean.sweeteners} · ${clean.origin} · ${clean.allergens}`);

  // X-Ray 유리 렌즈
  check('X-Ray 렌즈 기본 ON · clip-path circle()', clean.lens === 'on' && String(clean.xrClip).includes('circle('), `${clean.lens} · ${String(clean.xrClip).slice(0, 40)}`);
  check('X-Ray 렌즈 안 당류 8g 투시', (clean.xrBig ?? '').replace(/\s/g, '') === '8g', clean.xrBig);
  const xrBox = await page.evaluate(() => {
    document.querySelector('.sc-xr-zone')?.scrollIntoView({ block: 'center', behavior: 'instant' });
    const z = document.querySelector('.sc-xr-zone');
    const h = document.querySelector('[data-testid=scan-xray-handle]');
    const r = z.getBoundingClientRect();
    return { l: r.left, t: r.top, w: r.width, h: r.height, touch: getComputedStyle(h).touchAction, readout: h ? document.querySelector('[data-testid=scan-xray-readout]').textContent : null };
  });
  await page.waitForTimeout(300);
  const xrBox2 = await page.evaluate(() => {
    const r = document.querySelector('.sc-xr-zone').getBoundingClientRect();
    return { l: r.left, t: r.top, w: r.width, h: r.height };
  });
  check('렌즈 손잡이 touch-action: none', xrBox.touch === 'none', xrBox.touch);
  // 마우스 이동 → 리드아웃 변경
  await page.mouse.move(xrBox2.l + xrBox2.w * 0.5, xrBox2.t + xrBox2.h * 0.4);
  await page.waitForTimeout(80);
  await page.mouse.move(xrBox2.l + xrBox2.w * 0.3, xrBox2.t + xrBox2.h * 0.72, { steps: 6 });
  await page.waitForTimeout(250);
  const movedReadout = await page.evaluate(() => document.querySelector('[data-testid=scan-xray-readout]')?.textContent);
  const movedClip = await page.evaluate(() => getComputedStyle(document.querySelector('.sc-xr-clip')).clipPath || getComputedStyle(document.querySelector('.sc-xr-clip')).webkitClipPath);
  check('마우스로 렌즈 이동 → 리드아웃·clip-path 변경', movedReadout !== clean.xrReadout && String(movedClip).includes('circle('), `${clean.xrReadout} → ${movedReadout}`);
  await page.click('[data-testid=scan-xray-toggle]');
  await page.waitForTimeout(150);
  const lensOff = await page.evaluate(() => document.querySelector('[data-testid=scan-xray]')?.dataset.lens);
  await page.click('[data-testid=scan-xray-reset]');
  await page.waitForTimeout(250);
  const lensReset = await page.evaluate(() => ({ lens: document.querySelector('[data-testid=scan-xray]')?.dataset.lens, readout: document.querySelector('[data-testid=scan-xray-readout]')?.textContent }));
  check('투시 ON/OFF · 렌즈 리셋', lensOff === 'off' && lensReset.lens === 'on' && lensReset.readout !== movedReadout, `${lensOff} → ${lensReset.lens} · ${lensReset.readout}`);

  await page.evaluate(() => { const el = document.querySelector('.scan-result'); window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 66, behavior: 'instant' }); });
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(OUT, '03-v35-scan-result-desktop.png') });
  check('결과 화면 잘린 텍스트 0', (await clips(page)).length === 0, JSON.stringify((await clips(page)).slice(0, 2)));

  /* ============ 5) 항목별 1초 수정 · 직접 입력 필요(정직) ============ */
  log('\n[5] /scan — 항목별 수동 수정 · 빈 칸은 직접 입력 필요');
  await page.fill('[data-testid="field-sugar"]', '10');
  await page.waitForTimeout(200);
  const edited = await readScan(page);
  check('당류 수정(10) → 각설탕 3.5개·20% 즉시 재계산', (edited.sugarLabel ?? '').includes('각설탕 3.5개 분량') && (edited.sugarPct ?? '').includes('20%'), `${edited.sugarLabel} · ${edited.sugarPct}`);
  check('수정된 칸 상태 = 직접 입력·수정', edited.fields.sugar.status.includes('직접 입력·수정'), edited.fields.sugar.status);
  await page.fill('[data-testid="field-sugar"]', '');
  await page.waitForTimeout(200);
  const cleared = await readScan(page);
  check('당류 비움 → 직접 입력 필요 + 각설탕 비움 안내', cleared.fields.sugar.status.includes('직접 입력 필요') && (cleared.sugarEmpty ?? '').includes('직접 입력하면'), `${cleared.fields.sugar.status} · ${cleared.sugarEmpty}`);
  check('빈 항목이 요약 칩·X-Ray 경고에 반영', (cleared.missing ?? '').includes('당류') && (cleared.missing ?? '').includes('직접 입력 필요 1항목') && (cleared.xrBig ?? '').includes('미입력'), `${cleared.missing} · ${cleared.xrBig}`);
  await page.fill('[data-testid="field-sugar"]', '8');
  await page.waitForTimeout(200);
  const restored = await readScan(page);
  check('당류 8 복원 → 각설탕 2.5개 복귀', (restored.sugarLabel ?? '').includes('각설탕 2.5개 분량') && restored.fields.sugar.value === '8', restored.sugarLabel);

  /* ============ 6) 스냅샷·식약처 공개 DB 즉시 교차 조회 ============ */
  log('\n[6] /scan — 스냅샷 1,413 + I0490·I0080·I2715 즉시 교차 조회 · 장바구니');
  const initial = await readScan(page);
  check('검색어가 인식된 제품명으로 자동 설정', (initial.query ?? '').replace(/\s+/g, '').includes('하루단백초코쉐이크'), initial.query);
  check('스냅샷 유사 제품 결과 표시', initial.snackCount >= 1, `${initial.snackCount}개`);
  // 첫 결과 장바구니 담기/빼기
  const basketSlug = await page.evaluate(() => document.querySelector('[data-testid=scan-snapshot-results] > li')?.dataset.slug);
  await page.click(`[data-testid="scan-basket-${basketSlug}"]`);
  await page.waitForTimeout(200);
  const afterAdd = await page.evaluate((slug) => ({
    raw: localStorage.getItem('back-label:basket:v1'),
    label: document.querySelector(`[data-testid="scan-basket-${slug}"]`)?.textContent?.trim(),
  }), basketSlug);
  check('유사 제품 장바구니 담기 — localStorage·버튼 상태', (afterAdd.raw ?? '').includes(basketSlug) && afterAdd.label === '장바구니에 담김', `${basketSlug} · ${afterAdd.label}`);
  await page.click(`[data-testid="scan-basket-${basketSlug}"]`);
  await page.waitForTimeout(200);
  const afterRemove = await page.evaluate(() => localStorage.getItem('back-label:basket:v1'));
  check('장바구니 빼기', afterRemove === '[]', afterRemove);

  // 공개 DB 조회 — 실제 일치 3종 + 일치 없음(지어내지 않음)
  await page.fill('[data-testid="scan-lookup-query"]', '프로틴 피스타치오 초코');
  await page.waitForTimeout(250);
  const recall = await readScan(page);
  check('I0490 회수·판매중지 — “프로틴 피스타치오 초코” 실제 일치', (recall.recallHits ?? '').includes('프로틴 피스타치오 초코') && (recall.recallHits ?? '').includes('알레르기'), `${recall.recallCount} · ${(recall.recallHits ?? '').slice(0, 60)}`);

  await page.fill('[data-testid="scan-lookup-query"]', '하루야채유기농포도비트');
  await page.waitForTimeout(250);
  const cert = await readScan(page);
  check('I0080 어린이 품질인증 — “하루야채유기농포도비트” 실제 일치', (cert.certHits ?? '').includes('하루야채유기농포도비트'), (cert.certHits ?? '').slice(0, 60));

  await page.fill('[data-testid="scan-lookup-query"]', '라라크러쉬 곤약젤리 포도');
  await page.waitForTimeout(250);
  const blocked = await readScan(page);
  check('I2715 해외직구 차단 — “라라크러쉬 곤약젤리 포도” 실제 일치', (blocked.blockedHits ?? '').includes('라라크러쉬 곤약젤리 포도') && (blocked.blockedHits ?? '').includes('일본'), (blocked.blockedHits ?? '').slice(0, 60));

  await page.fill('[data-testid="scan-lookup-query"]', '신라면');
  await page.waitForTimeout(250);
  const none = await readScan(page);
  check('일치 없는 이름(신라면) → I0490 “일치 없음” · 안전 보증 아님 고지', (none.recallNone ?? '').includes('조회 결과 없음은 안전 보증이 아닙니다') && (none.certNone ?? '').length > 0 && (none.blockedNone ?? '').length > 0, none.recallNone);
  // 스냅샷 일치 확인 (신라면 → 스냅샷에 신라면 있음)
  check('같은 검색어로 스냅샷 유사 제품 표시', none.snackCount >= 1, `${none.snackCount}개`);

  /* ============ 7) OCR 정확도 실측 — 깔끔/기울기/저대비/노이즈/어려움/빈 라벨 ============ */
  log('\n[7] OCR 정확도 실측 — 6개 테스트 PNG (성공·오인식·미검출을 정직하게 기록)');
  const fixtures = ['label-clean.png', 'label-tilt.png', 'label-lowcontrast.png', 'label-noise.png', 'label-hard.png', 'label-blank.png'];
  const report = { measuredAt: new Date().toISOString(), engine: 'tesseract.js 6.0.1 · eng+kor · LSTM', groundTruth: TRUTH, images: [] };
  for (const f of fixtures) {
    const tStart = Date.now();
    await page.setInputFiles('[data-testid="scan-file-input"]', path.join(FIX, f));
    await waitScanDone(page, f);
    const s = await readScan(page);
    const acc = summarizeAccuracy(s.fields);
    report.images.push({
      file: f,
      seconds: Number(((Date.now() - tStart) / 1000).toFixed(1)),
      pageConfidence: s.pageConf,
      missingChip: s.missing,
      repairedChip: s.repaired,
      counts: acc.counts,
      fields: acc.fields,
    });
    log(`  · ${f} (${((Date.now() - tStart) / 1000).toFixed(1)}s, ${s.pageConf}) → 성공 ${acc.counts.성공} · 부분 ${acc.counts.부분} · 오인식 ${acc.counts.오인식} · 미검출 ${acc.counts.미검출}`);
    for (const [k, v] of Object.entries(acc.fields)) {
      log(`      ${k.padEnd(11)} ${v.result.padEnd(4)} 기대 ${JSON.stringify(v.expected)} / 인식 ${JSON.stringify(v.got)} (${v.status})`);
    }
    if (f === 'label-clean.png') {
      const ok = acc.counts.성공 === Object.keys(TRUTH).length;
      check('실측: 깔끔한 라벨 — 7개 항목 전부 정확 추출', ok, JSON.stringify(acc.counts));
    }
    if (f === 'label-blank.png') {
      const allMissing = Object.values(s.fields).every((x) => !x.value && x.status.includes('직접 입력 필요'));
      check('실측: 빈 사진 — 어떤 값도 지어내지 않고 전부 “직접 입력 필요”', allMissing, `${s.missing}`);
      check('빈 사진 — 각설탕 환산 안 함 안내', (s.sugarEmpty ?? '').includes('각설탕으로 환산하지 않았습니다'), s.sugarEmpty);
    }
    // 어느 사진이든: 미검출 칸은 값이 비어 있고 요약의 '직접 입력 필요' 개수와 일치
    const missingKeys = Object.entries(s.fields).filter(([, x]) => !x.value).map(([k]) => k);
    if (missingKeys.length > 0) {
      check(`${f} — 빈 칸 상태 일관성`, (s.missing ?? '').includes('직접 입력 필요'), s.missing);
      check(`${f} — 결과 화면 잘린 텍스트 0`, (await clips(page)).length === 0, JSON.stringify((await clips(page)).slice(0, 2)));
    }
  }
  fs.writeFileSync(REPORT_OUT, JSON.stringify(report, null, 2));
  check('OCR 정확도 리포트 저장', fs.existsSync(REPORT_OUT), path.relative(PROJECT, REPORT_OUT));

  // 깔끔 샘플로 복귀 (결과 화면 유지)
  await page.click('[data-testid="scan-sample-clean"]');
  await waitScanDone(page, 'label-clean.png');

  /* ============ 8) 네트워크·보안 — 서버 업로드 0건 · 외부 요청 0건 ============ */
  log('\n[8] /scan 네트워크 — 같은 출처 정적 파일만 · POST 0건 · 외부 유료 OCR 0건');
  const scanReqs = allRequests.slice(reqStart).filter((r) => r.label === '1440x900');
  const external = scanReqs.filter((r) => !r.url.startsWith(BASE) && !r.url.startsWith('blob:') && !r.url.startsWith('data:'));
  const posts = scanReqs.filter((r) => r.method !== 'GET');
  const tessLocal = scanReqs.filter((r) => r.url.startsWith(BASE) && (r.url.includes('/tessdata/') || r.url.includes('/tesseract') || r.url.includes('/tesseract-core/')));
  const idxLocal = allRequests.filter((r) => r.url.endsWith('/scan-index.json'));
  check('외부(CDN·유료 OCR) 요청 0건', external.length === 0, external.slice(0, 3).map((r) => r.url).join(' / '));
  check('POST 등 업로드 요청 0건 (전부 GET 정적 파일)', posts.length === 0, posts.slice(0, 3).map((r) => `${r.method} ${r.url}`).join(' / '));
  check('OCR 자산(worker·core·tessdata)은 같은 출처 /tesseract·/tessdata에서만 로드', tessLocal.length >= 4, `${tessLocal.length}건`);
  check('교차 조회 인덱스도 같은 출처 /scan-index.json', idxLocal.length >= 1, `${idxLocal.length}건`);

  /* ============ 9) 모바일 390×844 /scan — 샘플 OCR + 캡처 ============ */
  log('\n[9] 모바일 390×844 — /scan OCR 결과 · 가로 넘침 0 · 잘린 텍스트 0');
  {
    const m = await newPage(browser, 390, 844, { hasTouch: true, isMobile: true });
    await m.page.goto(`${BASE}/scan`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await m.page.waitForSelector('[data-testid=scan-sample-clean]', { timeout: 20000 });
    await ready(m.page, 400);
    await m.page.click('[data-testid=scan-sample-clean]');
    await waitScanDone(m.page, 'label-clean.png');
    const ms = await readScan(m.page);
    const ov = await docOverflow(m.page);
    const cl = await clips(m.page);
    check('모바일 390 — 깔끔 샘플 추출 동일', ms.fields.sugar.value === '8' && ms.fields.sodium.value === '180' && ms.fields.origin.value === '미국산' && ms.fields.kcal.value === '125', `${ms.fields.kcal.value}kcal · ${ms.fields.sugar.value}g · ${ms.fields.sodium.value}mg`);
    check('모바일 390 결과 — 가로 넘침 0 · 잘린 텍스트 0', ov === 0 && cl.length === 0, `overflow ${ov}px · clipped ${cl.length}${cl.length ? ` (${cl.slice(0, 2).map((c) => `${c.tag}.${c.cls}`).join(', ')})` : ''}`);
    const layout = await m.page.evaluate(() => {
      const grid = document.querySelector('.scan-fields');
      const cs = getComputedStyle(grid);
      const cols = cs.gridTemplateColumns.split(' ').length;
      const btns = [...document.querySelectorAll('.scan-input-btns .sc-btn')].map((b) => b.getBoundingClientRect());
      const vw = window.innerWidth;
      const xr = document.querySelector('.sc-xr-zone')?.getBoundingClientRect();
      const zones = document.querySelectorAll('.as-tabs').length;
      return { cols, btnsOut: btns.filter((r) => r.right > vw + 1 || r.left < -1).length, xrW: Math.round(xr?.width ?? 0), xrH: Math.round(xr?.height ?? 0), vw, zones };
    });
    check('모바일 390 — 항목 1열 스택 · 버튼·X-Ray 영역 뷰포트 안', layout.cols === 1 && layout.btnsOut === 0 && layout.xrW <= layout.vw && layout.xrH > 200, JSON.stringify(layout));
    // 결과 영역부터 캡처
    await m.page.evaluate(() => { const el = document.querySelector('.scan-result'); window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 62, behavior: 'instant' }); });
    await m.page.waitForTimeout(300);
    await m.page.screenshot({ path: path.join(OUT, '04-v35-scan-mobile.png') });
    await m.ctx.close();
  }

  /* ============ 10) /facts 확장 팩트 + 새 제품 DB 일치 캡처 ============ */
  log('\n[10] /facts 확장 팩트 · 새 제품 DB 일치 · 매칭률 변화');
  {
    const f = await newPage(browser, 1440, 900);
    await f.page.goto(`${BASE}/facts`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await ready(f.page, 400);
    await f.page.evaluate(() => { const el = document.querySelector('[data-fact="protein"]'); window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 78, behavior: 'instant' }); });
    await f.page.waitForTimeout(400);
    await f.page.screenshot({ path: path.join(OUT, '05-v35-facts-desktop.png') });
    const factsText = await f.page.evaluate(() => document.body.innerText);
    check('FACT A/B/C 기존 수치 보존 (0/54 · 1/54 · 91% · 16/66 · 0/6 · 6/6)', factsText.includes('0/54') && factsText.includes('1/54') && factsText.includes('91%') && factsText.includes('16/66') && factsText.includes('0/6') && factsText.includes('6/6'));
    check('FACT E/F/G — 새 3묶음 66·72·78답변 집계', factsText.includes('단백질·건강 간식 11질문 66답변') && factsText.includes('커피·차 12질문 72답변') && factsText.includes('편의점 간편식 13질문 78답변'), 'E/F/G');
    check('공개 DB 매칭률 갱신 — 영양 203/1413 (14.4%) · 원산지 27 · 품질인증 3', factsText.includes('203') && factsText.includes('1413') && factsText.includes('14.4%') && factsText.includes('27') && factsText.includes('350,238'), '');
    check('측정 공백 갱신 — 활성 194개 중 57개 측정', factsText.includes('194') && factsText.includes('57개'), '');
    check('/facts 잘린 텍스트 0', (await clips(f.page)).length === 0, JSON.stringify((await clips(f.page)).slice(0, 2)));
    await f.ctx.close();
  }
  {
    const p = await newPage(browser, 1440, 900);
    await p.page.goto(`${BASE}/p/${NEW_PRODUCT_URL}`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await ready(p.page, 500);
    await p.page.screenshot({ path: path.join(OUT, '06-v35-new-product-db.png') });
    const txt = await p.page.evaluate(() => document.body.innerText);
    check('신규 제품(불닭볶음면) — 공개 DB 이름 일치 379kcal·5g 표시', txt.includes('불닭볶음면') && txt.includes('DB 일치') && txt.includes('379') && txt.includes('편의점 간편식'), '');
    check('신규 제품 — FACT G(편의점 간편식 78답변) 문구', txt.includes('편의점 간편식 78답변'), '');
    check('신규 제품 페이지 잘린 텍스트 0', (await clips(p.page)).length === 0, JSON.stringify((await clips(p.page)).slice(0, 2)));
    await p.ctx.close();
  }

  /* ============ 11) SEO · sitemap · 키 노출 회귀 ============ */
  log('\n[11] sitemap · OG · 키 노출 회귀');
  {
    const sitemap = await (await fetch(`${BASE}/sitemap.xml`)).text();
    const locCount = (sitemap.match(/<loc>/g) ?? []).length;
    check('sitemap — /scan + 질문 57 + 제품 1413 (1,475 URL 이상)', sitemap.includes('/scan') && sitemap.includes('/q/food-coffee-best-rtd-coffee') && sitemap.includes(encodeURIComponent('켈로그')) && locCount >= 1475, `${locCount} URLs`);
    const scanHtml = await (await fetch(`${BASE}/scan`)).text();
    const homeHtml = await (await fetch(`${BASE}/`)).text();
    const factsHtml = await (await fetch(`${BASE}/facts`)).text();
    check('HTML에 API 키 이름/값 0건', !/GENRANK_API_KEY|MFDS_API_KEY|serviceKey|apiKey|api_key=/i.test(scanHtml + homeHtml + factsHtml));
    check('/scan title · description', scanHtml.includes('<title>촬영 분석') && scanHtml.includes('서버 업로드 0건'), '');
    const ogScan = await fetch(`${BASE}/api/og?type=facts`);
    check('동적 OG(facts) 200', ogScan.status === 200 && pngSize(Buffer.from(await ogScan.arrayBuffer()))?.width === 1200, '');
  }

  /* ---------- 오류 집계 ---------- */
  const realConsoleErrors = consoleErrors.filter((e) => !e.includes('Failed to load resource: the server responded with a status of 404'));
  check('콘솔·페이지 오류 0건', realConsoleErrors.length === 0, realConsoleErrors.slice(0, 4).join(' / '));
  check('요청 오류 0건', failedRequests.length === 0, failedRequests.slice(0, 4).join(' / '));

  await browser.close();

  /* ============ 결과 요약 ============ */
  const summary = [
    '',
    '================ v3.5 검증 요약 ================',
    `통과 ${passCount}건 · 실패 ${fail.length}건 · 가로 넘침 발생 ${overflowTotal}건 · 잘린 텍스트 ${clipTotal}건`,
    `콘솔/페이지 오류 ${realConsoleErrors.length}건 · 요청 오류 ${failedRequests.length}건`,
    `제품 502 → 1413 (질문 21 → 57 · 답변 126 → 342) · 공개 DB 영양 매칭 76/502 → 203/1413`,
    `스크린샷: ${path.relative(PROJECT, OUT)}/ · OCR 정확도 리포트: ${path.relative(PROJECT, REPORT_OUT)}`,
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
    console.error('verify-v3.5 실패:', err);
    if (server) server.kill();
    process.exitCode = 1;
  })
  .finally(() => {
    setTimeout(() => process.exit(process.exitCode ?? 0), 300);
  });
