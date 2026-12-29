#!/usr/bin/env node
/**
 * v10 검증 — 로컬 프로덕션 빌드에서 실제 화면·API·접근성을 확인하고 캡처를 남긴다.
 *   npm run build && npm run verify:v10
 *
 * 확인 항목
 *  - 보존: 기존 경로 + /compare + /c/{6개} 200 · /p 1,413 링크 · sitemap 1,484 · canonical · /api/genrank/entity/빠삐코 96위/556
 *  - SSR 홈: 「이 질문에서 AI가 말한 24개 중 3개를 먼저 보여 드려요」 · 「이름 일치 2 · 최다 언급 묶음 1」 · 「나머지 21개 모두 보기」
 *            · 100ml당 · 포장 1개 분량 아님 · AI 경고 · 두 맛 묶음 안내+뒷면 찍기/맛별 검색 · 전체 24개 목록 · v10.0 · 12-20 잔재 0
 *  - /c/snack: 「AI 6곳, 어떤 과자를 말했을까?」 · 49개 중 3개 · 이름 일치 8개 중 많이 언급된 순 3 · 2026-12-20 판(라벨)
 *  - 390×844: 카드 펼침(AI 경고 → 원문 → 인용 → 영양 → 담기/비교) · 맛 묶음 카드(숫자 0·버튼) · 맛별 검색 → 검색창 채움
 *             · 카테고리 칩 전환 · /compare 두 제품 막대 + 내 아이 기준 저장·하이라이트 · ⓘ 부모용 3줄 요약 먼저
 *  - 1280×800 · 1440×900 · 320×568 · 195×422(390의 200% 확대 근사): 가로 넘침 0
 *  - 대비 ≥ 4.5:1(큰 글자 3:1) · 터치 ≥ 44px · 키보드 Enter · prefers-reduced-motion · JS-off 기본 정보
 *  - 공유 PNG 1200×630 · 캡처 docs/screenshots-v10/
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.PLAYWRIGHT_BROWSERS_PATH = process.env.PLAYWRIGHT_BROWSERS_PATH || '/workspace/.cache/pw-browsers';
{
  const { existsSync } = await import('node:fs');
  const libs = '/workspace/.cache/pw-libs/usr/lib/x86_64-linux-gnu';
  if (existsSync(libs) && !(process.env.LD_LIBRARY_PATH || '').includes(libs)) {
    process.env.LD_LIBRARY_PATH = [libs, process.env.LD_LIBRARY_PATH].filter(Boolean).join(':');
  }
}
const { chromium } = await import('playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.env.V10_OUT || path.join(ROOT, 'docs/screenshots-v10');
const PORT = process.env.PORT || '3193';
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
    const routes = [
      '/p', '/scan', '/basket', '/facts', '/states', '/verify', '/compare',
      '/q/food-frozen-best-general', '/p/' + encodeURIComponent('빠삐코'),
      '/c/icecream', '/c/snack', '/c/jelly', '/c/juice', '/c/rice-snack', '/c/low-sugar',
    ];
    for (const p of routes) {
      const r = await fetch(BASE + p);
      assert.equal(r.status, 200, '경로 ' + p);
    }
    const pHtml = await (await fetch(BASE + '/p')).text();
    const productLinks = new Set([...pHtml.matchAll(/href="\/p\/([^"?#]+)"/g)].map((m) => decodeURIComponent(m[1])));
    assert.equal(productLinks.size, 1413, '/p 제품 링크 1,413개');
    const smText = await (await fetch(BASE + '/sitemap.xml')).text();
    const urls = (smText.match(/<loc>/g) || []).length;
    assert.equal(urls, 1413 + 57 + 14, 'sitemap URL = 제품 1413 + 질문 57 + 정적 14(홈·facts·p·compare·basket·scan·states·verify·c×6)');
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

    const rq = await (await fetch(BASE + '/api/genrank/food-frozen-best-general')).json();
    assert.equal(rq.week, '2026-12-27');
    assert.equal(rq.rows.length, 6);
    assert.equal(rq.rows.reduce((n, row) => n + row.citations.length, 0), 26);
    note('보존 회귀 — 기존 8경로 + /compare + /c 6개 200 · /p 1,413 · sitemap 1,484 · canonical · entity/빠삐코 96위/556 · results 6모델·인용 26건');
  }

  /* ---------------- SSR HTML (홈) ---------------- */
  {
    const res = await fetch(BASE + '/');
    assert.equal(res.status, 200);
    const html = await res.text();
    for (const needle of [
      'AI 6곳, 어떤 아이스크림을 말했을까?',
      'AI가 말한 횟수예요. 건강 순위는 아니에요.',
      '이 질문에서 AI가 말한',
      '24개 중',
      '이름 일치 2 · 최다 언급 묶음 1',
      'data-testid="v91-all-entities"',
      '내가 든 제품 찾기',
      '뒷면 찍기',
      '라라스윗 저당 멜론바',
      '구구콘',
      '상하목장 얼려먹는 아이스크림 (밀크 / 초코)',
      '6곳 중 1곳',
      '6곳 중 2곳',
      '4.29',
      '143',
      '11.88~12.12',
      '188~191',
      '100ml당 · 포장 1개 분량 아님',
      '맛별 상이 · 포장 확인',
      '두 맛을 묶어 말했어요. 포장에서 맛을 확인해 주세요',
      '맛별 검색',
      'Claude Haiku 5.5만',
      'Google AI Overviews·Naver AI Tab',
      'AI 답변 원문이에요. 당알코올·건강 관련 주장은 확인하지 않았어요.',
      '2026-12-27',
      '방법론',
      '7.3',
      '2026-12-23',
      '출처: GenRank.com',
      'https://www.genrank.com/ko-kr/q/food-frozen-best-general',
      '69.2%', '질문 1개', 'food-frozen-best-general',
      'data-testid="v91-noscript"', 'data-testid="v91-info-body"', 'data-testid="v91-search-input"', 'data-testid="v91-scan"',
      'data-testid="v10-chips"', 'data-testid="v10-chip-snack"', 'data-testid="v91-tldr"', '부모용 3줄 요약',
      'data-testid="v91-date-labels"', 'GenRank 판', '식약처 DB 기준일',
      'Claude Haiku 5.5', 'Naver AI Tab', 'Google AI Overviews',
      '당알코올이 전혀 들어가지 않은 유일한 저당 아이스크림으로 확인됐습니다.',
      'esquirekorea.co.kr · v.daum.net · m.news.nate.com',
      '아이스크림 및 빙과',
      'aria-label="6곳 중 1곳 언급. 말한 모델: Claude Haiku 5.5. 언급 안 함:',
    ]) {
      assert.ok(html.includes(needle), 'SSR 홈에 ' + needle);
    }
    // 전체 24개 목록이 SSR DOM에 있다(접힘 details 안)
    const entityRows = (html.match(/data-testid="v91-entity-row-\d+"/g) || []).length;
    assert.equal(entityRows, 24, '전체 엔티티 목록 24행');
    const selectedRows = (html.match(/data-testid="v91-entity-row-\d+" data-selected="1"/g) || []).length;
    assert.equal(selectedRows, 3, '먼저 보여 줄 3행 표시');
    for (const name of ['빙그레 붕어싸만코 저당', '따옴바', '깐도리', '찰떡아이스', '쫀득찹쌀떡 초코밀크향']) {
      assert.ok(html.includes(name), '전체 목록에 ' + name);
    }
    for (const bad of ['뒷면 떼기', '0/6', '단순 개선으로 해석하지 않습니다', '특정 제품의 근거로 귀속하지 않습니다', '불러오는 중', '3주 연속', '2026-12-20', '12-20', 'v8.2', '8956e17']) {
      assert.ok(!html.includes(bad), '홈 HTML 금지 문구 ' + bad);
    }
    const footerStart = html.indexOf('<footer');
    const footer = html.slice(footerStart, html.indexOf('</footer>', footerStart));
    assert.ok(!footer.includes('2026-12-20') && !footer.includes('v8.2'), '푸터에 12-20·v8.2 없음');
    const cardsAt = html.indexOf('v91-cards');
    const newsAt = html.indexOf('v91-news-line');
    const cardsHtml = html.slice(cardsAt, newsAt);
    assert.ok(!cardsHtml.includes('빠삐코'), '카드 영역에 빠삐코 없음(ⓘ 예시로만)');
    note('SSR 홈 — 24개 중 3개 · 선정 기준 · 전체 24행(3행 선택 표시) · 100ml당 · AI 경고 · 맛 묶음+버튼 · 부모용 3줄 요약 · 날짜 3종 라벨 · 12-20/v8.2 0');
  }

  /* ---------------- SSR HTML (/c/snack · /verify · /states) ---------------- */
  {
    const snack = await (await fetch(BASE + '/c/snack')).text();
    for (const needle of [
      'AI 6곳, 어떤 과자를 말했을까?',
      'data-category="snack"',
      '49개 중',
      '이름 일치 8개 중 많이 언급된 순 3',
      'GenRank 판 2026-12-20',
      '방법론 7.2',
      '99칼로리칩 오리지널',
      'v91-entity-row-48',
      'v91-snapshot-note',
      '2026-12-27 판(방법론 7.3) 실측',
    ]) {
      assert.ok(snack.includes(needle), '/c/snack에 ' + needle);
    }
    const verify = await (await fetch(BASE + '/verify')).text();
    for (const needle of ['v10.0', '배포 전', 'GenRank 판', '방법론', '식약처 DB 기준일', 'force-static', 'verify:v10', 'docs/submission-v10.md', '2026-12-27', '2026-12-20', '2026-12-23']) {
      assert.ok(verify.includes(needle), '/verify에 ' + needle);
    }
    for (const bad of ['v8.2', '8956e17', 'npm test 133']) {
      assert.ok(!verify.includes(bad), '/verify에 ' + bad + ' 없음');
    }
    const states = await (await fetch(BASE + '/states')).text();
    for (const bad of ['v8.2', '8956e17', 'v8_2']) {
      assert.ok(!states.includes(bad), '/states에 ' + bad + ' 없음');
    }
    assert.ok(states.includes('verify:v10'), '/states에 verify:v10');
    note('SSR /c/snack(49개 · 2026-12-20 판·7.2 라벨 · 49행 목록) · /verify(v10.0 · 배포 전 · 날짜 3종) · /states v8.2 잔재 0');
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

  const CONTRAST_SELS = [
    '.v91-kicker', '.v91-q', '.v91-lede', '.v91-info summary', '.v91-info-mark', '.v91-search-label',
    '.v91-search-box input', '.v91-scan-btn', '.v10-chip', '.v10-chip.is-active',
    '.v91-cards-head h2', '.v91-cards-sub', '.v91-selection-basis',
    '.v91-card-name', '.v91-card-count', '.v91-card-view', '.v91-dot-label', '.v91-num small', '.v91-num b', '.v91-num b i',
    '.v91-basis-note', '.v91-badge-neutral', '.v91-grouped-note', '.v91-cta', '.v91-cta-scan',
    '.v91-news-line', '.v91-news-line b', '.v91-links a',
    '.v91-all > summary', '.v91-all-count', '.v91-all-note', '.v91-all-name', '.v91-all-meta', '.v91-all-link',
    '.v91-body-k', '.v91-quote-warn', '.v91-m-head b', '.v91-m-head span', '.v91-quote', '.v91-cites', '.v91-note',
    '.v91-db-head', '.v91-db-grid dt', '.v91-db-grid dd', '.v91-db-grid small', '.v91-db-none', '.v91-db-none b',
    '.v91-db-unit', '.v91-db-note', '.v91-save', '.v91-saved', '.v91-compare-btn', '.v91-detail',
    '.v91-info-body', '.v91-info-body h2', '.v91-info-body p', '.v91-info-body li', '.v91-info-url a',
    '.v91-tldr li', '.v91-date-list li', '.v91-info-foot', '.v91-info-foot a',
    '.v91-search-results li b', '.v91-search-results li span', '.v91-hit-compare',
    '.v91-profile-hint', '.v91-search-msg',
    '.v10-kicker', '.v10-title', '.v10-lead', '.v10-profile h2', '.v10-profile-note', '.v10-check', '.v10-line-field',
    '.v10-field', '.v10-profile-hint', '.v10-save', '.v10-status', '.v10-compare h2', '.v10-item-name', '.v10-item-meta',
    '.v10-remove', '.v10-empty', '.v10-to-home', '.v10-warn', '.v10-table', '.v10-basis-line', '.v10-row-head b',
    '.v10-row-head span', '.v10-bar-name', '.v10-bar-val', '.v10-low-tag', '.v10-note', '.v10-foot',
  ];

  const contrastCheck = (pg) =>
    pg.evaluate((sels) => {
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
    }, CONTRAST_SELS);

  const overflowOf = (pg) => pg.evaluate(() => Math.max(0, document.documentElement.scrollWidth - innerWidth));
  const boxOf = (pg, id) =>
    pg.evaluate((tid) => {
      const el = document.querySelector(`[data-testid="${tid}"]`);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height), w: Math.round(r.width), visible: r.width > 0 && r.height > 0 };
    }, id);
  const scrollToTestId = (pg, tid, offset = 76) =>
    pg.evaluate(
      ([t, o]) => {
        const el = document.querySelector(`[data-testid="${t}"]`);
        if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - o, behavior: 'instant' });
      },
      [tid, offset],
    );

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
      chips: [...document.querySelectorAll('.v10-chip')].map((c) => ({
        key: c.getAttribute('data-testid'),
        text: c.textContent?.trim(),
        active: c.getAttribute('aria-current') === 'page',
        h: Math.round(c.getBoundingClientRect().height),
      })),
      search: b('[data-testid="v91-search-input"]'),
      scan: b('[data-testid="v91-scan"]'),
      cardsTitle: document.querySelector('[data-testid="v91-cards-title"]')?.textContent?.replace(/\s+/g, ' ').trim(),
      cardsSub: document.querySelector('[data-testid="v91-cards-sub"]')?.textContent?.replace(/\s+/g, ' ').trim(),
      allToggle: document.querySelector('[data-testid="v91-all-toggle"]')?.textContent?.replace(/\s+/g, ' ').trim(),
      cards: [...document.querySelectorAll('.v91-card')].map((c) => ({
        slug: c.getAttribute('data-testid'),
        exact: c.getAttribute('data-exact'),
        grouped: c.getAttribute('data-grouped'),
        mentions: c.getAttribute('data-mentions'),
        dots: c.querySelectorAll('.v91-dots i').length,
        dotsOn: c.querySelectorAll('.v91-dots i.is-on').length,
        dotsLabel: c.querySelector('.v91-dots')?.getAttribute('aria-label'),
        modelLabel: c.querySelector('.v91-dot-label')?.textContent?.trim(),
        count: c.querySelector('.v91-card-count')?.textContent?.trim(),
        name: c.querySelector('.v91-card-name')?.textContent?.trim(),
        basisNote: c.querySelector('.v91-basis-note')?.textContent?.trim() || null,
        badge: c.querySelector('.v91-badge-neutral')?.textContent?.trim() || null,
        groupedNote: c.querySelector('.v91-grouped-note')?.textContent?.trim() || null,
        ctas: [...c.querySelectorAll('.v91-card-head .v91-cta')].map((x) => x.textContent?.trim()),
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
  assert.equal(front.chips.length, 6, '간식 카테고리 칩 6개');
  assert.ok(front.chips.every((c) => c.h >= 44), '칩 터치 44px');
  assert.deepEqual(front.chips.map((c) => c.text), ['아이스크림', '과자', '젤리', '과일주스', '떡뻥·쌀과자', '저당 아이스크림']);
  assert.deepEqual(front.chips.map((c) => c.active), [true, false, false, false, false, false]);
  assert.match(front.cardsTitle, /이 질문에서 AI가 말한 24개 중 3개를 먼저 보여 드려요/);
  assert.match(front.cardsSub, /이름 일치 2 · 최다 언급 묶음 1 · GenRank 판 2026-12-27 · 방법론 7\.3/);
  assert.match(front.allToggle, /나머지 21개 모두 보기/);
  assert.equal(front.cards.length, 3);
  assert.deepEqual(front.cards.map((c) => c.mentions), ['1', '1', '2']);
  assert.deepEqual(front.cards.map((c) => c.exact), ['1', '1', '0']);
  assert.deepEqual(front.cards.map((c) => c.dots), [6, 6, 6]);
  assert.deepEqual(front.cards.map((c) => c.dotsOn), [1, 1, 2]);
  assert.deepEqual(front.cards.map((c) => c.count), ['6곳 중 1곳', '6곳 중 1곳', '6곳 중 2곳']);
  assert.deepEqual(front.cards.map((c) => c.name), ['라라스윗 저당 멜론바', '구구콘', '상하목장 얼려먹는 아이스크림 (밀크 / 초코)']);
  assert.deepEqual(front.cards.map((c) => c.modelLabel), ['Claude Haiku 5.5만', 'Naver AI Tab만', 'Google AI Overviews·Naver AI Tab']);
  for (const c of front.cards) {
    assert.ok(c.dotsLabel && c.dotsLabel.includes('곳 중') && c.dotsLabel.includes('언급 안 함'), '점 aria-label 모델명 포함: ' + c.dotsLabel);
  }
  assert.deepEqual(front.cards.map((c) => c.basisNote), ['100ml당 · 포장 1개 분량 아님', '100ml당 · 포장 1개 분량 아님', null]);
  assert.equal(front.cards[2].badge, '두 맛 묶음 · 확인 필요');
  assert.equal(front.cards[2].groupedNote, '두 맛을 묶어 말했어요. 포장에서 맛을 확인해 주세요');
  assert.deepEqual(front.cards[2].ctas, ['뒷면 찍기', '맛별 검색']);
  assert.ok(front.search.h >= 44 && front.scan.h >= 44 && front.infoToggle.h >= 44, '터치 44px');
  results.views.push({ w: 390, h: 844, mode: 'front', ...front });
  await shot(page, 'v10-home-390.png');
  await page.screenshot({ path: path.join(OUT, 'v10-home-390-full.png'), fullPage: true, animations: 'disabled' });
  results.captures.push('v10-home-390-full.png');
  const cFront = await contrastCheck(page);
  results.contrast.push({ mode: 'front', ...cFront });
  assert.equal(cFront.fails.length, 0, '첫 화면 대비 AA 미달: ' + JSON.stringify(cFront.fails.slice(0, 8)));
  note(`390×844 첫 화면 — 질문 ${front.qFont}px · 칩 6개(44px) · 「24개 중 3개를 먼저 보여 드려요」+「이름 일치 2 · 최다 언급 묶음 1」+「나머지 21개 모두 보기」 · 모델 라벨 「Claude Haiku 5.5만」등 · 100ml당 표시 · 맛 묶음 배지+버튼 · 넘침 0`);

  /* ---------- 나머지 21개 모두 보기 (전체 24개 목록) ---------- */
  await T('v91-all-toggle').click();
  await delay(200);
  const allInfo = await page.evaluate(() => {
    const el = document.querySelector('[data-testid="v91-all-entities"]');
    const rows = [...document.querySelectorAll('.v91-all-row')];
    return {
      open: el?.hasAttribute('open'),
      rows: rows.length,
      selected: document.querySelectorAll('.v91-all-row.is-selected').length,
      text: el?.textContent?.replace(/\s+/g, ' ').trim().slice(0, 400),
      overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth),
    };
  });
  assert.equal(allInfo.open, true);
  assert.equal(allInfo.rows, 24, '전체 목록 24행');
  assert.equal(allInfo.selected, 3);
  assert.match(allInfo.text, /총 25회 언급/);
  assert.equal(allInfo.overflow, 0, '전체 목록 펼침 넘침 0');
  await scrollToTestId(page, 'v91-all-entities');
  await delay(120);
  await shot(page, 'v10-all-open-390.png');
  await T('v91-all-toggle').click();
  await delay(120);
  note('나머지 21개 모두 보기 — details 펼침 시 전체 24행(선택 3행 표시) · "총 25회 언급" · 넘침 0 · 캡처 v10-all-open-390.png');

  /* ---------- 카드 펼침 — 라라스윗 저당 멜론바 ---------- */
  const lalaToggle = '[data-testid="v91-card-toggle-라라스윗-저당-멜론바"]';
  await page.locator(lalaToggle).click();
  await delay(250);
  assert.equal(await page.locator(lalaToggle).getAttribute('aria-expanded'), 'true');
  assert.equal(await T('v91-card-body-라라스윗-저당-멜론바').isVisible(), true);
  const lalaBody = await T('v91-card-body-라라스윗-저당-멜론바').innerText();
  for (const needle of [
    'AI 답변 원문이에요. 당알코올·건강 관련 주장은 확인하지 않았어요.',
    'Claude Haiku 5.5',
    '답변에서 5번째로 소개',
    '당알코올이 전혀 들어가지 않은 유일한 저당 아이스크림으로 확인됐습니다.',
    '장이 예민한 아이라면 이런 제품을 고려해 볼 만합니다.',
    '이 답변의 인용 4건 — esquirekorea.co.kr · v.daum.net · m.news.nate.com',
    '식약처 공개 DB · 100ml당 · 기준일 2026-12-23',
    '4.29', '143', '79',
    '100ml당 · 포장 1개 분량 아님',
    '등장 순번은 답변 안 순서일 뿐 추천 1순위(선호)가 아니에요.',
    '내 목록에 담기',
    '비교 담기',
  ]) {
    assert.ok(lalaBody.includes(needle), '펼친 카드 본문에 ' + needle);
  }
  // 경고 문구가 인용 블록보다 먼저
  const warnIdx = lalaBody.indexOf('AI 답변 원문이에요.');
  const quoteIdx = lalaBody.indexOf('당알코올이 전혀 들어가지 않은');
  assert.ok(warnIdx >= 0 && warnIdx < quoteIdx, 'AI 경고가 인용 바로 위');
  assert.ok(!lalaBody.includes('…'), '발췌 말줄임표 없음');
  assert.equal(lalaBody.split('v.daum.net').length - 1, 1, 'v.daum.net 도메인 중복 제거');
  const cCard = await contrastCheck(page);
  results.contrast.push({ mode: 'card-open', ...cCard });
  assert.equal(cCard.fails.length, 0, '카드 펼침 대비 AA 미달: ' + JSON.stringify(cCard.fails.slice(0, 8)));

  // 「내 목록에 담기」 → localStorage (기존 기능 보존)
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
  const compareAddBox = await boxOf(page, 'v91-compare-add-라라스윗-저당-멜론바');
  assert.ok(compareAddBox && compareAddBox.h >= 44, '비교 담기 버튼 44px');
  const detailBox = await boxOf(page, 'v91-detail-라라스윗-저당-멜론바');
  assert.ok(detailBox.h >= 44, '상세 링크 44px');

  // 「비교 담기」 → localStorage 비교함 1/2
  await T('v91-compare-add-라라스윗-저당-멜론바').click();
  await delay(150);
  assert.equal(await T('v91-compare-link-라라스윗-저당-멜론바').isVisible(), true);
  const cmp1 = await page.evaluate(() => JSON.parse(localStorage.getItem('back-label:compare:v1') || '[]'));
  assert.equal(cmp1.length, 1);
  assert.equal(cmp1[0].slug, '라라스윗-저당-멜론바');
  assert.equal(cmp1[0].exact, true);
  assert.deepEqual(cmp1[0].sugar, { min: 4.29, max: 4.29 });

  await scrollToTestId(page, 'v91-card-라라스윗-저당-멜론바');
  await delay(120);
  await shot(page, 'v10-card-open-390.png');
  note('카드 펼침(라라스윗) — AI 경고 바로 위 → 완전 문장 2개(원문 그대로) · 인용 4건/도메인 3개 · 4.29 g/143 kcal/79 mg · 100ml당 · 담기(savedWeek 2026-12-27) · 비교 담기(1/2) 44px');

  // 접고 → 상하목장(exact=false) 카드 펼침
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.locator(lalaToggle).click();
  await delay(150);
  assert.equal(await T('v91-card-body-라라스윗-저당-멜론바').isVisible(), false);
  const sanghaToggle = '[data-testid="v91-card-toggle-상하목장-얼려먹는-아이스크림-밀크-초코"]';
  await page.locator(sanghaToggle).click();
  await delay(250);
  const sanghaBody = await T('v91-card-body-상하목장-얼려먹는-아이스크림-밀크-초코').innerText();
  for (const needle of [
    'AI 답변 원문이에요. 당알코올·건강 관련 주장은 확인하지 않았어요.',
    'Google AI Overviews', 'Naver AI Tab', '맛별 상이 · 포장 확인',
    '두 맛을 묶어 말했어요. 포장에서 맛을 확인해 주세요',
    '이름 정확 일치 없음', '이 답변의 인용 없음', 'product.shopping.naver.com',
    '뒷면 찍기', '맛별 검색',
  ]) {
    assert.ok(sanghaBody.includes(needle), '상하목장 카드 본문에 ' + needle);
  }
  assert.ok(!sanghaBody.includes('4.29') && !sanghaBody.includes('143 kcal'), '상하목장은 숫자를 지어내지 않는다');
  const sanghaCard = await page.locator('[data-testid="v91-card-상하목장-얼려먹는-아이스크림-밀크-초코"]');
  assert.equal(await sanghaCard.getAttribute('data-exact'), '0');
  assert.equal(await sanghaCard.getAttribute('data-grouped'), '1');
  const scanHref = await T('v91-scan-상하목장-얼려먹는-아이스크림-밀크-초코').getAttribute('href');
  assert.equal(decodeURIComponent(scanHref), '/scan?product=상하목장-얼려먹는-아이스크림-밀크-초코');

  // 「맛별 검색」 → 검색창에 이름 채우고 결과 표시
  await T('v91-search-again-body-상하목장-얼려먹는-아이스크림-밀크-초코').click();
  await delay(300);
  const searchVal = await T('v91-search-input').inputValue();
  assert.equal(searchVal, '상하목장 얼려먹는 아이스크림');
  assert.equal(await T('v91-search-results').isVisible(), true);
  const searchResText = await T('v91-search-results').innerText();
  assert.ok(searchResText.includes('상하목장 얼려먹는 아이스크림 (밀크 / 초코)'), '맛별 검색 결과에 상하목장 제품');
  assert.equal(await overflowOf(page), 0, '상하목장 펼침 + 검색 결과 넘침 0');
  await T('v91-search-input').fill('');
  await page.locator(sanghaToggle).click();
  await delay(120);
  assert.equal(await T('v91-card-body-상하목장-얼려먹는-아이스크림-밀크-초코').isVisible(), false);
  note('맛 묶음 카드(상하목장) — 중립 배지「두 맛 묶음 · 확인 필요」·「두 맛을 묶어 말했어요. 포장에서 맛을 확인해 주세요」·뒷면 찍기(/scan?product=…)·맛별 검색 → 검색창에 "상하목장 얼려먹는 아이스크림" 채워 결과 표시 · 숫자 0');

  /* ---------- 카테고리 칩 전환 → /c/snack ---------- */
  await Promise.all([page.waitForURL(/\/c\/snack$/, { timeout: 8000 }), T('v10-chip-snack').click()]);
  await page.waitForLoadState('networkidle');
  await page.evaluate(async () => {
    await document.fonts.ready;
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
  await delay(250);
  const snackView = await page.evaluate(() => ({
    url: location.pathname,
    overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth),
    q: document.querySelector('[data-testid="v91-question"]')?.textContent?.trim(),
    title: document.querySelector('[data-testid="v91-cards-title"]')?.textContent?.replace(/\s+/g, ' ').trim(),
    sub: document.querySelector('[data-testid="v91-cards-sub"]')?.textContent?.replace(/\s+/g, ' ').trim(),
    all: document.querySelector('[data-testid="v91-all-toggle"]')?.textContent?.replace(/\s+/g, ' ').trim(),
    names: [...document.querySelectorAll('.v91-card-name')].map((x) => x.textContent?.trim()),
    counts: [...document.querySelectorAll('.v91-card-count')].map((x) => x.textContent?.trim()),
    rows: document.querySelectorAll('.v91-all-row').length,
    active: [...document.querySelectorAll('.v10-chip.is-active')].map((x) => x.textContent?.trim()),
    week: document.querySelector('.v91-home')?.getAttribute('data-week'),
    meth: document.querySelector('.v91-home')?.getAttribute('data-methodology'),
  }));
  assert.equal(snackView.url, '/c/snack');
  assert.equal(snackView.overflow, 0, '카테고리 화면 넘침 0');
  assert.equal(snackView.q, 'AI 6곳, 어떤 과자를 말했을까?');
  assert.match(snackView.title, /이 질문에서 AI가 말한 49개 중 3개를 먼저 보여 드려요/);
  assert.match(snackView.sub, /이름 일치 8개 중 많이 언급된 순 3 · GenRank 판 2026-12-20 · 방법론 7\.2/);
  assert.match(snackView.all, /나머지 46개 모두 보기/);
  assert.deepEqual(snackView.names, ['99칼로리칩 오리지널', '죠리퐁 흑당밀크', '오징어땅콩 미니']);
  assert.deepEqual(snackView.active, ['과자']);
  assert.equal(snackView.rows, 49, '과자 전체 49행');
  assert.equal(snackView.week, '2026-12-20');
  assert.equal(snackView.meth, '7.2');
  const cSnack = await contrastCheck(page);
  results.contrast.push({ mode: 'category-snack', ...cSnack });
  assert.equal(cSnack.fails.length, 0, '카테고리 화면 대비 AA 미달: ' + JSON.stringify(cSnack.fails.slice(0, 8)));
  await shot(page, 'v10-category-switch-390.png');
  results.views.push({ w: 390, h: 844, mode: 'category-snack', ...snackView });
  note(`카테고리 칩 전환(/c/snack) — 「AI 6곳, 어떤 과자를 말했을까?」 · 49개 중 3개(이름 일치 8개 중 많이 언급된 순 3) · 99칼로리칩 오리지널·죠리퐁 흑당밀크·오징어땅콩 미니 · 나머지 46개 · GenRank 판 2026-12-20 · 방법론 7.2 · 49행 · 대비 최소 ${cSnack.min}:1`);

  // 다른 카테고리로 한 번 더 (젤리) → 값이 실제로 바뀐다
  await Promise.all([page.waitForURL(/\/c\/jelly$/, { timeout: 8000 }), T('v10-chip-jelly').click()]);
  await page.waitForLoadState('networkidle');
  const jelly = await page.evaluate(() => ({
    q: document.querySelector('[data-testid="v91-question"]')?.textContent?.trim(),
    title: document.querySelector('[data-testid="v91-cards-title"]')?.textContent?.replace(/\s+/g, ' ').trim(),
    names: [...document.querySelectorAll('.v91-card-name')].map((x) => x.textContent?.trim()),
    rows: document.querySelectorAll('.v91-all-row').length,
  }));
  assert.equal(jelly.q, 'AI 6곳, 어떤 젤리를 말했을까?');
  assert.match(jelly.title, /41개 중 3개를 먼저 보여 드려요/);
  assert.equal(jelly.rows, 41);
  assert.equal(jelly.names[0], '하리보 골드베렌');
  // 아이스크림 칩 → 홈
  await Promise.all([page.waitForURL(BASE + '/', { timeout: 8000 }), T('v10-chip-icecream').click()]);
  await page.waitForLoadState('networkidle');
  assert.equal(await T('v91-question').innerText(), 'AI 6곳, 어떤 아이스크림을 말했을까?');
  note('카테고리 재전환(/c/jelly) — 「어떤 젤리를 말했을까?」 · 41개 중 3개 · 하리보 골드베렌 · 41행 · 칩으로 홈 복귀');

  /* ---------- 구구콘 비교 담기 → /compare ---------- */
  await page.evaluate(async () => {
    await document.fonts.ready;
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
  const guguToggle = '[data-testid="v91-card-toggle-구구콘"]';
  await page.locator(guguToggle).click();
  await delay(250);
  const guguBody = await T('v91-card-body-구구콘').innerText();
  assert.ok(guguBody.includes('11.88~12.12'), '구구콘 범위 숫자');
  assert.ok(guguBody.includes('100ml당 · 포장 1개 분량 아님'));
  assert.ok(guguBody.includes('같은 이름의 공식 행 2건의 값이 달라 범위로 적었어요'), '구구콘 두 행 안내');
  await T('v91-compare-add-구구콘').click();
  await delay(150);
  const cmp2 = await page.evaluate(() => JSON.parse(localStorage.getItem('back-label:compare:v1') || '[]'));
  assert.equal(cmp2.length, 2);
  assert.deepEqual(cmp2.map((x) => x.slug), ['라라스윗-저당-멜론바', '구구콘']);

  await page.goto(BASE + '/compare', { waitUntil: 'networkidle' });
  await page.evaluate(async () => {
    await document.fonts.ready;
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
  await delay(250);
  const cmpView = await page.evaluate(() => ({
    overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth),
    items: [...document.querySelectorAll('.v10-item-name')].map((x) => x.textContent?.trim()),
    rows: [...document.querySelectorAll('.v10-row')].map((x) => x.getAttribute('data-testid')),
    basis: document.querySelector('[data-testid="v10-compare-basis"]')?.textContent?.replace(/\s+/g, ' ').trim(),
    basisWarn: !!document.querySelector('[data-testid="v10-compare-basis-warn"]'),
    missingWarn: !!document.querySelector('[data-testid="v10-compare-missing-warn"]'),
    bars: [...document.querySelectorAll('.v10-bar')].map((x) => Math.round(parseFloat(getComputedStyle(x).width))),
    vals: [...document.querySelectorAll('.v10-bar-val')].map((x) => x.textContent?.trim()),
  }));
  assert.equal(cmpView.overflow, 0, '/compare 넘침 0');
  assert.deepEqual(cmpView.items, ['라라스윗 저당 멜론바', '구구콘']);
  assert.deepEqual(cmpView.rows, ['v10-compare-row-sugar', 'v10-compare-row-kcal', 'v10-compare-row-sodium']);
  assert.match(cmpView.basis, /같은 기준량: 100ml당 · 포장 1개 분량 아님/);
  assert.equal(cmpView.basisWarn, false);
  assert.equal(cmpView.missingWarn, false);
  assert.deepEqual(cmpView.vals, ['4.29 g', '11.88~12.12 g', '143 kcal', '188~191 kcal', '79 mg', '31~36 mg']);
  assert.ok(cmpView.bars[0] < cmpView.bars[1], '당류 막대: 라라스윗 < 구구콘');

  // 내 아이 기준 저장
  await T('v10-profile-sugar').check();
  await T('v10-profile-line').fill('5');
  await T('v10-profile-low').check();
  await T('v10-profile-avoid').fill('땅콩, 우유');
  await T('v10-profile-save').click();
  await delay(200);
  const profStatus = await T('v10-profile-status').innerText();
  assert.match(profStatus, /저장했어요 · 이 브라우저에만 보관돼요/);
  const profStore = await page.evaluate(() => JSON.parse(localStorage.getItem('back-label:child-profile:v1') || 'null'));
  assert.equal(profStore.sugarWatch, true);
  assert.equal(profStore.sugarLine, 5);
  assert.equal(profStore.lowSugarInterest, true);
  assert.equal(profStore.avoidKeywords, '땅콩, 우유');
  const notesText = await T('v10-compare-profile-notes').innerText();
  assert.ok(notesText.includes('내 기준(당류 덜 보기): 당류 숫자가 낮은 쪽은 라라스윗 저당 멜론바예요.'), '낮은 쪽 안내: ' + notesText);
  assert.ok(notesText.includes('내 기준(무·저당 관심): 이름에 무·저당 표기가 있는 제품 — 라라스윗 저당 멜론바'));
  assert.ok(notesText.includes('포장 확인'), '메모 재료 포장 확인 안내');
  assert.ok((await page.locator('.v10-low-tag').count()) >= 1, '낮은 쪽 태그');
  const cCmp = await contrastCheck(page);
  results.contrast.push({ mode: 'compare', ...cCmp });
  assert.equal(cCmp.fails.length, 0, '/compare 대비 AA 미달: ' + JSON.stringify(cCmp.fails.slice(0, 8)));
  // 두 제품 막대 + 내 아이 기준 노트가 한 화면에 들어오도록 비교 구역 위로 스크롤
  await scrollToTestId(page, 'v10-compare', 22);
  await delay(150);
  await shot(page, 'v10-compare-390.png');
  await page.screenshot({ path: path.join(OUT, 'v10-compare-390-full.png'), fullPage: true, animations: 'disabled' });
  results.captures.push('v10-compare-390-full.png');
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await delay(120);
  await shot(page, 'v10-compare-top-390.png');
  results.views.push({ w: 390, h: 844, mode: 'compare', ...cmpView });
  note(`/compare 390×844 — 라라스윗 vs 구구콘 같은 기준량 100ml당 막대 3종(당류 4.29 g vs 11.88~12.12 g …) · 내 아이 기준 저장(기준선 5g·무저당·메모 땅콩,우유) → 「낮은 쪽은 라라스윗 저당 멜론바」·「포장 확인」 안내 · 대비 최소 ${cCmp.min}:1 · 넘침 0`);

  // 비교 화면에서 빼기 → 1개 상태 · 기준 다름 경고는 단위 테스트로 확인(여기선 UI 상태만)
  await T('v10-compare-remove-구구콘').click();
  await delay(200);
  assert.equal(await T('v10-compare-one').isVisible(), true, '1개 담김 안내');
  await T('v10-compare-remove-라라스윗-저당-멜론바').click();
  await delay(200);
  assert.equal(await T('v10-compare-empty').isVisible(), true, '비교함 비어 있음 안내');
  note('/compare — 빼기 → 1개 담김 안내 → 비교함 비어 있음 안내(빈 상태 문구 확인)');

  /* ---------- 홈: ⓘ 부모용 3줄 요약 먼저 · 카드 내 아이 기준 하이라이트 ---------- */
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await page.evaluate(async () => {
    await document.fonts.ready;
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
  await delay(200);
  // 비교함은 비웠지만 프로필은 남아 있음 → 카드에 내 아이 기준 하이라이트가 보인다
  const lalaHints = await T('v91-profile-hints-라라스윗-저당-멜론바').innerText();
  assert.ok(lalaHints.includes('내 기준선 5g 이하') && lalaHints.includes('4.29'), '카드 하이라이트: ' + lalaHints);
  assert.ok(lalaHints.includes('무·저당 표기 제품'));
  assert.ok(lalaHints.includes('포장 확인'));
  const guguHints = await T('v91-profile-hints-구구콘').innerText();
  assert.ok(guguHints.includes('내 기준선 5g 초과'));
  const sanghaHints = await T('v91-profile-hints-상하목장-얼려먹는-아이스크림-밀크-초코').innerText();
  assert.ok(sanghaHints.includes('당류 수치가 없어 내 기준선(5g)과 비교하지 않았어요'));

  await T('v91-info-toggle').click();
  await delay(250);
  assert.equal(await T('v91-info-body').isVisible(), true);
  const infoText = await T('v91-info-body').innerText();
  for (const needle of [
    '부모용 3줄 요약',
    'AI 6곳에 “아이들 간식으로 좋은 아이스크림 추천해 줘”라고 물었어요.',
    '이 질문의 AI 답변에 제품 이름 24개가 나왔고, 그중 3개(이름 일치 2 · 최다 언급 묶음 1)를 먼저 보여 드려요. 나머지 21개는 아래 ‘모두 보기’에서 볼 수 있어요.',
    '영양 숫자는 식약처 공개 DB(기준일 2026-12-23)의 100ml당 값(포장 1개 분량 아님)이고',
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
  assert.ok(infoText.indexOf('부모용 3줄 요약') < infoText.indexOf('출처와 기준'), '부모용 3줄 요약이 출처보다 먼저');
  const cInfo = await contrastCheck(page);
  results.contrast.push({ mode: 'info-open', ...cInfo });
  assert.equal(cInfo.fails.length, 0, 'ⓘ 펼침 대비 AA 미달: ' + JSON.stringify(cInfo.fails.slice(0, 8)));
  await scrollToTestId(page, 'v91-info');
  await delay(120);
  await shot(page, 'v10-info-open-390.png');
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await T('v91-info-toggle').click();
  await delay(120);
  assert.equal(await T('v91-info-body').isVisible(), false);
  note('ⓘ 펼침 — 맨 위 부모용 3줄 요약(24개·3개·기준선·2026-12-23) → 출처·날짜 3종 라벨 → 주의 → 뉴스(18/26 69.2%) → 빠삐코 96위/556 · 대비 최소 ' + cInfo.min + ':1');

  /* ---------- 내가 든 제품 찾기 (검색 + 결과에서 비교 담기) ---------- */
  await T('v91-search-input').fill('구구콘');
  await delay(200);
  assert.equal(await T('v91-search-results').isVisible(), true);
  const hit = T('v91-search-hit-구구콘');
  assert.equal(await hit.isVisible(), true);
  assert.equal(decodeURIComponent(await hit.getAttribute('href')), '/p/구구콘');
  const hitBox = await hit.boundingBox();
  assert.ok(hitBox && hitBox.height >= 44, '검색 결과 44px');
  const hitCmp = await boxOf(page, 'v10-search-compare-구구콘');
  assert.ok(hitCmp && hitCmp.h >= 44, '검색 결과 [비교 담기] 44px');
  await T('v10-search-compare-구구콘').click();
  await delay(200);
  const msg = await T('v10-search-compare-msg').innerText();
  assert.match(msg, /비교함에 담았어요\. \(1\/2\)/);
  const cmpFromSearch = await page.evaluate(() => JSON.parse(localStorage.getItem('back-label:compare:v1') || '[]'));
  assert.equal(cmpFromSearch.length, 1);
  assert.equal(cmpFromSearch[0].slug, '구구콘');
  assert.deepEqual(cmpFromSearch[0].sugar, { min: 11.88, max: 12.12 });
  assert.equal(cmpFromSearch[0].basis, '100ml');
  await T('v91-search-input').fill('존재하지않는과자xyz');
  await delay(200);
  const noneText = await T('v91-search-results').innerText();
  assert.match(noneText, /일치하는 제품이 없어요/);
  await T('v91-search-input').fill('');
  await delay(120);
  note('내가 든 제품 찾기 — "구구콘" → /p/구구콘 링크(44px) + [비교 담기](44px) → 비교함 1/2(11.88~12.12 · 100ml) · 없는 이름 → "일치하는 제품이 없어요"');

  /* ---------- 날짜 혼동 0 · 뉴스 한 줄 ---------- */
  const bodyText = await page.evaluate(() => document.body.innerText);
  assert.ok(!bodyText.includes('2026-12-20') && !bodyText.includes('12-20'), '홈 가시 본문에 12-20 없음');
  assert.match(await T('v91-news-line').innerText(), /인용 26건 중 쇼핑·포털 18건\(69\.2%\) · 질문 1개 · 2026-12-27 판 한정/);
  note('날짜 일치 — 홈 가시 본문에 2026-12-27·2026-12-23만, 12-20 0 · 하단 뉴스 한 줄 18/26(69.2%)');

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
    const card = document.querySelector('.v91-card');
    return {
      bodyAnim: body ? getComputedStyle(body).animationName : null,
      cardTransition: card ? getComputedStyle(card).transitionDuration : null,
    };
  });
  assert.equal(rm.bodyAnim, 'none', 'reduced-motion 카드 애니메이션 없음');
  assert.ok(!rm.cardTransition || rm.cardTransition.split(',').every((x) => x.trim() === '0s'), 'reduced-motion transition ' + rm.cardTransition);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.locator(lalaToggle).click();
  await delay(120);
  note(`키보드·모션 — Enter로 카드 펼침/접힘 · focus-visible ${focusInfo.outlineWidth} · reduced-motion animation ${rm.bodyAnim}`);

  /* ---------- 1280 · 1440 · 320 · 195(200% 확대 근사) ---------- */
  await page.evaluate(() => {
    try {
      localStorage.clear();
    } catch {
      /* noop */
    }
  });
  for (const [w, h, name] of [
    [1280, 800, 'v10-home-1280.png'],
    [1440, 900, 'v10-home-1440.png'],
    [320, 568, 'v10-home-320.png'],
  ]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(BASE + '/', { waitUntil: 'networkidle' });
    await page.evaluate(async () => {
      await document.fonts.ready;
      window.scrollTo({ top: 0, behavior: 'instant' });
    });
    await delay(200);
    const m = await page.evaluate(() => ({
      overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth),
      has1220: document.body.innerText.includes('2026-12-20') || document.body.innerText.includes('12-20'),
      chips: document.querySelectorAll('.v10-chip').length,
    }));
    assert.equal(m.overflow, 0, `${w} 가로 넘침 0`);
    assert.equal(m.has1220, false, `${w} 12-20 없음`);
    await shot(page, name);
    results.views.push({ w, h, mode: 'front', ...m });
    note(`${w}×${h} — 가로 넘침 0 · 12-20 0 · 칩 ${m.chips}개 · 캡처 ${name}`);
    if (w === 320) {
      // 320: 카드 펼침 · 전체 목록 펼침 · 맛 묶음 카드 모두 넘침 0
      for (const tid of ['v91-card-toggle-라라스윗-저당-멜론바', 'v91-all-toggle']) {
        await T(tid).click();
        await delay(180);
        assert.equal(await overflowOf(page), 0, `320 ${tid} 넘침 0`);
      }
      await shot(page, 'v10-home-320-open.png');
      await T('v91-all-toggle').click();
      await T('v91-card-toggle-라라스윗-저당-멜론바').click();
      await delay(120);
    }
  }
  // 390의 200% 확대 근사 — CSS px 195 너비
  {
    await page.setViewportSize({ width: 195, height: 422 });
    await page.goto(BASE + '/', { waitUntil: 'networkidle' });
    await page.evaluate(async () => {
      await document.fonts.ready;
      window.scrollTo({ top: 0, behavior: 'instant' });
    });
    await delay(200);
    const zoomOverflow = await overflowOf(page);
    assert.equal(zoomOverflow, 0, '195px(390 200% 확대 근사) 넘침 0');
    await T('v91-card-toggle-라라스윗-저당-멜론바').click();
    await delay(200);
    assert.equal(await overflowOf(page), 0, '195px 카드 펼침 넘침 0');
    await T('v91-card-toggle-라라스윗-저당-멜론바').click();
    await delay(120);
    results.views.push({ w: 195, h: 422, mode: 'zoom-proxy', overflow: zoomOverflow });
    note('195×422(=390의 200% 확대 근사) — 기본·카드 펼침 가로 넘침 0');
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
      await writeFile(path.join(OUT, 'v10-og.png'), ogBuf);
      results.captures.push('v10-og.png');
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
      '이 질문에서 AI가 말한 24개 중 3개를 먼저 보여 드려요',
      '이름 일치 2 · 최다 언급 묶음 1',
      '라라스윗 저당 멜론바', '6곳 중 1곳', '4.29 g', '143 kcal', '79 mg', '100ml당', '포장 1개 분량 아님',
      '구구콘', '11.88~12.12 g', '188~191 kcal',
      '상하목장 얼려먹는 아이스크림 (밀크 / 초코)', '6곳 중 2곳', '맛별 상이 · 포장 확인', '두 맛을 묶어 말했어요. 포장에서 맛을 확인해 주세요',
      '나머지 21개:', '따옴바(1곳)', '깐도리(1곳)',
      '2026-12-27', '2026-12-23', '출처: GenRank.com',
    ]) {
      assert.ok(text.includes(needle), 'JS-off 본문에 ' + needle);
    }
    assert.equal(await pg.evaluate(() => Math.max(0, document.documentElement.scrollWidth - innerWidth)), 0, 'JS-off 가로 넘침 0');
    await pg.screenshot({ path: path.join(OUT, 'v10-noscript-390.png'), fullPage: true });
    results.captures.push('v10-noscript-390.png');
    await noJs.close();
    note('JS-off — noscript 요약(24개 중 3개 · 제품 3개 · 100ml당 · 맛 묶음 안내 · 나머지 21개 이름 · 판 날짜) · 가로 넘침 0');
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
  await writeFile(path.join(OUT, 'verify-v10-log.txt'), log.join('\n') + '\n');
  console.log('VERIFY_V10_OK ' + results.captures.length + ' captures · contrast min ' + min + ' · views ' + results.views.length);
} finally {
  await browser?.close();
  server?.kill('SIGTERM');
}
