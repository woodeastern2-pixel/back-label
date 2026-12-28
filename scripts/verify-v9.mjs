#!/usr/bin/env node
/**
 * v9 검증 — 로컬 프로덕션 빌드(또는 BASE)에서 실제 화면·API·접근성을 확인하고 캡처를 남긴다.
 *   npm run build && npm run verify:v9
 *   BASE=https://back-label.amplify.app node scripts/verify-v9.mjs   (라이브는 별도 승인 후)
 *
 * 확인 항목
 *  - API: /api/genrank/{slug}(additive: modelId·status·citations·candidates·entityRanks·methodology·roster / text·cells4w 미전송)
 *         /api/genrank/entity/빠삐코(96위/556) · 미확인 제품 matched:false · 미등록 404 · 키 미노출
 *  - SSR: 96위/556 · 필수 문구 · 145 → 103 → 96 · 0/6 · 식약처 값 · 뉴스 26건 69.2% · JS-off noscript
 *  - 390×844: 첫 폴드 [뒷면 떠기] · [뒷면 떼기] 후 ①②③ · [다른 AI 답변 보기] 전환(원문·후보·인용이 실제로 바뀜)
 *  - 1280×800 · 320×568 · 1440×900: 가로 넘침 0 · 캡처
 *  - 대비 ≥ 4.5:1(큰 글자 3:1) · 터치 44px · 키보드 Enter · prefers-reduced-motion · JS-off 기본 정보
 *  - 공유 PNG 1200×630 · /verify · /states 캡처
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.env.V9_OUT || path.join(ROOT, 'docs/screenshots-v9');
const PORT = process.env.PORT || '3191';
const BASE = process.env.BASE || `http://127.0.0.1:${PORT}`;
const FOLD_W = 390;
const FOLD_H = 844;
const log = [];
const results = { ok: false, base: BASE, at: new Date().toISOString(), checks: log, views: [], contrast: [], captures: [] };
const note = (m) => { console.log(m); log.push(m); };
const delay = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitServer(url) {
  for (let i = 0; i < 120; i++) {
    if (await fetch(url + '/robots.txt').then((r) => r.ok).catch(() => false)) return;
    await delay(200);
  }
  throw new Error('server timeout ' + url);
}

function pngSize(buf) {
  assert.equal(buf.slice(1, 4).toString('ascii'), 'PNG');
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

let server;
let browser;
try {
  await mkdir(OUT, { recursive: true });
  if (!process.env.BASE) {
    server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', PORT], {
      cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, GENRANK_API_KEY: '' },
    });
    await waitServer(BASE);
  }

  // 보존 회귀 — 기존 경로 200 · /p 1,413 링크 · sitemap · canonical
  {
    for (const p of ['/p', '/scan', '/basket', '/facts', '/states', '/verify', '/q/food-frozen-best-general', '/p/' + encodeURIComponent('빠삐코')]) {
      const r = await fetch(BASE + p);
      assert.equal(r.status, 200, '기존 경로 ' + p);
    }
    const pHtml = await (await fetch(BASE + '/p')).text();
    const productLinks = new Set([...pHtml.matchAll(/href="\/p\/([^"?#]+)"/g)].map((m) => decodeURIComponent(m[1])));
    assert.equal(productLinks.size, 1413, '/p 제품 링크 1,413개');
    const sm = await fetch(BASE + '/sitemap.xml');
    assert.equal(sm.status, 200);
    const smText = await sm.text();
    const urls = (smText.match(/<loc>/g) || []).length;
    assert.equal(urls, 1413 + 57 + 7, 'sitemap URL = 제품 1413 + 질문 57 + 정적 7');
    const homeHtml2 = await (await fetch(BASE + '/')).text();
    assert.match(homeHtml2, /<link rel="canonical" href="https:\/\/back-label\.amplify\.app\/?"/);
    note(`보존 회귀 — 기존 8개 경로 200 · /p 제품 링크 ${productLinks.size} · sitemap URL ${urls} · canonical 1개`);
  }

  /* ---------------- 1. API ---------------- */
  {
    const r = await fetch(BASE + '/api/genrank/food-frozen-best-general');
    assert.equal(r.status, 200);
    const body = await r.json();
    assert.equal(body.slug, 'food-frozen-best-general');
    assert.equal(body.week, '2026-12-27');
    assert.equal(body.methodology, '7.3');
    assert.equal(body.rows.length, 6);
    assert.equal(body.roster.length, 6);
    assert.equal(body.failed.length, 0);
    assert.ok(!('cells4w' in body), 'cells4w는 브라우저로 내보내지 않는다');
    assert.doesNotMatch(JSON.stringify(body), /GENRANK_API_KEY|Bearer |grk_/);
    assert.ok(body.rows.every((row) => !('text' in row)), '원문 전체 text 미전송');
    assert.ok(body.rows.every((row) => row.modelId && row.status === 'ok' && Array.isArray(row.citations) && Array.isArray(row.candidates) && row.entityRanks && row.quotes && row.snippets && row.entityMeta));
    const cites = body.rows.reduce((n, row) => n + row.citations.length, 0);
    assert.equal(cites, 26, 'citations 26건');
    assert.equal(body.rows[0].modelId, 'anthropic/claude-haiku-5.5');
    assert.equal(body.rows[0].candidates[0].name, '빙그레 붕어싸만코 저당');
    assert.equal(body.rows[0].candidates[0].rank, 1);
    note('API /api/genrank/food-frozen-best-general — 2026-12-27 · 7.3 · 6모델 · 26인용 · additive(modelId/status/citations/candidates/entityRanks/methodology/roster) · text·cells4w 미전송');

    const re = await fetch(BASE + '/api/genrank/entity/' + encodeURIComponent('빠삐코'));
    assert.equal(re.status, 200);
    const eb = await re.json();
    assert.equal(eb.matched, true);
    assert.equal(eb.rank, 96);
    assert.equal(eb.total, 556);
    assert.equal(eb.week, '2026-12-27');
    assert.equal(eb.methodology, '7.3');
    assert.equal(eb.categoryKey, 'products-food-frozen');
    assert.equal(eb.disclaimer, 'GenRank 아이스크림 노출 순위 · 영양/품질 순위 아님');
    assert.deepEqual(eb.overview.trend.map((p) => p.rank), [145, 103, 96]);
    assert.equal(eb.source, 'edition');
    assert.equal(eb.overview.scoreSummary.trials4w, 48);
    note('API /api/genrank/entity/빠삐코 — 96위/556 · 145→103→96 · source edition(업스트림 0) · 면책 문구');

    const rm = await fetch(BASE + '/api/genrank/entity/' + encodeURIComponent('라라스윗-저당-멜론바'));
    assert.equal(rm.status, 200);
    const mb = await rm.json();
    assert.equal(mb.matched, false);
    assert.equal(mb.reason, 'no-edition');
    note('API /api/genrank/entity/라라스윗-저당-멜론바 — matched:false · no-edition (비슷한 이름 자동 연결 없음)');

    assert.equal((await fetch(BASE + '/api/genrank/entity/' + encodeURIComponent('없는제품xyz'))).status, 404);
    assert.equal((await fetch(BASE + '/api/genrank/not-in-catalog')).status, 404);
    note('API 미등록 질문·제품 404');
  }

  /* ---------------- 2. SSR HTML ---------------- */
  {
    const res = await fetch(BASE + '/');
    assert.equal(res.status, 200);
    const html = await res.text();
    for (const needle of [
      '96위', '556', '빠삐코',
      'GenRank 아이스크림 노출 순위 · 영양/품질 순위 아님',
      '2026-12-27 측정 · 방법론 7.3',
      '145 → 103 → 96', '분모 555→528→556', '방법론 7.1→7.2→7.3', '단순 개선으로 해석하지 않습니다',
      '뒷면 떼기', '같은 질문', 'AI 6곳', '0/6', '미언급이 위험이나 품질 나쁨을 뜻하지 않습니다',
      '질문 전체 답변의 일부 인용', '특정 제품의 근거로 귀속하지 않습니다',
      '123~125', '17.69~20', '19', 'kcal', 'g ', 'mg', '포장 확인',
      '식약처 공개 DB exact', '100ml 기준', '2026-12-23',
      '아이스크림 추천 AI 답변, 인용 항목 약 10건 중 7건이 쇼핑·포털', '69.2%', '3.8%', '50%',
      '질문 1개(food-frozen-best-general) · 2026-12-27 판 · 응답 6개 인용 26건 한정',
      '출처: GenRank.com', 'data-testid="v9-noscript"', 'data-testid="v9-peel"', 'data-testid="v9-model-switch"',
      'data-testid="v9-db-kcal"', 'data-testid="v9-db-sugar"', 'data-testid="v9-db-sodium"', 'data-testid="v9-db-sweetener"',
      'https://www.genrank.com/ko-kr/q/food-frozen-best-general',
    ]) {
      assert.ok(html.includes(needle), 'SSR 홈에 ' + needle);
    }
    for (const bad of ['불러오는 중', '3주 연속', '연속 상승', '0회 추천', '추천 1순위로']) {
      assert.ok(!html.includes(bad), '금지 문구 ' + bad);
    }
    note('SSR 홈 — 96위/556 · 면책 · 2026-12-27/7.3 · 추이 · 0/6 · 식약처 exact · 뉴스 26건 · noscript · 로딩 위장 0 · 과장 0');
  }

  /* ---------------- 3. Playwright ---------------- */
  browser = await chromium.launch({ args: ['--disable-dev-shm-usage', '--no-sandbox'] });
  const ctx = await browser.newContext({ locale: 'ko-KR', viewport: { width: FOLD_W, height: FOLD_H } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
  page.on('request', (req) => {
    if (/^https?:/.test(req.url()) && new URL(req.url()).origin !== BASE) errors.push('external ' + req.url());
    if (req.method() !== 'GET') errors.push('non-GET ' + req.method() + ' ' + req.url());
  });

  const shot = async (pg, name, opts = {}) => {
    const file = path.join(OUT, name);
    await pg.screenshot({ path: file, animations: 'disabled', ...opts });
    results.captures.push(name);
    return file;
  };
  const T = (id) => page.getByTestId(id);
  const contrastCheck = (pg) =>
    pg.evaluate(() => {
      const parse = (c) => { const m = String(c).match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(',').map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
      const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
      const bgOf = (el) => { let e = el; while (e) { const s = getComputedStyle(e); const c = parse(s.backgroundColor); if (c && c.a > 0.5) return c; e = e.parentElement; } return { r: 245, g: 241, b: 232, a: 1 }; };
      const sels = [
        '.v9-kicker-mark', '.v9-kicker-src', '.v9-q', '.v9-src', '.v9-sticker-label', '.v9-sticker-cat', '.v9-product',
        '.v9-rank-num', '.v9-rank-total', '.v9-rank-disclaimer', '.v9-edition', '.v9-trend-k', '.v9-trend-nums', '.v9-trend-note',
        '.v9-peel-btn', '.v9-share-link', '.v9-front-foot', '.v9-peek-hint',
        '.v9-h2', '.v9-step', '.v9-mention-summary', '.v9-model-chip:not(.is-on) .v9-m-name', '.v9-model-chip:not(.is-on) .v9-m-state',
        '.v9-model-chip.is-on .v9-m-name', '.v9-model-chip.is-on .v9-m-state', '.v9-current-k', '.v9-quote', '.v9-quote-note',
        '.v9-cands', '.v9-cands-k', '.v9-cits-k', '.v9-cits a', '.v9-cits i', '.v9-order-note', '.v9-switch-btn', '.v9-switch-hint',
        '.v9-evidence-sub', '.v9-dbrow dt', '.v9-db-val b', '.v9-db-val small', '.v9-db-ai', '.v9-db-ai b', '.v9-db-ai small',
        '.v9-stamp', '.v9-db-verdict small', '.v9-evidence-note', '.v9-link-btn', '.v9-link-quiet', '.v9-peeled-front', '.v9-fold-btn',
        '.v9-news-kicker', '.v9-news-headline', '.v9-news-detail', '.v9-news-legend', '.v9-news-scope', '.v9-news-src a',
        '.v9-links a', '.v9-links-main', '.v9-links-meta',
      ];
      const items = [];
      const vis = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
      for (const sel of sels) {
        const el = Array.from(document.querySelectorAll(sel)).find(vis);
        if (!el) continue;
        const s = getComputedStyle(el);
        const fg = parse(s.color); if (!fg) continue;
        const bg = bgOf(el);
        const l1 = lum(fg), l2 = lum(bg);
        const ratio = Math.round(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)) * 100) / 100;
        const size = parseFloat(s.fontSize); const weight = parseInt(s.fontWeight) || 400;
        const large = size >= 24 || (size >= 18.66 && weight >= 700);
        const need = large ? 3 : 4.5;
        items.push({ sel, ratio, size, large, need, pass: ratio >= need, text: (el.textContent || '').trim().slice(0, 22) });
      }
      return { checked: items.length, fails: items.filter((i) => !i.pass), min: items.length ? Math.min(...items.map((i) => i.ratio)) : null };
    });
  const overflowOf = (pg) => pg.evaluate(() => Math.max(0, document.documentElement.scrollWidth - innerWidth));
  const touchOf = (pg) => pg.evaluate(() => {
    const pick = ['v9-peel', 'v9-share-png', 'v9-model-switch', 'v9-model-chip-0', 'v9-fold', 'v9-scan-link'];
    const out = {};
    for (const id of pick) {
      const el = document.querySelector(`[data-testid="${id}"]`);
      if (el) { const r = el.getBoundingClientRect(); if (r.width > 0) out[id] = Math.round(r.height); }
    }
    return out;
  });

  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await page.evaluate(async () => { await document.fonts.ready; window.scrollTo({ top: 0, behavior: 'instant' }); });
  await delay(200);

  // 390×844 첫 화면 — 앞면
  const front = await page.evaluate(() => {
    const b = (id) => { const el = document.querySelector(`[data-testid="${id}"]`); if (!el) return null; const r = el.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height), visible: r.width > 0 && r.height > 0 }; };
    const num = document.querySelector('[data-testid="v9-rank-num"]');
    return {
      vh: innerHeight, scrollY: Math.round(scrollY), overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth),
      sticker: b('v9-sticker'), rankBox: b('v9-rank-num'), disclaimer: b('v9-rank-disclaimer'), peel: b('v9-peel'), share: b('v9-share-png'), news: b('v9-news'),
      rankFont: num ? Math.round(parseFloat(getComputedStyle(num).fontSize)) : null,
      productFont: Math.round(parseFloat(getComputedStyle(document.querySelector('[data-testid="v9-product"]')).fontSize)),
      product: document.querySelector('[data-testid="v9-product"]')?.textContent?.trim(),
      rankText: document.querySelector('[data-testid="v9-rank-num"]')?.textContent?.trim(),
      totalText: document.querySelector('[data-testid="v9-rank-total"]')?.textContent?.trim(),
    };
  });
  assert.equal(front.overflow, 0, '390 가로 넘침 0');
  assert.equal(front.scrollY, 0);
  assert.equal(front.product, '빠삐코');
  assert.equal(front.rankText, '96위');
  assert.equal(front.totalText, '/ 556');
  assert.ok(front.rankFont >= 72 && front.rankFont <= 88, '거대 숫자 72~88px: ' + front.rankFont);
  assert.equal(front.productFont, 26, '제품명 26px');
  for (const k of ['sticker', 'rankBox', 'disclaimer', 'peel', 'share']) {
    assert.ok(front[k]?.visible && front[k].bottom <= FOLD_H, `390 첫 폴드 안 ${k} bottom=${front[k]?.bottom}`);
  }
  assert.ok(front.peel.h >= 44 && front.share.h >= 44, '터치 44px 이상');
  results.views.push({ w: 390, h: 844, mode: 'front', ...front });
  await shot(page, 'v9-home-390.png');
  note(`390×844 앞면 — 96위/556 · 숫자 ${front.rankFont}px · 제품명 26px · [뒷면 떼기] bottom ${front.peel.bottom} · 공유 PNG ${front.share.h}px · 가로 넘침 0`);

  const cFront = await contrastCheck(page);
  results.contrast.push({ mode: 'front', ...cFront });
  assert.equal(cFront.fails.length, 0, '앞면 대비 AA 미달: ' + JSON.stringify(cFront.fails.slice(0, 6)));
  await page.screenshot({ path: path.join(OUT, 'v9-home-390-full.png'), fullPage: true, animations: 'disabled' });

  // [뒷면 떼기] 1번
  const t0 = Date.now();
  await T('v9-peel').click();
  await T('v9-back').waitFor({ state: 'visible', timeout: 3000 });
  const anim = await page.evaluate(() => {
    const el = document.querySelector('[data-testid="v9-back"]');
    const s = el ? getComputedStyle(el) : null;
    return { animationName: s?.animationName, animationDuration: s?.animationDuration };
  });
  await delay(650);
  const peelMs = Date.now() - t0;
  assert.equal(anim.animationName, 'v9-peel-in');
  const durSec = parseFloat(anim.animationDuration || '0');
  assert.ok(durSec >= 0.3 && durSec <= 0.8, '전환 0.3~0.8초: ' + anim.animationDuration);
  assert.equal(await T('v9-answer-strip').isVisible(), true);
  assert.equal(await T('v9-evidence').isVisible(), true);
  assert.match(await T('v9-mention-summary').innerText(), /빠삐코를 말한 답변 0\/6 — 미언급이 위험이나 품질 나쁨을 뜻하지 않습니다/);
  assert.equal(await page.locator('[data-testid^="v9-model-chip-"]').count(), 6);
  assert.equal(await T('v9-current-model').getAttribute('data-model-id'), 'anthropic/claude-haiku-5.5');
  const quoteA = await T('v9-quote').innerText();
  const candA = await T('v9-candidates').innerText();
  const citsA = await T('v9-citations').locator('a').count();
  assert.match(quoteA, /당류가 낮고/);
  assert.match(await T('v9-quote-note').innerText(), /질문 전체 답변의 일부 인용 · 특정 제품의 근거로 귀속하지 않습니다/);
  assert.match(candA, /1\. 빙그레 붕어싸만코 저당/);
  assert.match(candA, /등장 순번/);
  assert.equal(citsA, 4);
  assert.equal(await T('v9-db-kcal-value').innerText(), '123~125 kcal');
  assert.equal(await T('v9-db-sugar-value').innerText(), '17.69~20 g');
  assert.equal(await T('v9-db-sodium-value').innerText(), '19 mg');
  assert.match(await T('v9-db-sweetener').innerText(), /DB 미수록/);
  assert.match(await T('v9-db-sweetener').innerText(), /포장 확인/);
  assert.match(await T('v9-db-headline').innerText(), /식약처 공개 DB exact · 100ml 기준 · DB 3건 · 값이 달라 범위 · 기준일 2026-12-23/);
  assert.equal(await T('v9-db-table').getAttribute('data-testid'), 'v9-db-table');
  const touchPeeled = await touchOf(page);
  for (const [k, h] of Object.entries(touchPeeled)) assert.ok(h >= 44, `터치 44px ${k}=${h}`);
  results.views.push({ w: 390, h: 844, mode: 'peeled', peelMs, anim, touch: touchPeeled });
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await delay(100);
  await shot(page, 'v9-peeled-390.png');
  await page.screenshot({ path: path.join(OUT, 'v9-peeled-390-full.png'), fullPage: true, animations: 'disabled' });
  const cBack = await contrastCheck(page);
  results.contrast.push({ mode: 'peeled', ...cBack });
  assert.equal(cBack.fails.length, 0, '뒷면 대비 AA 미달: ' + JSON.stringify(cBack.fails.slice(0, 6)));
  note(`[뒷면 떼기] 1탭 — 전환 ${anim.animationDuration}(${anim.animationName}) · ① 0/6·모델 6 · ② 인용 4건+후보 · ③ 123~125 kcal/17.69~20 g/19 mg/DB 미수록→포장 확인 · 터치 ${JSON.stringify(touchPeeled)}`);

  // [다른 AI 답변 보기] 1탭
  await T('v9-model-switch').click();
  await delay(150);
  const modelB = await T('v9-current-model').getAttribute('data-model-id');
  assert.equal(modelB, 'google/gemini-3.5-flash-lite');
  const quoteB = await T('v9-quote').innerText();
  const candB = await T('v9-candidates').innerText();
  const citsB = await T('v9-citations').locator('a').count();
  assert.notEqual(quoteB, quoteA, '모델 전환 시 원문이 바뀐다');
  assert.notEqual(candB, candA, '모델 전환 시 후보가 바뀐다');
  assert.equal(citsB, 7);
  assert.match(candB, /1\. 네니아 유기농 아이스크림/);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await delay(100);
  await shot(page, 'v9-model-switch-390.png');
  results.views.push({ w: 390, h: 844, mode: 'switched', modelA: 'anthropic/claude-haiku-5.5', modelB, citsA, citsB });
  note(`[다른 AI 답변 보기] 1탭 — Claude Haiku 5.5 → Gemini 3.5 Flash-Lite · 원문·후보(네니아…)·인용 ${citsA}→${citsB} 실제 변경`);

  // 모델 칩 직접 선택 + 키보드 Enter + focus-visible
  await T('v9-model-chip-4').click();
  await delay(100);
  assert.equal(await T('v9-current-model').getAttribute('data-model-id'), 'serpapi/naver-ai-mode');
  await T('v9-model-switch').focus();
  await page.keyboard.press('Enter');
  await delay(100);
  assert.equal(await T('v9-current-model').getAttribute('data-model-id'), 'serpapi/naver-ai-overview');
  const focusInfo = await page.evaluate(() => {
    const el = document.activeElement;
    const s = el ? getComputedStyle(el) : null;
    return { id: el?.getAttribute('data-testid'), outlineStyle: s?.outlineStyle, outlineWidth: s?.outlineWidth };
  });
  assert.ok(focusInfo.outlineStyle !== 'none' && parseFloat(focusInfo.outlineWidth || '0') >= 1, 'focus-visible ' + JSON.stringify(focusInfo));
  // 앞면 되돌리기 → 다시 Enter로 떼기
  await T('v9-fold').click();
  await delay(150);
  assert.equal(await T('v9-back').isVisible(), false);
  assert.equal(await T('v9-peel').isVisible(), true);
  await T('v9-peel').focus();
  await page.keyboard.press('Enter');
  await delay(200);
  assert.equal(await T('v9-back').isVisible(), true);
  note(`모델 칩 직접 선택(Naver AI Tab) · Enter 전환 · focus-visible ${focusInfo.outlineWidth} · 앞면 되돌리기·Enter 재떼기`);

  // prefers-reduced-motion
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const rm = await page.evaluate(() => {
    const b = document.querySelector('[data-testid="v9-back"]');
    const f = document.querySelector('.v9-sticker-front');
    return { back: getComputedStyle(b).animationName, front: getComputedStyle(f).transitionDuration };
  });
  assert.equal(rm.back, 'none', 'reduced-motion에서 애니메이션 없음');
  assert.ok(rm.front === '0s' || rm.front === '0s, 0s, 0s' || rm.front.split(',').every((x) => x.trim() === '0s'), 'reduced-motion transition ' + rm.front);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  results.keyboard = { focusInfo, reducedMotion: rm };
  note(`키보드·모션 — focus-visible ${focusInfo.outlineWidth} · reduced-motion 애니메이션 ${rm.back} / transition ${rm.front}`);

  // 1280×800 · 1440×900 · 320×568
  for (const [w, h, name] of [[1280, 800, 'v9-home-1280.png'], [1440, 900, 'v9-home-1440.png'], [320, 568, 'v9-home-320.png']]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(BASE + '/', { waitUntil: 'networkidle' });
    await page.evaluate(async () => { await document.fonts.ready; window.scrollTo({ top: 0, behavior: 'instant' }); });
    await delay(200);
    const m = await page.evaluate(() => {
      const peel = document.querySelector('[data-testid="v9-peel"]')?.getBoundingClientRect();
      return { overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth), peelBottom: peel ? Math.round(peel.bottom) : null, vh: innerHeight };
    });
    assert.equal(m.overflow, 0, `${w} 가로 넘침 0`);
    if (w >= 1280) assert.ok(m.peelBottom && m.peelBottom <= h, `${w} 첫 폴드에 [뒷면 떼기] bottom=${m.peelBottom}`);
    await shot(page, name);
    results.views.push({ w, h, mode: 'front', ...m });
    note(`${w}×${h} — 가로 넘침 0 · [뒷면 떼기] bottom ${m.peelBottom} · 캡처 ${name}`);
    // 320에서도 떼기 뒤 넘침 0
    if (w === 320) {
      await T('v9-peel').click();
      await delay(200);
      assert.equal(await overflowOf(page), 0, '320 뒤 가로 넘침 0');
      await page.screenshot({ path: path.join(OUT, 'v9-peeled-320.png'), fullPage: true, animations: 'disabled' });
      results.captures.push('v9-peeled-320.png');
    }
  }

  // 390에서 공유 PNG 링크 확인
  await page.setViewportSize({ width: FOLD_W, height: FOLD_H });
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await T('v9-peel').click();
  await delay(150);
  const href = await T('v9-share-png').getAttribute('href');
  assert.match(href, /^\/api\/og\?type=v9&model=/);
  const ogRes = await fetch(BASE + '/api/og?type=v9&model=' + encodeURIComponent('serpapi/naver-ai-mode'));
  assert.equal(ogRes.status, 200);
  assert.match(ogRes.headers.get('content-type'), /^image\/png/);
  const ogBuf = Buffer.from(await ogRes.arrayBuffer());
  assert.deepEqual(pngSize(ogBuf), { width: 1200, height: 630 });
  await writeFile(path.join(OUT, 'v9-og.png'), ogBuf);
  results.captures.push('v9-og.png');
  note('공유 PNG /api/og?type=v9&model=serpapi/naver-ai-mode — 200 · 1200×630');

  // /verify · /states
  await page.goto(BASE + '/verify', { waitUntil: 'networkidle' });
  assert.equal((await page.title()).includes('출처 및 검증'), true);
  await shot(page, 'v9-verify-390.png');
  await page.goto(BASE + '/states', { waitUntil: 'networkidle' });
  assert.equal(await page.locator('[data-testid^="state-doc-"]').count(), 7);
  await shot(page, 'v9-states-390.png');
  note('/verify · /states 390×844 캡처');

  // JS-off 기본 정보
  {
    const noJs = await browser.newContext({ locale: 'ko-KR', viewport: { width: FOLD_W, height: FOLD_H }, javaScriptEnabled: false });
    const pg = await noJs.newPage();
    await pg.goto(BASE + '/', { waitUntil: 'load' });
    const text = await pg.locator('body').innerText();
    for (const needle of ['96위', '556', 'GenRank 아이스크림 노출 순위 · 영양/품질 순위 아님', '145 → 103 → 96', '0/6', '123~125 kcal', '17.69~20 g', '포장 확인', '출처: GenRank.com']) {
      assert.ok(text.includes(needle), 'JS-off 본문에 ' + needle);
    }
    assert.equal(await pg.evaluate(() => Math.max(0, document.documentElement.scrollWidth - innerWidth)), 0, 'JS-off 가로 넘침 0');
    await pg.screenshot({ path: path.join(OUT, 'v9-noscript-390.png'), fullPage: true });
    results.captures.push('v9-noscript-390.png');
    await noJs.close();
    note('JS-off — noscript 뒷면 요약(96위/556·면책·추이·0/6·식약처 값·포장 확인) · 가로 넘침 0 · 캡처');
  }

  // 대비 요약
  const fails = results.contrast.flatMap((c) => c.fails.map((f) => ({ mode: c.mode, ...f })));
  const min = Math.min(...results.contrast.map((c) => c.min ?? 99));
  results.contrastSummary = { checks: results.contrast.map((c) => ({ mode: c.mode, checked: c.checked, min: c.min })), fails: fails.length, min };
  note(`대비 실측 — 앞면 ${results.contrast[0].checked}종(최소 ${results.contrast[0].min}:1) · 뒷면 ${results.contrast[1].checked}종(최소 ${results.contrast[1].min}:1) · AA 미달 ${fails.length}`);

  assert.deepEqual(errors, [], '콘솔 오류·외부 요청·POST: ' + errors.slice(0, 5).join(' | '));
  results.ok = true;
  await writeFile(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2) + '\n');
  await writeFile(path.join(OUT, 'verify-v9-log.txt'), log.join('\n') + '\n');
  console.log('VERIFY_V9_OK ' + results.captures.length + ' captures · contrast min ' + min + ' · views ' + results.views.length);
} finally {
  await browser?.close();
  server?.kill('SIGTERM');
}
