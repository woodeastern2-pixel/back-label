/** v8.2 회귀 + v8.3 검증 — 로컬 프로덕션 빌드 또는 BASE 대상.
 *  - 7경로×6크기 = 42뷰포트: 가로 넘침 0 · 터치 높이 실측(허위 44px 전수 주장 금지) · 대비 실측 · 키보드 조작
 *  - P0-1 가시 절대 URL(SSR·JS-off) · P0-2 README(unit test) · P0-3 /states 상태 7종 실제 재현/복구 · P0-5 /verify 1클릭 진입
 *  - P1 /basket 「이번 주 다시 확인」: 재확인 필요(새 주) · 변경 없음(같은 주) · 비교 불가(429/키 없음) · 직접 변경/유지/보류 저장→새로고침 유지 · 구형 마이그레이션
 *  - 동결 회귀: 검색 · /p 1,413 링크 · 253 exact · JS-off SSR · 선택/저장 · OCR · 첫 폴드
 *    BASE=https://back-label.amplify.app REQUIRE_LIVE=1 node scripts/verify-v8_2.mjs
 */
import { checkPairActions } from './check-pair-actions.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import sharp from 'sharp';
import snapshot from '../data/snapshot.json' with { type: 'json' };
import evidence from '../data/evidence.json' with { type: 'json' };

const port = process.env.PORT || '3188';
const base = process.env.BASE || 'http://127.0.0.1:' + port;
const noKeyPort = process.env.NOKEY_PORT || String(Number(port) + 1);
const noKeyBase = 'http://127.0.0.1:' + noKeyPort;
const out = process.env.VERIFY_OUT || '.cache/v8_2';
const sizes = [[320, 720], [360, 800], [390, 844], [430, 932], [1280, 800], [1440, 900]];
const paths = ['/', '/scan', '/facts', '/p', '/p/불닭볶음면', '/q/food-frozen-best-general', '/basket'];
const origin = process.env.NEXT_PUBLIC_SITE_URL || 'https://back-label.amplify.app';
const api = '/api/genrank/food-frozen-best-general';
const FOLD_W = 390;
const FOLD_H = 844;
const URL_Q = 'https://www.genrank.com/ko-kr/q/food-frozen-best-general';
const DEFAULT_SLUG = 'food-frozen-best-general';
const BASKET_KEY = 'back-label:basket:v1';
const stats = { base, capturedAt: new Date().toISOString(), views: [], images: [], checks: [], touch: [], contrast: [], keyboard: {}, recheck: {}, states: {} };
const errors = [];
let server, noKeyServer, browser;
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const log = (msg) => { console.log(msg); stats.checks.push(msg); };

const q0 = snapshot.questions.find((q) => q.slug === DEFAULT_SLUG);
const baseline0 = {
  week: q0.weekStart,
  answers: q0.stats.answers,
  sugar: q0.stats.sugarStated,
  kcal: q0.stats.kcalStated,
  sodium: q0.stats.sodiumStated,
  sweetener: q0.stats.sweetenerSpecific,
  origin: q0.stats.originStated,
};
const baselineRows0 = q0.answers.map((a) => ({
  model: a.modelName,
  stated: [
    a.analysis.statedSugar && '당류',
    a.analysis.statedKcal && '열량',
    a.analysis.statedSodium && '나트륨',
    a.analysis.sweeteners.length > 0 && '감미료 이름',
    a.analysis.origin && '원산지',
  ].filter(Boolean),
  entities: a.entities.map((e) => e.slug),
  excerpt: '',
  quotes: {},
  snippets: {},
}));
const livePayload = (source, reason, week = q0.weekStart, rows = baselineRows0) => ({
  slug: DEFAULT_SLUG,
  week,
  source,
  ...(reason ? { reason } : {}),
  question: q0.text,
  baseline: baseline0,
  rows,
  omitted: 0,
});

async function capture(page, name) {
  await sharp(await page.screenshot({ animations: 'disabled' })).png().toFile(out + '/' + name + '.png');
  stats.images.push(name);
}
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
  const env = { ...process.env, GENRANK_API_KEY: '' };
  noKeyServer = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', noKeyPort], {
    stdio: ['ignore', 'ignore', 'inherit'],
    env,
  });
  await waitServer(noKeyBase);
}

