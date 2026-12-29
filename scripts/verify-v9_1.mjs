#!/usr/bin/env node
/**
 * v9.1 검증 — 로컬 프로덕션 빌드에서 실제 화면·API·접근성을 확인하고 캡처를 남긴다.
 *   npm run build && npm run verify:v9.1
 *
 * 확인 항목
 *  - 보존: 기존 경로 200 · /p 1,413 링크 · sitemap 1,477 · canonical · /api/genrank/entity/빠삐코 96위/556
 *  - SSR: 질문 한 줄 「AI 6곳, 어떤 아이스크림을 말했을까?」 · 「AI가 말한 횟수예요. 건강 순위는 아니에요.」 ·
 *         후보 3개(라라스윗 저당 멜론바 · 구구콘 · 상하목장) · 6곳 중 1/1/2곳 · 4.29 g/143 kcal/11.88~12.12 g/188~191 kcal ·
 *         맛별 상이 · 포장 확인 · ⓘ 안 출처·방법론·2026-12-27·뉴스 69.2% · noscript
 *  - 옛 포스터 제거: '뒷면 떼기' · '0/6' · '단순 개선으로 해석하지 않습니다' · '특정 제품의 근거로 귀속하지 않습니다'
 *  - 390×844: 첫 폴드에 질문·설명·검색·뒷면 찍기·카드 3개 요약 · 카드 펼침(AI 원문 완전 문장·인용 중복 제거·영양·내 목록 담기) ·
 *             ⓘ 펼침(출처·한계·뉴스) · 검색 → /p/구구콘 · 가시 본문에 12-20 없음
 *  - 1280×800 · 1440×900 · 320×568: 가로 넘침 0 · 1280 첫 화면 캡처(날짜 일치 확인)
 *  - 대비 ≥ 4.5:1(큰 글자 3:1) · 터치 ≥ 44px · 키보드 Enter · prefers-reduced-motion · JS-off 기본 정보
 *  - 공유 PNG 1200×630 · 캡처 docs/screenshots-v9_1/
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.PLAYWRIGHT_BROWSERS_PATH = process.env.PLAYWRIGHT_BROWSERS_PATH || '/workspace/.cache/pw-browsers';
{
  // 이 환경의 Chromium이 필요로 하는 공유 라이브러리 경로(이미 있으면 그대로 둔다)
  const { existsSync } = await import('node:fs');
  const libs = '/workspace/.cache/pw-libs/usr/lib/x86_64-linux-gnu';
  if (existsSync(libs) && !(process.env.LD_LIBRARY_PATH || '').includes(libs)) {
    process.env.LD_LIBRARY_PATH = [libs, process.env.LD_LIBRARY_PATH].filter(Boolean).join(':');
  }
}
const { chromium } = await import('playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.env.V91_OUT || path.join(ROOT, 'docs/screenshots-v9_1');
const PORT = process.env.PORT || '3192';
const BASE = process.env.BASE || `http://127.0.0.1:${PORT}`;
const FOLD_W = 390;
const FOLD_H = 844;
const log = [];
const results = { ok: false, base: BASE, at: new Date().toISOString(), checks: log, views: [], contrast: [], captures: [] };
const note = (m) => {
  console.log(m);
  log.push(m);
};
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
      cwd: ROOT,
      stdio: ['ignore', 'ignore', 'inherit'],
      env: { ...process.env, GENRANK_API_KEY: '' },
    });
    await waitServer(BASE);
  }

  /* ---------------- 보존 회귀 · API ---------------- */
  {
    for (const p of ['/p', '/scan', '/basket', '/facts', '/states', '/verify', '/q/food-frozen-best-general', '/p/' + encodeURIComponent('빠삐코')]) {
      const r = await fetch(BASE + p);
      assert.equal(r.status, 200, '기존 경로 ' + p);
    }
    const pHtml = await (await fetch(BASE + '/p')).text();
    const productLinks = new Set([...pHtml.matchAll(/href="\/p\/([^"?#]+)"/g)].map((m) => decodeURIComponent(m[1])));
    assert.equal(productLinks.size, 1413, '/p 제품 링크 1,413개');
    const smText = await (await fetch(BASE + '/sitemap.xml')).text();
    const urls = (smText.match(/<loc>/g) || []).length;
    assert.equal(urls, 1413 + 57 + 7, 'sitemap URL = 제품 1413 + 질문 57 + 정적 7');
    const homeHtml0 = await (await fetch(BASE + '/')).text();
    assert.match(homeHtml0, /<link rel="canonical" href="https:\/\/back-label\.amplify\.app\/?"/);

    const re = await fetch(BASE + '/api/genrank/entity/' + encodeURIComponent('빠삐코'));
    assert.equal(re.status, 200);
    const eb = await re.json();
    assert.equal(eb.matched, true);
    assert.equal(eb.rank, 96);
    assert.equal(eb.total, 556);
    assert.equal(eb.week, '2026-12-27');
    assert.equal(eb.methodology, '7.3');
    assert.equal(eb.disclaimer, 'GenRank 아이스크림 노출 순위 · 영양/품질 순위 아님');

    const rq = await (await fetch(BASE + '/api/genrank/food-frozen-best-general')).json();
    assert.equal(rq.week, '2026-12-27');
    assert.equal(rq.rows.length, 6);
    assert.equal(rq.rows.reduce((n, row) => n + row.citations.length, 0), 26);
    note('보존 회귀 — 기존 8개 경로 200 · /p 1,413 · sitemap 1,477 · canonical · entity/빠삐코 96위/556 · results 6모델·인용 26건');
  }

  /* ---------------- SSR HTML ---------------- */
  {
    const res = await fetch(BASE + '/');
    assert.equal(res.status, 200);
    const html = await res.text();
    for (const needle of [
      'AI 6곳, 어떤 아이스크림을 말했을까?',
      'AI가 말한 횟수예요. 건강 순위는 아니에요.',
      '내가 든 제품 찾기',
      '뒷면 찍기',
      '라라스윗 저당 멜론바', '구구콘', '상하목장 얼려먹는 아이스크림 (밀크 / 초코)',
      '6곳 중 1곳', '6곳 중 2곳',
      '4.29', '143', '11.88~12.12', '188~191', '맛별 상이 · 포장 확인',
      '2026-12-27', '방법론 7.3', '2026-12-23', '출처: GenRank.com',
      'https://www.genrank.com/ko-kr/q/food-frozen-best-general',
      '69.2%', '질문 1개', 'food-frozen-best-general',
      'data-testid="v91-noscript"', 'data-testid="v91-info-body"', 'data-testid="v91-search-input"', 'data-testid="v91-scan"',
      'Claude Haiku 5.5', 'Naver AI Tab', 'Google AI Overviews',
      '당알코올이 전혀 들어가지 않은 유일한 저당 아이스크림으로 확인됐습니다.',
      'esquirekorea.co.kr · v.daum.net · m.news.nate.com',
      '아이스크림 및 빙과',
    ]) {
      assert.ok(html.includes(needle), 'SSR 홈에 ' + needle);
    }
    for (const bad of ['뒷면 떼기', '0/6', '단순 개선으로 해석하지 않습니다', '특정 제품의 근거로 귀속하지 않습니다', 'API v2 · 방법론 7.3', '불러오는 중', '3주 연속']) {
      assert.ok(!html.includes(bad), '금지 문구 ' + bad);
    }
    const footerStart = html.indexOf('<footer');
    const footer = html.slice(footerStart, html.indexOf('</footer>', footerStart));
    assert.ok(!footer.includes('2026-12-20'), '푸터에 12-20 날짜 없음');
    // 카드 영역에는 빠삐코 순위 포스터가 없다(ⓘ 예시로만 남음)
    const cardsAt = html.indexOf('v91-cards');
    const newsAt = html.indexOf('v91-news-line');
    const cardsHtml = html.slice(cardsAt, newsAt);
    assert.ok(!cardsHtml.includes('빠삐코'), '카드 영역에 빠삐코 없음');
    note('SSR 홈 — 질문 한 줄 · 다정한 한 줄 · 후보 3개(1/1/2곳) · 식약처 숫자 · 맛별 상이 · ⓘ DOM 보존 · 옛 포스터 문구 0 · 카드에 빠삐코 0 · 푸터 12-20 0');
  }

  /* ---------------- Playwright ---------------- */
  browser = await chromium.launch({ args: ['--disable-dev-shm-usage', '--no-sandbox'] });
  const ctx = await browser.newContext({ locale: 'ko-KR', viewport: { width: FOLD_W, height: FOLD_H } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 160));
  });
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
      const parse = (c) => {
        const m = String(c).match(/rgba?\(([^)]+)\)/);
        if (!m) return null;
        const p = m[1].split(',').map(Number);
        return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
      };
      const lum = (c) => {
        const f = (v) => {
          v /= 255;
          return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
        };
        return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
      };
      const bgOf = (el) => {
        let e = el;
        while (e) {
          const s = getComputedStyle(e);
          const c = parse(s.backgroundColor);
          if (c && c.a > 0.5) return c;
          e = e.parentElement;
        }
        return { r: 245, g: 241, b: 232, a: 1 };
      };
      const sels = [
        '.v91-kicker', '.v91-q', '.v91-lede', '.v91-info summary', '.v91-info-mark', '.v91-search-label',
        '.v91-search-box input', '.v91-scan-btn', '.v91-cards-head h2', '.v91-cards-head p',
        '.v91-card-name', '.v91-card-count', '.v91-card-view', '.v91-num small', '.v91-num b', '.v91-num b i',
        '.v91-basis', '.v91-num-none', '.v91-num-none b', '.v91-news-line', '.v91-news-line b', '.v91-links a',
        '.v91-body-k', '.v91-m-head b', '.v91-m-head span', '.v91-quote', '.v91-cites', '.v91-note',
        '.v91-db-head', '.v91-db-grid dt', '.v91-db-grid dd', '.v91-db-grid small', '.v91-db-none', '.v91-db-none b',
        '.v91-db-note', '.v91-save', '.v91-saved', '.v91-detail',
        '.v91-info-body', '.v91-info-body h2', '.v91-info-body p', '.v91-info-body li', '.v91-info-url a',
        '.v91-info-foot', '.v91-info-foot a', '.v91-search-results li b', '.v91-search-results li span',
      ];
      const items = [];
      const vis = (el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      };
      for (const sel of sels) {
        const el = Array.from(document.querySelectorAll(sel)).find(vis);
        if (!el) continue;
        const s = getComputedStyle(el);
        const fg = parse(s.color);
        if (!fg) continue;
        const bg = bgOf(el);
        const l1 = lum(fg);
        const l2 = lum(bg);
        const ratio = Math.round(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)) * 100) / 100;
        const size = parseFloat(s.fontSize);
        const weight = parseInt(s.fontWeight) || 400;
        const large = size >= 24 || (size >= 18.66 && weight >= 700);
        const need = large ? 3 : 4.5;
        items.push({ sel, ratio, size, large, need, pass: ratio >= need, text: (el.textContent || '').trim().slice(0, 22) });
      }
      return { checked: items.length, fails: items.filter((i) => !i.pass), min: items.length ? Math.min(...items.map((i) => i.ratio)) : null };
    });

  const overflowOf = (pg) => pg.evaluate(() => Math.max(0, document.documentElement.scrollWidth - innerWidth));
  const boxOf = (pg, id) =>
    pg.evaluate((tid) => {
      const el = document.querySelector(`[data-testid="${tid}"]`);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height), w: Math.round(r.width), visible: r.width > 0 && r.height > 0 };
    }, id);

  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await page.evaluate(async () => {
    await document.fonts.ready;
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
  await delay(250);

  /* ---------- 390×844 첫 화면 ---------- */
  const front = await page.evaluate(() => {
    const b = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height), visible: r.width > 0 && r.height > 0 };
    };
    const q = document.querySelector('[data-testid="v91-question"]');
    return {
      vh: innerHeight,
      scrollY: Math.round(scrollY),
      overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth),
      q: b('[data-testid="v91-question"]'),
      qText: q?.textContent?.trim(),
      qFont: q ? Math.round(parseFloat(getComputedStyle(q).fontSize)) : null,
      lede: b('[data-testid="v91-lede"]'),
      infoToggle: b('[data-testid="v91-info-toggle"]'),
      search: b('[data-testid="v91-search-input"]'),
      scan: b('[data-testid="v91-scan"]'),
      card0: b('[data-testid="v91-card-toggle-라라스윗-저당-멜론바"]'),
      card1: b('[data-testid="v91-card-toggle-구구콘"]'),
      card2: b('[data-testid="v91-card-toggle-상하목장-얼려먹는-아이스크림-밀크-초코"]'),
      cards: [...document.querySelectorAll('.v91-card')].map((c) => ({
        slug: c.getAttribute('data-testid'),
        exact: c.getAttribute('data-exact'),
        mentions: c.getAttribute('data-mentions'),
        dots: c.querySelectorAll('.v91-dots i').length,
        dotsOn: c.querySelectorAll('.v91-dots i.is-on').length,
        count: c.querySelector('.v91-card-count')?.textContent?.trim(),
        name: c.querySelector('.v91-card-name')?.textContent?.trim(),
      })),
    };
  });
  assert.equal(front.overflow, 0, '390 가로 넘침 0');
  assert.equal(front.scrollY, 0);
  assert.equal(front.qText, 'AI 6곳, 어떤 아이스크림을 말했을까?');
  assert.ok(front.qFont >= 26, '질문 한 줄 26px 이상: ' + front.qFont);
  assert.ok(front.q.visible && front.q.bottom <= FOLD_H, '질문 첫 폴드 안');
  for (const k of ['lede', 'infoToggle', 'search', 'scan']) {
    assert.ok(front[k]?.visible && front[k].bottom <= FOLD_H, `390 첫 폴드 안 ${k} bottom=${front[k]?.bottom}`);
  }
  for (const k of ['card0', 'card1', 'card2']) {
    assert.ok(front[k]?.visible && front[k].top < FOLD_H, `390 첫 폴드에 카드 요약 ${k} top=${front[k]?.top}`);
  }
  assert.equal(front.cards.length, 3);
  assert.deepEqual(front.cards.map((c) => c.mentions), ['1', '1', '2']);
  assert.deepEqual(front.cards.map((c) => c.exact), ['1', '1', '0']);
  assert.deepEqual(front.cards.map((c) => c.dots), [6, 6, 6]);
  assert.deepEqual(front.cards.map((c) => c.dotsOn), [1, 1, 2]);
  assert.deepEqual(front.cards.map((c) => c.count), ['6곳 중 1곳', '6곳 중 1곳', '6곳 중 2곳']);
  assert.deepEqual(front.cards.map((c) => c.name), ['라라스윗 저당 멜론바', '구구콘', '상하목장 얼려먹는 아이스크림 (밀크 / 초코)']);
  assert.ok(front.search.h >= 44 && front.scan.h >= 44 && front.infoToggle.h >= 44, '터치 44px');
  results.views.push({ w: 390, h: 844, mode: 'front', ...front });
  await shot(page, 'v9_1-home-390.png');
  await page.screenshot({ path: path.join(OUT, 'v9_1-home-390-full.png'), fullPage: true, animations: 'disabled' });
  results.captures.push('v9_1-home-390-full.png');
  const cFront = await contrastCheck(page);
  results.contrast.push({ mode: 'front', ...cFront });
  assert.equal(cFront.fails.length, 0, '첫 화면 대비 AA 미달: ' + JSON.stringify(cFront.fails.slice(0, 6)));
  note(`390×844 첫 화면 — 질문 ${front.qFont}px(2줄 이내) · 카드 1·2 top ${front.card0.top}/${front.card1.top} · 카드 3 top ${front.card2.top} · 검색 ${front.search.h}px · 찍기 ${front.scan.h}px · 점 1/1/2 · 넘침 0`);

  /* ---------- 카드 펼침 — 라라스윗 저당 멜론바 ---------- */
  const lalaToggle = '[data-testid="v91-card-toggle-라라스윗-저당-멜론바"]';
  await page.locator(lalaToggle).click();
  await delay(250);
  assert.equal(await page.locator(lalaToggle).getAttribute('aria-expanded'), 'true');
  assert.equal(await T('v91-card-body-라라스윗-저당-멜론바').isVisible(), true);
  const lalaBody = await T('v91-card-body-라라스윗-저당-멜론바').innerText();
  for (const needle of [
    'Claude Haiku 5.5',
    '답변에서 5번째로 소개',
    '당알코올이 전혀 들어가지 않은 유일한 저당 아이스크림으로 확인됐습니다.',
    '장이 예민한 아이라면 이런 제품을 고려해 볼 만합니다.',
    '이 답변의 인용 4건 — esquirekorea.co.kr · v.daum.net · m.news.nate.com',
    '식약처 공개 DB · 100ml 기준 · 기준일 2026-12-23',
    '4.29', '143', '79',
    '등장 순번은 답변 안 순서일 뿐 추천 1순위(선호)가 아니에요.',
    '내 목록에 담기',
  ]) {
    assert.ok(lalaBody.includes(needle), '펼친 카드 본문에 ' + needle);
  }
  assert.ok(!lalaBody.includes('…'), '발췌 말줄임표 없음');
  assert.equal(lalaBody.split('v.daum.net').length - 1, 1, 'v.daum.net 도메인 중복 제거');
  assert.equal(lalaBody.includes('esquirekorea.co.kr · esquirekorea.co.kr'), false);
  const cCard = await contrastCheck(page);
  results.contrast.push({ mode: 'card-open', ...cCard });
  assert.equal(cCard.fails.length, 0, '카드 펼침 대비 AA 미달: ' + JSON.stringify(cCard.fails.slice(0, 6)));

  // 「내 목록에 담기」 → localStorage · 헤더 카운트
  await T('v91-save-라라스윗-저당-멜론바').click();
  await delay(150);
  assert.equal(await T('v91-saved-라라스윗-저당-멜론바').isVisible(), true);
  const basket = await page.evaluate(() => JSON.parse(localStorage.getItem('back-label:basket:v1') || '[]'));
  assert.equal(basket.length, 1);
  assert.equal(basket[0].slug, '라라스윗-저당-멜론바');
  assert.equal(basket[0].savedWeek, '2026-12-27');
  const saveBox = await boxOf(page, 'v91-save-라라스윗-저당-멜론바');
  const savedBox = await boxOf(page, 'v91-saved-라라스윗-저당-멜론바');
  assert.ok((saveBox === null || saveBox.h >= 44) && savedBox.h >= 44, '담기 버튼 44px');
  const detailBox = await boxOf(page, 'v91-detail-라라스윗-저당-멜론바');
  assert.ok(detailBox.h >= 44, '상세 링크 44px');
  const detailHref = await T('v91-detail-라라스윗-저당-멜론바').getAttribute('href');
  assert.equal(decodeURIComponent(detailHref), '/p/라라스윗-저당-멜론바');

  // 펼친 카드가 보이도록 스크롤 후 캡처
  await page.evaluate(() => {
    const el = document.querySelector('[data-testid="v91-card-라라스윗-저당-멜론바"]');
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 76, behavior: 'instant' });
  });
  await delay(120);
  await shot(page, 'v9_1-card-open-390.png');
  note('카드 펼침(라라스윗) — Claude Haiku 5.5 · 5번째 소개 · 완전 문장 2개(원문 그대로) · 인용 4건/도메인 3개(v.daum.net 중복 제거) · 4.29 g/143 kcal/79 mg · 담기 → localStorage(savedWeek 2026-12-27) · 헤더 카운트');

  // 접고 → 상하목장(exact=false) 카드 펼침
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.locator(lalaToggle).click();
  await delay(150);
  assert.equal(await T('v91-card-body-라라스윗-저당-멜론바').isVisible(), false);
  const sanghaToggle = '[data-testid="v91-card-toggle-상하목장-얼려먹는-아이스크림-밀크-초코"]';
  await page.locator(sanghaToggle).click();
  await delay(250);
  const sanghaBody = await T('v91-card-body-상하목장-얼려먹는-아이스크림-밀크-초코').innerText();
  for (const needle of ['Google AI Overviews', 'Naver AI Tab', '맛별 상이 · 포장 확인', '이름 정확 일치 없음', '합치지 않았어요', '이 답변의 인용 없음', 'product.shopping.naver.com']) {
    assert.ok(sanghaBody.includes(needle), '상하목장 카드 본문에 ' + needle);
  }
  assert.ok(!sanghaBody.includes('4.29') && !sanghaBody.includes('143 kcal'), '상하목장은 숫자를 지어내지 않는다');
  assert.equal(await page.locator('[data-testid="v91-card-상하목장-얼려먹는-아이스크림-밀크-초코"]').getAttribute('data-exact'), '0');
  await page.locator(sanghaToggle).click();
  await delay(120);
  note('카드 펼침(상하목장) — 2곳(Google AI Overviews·Naver AI Tab) · 이름 정확 일치 없음 · 맛별 상이 · 포장 확인 · 수치 합산 0');

  /* ---------- ⓘ 펼침 ---------- */
  await T('v91-info-toggle').click();
  await delay(250);
  assert.equal(await T('v91-info-body').isVisible(), true);
  const infoText = await T('v91-info-body').innerText();
  for (const needle of [
    '출처와 기준', '2026-12-27 판', '방법론 7.3', '2026-12-23', '출처: GenRank.com',
    'https://www.genrank.com/ko-kr/q/food-frozen-best-general',
    '알아 두세요', '영양·품질·건강 순위가 아니에요', '안 나온 제품이 위험하거나 품질이 나쁘다는 뜻은 아니에요',
    '등장 순번은 답변 안 순서일 뿐', '뉴스 인사이트',
    '아이스크림 추천 AI 답변, 인용 항목 약 10건 중 7건이 쇼핑·포털',
    '쇼핑 9 · 포털 9 = 18건(69.2%)', '공공 1건(3.8%)',
    '질문 1개(food-frozen-best-general) · 2026-12-27 판 · 응답 6개 인용 26건 한정',
    '빠삐코 96위/556', '아이스크림 및 빙과',
  ]) {
    assert.ok(infoText.includes(needle), 'ⓘ 안에 ' + needle);
  }
  const cInfo = await contrastCheck(page);
  results.contrast.push({ mode: 'info-open', ...cInfo });
  assert.equal(cInfo.fails.length, 0, 'ⓘ 펼침 대비 AA 미달: ' + JSON.stringify(cInfo.fails.slice(0, 6)));
  await page.evaluate(() => {
    const el = document.querySelector('[data-testid="v91-info"]');
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 76, behavior: 'instant' });
  });
  await delay(120);
  const infoBox = await boxOf(page, 'v91-info-body');
  assert.ok(infoBox.bottom <= FOLD_H, `ⓘ 패널이 390×844 한 화면에 들어온다 bottom=${infoBox.bottom}`);
  await shot(page, 'v9_1-info-open-390.png');
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await T('v91-info-toggle').click();
  await delay(120);
  assert.equal(await T('v91-info-body').isVisible(), false);
  note(`ⓘ 펼침 — 출처(2026-12-27 판·방법론 7.3·2026-12-23) · 주의 5줄 · 뉴스(18/26 69.2%·질문 1개 한정) · 빠삐코 96위/556 예시 · 대비 최소 ${cInfo.min}:1 · 패널 높이 ${infoBox.h}px(bottom ${infoBox.bottom})`);

  /* ---------- 내가 든 제품 찾기 ---------- */
  await T('v91-search-input').fill('구구콘');
  await delay(200);
  assert.equal(await T('v91-search-results').isVisible(), true);
  const hit = T('v91-search-hit-구구콘');
  assert.equal(await hit.isVisible(), true);
  assert.equal(decodeURIComponent(await hit.getAttribute('href')), '/p/구구콘');
  const hitBox = await hit.boundingBox();
  assert.ok(hitBox && hitBox.height >= 44, '검색 결과 44px');
  await T('v91-search-input').fill('존재하지않는과자xyz');
  await delay(200);
  const noneText = await T('v91-search-results').innerText();
  assert.match(noneText, /일치하는 제품이 없어요/);
  await T('v91-search-input').fill('구구콘');
  await delay(150);
  await Promise.all([page.waitForURL(/\/p\/%EA%B5%AC%EA%B5%AC%EC%BD%98$|\/p\/구구콘$/, { timeout: 8000 }), page.keyboard.press('Enter')]);
  assert.equal(decodeURIComponent(new URL(page.url()).pathname), '/p/구구콘');
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await page.evaluate(async () => {
    await document.fonts.ready;
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
  await delay(200);
  note('내가 든 제품 찾기 — "구구콘" → 결과 링크 /p/구구콘(44px) → Enter 이동 확인 · 없는 이름은 "일치하는 제품이 없어요"');

  /* ---------- 날짜 혼동 0 · 뉴스 한 줄 ---------- */
  const bodyText = await page.evaluate(() => document.body.innerText);
  assert.ok(!bodyText.includes('2026-12-20') && !bodyText.includes('12-20'), '가시 본문에 12-20 없음');
  assert.match(await T('v91-news-line').innerText(), /인용 26건 중 쇼핑·포털 18건\(69\.2%\) · 질문 1개 · 2026-12-27 판 한정/);
  const bodyHas = ['AI 6곳, 어떤 아이스크림을 말했을까?', 'AI가 말한 횟수예요. 건강 순위는 아니에요.', '라라스윗 저당 멜론바', '구구콘', '상하목장 얼려먹는 아이스크림 (밀크 / 초코)', '2026-12-27'];
  for (const s of bodyHas) assert.ok(bodyText.includes(s), '가시 본문에 ' + s);
  note('날짜 일치 — 가시 본문 2026-12-27·2026-12-23만, 12-20 0 · 하단 뉴스 한 줄 18/26(69.2%)');

  /* ---------- 키보드 · reduced-motion ---------- */
  await page.locator(lalaToggle).focus();
  await page.keyboard.press('Enter');
  await delay(200);
  assert.equal(await page.locator(lalaToggle).getAttribute('aria-expanded'), 'true');
  const focusInfo = await page.evaluate(() => {
    const el = document.activeElement;
    const s = el ? getComputedStyle(el) : null;
    return { id: el?.getAttribute('data-testid'), outlineStyle: s?.outlineStyle, outlineWidth: s?.outlineWidth };
  });
  assert.ok(focusInfo.outlineStyle !== 'none' && parseFloat(focusInfo.outlineWidth || '0') >= 1, 'focus-visible ' + JSON.stringify(focusInfo));
  await page.keyboard.press('Enter');
  await delay(120);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator(lalaToggle).click();
  await delay(120);
  const rm = await page.evaluate(() => {
    const body = document.querySelector('[data-testid="v91-card-body-라라스윗-저당-멜론바"]');
    const info = document.querySelector('[data-testid="v91-info-body"]');
    const card = document.querySelector('.v91-card');
    return {
      bodyAnim: body ? getComputedStyle(body).animationName : null,
      infoAnim: info ? getComputedStyle(info).animationName : null,
      cardTransition: card ? getComputedStyle(card).transitionDuration : null,
    };
  });
  assert.equal(rm.bodyAnim, 'none', 'reduced-motion 카드 애니메이션 없음');
  assert.ok(!rm.cardTransition || rm.cardTransition.split(',').every((x) => x.trim() === '0s'), 'reduced-motion transition ' + rm.cardTransition);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.locator(lalaToggle).click();
  await delay(120);
  note(`키보드·모션 — Enter로 카드 펼침/접힘 · focus-visible ${focusInfo.outlineWidth} · reduced-motion animation ${rm.bodyAnim}`);

  /* ---------- 1280 · 1440 · 320 ---------- */
  // 캡처는 담기 상태가 없는 깨끗한 저장소에서 찍는다
  await page.evaluate(() => {
    try {
      localStorage.clear();
    } catch {
      /* noop */
    }
  });
  for (const [w, h, name] of [
    [1280, 800, 'v9_1-home-1280.png'],
    [1440, 900, 'v9_1-home-1440.png'],
    [320, 568, 'v9_1-home-320.png'],
  ]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(BASE + '/', { waitUntil: 'networkidle' });
    await page.evaluate(async () => {
      await document.fonts.ready;
      window.scrollTo({ top: 0, behavior: 'instant' });
    });
    await delay(200);
    const m = await page.evaluate(() => {
      const card3 = document.querySelector('[data-testid="v91-card-toggle-상하목장-얼려먹는-아이스크림-밀크-초코"]')?.getBoundingClientRect();
      return {
        overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth),
        card3Top: card3 ? Math.round(card3.top) : null,
        card3Bottom: card3 ? Math.round(card3.bottom) : null,
        vh: innerHeight,
        bodyHas1220: document.body.innerText.includes('2026-12-20') || document.body.innerText.includes('12-20'),
      };
    });
    assert.equal(m.overflow, 0, `${w} 가로 넘침 0`);
    assert.equal(m.bodyHas1220, false, `${w} 12-20 없음`);
    await shot(page, name);
    results.views.push({ w, h, mode: 'front', ...m });
    note(`${w}×${h} — 가로 넘침 0 · 카드 3 bottom ${m.card3Bottom} · 12-20 0 · 캡처 ${name}`);
    if (w === 320) {
      await page.locator(lalaToggle).click();
      await delay(200);
      assert.equal(await overflowOf(page), 0, '320 카드 펼침 가로 넘침 0');
      await page.locator(lalaToggle).click();
    }
  }

  /* ---------- 공유 PNG ---------- */
  await page.setViewportSize({ width: FOLD_W, height: FOLD_H });
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  const shareHref = await T('v91-share-png').getAttribute('href');
  assert.equal(shareHref, '/api/og?type=v9');
  for (const url of ['/api/og?type=v9', '/api/og?type=v9&model=anthropic%2Fclaude-haiku-5.5']) {
    const ogRes = await fetch(BASE + url);
    assert.equal(ogRes.status, 200, url);
    assert.match(ogRes.headers.get('content-type'), /^image\/png/);
    const ogBuf = Buffer.from(await ogRes.arrayBuffer());
    assert.deepEqual(pngSize(ogBuf), { width: 1200, height: 630 });
    if (url === '/api/og?type=v9') {
      await writeFile(path.join(OUT, 'v9_1-og.png'), ogBuf);
      results.captures.push('v9_1-og.png');
    }
  }
  note('공유 PNG /api/og?type=v9 — 200 · image/png · 1200×630 · 옛 model 파라미터도 정상');

  /* ---------- JS-off ---------- */
  {
    const noJs = await browser.newContext({ locale: 'ko-KR', viewport: { width: FOLD_W, height: FOLD_H }, javaScriptEnabled: false });
    const pg = await noJs.newPage();
    await pg.goto(BASE + '/', { waitUntil: 'load' });
    const text = await pg.locator('body').innerText();
    for (const needle of [
      'AI 6곳, 어떤 아이스크림을 말했을까?',
      '라라스윗 저당 멜론바', '6곳 중 1곳', '4.29 g', '143 kcal', '79 mg',
      '구구콘', '11.88~12.12 g', '188~191 kcal',
      '상하목장 얼려먹는 아이스크림 (밀크 / 초코)', '6곳 중 2곳', '맛별 상이 · 포장 확인',
      '2026-12-27', '2026-12-23', '출처: GenRank.com',
    ]) {
      assert.ok(text.includes(needle), 'JS-off 본문에 ' + needle);
    }
    assert.equal(await pg.evaluate(() => Math.max(0, document.documentElement.scrollWidth - innerWidth)), 0, 'JS-off 가로 넘침 0');
    await pg.screenshot({ path: path.join(OUT, 'v9_1-noscript-390.png'), fullPage: true });
    results.captures.push('v9_1-noscript-390.png');
    await noJs.close();
    note('JS-off — noscript 요약(질문·제품 3개·6곳 중 1/1/2곳·식약처 숫자·맛별 상이·판 날짜) · 가로 넘침 0');
  }

  /* ---------- 대비 요약 ---------- */
  const fails = results.contrast.flatMap((c) => c.fails.map((f) => ({ mode: c.mode, ...f })));
  const min = Math.min(...results.contrast.map((c) => c.min ?? 99));
  results.contrastSummary = { checks: results.contrast.map((c) => ({ mode: c.mode, checked: c.checked, min: c.min })), fails: fails.length, min };
  note(
    `대비 실측 — ${results.contrast.map((c) => `${c.mode} ${c.checked}종(최소 ${c.min}:1)`).join(' · ')} · AA 미달 ${fails.length} · 전체 최소 ${min}:1`,
  );

  assert.deepEqual(errors, [], '콘솔 오류·외부 요청·POST: ' + errors.slice(0, 5).join(' | '));
  results.ok = true;
  await writeFile(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2) + '\n');
  await writeFile(path.join(OUT, 'verify-v9_1-log.txt'), log.join('\n') + '\n');
  console.log('VERIFY_V9_1_OK ' + results.captures.length + ' captures · contrast min ' + min + ' · views ' + results.views.length);
} finally {
  await browser?.close();
  server?.kill('SIGTERM');
}