try {
  await mkdir(out, { recursive: true });
  await ready();
  await readyNoKey();
  browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--disable-dev-shm-usage', '--no-sandbox'] });
  const page = await browser.newPage({ locale: 'ko-KR', reducedMotion: 'reduce', viewport: { width: FOLD_W, height: FOLD_H } });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (e) => { if (e.type() === 'error') errors.push(e.text().slice(0, 150)); });
  page.on('request', (req) => {
    if (/^https?:/.test(req.url()) && (new URL(req.url()).origin !== base || req.method() !== 'GET')) {
      errors.push(req.method() + ' ' + req.url().split('?')[0]);
    }
  });
  const test = (id) => page.getByTestId(id);
  const waitLive = async (pg, id = 'discovery-live') => {
    await pg.waitForFunction(
      (tid) => /실시간 조회|최근 정상 조회/.test(document.querySelector(`[data-testid="${tid}"]`)?.textContent || ''),
      id,
      { timeout: 15000 },
    );
  };
  const openTools = async (pg = page) => {
    const isOpen = await pg.evaluate(() => document.querySelector('[data-testid="more-tools"]')?.hasAttribute('open'));
    if (!isOpen) await pg.getByTestId('more-toggle').click();
    await delay(200);
  };
  const measureView = (pg = page) =>
    pg.evaluate(() => {
      const vis = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
      const sel = 'button, summary, a.btn, [role="radio"], input[type="search"], input[type="text"], textarea, .peel-sheet a, .peel-blank, .v8-foot-cta, .v8-foot-link, .v8-mini-btn, .v8-decide-btn';
      const els = Array.from(document.querySelectorAll(sel)).filter(vis);
      const heights = els.map((e) => Math.round(e.getBoundingClientRect().height));
      const widths = els.map(e => Math.round(e.getBoundingClientRect().width));
      const widthUnder44 = widths.filter(w => w < 44).length;
      const lt42 = heights.filter((h) => h < 42).length;
      const lt44 = heights.filter((h) => h < 44).length;
      const key = {};
      for (const id of ['more-toggle', 'criterion-sugar', 'criterion-kcal', 'criterion-sweetener', 'blank-a', 'blank-b', 'decision-change', 'decision-keep', 'decision-hold', 'footer-states-toggle', 'hero-genrank-url']) {
        const el = document.querySelector(`[data-testid="${id}"]`);
        if (el && vis(el)) key[id] = Math.round(el.getBoundingClientRect().height);
      }
      return { total: heights.length, lt42, lt44, widthUnder44, min: heights.length ? Math.min(...heights) : null, key };
    });
  const contrastCheck = (pg = page) =>
    pg.evaluate(() => {
      const parse = (c) => { const m = String(c).match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(',').map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
      const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
      const bgOf = (el) => { let e = el; while (e) { const s = getComputedStyle(e); const c = parse(s.backgroundColor); if (c && c.a > 0.5) return c; e = e.parentElement; } return { r: 255, g: 255, b: 255, a: 1 }; };
      const sels = ['h1', '.page-title', '.page-lead', '.v8-overline', '.peel-product', '.peel-result', '.peel-switch', '.peel-value', '.peel-basis', '.peel-marker b', '.peel-slot',
        '.peel-front span', '.peel-front strong', '.peel-note', '.peel-sheet h2', '.peel-dates', '.peel-week-row a',
        '.peel-week-row p', '.peel-week-row button', '.peel-options button', '.peel-choices button', '.peel-url a', '.peel-saved a', '.peel-form button', '.v8-q', '.v82-genrank-url a', '.v8-comparable', '.v81-nextweek', '.v8-step-k', '.v8-criterion-btn', '.peel-blank', '.v8-blank-hint', '.v8-decide-btn', '.v8-ticket-week', '.v8-pair-name a', '.v7-gr-link', '.site-footer', '.site-footer a', '.footer-states summary', '.v7-chip', '.v8-decision-chip', '.b-name', '.b-sub', '.v82-recheck-dates', '.v82-recheck-btn', '.v82-recheck-result', '.fact-num .what', '.pname a'];
      const items = [];
      for (const sel of sels) {
        const el = Array.from(document.querySelectorAll(sel)).find((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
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

  // ---------- API ----------
  const summary = await (await fetch(base + api)).json();
  assert.equal(summary.slug, DEFAULT_SLUG);
  assert.ok(summary.rows.length > 0);
  assert.ok(summary.week >= snapshot.meta.measuredWeek);
  assert.equal((await fetch(base + '/api/genrank/not-in-catalog')).status, 404);
  assert.doesNotMatch(JSON.stringify(summary), /GENRANK_API_KEY|Bearer |grk_/);
  assert.ok(summary.rows.every((r) => r.quotes && typeof r.quotes === 'object' && r.snippets && typeof r.snippets === 'object' && !('text' in r)), 'v7 API row shape 유지');
  assert.ok(summary.rows.every((r) => r.entityMeta && typeof r.entityMeta === 'object'), 'v8.1 entityMeta 포함');
  assert.ok('kcal' in summary.baseline && 'sweetener' in summary.baseline && 'origin' in summary.baseline, 'baseline 확장 유지');
  log('주간 조회 ' + [summary.source, summary.week, summary.rows.length, summary.reason].filter(Boolean).join(' · '));
  if (process.env.REQUIRE_LIVE === '1') assert.ok(['cache', 'live'].includes(summary.source) && !summary.reason, 'GenRank 인증 및 최신 응답 확인 필요');

  // ---------- P0-1 / P0-3 / P0-5: SSR 문서 페이지 ----------
  {
    const rHome = await fetch(base + '/');
    const homeHtml = await rHome.text();
    // 가시 절대 URL: 첫 HTML(JS-off)에 앵커 텍스트 그대로 들어 있다
    assert.match(homeHtml, /data-testid="hero-genrank-url"[\s\S]{0,300}https:\/\/www\.genrank\.com\/ko-kr\/q\/food-frozen-best-general/, 'SSR hero-genrank-url 가시 URL');
    const hrefCount = (homeHtml.match(new RegExp('href="' + URL_Q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '"', 'g')) || []).length;
    assert.ok(hrefCount >= 5, '대표 질문 href 5회 이상: ' + hrefCount);
    assert.ok(homeHtml.includes('data-testid="footer-verify"') && homeHtml.includes('href="/verify"'), 'footer 출처 및 검증 1클릭');
    assert.ok(homeHtml.includes('data-testid="footer-states"') && homeHtml.includes('href="/states"'), 'footer 상태 7종 접기 링크');
    assert.match(homeHtml, /<details[^>]*data-testid="footer-states"[^>]*>/, 'footer details 접힘');
    assert.ok(!/<details[^>]*data-testid="footer-states"[^>]*\bopen\b/.test(homeHtml), 'footer details 기본 접힘');
    for (const bad of ['불러오는 중', '불러오지 못해', '응답이 늦어', '조회 한도', '사진을 읽지 못했습니다', '일치하는 제품이 없어요']) {
      assert.ok(!homeHtml.includes(bad), '정상 홈 HTML에 오류·로딩 문구 없음: ' + bad);
    }
    log('P0-1/P0-5 홈 SSR — 가시 절대 URL(hero-genrank-url) · 대표 href ' + hrefCount + '회 · footer 출처 및 검증/상태 7종 접기 · 오류·로딩 문구 0건');

    const rStates = await fetch(base + '/states');
    assert.equal(rStates.status, 200);
    const statesHtml = await rStates.text();
    for (const w of ['일치하는 제품이 없어요', '응답이 늦어 기준 주 스냅샷으로 표시합니다.', 'GenRank.com 응답을 불러오지 못해 기준 주 스냅샷으로 표시합니다.', '조회 한도에 도달해', '서버에 조회 키가 없어 기준 주 스냅샷으로 표시합니다.', '카메라 권한이 거부되었거나 카메라가 없으면', '사진을 읽지 못했습니다.', 'OCR이 읽지 못했습니다']) {
      assert.ok(statesHtml.includes(w), '/states 문구 ' + w);
    }
    assert.ok(!statesHtml.includes('불러오는 중'), '/states 로딩 문구 없음');
    for (const key of ['normal', 'empty', 'delay', 'api-error', 'no-key', 'camera-denied', 'ocr-fail']) {
      assert.ok(statesHtml.includes(`data-testid="state-doc-${key}"`), '/states 카드 ' + key);
    }
    const imgRes = await fetch(base + '/states/state-normal.png');
    assert.equal(imgRes.status, 200);
    assert.match(imgRes.headers.get('content-type'), /^image\/png/);
    const comp = await fetch(base + '/states/v8_2-states-390.png');
    assert.equal(comp.status, 200);
    stats.states = { statesPage: 200, cards: 7, captureStatus: imgRes.status, compositeStatus: comp.status };
    log('P0-3 /states SSR — 7종 문구·7카드·개별/합본 캡처 200');

    const rVerify = await fetch(base + '/verify');
    assert.equal(rVerify.status, 200);
    const verifyHtml = await rVerify.text();
    for (const needle of [
      'href="/facts"', URL_Q, 'npm ci', 'npm test', 'npm run build', 'npm start', 'http://localhost:3000',
      'href="/states"', 'data-testid="verify-test-count"', `npm test ${evidence.testCount}/${evidence.testCount}`,
      'data-testid="verify-app-commit"', evidence.appCommit, evidence.docsCommit, evidence.demoVideoUrl, evidence.demoCaptionUrl, 'https://www.youtube.com/watch?v=KwFqqsm3wBo', '24.24.0',
    ]) {
      assert.ok(verifyHtml.includes(needle), '/verify 에 ' + needle);
    }
    assert.ok(!verifyHtml.includes('불러오는 중'), '/verify 로딩 문구 없음');
    const video = await fetch(base + evidence.demoVideoUrl, { headers: { Range: 'bytes=0-31' } });
    assert.ok(video.ok && video.headers.get('content-type')?.includes('video/mp4'));
    assert.equal(Buffer.from(await video.arrayBuffer()).toString('ascii', 4, 8), 'ftyp');
    assert.match(await (await fetch(base + evidence.demoCaptionUrl)).text(), /^WEBVTT/);
    log('P0-5 /verify SSR — /facts·원문·실행·/states·커밋 ' + evidence.appCommit.slice(0, 7) + '·테스트 ' + evidence.testCount + '·시연 영상');
  }

  {
    const off = await browser.newPage({ javaScriptEnabled: false, viewport: {width:390,height:844}, locale:'ko-KR' });
    await off.goto(base + '/');
    const text = await off.locator('.peel-sheet').innerText();
    for (const value of ['빠삐코','라라스윗 저당 멜론바',URL_Q,'17.69~20g','4.29g','123~125kcal','143kcal','2026-12-20','2026-12-23']) {
      assert.ok(text.includes(value), 'JS-off의 실제 가시 텍스트 ' + value);
    }
    await off.close();
    log('JS-off 실제 브라우저 · DB 양쪽 값 및 원문 URL');
  }
  // ---------- 7경로 × 6크기 = 42뷰포트 ----------
  for (const path of paths) {
    const response = await page.goto(base + path, { waitUntil: 'networkidle', timeout: 60000 });
    assert.ok(response.ok(), path);
    const html = await response.text();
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
      const originals = await page.locator('.product-table a.question-source').evaluateAll((ls) =>
        ls.map((l) => [decodeURIComponent(l.closest('tr').querySelector('.pname').pathname.split('/').at(-1)), l.href]),
      );
      const links = new Map(originals);
      for (const p of snapshot.products) assert.equal(links.get(p.slug), 'https://www.genrank.com/ko-kr/q/' + (p.quote?.questionSlug ?? p.questions[0]));
      assert.equal(links.size, 1413, '/p 제품 링크 1,413개');
      log('제품별 실제 질문 링크 ' + links.size + '개');
    }
    if (path === '/facts') {
      const links = await page.locator('.question-source').evaluateAll((ls) => ls.map((l) => l.href));
      for (const q of snapshot.questions) assert.ok(links.includes(q.genrankUrl));
      log('질문 원문 ' + snapshot.questions.length + '개');
    }
    if (path === '/') {
      for (const needle of [
        '뒤집으면', '내 선택이 달라진다',
        '냉동고 앞에서', '아이 간식', '하나만', '고른다면?',
        '17.69~20g', '4.29g', '123~125kcal', '143kcal',
        '식약처 DB 기준일 2026-12-23', '비교 기준 주 2026-12-20',
        '기준 주 2026-12-20 스냅샷 · GenRank.com API',
        '무슨 기준으로 남길까요?', '한쪽을 뒤집으면 직접 고를 수 있어요.',
        'AI 6곳 중', '감미료 이름 1/6', '알룰로스',
        'data-source="snapshot"', '스냅샷 기준일', 'GenRank 원문 질문 보기', URL_Q,
        '출처 및 검증', '상태 안내 7종', '앞면은 AI가 말한 것, 뒷면은 AI가 말하지 않은 것',
      ]) {
        assert.ok(html.includes(needle), 'SSR 홈에 ' + needle);
      }
      assert.ok(html.includes('data-testid="hero-genrank-url"'), 'SSR 홈에 가시 URL 앵커');
      assert.ok(!html.includes('실시간 조회 2026-12-27'), '첫 HTML에 이번 주 실시간 문구가 없어야 한다');
      assert.ok(!html.includes('0회 추천') && !html.includes('전체 최신화'), '금지 문구 없음');
      const dbCount = await page.evaluate(() => document.querySelector('[data-testid="shelf-sub-db"]')?.textContent?.trim());
      assert.equal(dbCount, '253개', '식약처 DB 일치 253개');
      assert.equal(snapshot.mfds.matched.nutrition, 253, '253 exact');
      log('홈 첫 HTML SSR — 기준 주 2026-12-20 스냅샷 · 식약처 DB 기준일 2026-12-23 · 가시 절대 URL · 253 exact · footer 증빙');
    }

    for (const [w, h] of sizes) {
      await page.setViewportSize({ width: w, height: h });
      if (path === '/') {
        await page.goto(base + '/', { waitUntil: 'networkidle' });
        await delay(250);
      }
      await page.evaluate(async () => { await document.fonts.ready; window.scrollTo({ top: 0, behavior: 'instant' }); });
      await delay(100);
      const metrics = await page.evaluate(() => {
        const rect = (id) => document.querySelector('[data-testid="' + id + '"]')?.getBoundingClientRect();
        const y = (id) => Math.round(rect(id)?.bottom || 0);
        const t = (id) => rect(id);
        return {
          overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth),
          toggleBottom: y('more-toggle'),
          toggleHeight: Math.round(t('more-toggle')?.height || 0),
          searchBottom: y('home-search'),
          toolsOpen: Boolean(document.querySelector('[data-testid="more-tools"]')?.hasAttribute('open')),
          critMinHeight: Math.min(
            ...['criterion-sugar', 'criterion-kcal', 'criterion-sweetener'].map((id) => Math.round(t(id)?.height || 0)),
          ),
        };
      });
      const touch = await measureView();
      const contrast = await contrastCheck();
      stats.views.push({ path, w, h, ...metrics });
      stats.touch.push({ path, w, h, ...touch });
      stats.contrast.push({ path, w, h, checked: contrast.checked, min: contrast.min, fails: contrast.fails });
      assert.equal(metrics.overflow, 0, path + ' 가로 넘침 ' + w);
      if (path === '/') {
        if (w <= 430) {
          assert.equal(metrics.toolsOpen, false, '모바일 검색 접힘 ' + w);
          assert.ok(metrics.toggleBottom > 0 && metrics.toggleBottom < h, '검색 토글 첫 화면 ' + w);
          assert.ok(metrics.toggleHeight >= 44, '토글 터치 44px ' + w + ' ' + metrics.toggleHeight);
          assert.ok(metrics.critMinHeight >= 44, '기준 탭 터치 44px ' + w + ' ' + metrics.critMinHeight);
        } else {
          assert.equal(metrics.toolsOpen, true, '데스크톱 검색 펼침 ' + w);
          assert.ok(metrics.searchBottom > 0 && metrics.searchBottom < h, '검색창 첫 화면 ' + w);
        }
      }
    }
    await page.setViewportSize({ width: 1280, height: 800 });
  }

  const allTouch = stats.touch;
  const touchUnder44 = allTouch.reduce((n, t) => n + t.lt44, 0);
  const touchUnder42 = allTouch.reduce((n, t) => n + t.lt42, 0);
  const touchTotal = allTouch.reduce((n, t) => n + t.total, 0);
  const home390Touch = allTouch.find((t) => t.path === '/' && t.w === 390 && t.h === 844);
  assert.ok(home390Touch, '390 홈 터치 실측');
  assert.ok(home390Touch.key['criterion-sugar'] >= 44 && home390Touch.key['more-toggle'] >= 44, '390 1차 조작 44px');
  assert.ok(home390Touch.key['blank-a'] >= 60, '390 빈칸 터치');
  assert.ok(home390Touch.key['decision-change'] >= 44, '390 후보 변경 44px');
  assert.ok(home390Touch.key['decision-keep'] >= 44 && home390Touch.key['decision-hold'] >= 44, '390 유지·보류 44px 이상');
  assert.ok(home390Touch.key['footer-states-toggle'] >= 44, '390 footer 상태 토글 44px');
  stats.touchSummary = { widthUnder44: allTouch.reduce((n,t) => n + t.widthUnder44, 0), total: touchTotal, lt42: touchUnder42, lt44: touchUnder44, home390Key: home390Touch.key };
  log(`P0-4 터치 실측(42뷰포트 합) — 대상 ${touchTotal}개 · 44px 미만 ${touchUnder44}개(그중 42px 미만 ${touchUnder42}개, 보조 텍스트 링크 포함) · 390 홈 1차 조작: 기준탭 ${home390Touch.key['criterion-sugar']}px·토글 ${home390Touch.key['more-toggle']}px·후보변경 ${home390Touch.key['decision-change']}px·유지 ${home390Touch.key['decision-keep']}px·보류 ${home390Touch.key['decision-hold']}px · 검사 대상 중 너비 44px 미만 ${stats.touchSummary.widthUnder44}개`);

  const contrastFails = stats.contrast.flatMap((c) => c.fails.map((f) => ({ path: c.path, w: c.w, ...f })));
  const contrastChecked = stats.contrast.reduce((n, c) => n + c.checked, 0);
  const contrastMin = Math.min(...stats.contrast.map((c) => c.min ?? 99));
  stats.contrastSummary = { checked: contrastChecked, fails: contrastFails.length, min: contrastMin };
  log(`P0-4 대비 실측(42뷰포트) — 검사 ${contrastChecked}개(주요 텍스트 ${stats.contrast[0]?.checked}종×42) · 최소 ${contrastMin}:1 · AA 미달 ${contrastFails.length}개`);
  assert.equal(contrastFails.length, 0, '대비 AA 미달: ' + JSON.stringify(contrastFails.slice(0, 8)));

  // ---------- 키보드 조작 (390) ----------
  await page.setViewportSize({ width: FOLD_W, height: FOLD_H });
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await test('discovery-live').waitFor();
  if (process.env.REQUIRE_LIVE === '1') await waitLive(page);
  await delay(300);
  // details 키보드 Enter 토글
  await test('more-toggle').focus();
  await page.keyboard.press('Enter');
  assert.equal(await test('more-tools').evaluate((el) => el.hasAttribute('open')), true, '키보드 Enter로 검색 접기 열림');
  await test('home-search').focus();
  await page.keyboard.type('죠스바');
  await test('home-results').waitFor({ timeout: 5000 });
  await page.keyboard.press('Escape');
  assert.equal(await test('home-results').count(), 0, 'Escape로 검색 결과 닫힘(입력 유지)');
  assert.equal(await test('home-search').inputValue(), '죠스바', 'Escape 뒤 검색어 유지');
  // 빈칸 키보드 Enter
  await test('blank-a').focus();
  await page.keyboard.press('Enter');
  assert.equal(await test('blank-a').getAttribute('aria-expanded'), 'true', '키보드 Enter로 빈칸 뒤집힘');
  await test('blank-a').focus();
  await page.keyboard.press('Enter');
  assert.equal(await test('blank-a').getAttribute('aria-expanded'), 'false', '키보드 Enter로 빈칸 되돌림');
  // 기준 탭 → Tab 이동 + focus-visible 윤곽선
  await test('criterion-sugar').focus();
  await page.keyboard.press('Tab');
  const focusInfo = await page.evaluate(() => {
    const el = document.activeElement;
    const s = el ? getComputedStyle(el) : null;
    return { id: el?.getAttribute('data-testid') || el?.tagName, outlineWidth: s?.outlineWidth, outlineStyle: s?.outlineStyle };
  });
  assert.equal(focusInfo.id, 'criterion-kcal', 'Tab으로 다음 기준 탭 이동');
  assert.ok(focusInfo.outlineStyle !== 'none' && parseFloat(focusInfo.outlineWidth || '0') >= 1, 'focus-visible 윤곽선 ' + JSON.stringify(focusInfo));
  await page.keyboard.press('Space');
  assert.equal(await test('criterion-kcal').getAttribute('aria-checked'), 'true', '키보드 Space로 기준 선택');
  stats.keyboard = { detailsEnter: true, escapeClosesSearch: true, blankEnter: true, tabNext: focusInfo.id, outline: focusInfo.outlineWidth };
  log('P0-4 키보드 — details Enter · 검색 Escape(입력 유지) · 빈칸 Enter · 기준 탭 Tab/Space · focus-visible 윤곽선 ' + focusInfo.outlineWidth);

  // ---------- 390×844 첫 폴드: 설명 한 줄 · 기준 탭 3개 · 빈칸 2개 · 가시 URL · 뒤집은 뒤 결정 CTA ----------
  await page.setViewportSize({ width: FOLD_W, height: FOLD_H });
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await test('discovery-live').waitFor();
  if (process.env.REQUIRE_LIVE === '1') await waitLive(page);
  await delay(400);

  assert.equal(await test('criterion-sugar').innerText(), '당류 표기 확인');
  assert.equal(await test('criterion-kcal').innerText(), '열량 확인');
  assert.equal(await test('criterion-sweetener').innerText(), '감미료 확인');
  assert.equal(await test('criterion-sugar').getAttribute('aria-checked'), 'true');
  assert.equal((await test('v5-hero-sub').innerText()).trim(), '뒤집으면, 내 선택이 달라진다');
  assert.equal((await test('v5-hero-title').textContent()).trim(), '냉동고 앞에서 아이 간식 하나만 고른다면?');
  assert.equal(await test('more-tools').evaluate((el) => el.hasAttribute('open')), false, '390 첫 폴드는 검색 접힘');
  assert.equal(await test('hero-card-name').innerText(), '빠삐코');
  assert.equal(await test('pin-b-name').innerText(), '라라스윗 저당 멜론바');
  // P0-1 가시 절대 URL
  const urlLine = await test('hero-genrank-url').innerText();
  assert.ok(urlLine.includes(URL_Q), '가시 URL 텍스트: ' + urlLine);
  assert.equal(await test('hero-genrank-url').locator('a').getAttribute('href'), URL_Q);
  const urlBox = await test('hero-genrank-url').boundingBox();
  assert.ok(urlBox && urlBox.height >= 44, '가시 원문 터치 영역');
  assert.equal(await test('hero-genrank-url').locator('a').evaluate(a => {
    const r = document.createRange(); r.selectNodeContents(a);
    return r.getClientRects().length;
  }), 1, '가시 원문 URL 실제 텍스트 한 줄');
  assert.equal(await test('hero-genrank-url').evaluate((el) => el.querySelector('a').scrollWidth <= el.querySelector('a').clientWidth + 1), true, '가시 URL 가로 넘침 없음');

  const foldRect = async () => page.evaluate(() => {
    const b = (id) => document.querySelector('[data-testid="' + id + '"]')?.getBoundingClientRect();
    const v = (id) => { const r = b(id); return r ? { top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height), visible: r.width > 0 && r.height > 0 } : null; };
    return {
      vh: innerHeight, scrollY: Math.round(scrollY),
      copy: v('v5-hero-sub'), tabs: v('criterion-tabs'), sticker: v('sticker'), blankA: v('blank-a'), blankB: v('blank-b'),
      decision: v('decision'), change: v('decision-change'), keep: v('decision-keep'), hold: v('decision-hold'),
      card: v('my-decision-card'), empty: v('my-decision-empty'), lower: v('lower-banner'), urlLine: v('hero-genrank-url'),
    };
  });
  const pre = await foldRect();
  assert.equal(pre.scrollY, 0, '첫 폴드 측정 전 스크롤 0');
  for (const k of ['copy', 'tabs', 'blankA', 'blankB', 'change', 'keep', 'hold', 'urlLine']) {
    assert.ok(pre[k] && pre[k].visible, '첫 폴드에 보이는 ' + k);
    assert.ok(pre[k].bottom <= FOLD_H, `첫 폴드 안(뒤집기 전) ${k} bottom=${pre[k].bottom}`);
  }
  assert.ok(pre.empty && pre.empty.visible, '저장 전 빈 결정 카드 안내');
  assert.equal(await test('my-decision-card').count(), 0, '저장 전에는 결정 카드 없음');
  assert.equal(await test('reveal-a').isVisible(), false);
  assert.equal(await test('reveal-b').isVisible(), false);
  assert.equal(await test('decision-change').isDisabled(), true, '뒤집기 전 결정 버튼 잠금');
  log('390×844 첫 폴드(뒤집기 전) — 설명·기준 탭·빈칸 2·결정 CTA·가시 URL 전부 화면 안(hold bottom ' + pre.hold.bottom + ')');

  await test('blank-a').click();
  assert.equal(await test('reveal-b').count(), 0);
  assert.equal(await test('hero-card').getAttribute('data-lower'), '');
  assert.equal(await test('decision-form').count(), 0);
  await test('blank-b').click();
  assert.equal(await test('decision-form').count(), 0);
  assert.match(await test('criterion-switch').innerText(), /열량으로 보면/);
  assert.equal(await test('reveal-a').isVisible(), true);
  assert.equal(await test('reveal-b').isVisible(), true);
  const ra = await test('reveal-a').innerText();
  const rb = await test('reveal-b').innerText();
  assert.match(ra, /17\.69~20g/);
  const checkSource = async () => {
    await test('source-details').locator('summary').click();
  };
  await checkSource();
  assert.match(ra, /식약처 DB/);
  assert.match(await test('source-a').innerText(), /식약처 확인됨/);
  assert.match(await test('source-a').innerText(), /100ml 기준 · 식약처 DB 3건 · 범위 · 식약처 DB 기준일 2026-12-23/);
  assert.match(rb, /4\.29g/);
  assert.match(rb, /식약처 DB/);
  assert.match(await test('source-b').innerText(), /식약처 확인됨/);
  assert.match(await test('source-b').innerText(), /100ml 기준 · 식약처 DB 2건 · 식약처 DB 기준일 2026-12-23/);
  assert.match(await test('comparable-line').innerText(), /같은 질문 · GenRank\.com 2026-12-20 측정 · 식약처 공개 DB 정확 일치 · 100ml 기준 · 식약처 DB 기준일 2026-12-23/);
  assert.match(await test('open-question').innerText(), /아직 확인해야 할 질문/);

  const top = () => page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await top();
  const flipped = await foldRect();
  for (const k of ['blankA', 'blankB']) assert.deepEqual(flipped[k], pre[k], '제자리 공개 ' + k);
  assert.ok(flipped.lower && flipped.lower.visible, '수치 낮은 쪽 배너');
  assert.match(await test('lower-line').innerText(), /당류 기준 수치가 낮은 쪽 → B · 라라스윗 저당 멜론바 \(4\.29g vs 17\.69~20g · 100ml\)/);
  assert.ok(await test('lower-b').isVisible(), '당류 기준 낮은 쪽 = B 강조');
  assert.equal(await test('lower-a').count(), 0);
  assert.equal(await test('hero-card').getAttribute('data-lower'), 'B');
  for (const k of ['change', 'keep', 'hold']) {
    assert.ok(flipped[k] && flipped[k].bottom <= FOLD_H, `첫 폴드 안(뒤집은 뒤) ${k} bottom=${flipped[k]?.bottom}`);
  }
  assert.equal(await test('decision-change').isDisabled(), false);
  await capture(page, 'v8_2-flipped-390');
  log('v8.2 — 빈칸 뒤집기: 17.69~20g vs 4.29g · 수치 낮은 쪽 B 강조 · 뒤집은 뒤 결정 CTA 첫 폴드 안(hold bottom ' + flipped.hold.bottom + ') · 가시 URL 유지');

  await test('quotes-block').waitFor();
  const qa = await test('quote-a').innerText();
  const qb = await test('quote-b').innerText();
  assert.match(qa, /쭈쭈바 형태 \(뽕따, 빠삐코 등\)/);
  assert.match(qa, /Gemini 3\.5 Flash-Lite · GenRank\.com 2026-12-20 측정/);
  assert.match(qb, /라라스윗 저당 멜론바: 한 조사에서 조사한 12개 제품 중/);
  assert.match(qb, /Claude Haiku 5\.5 · GenRank\.com 2026-12-20 측정/);
  for (const id of ['hero-genrank', 'pair-genrank-a', 'pair-genrank-b', 'discovery-genrank']) {
    assert.equal(await test(id).getAttribute('href'), URL_Q, id + ' href');
  }
  assert.ok((await test('discovery-genrank').innerText()).includes(URL_Q), '발견 블록에도 가시 URL');

  // 기준 바꾸기 — 열량: 뒤집힘 유지 + 역전 강조 + 첫 폴드 안
  await test('criterion-switch').click();
  assert.equal(await test('criterion-kcal').getAttribute('aria-checked'), 'true');
  assert.equal(await test('reveal-a').isVisible(), true, '기준을 바꿔도 뒤집힘 유지');
  assert.match(await test('reveal-a').innerText(), /123~125kcal/);
  assert.match(await test('reveal-b').innerText(), /143kcal/);
  assert.equal(await test('hero-card').getAttribute('data-reversed'), '1');
  assert.equal(await test('hero-card').getAttribute('data-lower'), 'A');
  const revText = await test('reversal-line').innerText();
  assert.equal(revText, '당류가 낮은 건 라라스윗, 열량이 낮은 건 빠삐코예요.');
  assert.equal(await test('decision-form').count(), 0);
  assert.match(await test('criterion-switch').innerText(), /당류로 보면/);
  for (const id of ['value-a','value-b']) {
    assert.equal(await test(id).evaluate(el => el.clientHeight < 2 * parseFloat(getComputedStyle(el).lineHeight)), true, id+' 단위 한 줄');
  }
  assert.match(await test('lower-line').innerText(), /열량 기준 수치가 낮은 쪽 → A · 빠삐코 \(123~125kcal vs 143kcal · 100ml\)/);
  assert.ok(await test('lower-a').isVisible(), '열량 기준 낮은 쪽 = A 강조');
  assert.equal(await test('lower-b').count(), 0);
  const kcal = await foldRect();
  for (const k of ['blankA','blankB']) assert.deepEqual(kcal[k], pre[k], '기준 전환 위치 ' + k);
  for (const k of ['change', 'keep', 'hold']) {
    assert.ok(kcal[k] && kcal[k].bottom <= FOLD_H, `첫 폴드 안(열량 역전) ${k} bottom=${kcal[k]?.bottom}`);
  }
  const afterFlipContrast = await contrastCheck();
  assert.deepEqual(afterFlipContrast.fails, [], '기준 전환 후 글자·표식 대비');
  await capture(page, 'v8_2-kcal-reversal-390');
  log('v8.2 — 열량 탭: 123~125kcal vs 143kcal · 낮은 쪽 B→A 역전 배너 · 뒤집힘 유지 · CTA 첫 폴드 안(hold bottom ' + kcal.hold.bottom + ')');

  // 감미료 — 공개 DB에 없음 → 직접 촬영 필요 + /scan?product=, 비교 불가 표시
  await test('criterion-sweetener').click();
  assert.match(await test('reveal-a').innerText(), /직접 촬영 필요/);
  assert.match(await test('reveal-b').innerText(), /대체당·감미료/);
  assert.match(await test('lower-line').innerText(), /표시하지 않습니다/);
  assert.equal(await test('hero-card').getAttribute('data-reversed'), '0');
  assert.equal(decodeURIComponent(await test('scan-link-a').getAttribute('href')), '/scan?product=빠삐코');
  assert.equal(decodeURIComponent(await test('scan-link-b').getAttribute('href')), '/scan?product=라라스윗-저당-멜론바');
  log('v8.2 — 감미료 기준: 직접 촬영 필요 → /scan?product= · 비교 불가');

  // 당류 복귀 → 후보 변경 → 이유 → 저장 → 내 결정 카드 → 새로고침 유지 + v8.2 선택 필드
  await checkSource();
  await top();
  await test('criterion-sugar').click();
  await test('decision-change').click();
  assert.match(await test('decision-reason').inputValue(), /당류 4\.29g\/100ml를 보고 라라스윗으로 바꿨어요/);
  assert.match(await test('decision-headline').innerText(), /후보 변경 · 당류 표기 확인 후 라라스윗 저당 멜론바/);
  await test('decision-reason').fill('당류 4.29g(100ml) 보고 바꿈');
  await test('decision-save').click();
  await delay(200);
  assert.match(await test('decision-saved').innerText(), /후보 변경 · 라라스윗 저당 멜론바\s*당류 4\.29g\(100ml\) 보고 바꿈/);
  const basket = await page.evaluate(() => JSON.parse(localStorage.getItem('back-label:basket:v1') || '[]'));
  const savedItem = basket.find((x) => x.slug === '라라스윗-저당-멜론바');
  assert.ok(savedItem, 'basket에 결정 저장');
  assert.equal(savedItem.decision, 'change');
  assert.equal(savedItem.criterion, 'sugar');
  assert.equal(savedItem.reason, '당류 4.29g(100ml) 보고 바꿈');
  assert.equal(savedItem.savedWeek, '2026-12-20');
  assert.equal(savedItem.questionSlug, DEFAULT_SLUG, 'v8.2 questionSlug');
  assert.deepEqual(savedItem.pairSlugs, ['빠삐코', '라라스윗-저당-멜론바'], 'v8.2 정확한 A/B pairSlugs');
  assert.equal(savedItem.baselineWeek, '2026-12-20', 'v8.2 baselineWeek');
  assert.equal(savedItem.dbSourceDate, '2026-12-23', 'v8.2 dbSourceDate');
  await test('my-decision-card').waitFor({ timeout: 5000 });
  const cardText = await test('my-decision-card').innerText();
  assert.match(cardText, /내 결정 카드/);
  assert.match(cardText, /후보 변경 · 라라스윗 저당 멜론바/);
  assert.match(cardText, /기준: 당류 표기 확인 · 비교 기준 주 2026-12-20/);
  assert.equal(await test('my-decision-card-link').getAttribute('href'), '/basket');
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await delay(150);
  const savedFold = await foldRect();
  assert.ok(savedFold.card && savedFold.card.visible, '저장 뒤 내 결정 카드 보임');
  assert.ok(savedFold.card.top >= 0 && savedFold.card.bottom <= FOLD_H, `내 결정 카드가 첫 화면 안 bottom=${savedFold.card.bottom}`);
  await capture(page, 'v8_2-saved-card-390');
  await page.reload({ waitUntil: 'networkidle' });
  await test('my-decision-card').waitFor({ timeout: 10000 });
  assert.match(await test('my-decision-card').innerText(), /후보 변경 · 라라스윗 저당 멜론바/);
  log('v8.2 — 후보 변경·이유 저장 → 내 결정 카드 첫 화면(bottom ' + savedFold.card.bottom + ') → 새로고침 유지 · 새 선택 필드(questionSlug·pairSlugs·baselineWeek·dbSourceDate) 저장');
  await capture(page, 'v8_2-saved-reload-390');

  // ---------- P1 「이번 주, 내 선택 다시 뒤집기」 — /basket ----------
  await test('my-decision-card-link').click();
  await test('basket-filled').waitFor({ timeout: 15000 });
  await delay(400);
  await page.waitForFunction(() => /이번 주 API \d{4}-\d{2}-\d{2}/.test(document.querySelector('.v82-recheck-dates')?.textContent ?? ''), null, { timeout: 12000 });
  const datesText = await test('basket-dates-라라스윗-저당-멜론바').innerText();
  assert.match(datesText, /비교 기준 주 2026-12-20 GenRank 비교 · 식약처 DB 기준일 2026-12-23 · 이번 주 API \d{4}-\d{2}-\d{2}/, datesText);
  const recheckBtn = test('recheck-라라스윗-저당-멜론바');
  const recheckH = (await recheckBtn.boundingBox())?.height || 0;
  assert.ok(recheckH >= 44, '다시 확인 버튼 터치 44px: ' + recheckH);
  await capture(page, 'v8_2-basket-saved-390');
  await recheckBtn.click();
  await test('recheck-result-라라스윗-저당-멜론바').waitFor({ timeout: 20000 });
  await delay(200);
  const liveWeekNow = (await test('discovery-live').count()) ? null : null; // basket has no discovery-live
  const outcome = await test('recheck-result-라라스윗-저당-멜론바').getAttribute('data-outcome');
  const headline = await test('recheck-headline-라라스윗-저당-멜론바').innerText();
  await page.getByText('질문 전체의 변화와 확인 근거', { exact: true }).click();
  const detail = await test('recheck-detail-라라스윗-저당-멜론바').innerText();
  const datesAfter = await test('basket-dates-라라스윗-저당-멜론바').innerText();
  stats.recheck.changed = { outcome, headline, detail: detail.slice(0, 400), dates: datesAfter };
  assert.equal(outcome, 'changed', '실 API(2026-12-27)에서 재확인 필요: ' + headline);
  assert.match(headline, /^재확인 필요 · 질문 수준 당류 0\/6 → 2\/6/);
  assert.match(detail, /질문 수준 집계\(제품별 영양성분 변화 아님\)/);
  assert.match(detail, /말한 모델: Claude Haiku 5\.5 · GPT-6 Luna/);
  assert.match(detail, /제품 언급: 빠삐코 1\/6 → 0\/6 · 라라스윗 저당 멜론바 1\/6 → 1\/6/);
  assert.match(detail, /이번 주\(12-27\) 두 제품 함께 언급 없음 → 비교는 기준 주\(2026-12-20\) 유지/);
  assert.match(detail, /결론은 자동으로 바꾸지 않았습니다/);
  assert.match(await test('recheck-result-라라스윗-저당-멜론바').innerText(), /확인 시각 .* KST · 기준 주 2026-12-20 유지 · 결론 자동 변경 없음/);
  assert.match(datesAfter, /이번 주 API 2026-12-27/);
  const afterCheck = await page.evaluate(() => JSON.parse(localStorage.getItem('back-label:basket:v1') || '[]')[0]);
  assert.equal(afterCheck.decision, 'change', '자동 결론 변경 0 — 확인만으로 decision 그대로');
  assert.equal(afterCheck.lastCheckOutcome, 'changed');
  assert.equal(afterCheck.lastCheckedWeek, '2026-12-27');
  assert.ok(afterCheck.lastCheckedAt && afterCheck.lastCheckFingerprint, '확인 시각·지문 저장');
  assert.ok(afterCheck.lastCheckDetail.includes('질문 수준 집계'));
  await capture(page, 'v8_2-recheck-changed-390');
  // 사용자가 직접 ‘유지’로 저장 → 새로고침 유지
  await test('recheck-keep-라라스윗-저당-멜론바').click();
  await delay(200);
  const afterKeep = await page.evaluate(() => JSON.parse(localStorage.getItem('back-label:basket:v1') || '[]')[0]);
  assert.equal(afterKeep.decision, 'keep');
  assert.ok(afterKeep.decidedAgainAt, '재결정 시각 저장');
  assert.equal(afterKeep.reason, '당류 4.29g(100ml) 보고 바꿈', '이유 보존');
  await page.reload({ waitUntil: 'networkidle' });
  await test('recheck-result-라라스윗-저당-멜론바').waitFor({ timeout: 15000 });
  assert.match(await test('basket-decision').innerText(), /유지/);
  assert.match(await test('basket-decision').innerText(), /✓/);
  assert.match(await test('recheck-headline-라라스윗-저당-멜론바').innerText(), /재확인 필요/);
  assert.match(await test('basket-dates-라라스윗-저당-멜론바').innerText(), /이번 주 API 2026-12-27/);
  assert.equal(await test('basket-reason-라라스윗-저당-멜론바').inputValue(), '당류 4.29g(100ml) 보고 바꿈');
  await capture(page, 'v8_2-recheck-after-keep-390');
  log('P1 — /basket 「이번 주 다시 확인」: 재확인 필요(질문 수준 당류 0/6→2/6·모델 원문·제품 언급) · 자동 결론 변경 0 → 사용자 유지 저장 → 새로고침 유지');
  await page.evaluate((k) => localStorage.removeItem(k), BASKET_KEY);

  // P1 — 같은 주(동일 근거) → 변경 없음 · 확인 시각 (route 고정 payload)
  const ITEM_JSON = JSON.stringify([savedItem]);
  {
    const ctx = await browser.newContext({ locale: 'ko-KR', reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });
    const pg = await ctx.newPage();
    await pg.addInitScript(([k, v]) => { try { localStorage.setItem(k, v); } catch {} }, [BASKET_KEY, ITEM_JSON]);
    await pg.route('**/api/genrank/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(livePayload('live', null, '2026-12-20', baselineRows0)) }));
    await pg.goto(base + '/basket', { waitUntil: 'networkidle' });
    await pg.getByTestId('basket-filled').waitFor({ timeout: 15000 });
    await pg.getByTestId('recheck-라라스윗-저당-멜론바').click();
    await pg.getByTestId('recheck-result-라라스윗-저당-멜론바').waitFor({ timeout: 15000 });
    const out2 = await pg.getByTestId('recheck-result-라라스윗-저당-멜론바').getAttribute('data-outcome');
    const head2 = await pg.getByTestId('recheck-headline-라라스윗-저당-멜론바').innerText();
    await pg.getByText('질문 전체의 변화와 확인 근거', { exact: true }).click();
    const det2 = await pg.getByTestId('recheck-detail-라라스윗-저당-멜론바').innerText();
    assert.equal(out2, 'same', '같은 주 같은 근거 → same: ' + head2);
    assert.match(head2, /^변경 없음 · \d{4}-\d{2}-\d{2} \d{2}:\d{2} 확인$/);
    assert.match(det2, /질문 수준 집계\(제품별 영양성분 변화 아님\): 당류 말한 답변 0\/6 — 기준 주\(2026-12-20\) 0\/6와 같음/);
    assert.match(det2, /응답 6\/6개 확인/);
    assert.equal(await pg.getByTestId('recheck-actions-라라스윗-저당-멜론바').count(), 0, '변경 없음에는 결정 변경 버튼 없음');
    stats.recheck.same = { outcome: out2, headline: head2 };
    await capture(pg, 'v8_2-recheck-same-390');
    await ctx.close();
    log('P1 — 같은 주 같은 근거 → 「' + head2 + '」 (충분한 표본 6/6, 결정 버튼 없음)');
  }

  // P1 — 429/한도(스냅샷 폴백) → 비교 불가, 기준 주 유지 / 포장 확인
  {
    const ctx = await browser.newContext({ locale: 'ko-KR', reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });
    const pg = await ctx.newPage();
    await pg.addInitScript(([k, v]) => { try { localStorage.setItem(k, v); } catch {} }, [BASKET_KEY, ITEM_JSON]);
    await pg.route('**/api/genrank/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(livePayload('snapshot', 'limited', '2026-12-20', baselineRows0)) }));
    await pg.goto(base + '/basket', { waitUntil: 'networkidle' });
    await pg.getByTestId('basket-filled').waitFor({ timeout: 15000 });
    await pg.getByTestId('recheck-라라스윗-저당-멜론바').click();
    await pg.getByTestId('recheck-result-라라스윗-저당-멜론바').waitFor({ timeout: 15000 });
    const out3 = await pg.getByTestId('recheck-result-라라스윗-저당-멜론바').getAttribute('data-outcome');
    const head3 = await pg.getByTestId('recheck-headline-라라스윗-저당-멜론바').innerText();
    await pg.getByText('질문 전체의 변화와 확인 근거', { exact: true }).click();
    const det3 = await pg.getByTestId('recheck-detail-라라스윗-저당-멜론바').innerText();
    assert.equal(out3, 'incomparable');
    assert.equal(head3, '비교 불가, 기준 주 유지 / 포장 확인');
    assert.match(det3, /조회 한도\(429\)/);
    assert.match(det3, /기준 주 비교를 유지하고 포장/);
    const after3 = await pg.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]')[0], BASKET_KEY);
    assert.equal(after3.decision, 'change', '비교 불가에서도 결정 그대로');
    assert.equal(after3.lastCheckOutcome, 'incomparable');
    stats.recheck.incomparable = { outcome: out3, headline: head3 };
    await capture(pg, 'v8_2-recheck-incomparable-390');
    await ctx.close();
    log('P1 — 429/한도 스냅샷 폴백 → 「' + head3 + '」 · 결정 유지');
  }

  // P1 — 구형 v8.0 저장 항목(pairSlugs 없음) — 손실 없이 질문 수준 재확인
  {
    const legacy = JSON.stringify([
      { slug: '라라스윗-저당-멜론바', name: '라라스윗 저당 멜론바', addedAt: '2026-12-27T15:00:00.000Z', decision: 'change', criterion: 'sugar', reason: '당류 보고 바꿈', savedWeek: '2026-12-20' },
    ]);
    const ctx = await browser.newContext({ locale: 'ko-KR', reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });
    const pg = await ctx.newPage();
    await pg.addInitScript(([k, v]) => { try { localStorage.setItem(k, v); } catch {} }, [BASKET_KEY, legacy]);
    await pg.goto(base + '/basket', { waitUntil: 'networkidle' });
    await pg.getByTestId('basket-filled').waitFor({ timeout: 15000 });
    await pg.getByTestId('recheck-라라스윗-저당-멜론바').click();
    await pg.getByTestId('recheck-result-라라스윗-저당-멜론바').waitFor({ timeout: 20000 });
    const out4 = await pg.getByTestId('recheck-result-라라스윗-저당-멜론바').getAttribute('data-outcome');
    await pg.getByText('질문 전체의 변화와 확인 근거', { exact: true }).click();
    const det4 = await pg.getByTestId('recheck-detail-라라스윗-저당-멜론바').innerText();
    assert.equal(out4, 'changed');
    assert.match(det4, /비교는 기준 주\(2026-12-20\) 유지 — 결론 자동 변경 없음/);
    const after4 = await pg.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]')[0], BASKET_KEY);
    assert.equal(after4.reason, '당류 보고 바꿈', '구형 이유 보존');
    assert.equal(after4.decision, 'change');
    assert.equal(after4.questionSlug, undefined, '구형에 없던 필드를 지어내지 않음');
    await ctx.close();
    log('P1 — 구형 v8.0 저장 항목 마이그레이션 — 손실 0 · 질문 수준으로만 재확인');
  }

  // ---------- 발견 블록(실시간) · 날짜 3분리 · 정직 사례 ----------
  await page.setViewportSize({ width: FOLD_W, height: FOLD_H });
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await test('discovery-live').waitFor();
  if (process.env.REQUIRE_LIVE === '1') await waitLive(page);
  await delay(300);
  const badgeText = await test('discovery-live').innerText();
  const liveWeek = badgeText.match(/\d{4}-\d{2}-\d{2}/)?.[0];
  assert.ok(liveWeek >= '2026-12-20', '측정 주 ' + badgeText);
  assert.equal(await page.locator('[data-testid="discovery-tiles"] li').count(), 5);
  assert.match(await test('discovery-headline').innerText(), /AI 6곳 중 — /);
  if (liveWeek !== '2026-12-20') {
    assert.match(await test('discovery-source-line').innerText(), new RegExp(`^이번 주 ${liveWeek} (실시간 조회|최근 정상 조회) · GenRank\\.com API$`));
    assert.match(await test('discovery-headline').innerText(), /열량·당류 2\/6/);
    const ck = await test('change-kcal').innerText();
    assert.match(ck, /지난 주 0\/6 → 이번 주 2\/6/);
    assert.match(ck, /말한 모델: Claude Haiku 5\.5 · GPT-6 Luna/);
    const honestText = await test('honest-빙그레-붕어싸만코-저당').innerText();
    assert.match(honestText, /1개\(150mL\) 기준/);
    assert.match(honestText, /식약처 DB 미수록/);
    assert.match(honestText, /직접 촬영 필요/);
    log('v8.2 — 이번 주 ' + liveWeek + ': 출처 라인 · 지난 주 0/6 → 이번 주 2/6(질문 수준) · 정직 사례 유지');
  } else {
    assert.match(await test('discovery-source-line').innerText(), /^기준 주 2026-12-20 스냅샷 · GenRank\.com API$/);
    log('v8.2 — 기준 주 2026-12-20 스냅샷 표시(새 주 미도착)');
  }
  const bodyText = await page.locator('body').innerText();
  for (const bad of ['0회 추천', '전체 최신화', '식약처 실시간']) assert.ok(!bodyText.includes(bad), '금지 문구 ' + bad);
  await test('discovery-matrix').waitFor({ timeout: 15000 });
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await capture(page, 'v8_2-home-390');
  await page.locator('#discovery').screenshot({ path: out + '/v8_2-discovery-live-390.png', animations: 'disabled' }).catch(() => {});

  // ---------- /states · /verify 화면 캡처/확인 (390) ----------
  await page.goto(base + '/states', { waitUntil: 'networkidle' });
  assert.equal(await page.getByTestId('state-doc-normal').isVisible(), true);
  assert.equal(await page.locator('[data-testid^="state-doc-"]').count(), 7);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await capture(page, 'v8_2-states-page-390');
  await page.goto(base + '/verify', { waitUntil: 'networkidle' });
  assert.match(await page.getByTestId('verify-test-count').innerText(), new RegExp(`npm test ${evidence.testCount}/${evidence.testCount}`));
  assert.equal(await page.getByTestId('verify-question-url').innerText(), URL_Q);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await capture(page, 'v8_2-verify-page-390');
  // footer 접기 링크 (홈)
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await page.getByTestId('footer-states-toggle').scrollIntoViewIfNeeded();
  await page.getByTestId('footer-states-toggle').click();
  assert.equal(await page.getByTestId('footer-states').evaluate((el) => el.hasAttribute('open')), true, 'footer details 열림');
  assert.equal(await page.getByTestId('footer-states-link').getAttribute('href'), '/states');
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
  await capture(page, 'v8_2-footer-390');
  await page.getByTestId('footer-verify').click();
  await page.waitForURL('**/verify');
  log('P0-1/P0-3/P0-5 화면 — /states 7카드 · /verify 테스트 ' + evidence.testCount + '·원문 URL · footer 접기→링크 · footer 「출처 및 검증」 1클릭 → /verify');

  // ---------- 동결 회귀: 검색(접기 토글) → 비교 → 기기 내 OCR → 저장·재방문 ----------
  await page.setViewportSize({ width: FOLD_W, height: FOLD_H });
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await test('discovery-live').waitFor();
  await openTools();
  await test('home-search').fill('없는제품xyz');
  await test('home-results').waitFor({ timeout: 5000 });
  assert.match(await test('home-results').innerText(), /일치하는 제품이 없어요/);
  assert.match(await test('home-results').innerText(), /뒷면 사진으로 확인하기/);
  stats.states.empty = (await test('home-results').innerText()).replace(/\s+/g, ' ').slice(0, 100);
  await test('home-search').fill('죠스바 제로');
  await test('home-result-죠스바-제로').click();
  assert.equal(await test('hero-card-name').innerText(), '죠스바 제로');
  await delay(300);
  if (!(await test('reveal-a').isVisible().catch(() => false))) {
    if ((await test('blank-a').getAttribute('aria-expanded')) !== 'true') await test('blank-a').click();
  }
  assert.match(await test('reveal-a').innerText(), /AI 빠뜨림/);
  assert.doesNotMatch(await test('reveal-a').innerText(), /\d+\s*(g|kcal|mg)\b/);
  assert.equal(await test('pin-b-name').innerText(), '돼지바 저당');
  log('v8.2 회귀 — 미매칭 제품 죠스바 제로: AI 빠뜨림 · 지어낸 수치 0 · 짝 돼지바 저당');
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await openTools();
  await test('home-search').fill('불닭볶음면');
  await test('home-result-불닭볶음면').click();
  await delay(600);
  assert.equal(await test('hero-card-name').innerText(), '불닭볶음면');
  assert.equal(await test('pin-b-name').innerText(), '농심 신라면');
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
  await test('scan-use-selection').click();
  assert.match(await test('scan-compared-product').innerText(), /100g.*379 kcal.*5 g.*914 mg/);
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
  log('v8.2 회귀 — 빈 검색 · 죠스바 제로 · 불닭볶음면 100g 379kcal·5g·914mg · 기기 내 OCR · 장바구니 저장·재방문');
  await page.evaluate((k) => localStorage.removeItem(k), BASKET_KEY);

  // ---------- 제품 상세 · 질문 화면 ----------
  await page.goto(base + '/p/' + encodeURIComponent('빠삐코'), { waitUntil: 'networkidle' });
  await test('product-live').waitFor({ timeout: 15000 });
  assert.match(await test('product-live').innerText(), /(실시간 조회|최근 정상 조회|스냅샷 기준일) \d{4}-\d{2}-\d{2}/);
  assert.equal(await test('product-genrank').getAttribute('href'), URL_Q);
  await page.goto(base + '/q/' + DEFAULT_SLUG, { waitUntil: 'networkidle' });
  await test('discovery-live').waitFor();
  if (process.env.REQUIRE_LIVE === '1') await waitLive(page);
  assert.equal(await page.locator('[data-testid="discovery-tiles"] li').count(), 5);
  assert.ok((await test('discovery-genrank').innerText()).includes(URL_Q));
  log('v8.2 회귀 — 제품 상세 · 질문 화면(발견 SSR + 가시 URL)');

  // ---------- 1280 · 320 · 430 홈 ----------
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await delay(400);
  await capture(page, 'v8_2-home-1280');
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await delay(300);
  await capture(page, 'v8_2-home-320');
  await page.setViewportSize({ width: 430, height: 932 });
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await delay(300);
  await capture(page, 'v8_2-home-430');

  // ---------- 상태 7종 실제 재현 (로컬 프로덕션) ----------
  // 1) delay — API 응답 없음 → 7초 타임아웃 → 다시 조회로 복구 + 검색 입력 유지 + role=status
  {
    const ctx = await browser.newContext({ locale: 'ko-KR', reducedMotion: 'reduce', viewport: { width: FOLD_W, height: FOLD_H } });
    const pg = await ctx.newPage();
    let hang = true;
    await pg.route('**/api/genrank/**', (route) => { if (hang) { /* 응답 보내지 않음 */ } else route.continue(); });
    await pg.goto(base + '/', { waitUntil: 'domcontentloaded' });
    await openTools(pg);
    await pg.getByTestId('home-search').fill('죠스바 제로');
    await pg.getByTestId('discovery-note').waitFor({ timeout: 20000 });
    await pg.waitForFunction(() => /응답이 늦어/.test(document.querySelector('[data-testid="discovery-note"]')?.textContent || ''), null, { timeout: 15000 });
    const noteText = await pg.getByTestId('discovery-note').innerText();
    assert.match(noteText, /응답이 늦어 기준 주 스냅샷으로 표시합니다\./);
    assert.match(noteText, /다시 조회/);
    assert.equal(await pg.getByTestId('discovery-note').getAttribute('role'), 'status', '지연 안내 role=status(aria-live)');
    await pg.evaluate(() => { const el = document.querySelector('#discovery'); window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top - 55, behavior: 'instant' }); });
    await delay(150);
    await capture(pg, 'v8_2-state-delay-390');
    hang = false;
    await pg.getByTestId('discovery-note').locator('button').click();
    await pg.waitForFunction(() => /실시간 조회|최근 정상 조회/.test(document.querySelector('[data-testid="discovery-live"]')?.textContent || ''), null, { timeout: 20000 });
    assert.equal(await pg.getByTestId('home-search').inputValue(), '죠스바 제로', '지연 복구 뒤 검색 입력 유지');
    assert.equal(await pg.getByTestId('discovery-note').count(), 0, '복구 뒤 지연 안내 사라짐');
    stats.states.delay = noteText.replace(/\s+/g, ' ').slice(0, 120);
    await ctx.close();
    log('상태 delay 재현·복구 — 7초 타임아웃 · role=status · 다시 조회 → 실시간 조회 복구 · 검색 입력 유지');
  }
  // 2) api-error — 요청 중단 → 스냅샷 기준일 + 사유 + 다시 조회 · SSR 값 유지 · 스티커 기준 주 유지
  {
    const ctx = await browser.newContext({ locale: 'ko-KR', reducedMotion: 'reduce', viewport: { width: FOLD_W, height: FOLD_H } });
    const pg = await ctx.newPage();
    await pg.route('**/api/genrank/**', (route) => route.abort());
    await pg.goto(base + '/', { waitUntil: 'domcontentloaded' });
    await pg.getByTestId('discovery-note').waitFor({ timeout: 15000 });
    const noteText = await pg.getByTestId('discovery-note').innerText();
    assert.match(noteText, /불러오지 못해|응답이 늦어|조회 한도/);
    assert.match(noteText, /다시 조회/);
    assert.equal(await pg.getByTestId('discovery-live').getAttribute('data-source'), 'snapshot');
    assert.match(await pg.getByTestId('discovery-live').innerText(), /스냅샷 기준일 2026-12-20/);
    assert.match(await pg.getByTestId('discovery-source-line').innerText(), /^기준 주 2026-12-20 스냅샷 · GenRank\.com API$/);
    assert.match(await pg.getByTestId('discovery-headline').innerText(), /AI 6곳 중/);
    assert.match(await pg.getByTestId('discovery-evidence').innerText(), /알룰로스|에리스리톨/);
    assert.match(await pg.getByTestId('next-week-note').innerText(), /이번 주 응답으로 비교할 수 없어 기준 주를 유지해요/);
    await pg.evaluate(() => { const el = document.querySelector('#discovery'); window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top - 55, behavior: 'instant' }); });
    await delay(150);
    await capture(pg, 'v8_2-state-api-error-390');
    stats.states.apiError = noteText.replace(/\s+/g, ' ').slice(0, 120);
    await ctx.close();
    log('상태 api-error 재현 — 스냅샷 기준일 배지 + 사유 + 다시 조회 + SSR 값 유지 · 스티커 기준 주 유지');
  }
  // 3) 429 / 한도 — 서버 스냅샷 폴백(reason limited) 문구
  {
    const ctx = await browser.newContext({ locale: 'ko-KR', reducedMotion: 'reduce', viewport: { width: FOLD_W, height: FOLD_H } });
    const pg = await ctx.newPage();
    await pg.route('**/api/genrank/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(livePayload('snapshot', 'limited', '2026-12-20', baselineRows0)) }));
    await pg.goto(base + '/', { waitUntil: 'domcontentloaded' });
    await pg.getByTestId('discovery-note').waitFor({ timeout: 15000 });
    const noteText = await pg.getByTestId('discovery-note').innerText();
    assert.match(noteText, /조회 한도에 도달해 잠시 후 다시 갱신합니다\./);
    assert.equal(await pg.getByTestId('discovery-live').getAttribute('data-source'), 'snapshot');
    stats.states.limited = noteText.replace(/\s+/g, ' ').slice(0, 120);
    await ctx.close();
    log('상태 429(한도) 재현 — 「조회 한도에 도달해 잠시 후 다시 갱신합니다.」 + 스냅샷 기준일');
  }
  // 4) no-key — 키 없는 서버
  {
    const ctx = await browser.newContext({ locale: 'ko-KR', reducedMotion: 'reduce', viewport: { width: FOLD_W, height: FOLD_H } });
    const pg = await ctx.newPage();
    await pg.goto(noKeyBase + '/', { waitUntil: 'domcontentloaded' });
    await pg.getByTestId('discovery-note').waitFor({ timeout: 15000 });
    const noteText = await pg.getByTestId('discovery-note').innerText();
    assert.match(noteText, /서버에 조회 키가 없어 기준 주 스냅샷으로 표시합니다\./);
    assert.match(await pg.getByTestId('discovery-live').innerText(), /스냅샷 기준일 2026-12-20/);
    await pg.evaluate(() => { const el = document.querySelector('#discovery'); window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top - 55, behavior: 'instant' }); });
    await delay(150);
    await capture(pg, 'v8_2-state-no-key-390');
    stats.states.noKey = noteText.replace(/\s+/g, ' ').slice(0, 120);
    await ctx.close();
    log('상태 no-key 재현 — 키 없는 서버: 「서버에 조회 키가 없어 기준 주 스냅샷으로 표시합니다.」');
  }
  // 5) camera-denied — 카메라 없는 환경의 /scan 안내 + 대체 경로
  await page.setViewportSize({ width: FOLD_W, height: FOLD_H });
  await page.goto(base + '/scan', { waitUntil: 'networkidle' });
  assert.match(await test('scan-camera-help').innerText(), /카메라 권한이 거부되었거나 카메라가 없으면/);
  assert.equal(await test('scan-enhance').isChecked(), false);
  await capture(page, 'v8_2-state-camera-denied-390');
  stats.states.cameraDenied = (await test('scan-camera-help').innerText()).replace(/\s+/g, ' ').slice(0, 120);
  log('상태 camera-denied 재현 — /scan 카메라 권한 안내 + 사진 파일 선택·샘플 라벨 대체 경로 · 보정 기본 꺼짐');
  // 6) ocr-fail — 손상/비이미지 파일 → 「사진을 읽지 못했습니다.」 + 다시 시도 → 샘플로 복구
  {
    await writeFile(out + '/not-an-image.txt', 'this is not an image — OCR failure state check\n');
    await test('scan-file-input').setInputFiles(out + '/not-an-image.txt');
    await test('scan-error').waitFor({ timeout: 90000 });
    const errText = await test('scan-error').innerText();
    assert.match(errText, /사진을 읽지 못했습니다\./);
    assert.match(errText, /선택한 파일이 사진\(JPG·PNG\)이 아니거나 손상되어 OCR이 읽지 못했습니다\./);
    assert.match(errText, /사진은 서버로 보내지 않았습니다\./);
    assert.match(errText, /다시 시도/);
    assert.equal(await test('scan-error').getAttribute('role'), 'alert');
    await page.evaluate(() => { const el = document.querySelector('[data-testid="scan-error"]'); window.scrollBy({ top: el.getBoundingClientRect().top - 120, behavior: 'instant' }); });
    await delay(150);
    await capture(page, 'v8_2-state-ocr-fail-390');
    stats.states.ocrFail = errText.replace(/\s+/g, ' ').slice(0, 160);
    // 복구: 샘플 라벨로 바로 체험 → OCR 결과 단계로 진행
    await test('scan-sample-clean').click();
    await test('scan-verdict').waitFor({ timeout: 90000 });
    assert.equal(await test('scan-error').count(), 0, '복구 뒤 OCR 실패 안내 사라짐');
    log('상태 ocr-fail 재현·복구 — 「사진을 읽지 못했습니다.」 role=alert → 샘플 라벨로 바로 체험 → OCR 결과 단계 복구');
  }
  // 7) normal — 정상 화면 (위 390 홈에서 이미 확인)
  stats.states.normal = liveWeek >= '2026-12-20' ? `실시간/최근 정상 조회 ${liveWeek}` : 'snapshot';

  // ---------- 손그림자 사진 OCR 회귀 (v8.1) ----------
  await page.setViewportSize({ width: FOLD_W, height: FOLD_H });
  await page.goto(base + '/scan', { waitUntil: 'networkidle' });
  await test('scan-enhance').check();
  await test('scan-file-input').setInputFiles('docs/screenshots-ocr-stress/s03-hand-shadow.png');
  await test('scan-verdict').waitFor({ timeout: 90000 });
  assert.match(await test('scan-kcal-value').innerText(), /160/);
  assert.match(await test('scan-ingredients').innerText(), /귀리/);
  log('v8.2 회귀 — /scan 그림자 보정 손그림자 사진 160kcal·귀리');

  const actions = await checkPairActions(browser, base);
  log('v8.3 격리된 합성 응답 7가지 · ' + JSON.stringify(actions) + ' · 저장 결정과 식약처 값 불변');
  // 손상 OCR 재현 중 브라우저가 남기는 의도된 콘솔 오류 1종은 제외한다(오류 상태 검증용).
  const expectedConsole = errors.filter((e) => /Error attempting to read image/i.test(e));
  const unexpectedErrors = errors.filter((e) => !/Error attempting to read image/i.test(e));
  if (expectedConsole.length) log('손상 OCR 재현 중 의도된 콘솔 오류 ' + expectedConsole.length + '건(오류 상태 검증용)');
  assert.deepEqual(unexpectedErrors, [], '외부 요청·POST·콘솔 오류: ' + unexpectedErrors.slice(0, 5).join(' | '));
  log(stats.views.length + '개 화면(7경로×6크기=42뷰포트) 가로 넘침 0 · 외부 요청, POST, 콘솔 오류 0');
  // 결과 JSON (요약 + 상세)
  const summaryOut = {
    ok: true,
    base,
    capturedAt: stats.capturedAt,
    views: stats.views.length,
    touchSummary: stats.touchSummary,
    contrastSummary: stats.contrastSummary,
    keyboard: stats.keyboard,
    recheck: stats.recheck,
    states: stats.states,
    checks: stats.checks,
    images: stats.images,
    viewsDetail: stats.views,
    touchDetail: stats.touch,
    contrastFails: contrastFails,
  };
  await writeFile(out + '/results.json', JSON.stringify(summaryOut, null, 2) + '\n');
  await writeFile(out + '/verify-v8_2-log.txt', stats.checks.join('\n') + '\n');
  console.log('VERIFY_V8_2_OK ' + stats.views.length + ' views · touch ' + JSON.stringify(stats.touchSummary) + ' · contrast min ' + contrastMin + ' fails ' + contrastFails.length);
} finally {
  await browser?.close();
  server?.kill('SIGTERM');
  noKeyServer?.kill('SIGTERM');
}
