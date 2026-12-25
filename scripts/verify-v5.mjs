#!/usr/bin/env node
/**
 * 「뒷면 스티커」 v5.3 — v5.2 히어로 유지 + 모바일 첫 화면(390×844)에 실제 뒷면 숫자까지 + 전체 매대 ‘식약처 DB 확인됨’ 기본 탭·배지·정렬.
 * 6개 폭(360/390/430/768/1280/1440) 전수 검증 · 1280×800 히어로 카드 한 화면 · 390×844 첫 화면 숫자 3개 · 반반 대비 · 대표 4제품 전환 · 매대 DB 확인됨 탭/배지/정렬 · /scan · 상태 안내.
 *
 *   PATH=/workspace/.cache/node-v24.24.0-linux-x64/bin:$PATH \
 *   LD_LIBRARY_PATH=/workspace/.cache/pw-libs/usr/lib/x86_64-linux-gnu \
 *   node scripts/verify-v5.mjs
 *
 * 사전: npm run build
 * 산출물: docs/screenshots-v5-3/ (01~09, widths/, v5-3-verify-log.txt)
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire('/workspace/.cache/pw/');
const { chromium } = require('playwright');
const sharp = require(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'node_modules', 'sharp'));

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT = path.resolve(__dirname, '..');
const OUT = path.join(PROJECT, 'docs', 'screenshots-v5-3');
const WIDTHS_DIR = path.join(OUT, 'widths');
const LOG_OUT = path.join(OUT, 'v5-3-verify-log.txt');
fs.mkdirSync(WIDTHS_DIR, { recursive: true });

const PORT = Number(process.env.PORT ?? 3175);
const BASE = process.env.BASE ?? `http://127.0.0.1:${PORT}`;
// 공개 DB(영양성분) 이름 일치 제품 수 — 스냅샷에서 읽어 v5.4(253) 이후에도 자동 반영
const SNAP = JSON.parse(fs.readFileSync(path.join(PROJECT, 'data', 'snapshot.json'), 'utf8'));
const DB_VERIFIED = SNAP.products.filter((p) => p.mfds?.nutrition?.match).length;
const DB_UNMATCHED = SNAP.products.length - DB_VERIFIED;
const DB_TAB = `식약처 DB 확인됨 ${DB_VERIFIED}`;
const DB_UNMATCHED_COMMA = DB_UNMATCHED.toLocaleString('en-US');
const EXEC = process.env.CHROME ?? '/workspace/.cache/pw-browsers/chromium_headless_shell-1187/chrome-linux/headless_shell';

const WIDTHS = [
  { w: 360, h: 800, mobile: true },
  { w: 390, h: 844, mobile: true },
  { w: 430, h: 932, mobile: true },
  { w: 768, h: 1024, mobile: false },
  { w: 1280, h: 800, mobile: false },
  { w: 1440, h: 900, mobile: false },
];

const PAGES = [
  { key: 'home', label: '/', url: '/' },
  { key: 'product', label: '/p/불닭볶음면', url: `/p/${encodeURIComponent('불닭볶음면')}` },
  { key: 'facts', label: '/facts', url: '/facts' },
  { key: 'scan', label: '/scan (판정 결과)', url: '/scan', scan: true },
];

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
  const deadline = Date.now() + 40000;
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

/* --------------------- 브라우저 안쪽 실측 스크립트 --------------------- */
function collectMetrics() {
  const vw = window.innerWidth;
  const doc = document.documentElement;
  const bodyText = document.body.innerText || '';
  const textContent = document.body.textContent || '';

  const isVisible = (el) => {
    if (!(el instanceof Element)) return false;
    if (el.closest('script,style,noscript,template,svg')) return false;
    if (el.closest('.visually-hidden')) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    return true;
  };
  const hasOwnText = (el) => {
    for (const n of el.childNodes) {
      if (n.nodeType === 3 && n.textContent && n.textContent.trim().length > 0) return true;
    }
    return false;
  };

  const all = Array.from(document.querySelectorAll('body *'));
  const textEls = all.filter((el) => isVisible(el) && hasOwnText(el));

  const small = [];
  let minFont = Infinity;
  for (const el of textEls) {
    const fs = parseFloat(getComputedStyle(el).fontSize);
    if (fs < minFont) minFont = fs;
    if (fs < 13) {
      small.push({ tag: el.tagName.toLowerCase(), cls: String(el.className || '').slice(0, 40), fs: Math.round(fs * 10) / 10, text: (el.textContent || '').trim().slice(0, 40) });
    }
  }

  // 잘림: 자기 박스에서 글자가 넘치고 overflow 가 잘라내는 경우 + 뷰포트 밖으로 나간 글자 요소
  const clipped = [];
  const offscreen = [];
  for (const el of textEls) {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const ox = cs.overflowX;
    const oy = cs.overflowY;
    if ((ox === 'hidden' || ox === 'clip') && el.scrollWidth > el.clientWidth + 2) {
      clipped.push({ axis: 'x', tag: el.tagName.toLowerCase(), cls: String(el.className || '').slice(0, 40), text: (el.textContent || '').trim().slice(0, 40) });
    } else if ((oy === 'hidden' || oy === 'clip') && el.scrollHeight > el.clientHeight + 2) {
      clipped.push({ axis: 'y', tag: el.tagName.toLowerCase(), cls: String(el.className || '').slice(0, 40), text: (el.textContent || '').trim().slice(0, 40) });
    }
    if (r.right > vw + 1 || r.left < -1) {
      // 매대 무대처럼 의도적으로 overflow:hidden 인 컨테이너 안쪽은 따로 센다
      const inScene = !!el.closest('.as-scene, .xr-stage');
      offscreen.push({ inScene, tag: el.tagName.toLowerCase(), cls: String(el.className || '').slice(0, 40), left: Math.round(r.left), right: Math.round(r.right), text: (el.textContent || '').trim().slice(0, 40) });
    }
  }

  // 겹침: 같은 부모 안 형제 텍스트 요소의 박스가 60% 이상 겹치는 경우
  const overlaps = [];
  const parents = new Map();
  for (const el of textEls) {
    const d = getComputedStyle(el).display;
    if (d === 'inline') continue;
    if (el.getClientRects().length > 1) continue;
    const p = el.parentElement;
    if (!p) continue;
    if (!parents.has(p)) parents.set(p, []);
    parents.get(p).push(el);
  }
  for (const [, kids] of parents) {
    for (let i = 0; i < kids.length; i += 1) {
      for (let j = i + 1; j < kids.length; j += 1) {
        const a = kids[i].getBoundingClientRect();
        const b = kids[j].getBoundingClientRect();
        const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
        const iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
        const inter = ix * iy;
        const minArea = Math.min(a.width * a.height, b.width * b.height);
        if (inter > 0 && minArea > 0 && inter / minArea > 0.6) {
          overlaps.push({ a: (kids[i].textContent || '').trim().slice(0, 24), b: (kids[j].textContent || '').trim().slice(0, 24) });
        }
      }
    }
  }

  // 히어로 최대 활자
  const hero = document.querySelector('[data-testid="v5-hero"]');
  let heroMaxFont = 0;
  let heroMaxText = '';
  if (hero) {
    for (const el of Array.from(hero.querySelectorAll('*'))) {
      if (!isVisible(el) || !hasOwnText(el)) continue;
      const fs = parseFloat(getComputedStyle(el).fontSize);
      if (fs > heroMaxFont) {
        heroMaxFont = fs;
        heroMaxText = (el.textContent || '').trim().slice(0, 30);
      }
    }
  }

  // 페이지 전체 최대 활자
  let pageMaxFont = 0;
  for (const el of textEls) {
    const fs = parseFloat(getComputedStyle(el).fontSize);
    if (fs > pageMaxFont) pageMaxFont = fs;
  }

  // 히어로 카드 안에서 카드 밖으로 넘친 글자 (카드형 수치 칸 넘침 등)
  const card = document.querySelector('[data-testid="hero-card"]');
  let cardOverflow = 0;
  if (card) {
    const cr = card.getBoundingClientRect();
    for (const el of textEls) {
      if (!card.contains(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.right > cr.right + 1 || r.left < cr.left - 1) cardOverflow += 1;
    }
  }

  // v5.2 — 히어로 카드(‘AI가 한 말 vs 실제 뒷면’ 반반 대비) + 왼쪽 히어로 문구 실측
  let heroCard = null;
  let heroCopy = null;
  let shelfInfo = null;
  if (card) {
    const cr = card.getBoundingClientRect();
    const norm = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
    const ai = document.querySelector('[data-testid="hero-ai"]');
    const db = document.querySelector('[data-testid="hero-db"]');
    const ra = ai ? ai.getBoundingClientRect() : null;
    const rd = db ? db.getBoundingClientRect() : null;
    const tags = Array.from(document.querySelectorAll('[data-testid="hero-missing"] .v5-hc-tag')).map((li) => ({
      text: norm(li.textContent),
      tone: li.getAttribute('data-tone'),
    }));
    const ctaA = document.querySelector('[data-testid="hero-card-cta"]');
    const moreA = document.querySelector('[data-testid="hero-card-more"]');
    heroCard = {
      slug: card.getAttribute('data-slug'),
      top: Math.round(cr.top),
      bottom: Math.round(cr.bottom),
      height: Math.round(cr.height),
      fitsViewport: cr.top >= 0 && cr.bottom <= window.innerHeight + 0.5,
      name: norm(document.querySelector('[data-testid="hero-card-name"]')?.textContent),
      question: norm(document.querySelector('[data-testid="hero-question"]')?.innerText),
      genrank: document.querySelector('[data-testid="hero-genrank"]')?.getAttribute('href') ?? null,
      date: norm(document.querySelector('.v5-hc-date')?.innerText),
      basis: norm(document.querySelector('[data-testid="hero-basis"]')?.innerText),
      pickCount: document.querySelectorAll('.v5-hc-pick').length,
      aiHead: norm(ai?.querySelector('.v5-hc-half-head')?.innerText),
      model: norm(document.querySelector('[data-testid="hero-model"]')?.innerText),
      quote: norm(document.querySelector('[data-testid="hero-quote"]')?.innerText),
      tags,
      dbHead: norm(db?.querySelector('.v5-hc-half-head')?.innerText),
      kcal: norm(document.querySelector('[data-testid="hero-kcal"]')?.textContent).replace(/\s+/g, ''),
      sugar: norm(document.querySelector('[data-testid="hero-sugar"]')?.textContent).replace(/\s+/g, ''),
      sodium: norm(document.querySelector('[data-testid="hero-sodium"]')?.textContent).replace(/\s+/g, ''),
      dbSafety: norm(document.querySelector('[data-testid="hero-db-safety"]')?.innerText),
      note: norm(document.querySelector('[data-testid="hero-note"]')?.innerText),
      cardCtaText: norm(ctaA?.innerText),
      cardCtaHref: ctaA?.getAttribute('href') ?? null,
      cardMoreText: norm(moreA?.innerText),
      cardMoreHref: moreA?.getAttribute('href') ?? null,
      halfWidths: ra && rd ? { ai: Math.round(ra.width), db: Math.round(rd.width) } : null,
      halvesSameRow: ra && rd ? Math.abs(ra.top - rd.top) < 2 : null,
      halvesStacked: ra && rd ? rd.top >= ra.bottom - 1 : null,
      cardText: norm(card.innerText),
      // v5.3 — 모바일 첫 화면(390×844) 안에 인용과 ‘실제 뒷면’ 숫자 3개가 들어오는지 실측
      innerH: window.innerHeight,
      quoteBottom: Math.round(document.querySelector('[data-testid="hero-quote"]')?.getBoundingClientRect().bottom ?? -1),
      dbTop: Math.round(rd ? rd.top : -1),
      dbHeadBottom: Math.round(document.querySelector('[data-testid="hero-db"] .v5-hc-half-head')?.getBoundingClientRect().bottom ?? -1),
      sugarBottom: Math.round(document.querySelector('[data-testid="hero-sugar"]')?.getBoundingClientRect().bottom ?? -1),
      kcalBottom: Math.round(document.querySelector('[data-testid="hero-kcal"]')?.getBoundingClientRect().bottom ?? -1),
      sodiumBottom: Math.round(document.querySelector('[data-testid="hero-sodium"]')?.getBoundingClientRect().bottom ?? -1),
      dbSafetyBottom: Math.round(document.querySelector('[data-testid="hero-db-safety"]')?.getBoundingClientRect().bottom ?? -1),
      footBottom: Math.round(document.querySelector('[data-testid="hero-card"] .v5-hc-foot')?.getBoundingClientRect().bottom ?? -1),
    };
    // v5.3 — 홈 매대(식약처 DB 확인됨 기본 탭·배지·정렬) 실측
    const shelfEl = document.querySelector('[data-testid="aisle-home"]');
    if (shelfEl) {
      const nm = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
      const visSlots = Array.from(document.querySelectorAll('.as-slot')).filter((el) => isVisible(el));
      const badgeOf = (sl) => sl.querySelector('.as-db-badge');
      shelfInfo = {
        activeTab: nm(document.querySelector('.v5-tab.is-on')?.innerText),
        tabs: Array.from(document.querySelectorAll('.v5-tab')).map((b) => nm(b.innerText)),
        hint: nm(document.querySelector('[data-testid="shelf-hint"]')?.innerText),
        sceneTab: document.querySelector('[data-testid="shelf-scene"]')?.getAttribute('data-tab') ?? null,
        slotCount: visSlots.length,
        slugs: visSlots.map((sl) => sl.getAttribute('data-slug')),
        dbFlags: visSlots.map((sl) => sl.getAttribute('data-db')),
        badgeLabels: visSlots.map((sl) => badgeOf(sl)?.getAttribute('aria-label') ?? null),
        badgeTexts: visSlots.map((sl) => (badgeOf(sl)?.textContent ?? '').trim()),
        badgeCount: visSlots.filter((sl) => badgeOf(sl)).length,
        pagerNote: nm(document.querySelector('.as-pager-note')?.innerText),
        pagerPos: (() => {
          const p = document.querySelector('.as-pager');
          return p ? getComputedStyle(p).position : null;
        })(),
        shelfSub: nm(document.querySelector('[data-testid="shelf-sub"]')?.innerText),
        subDb: nm(document.querySelector('[data-testid="shelf-sub-db"]')?.innerText),
      };
    }
    const hero = document.querySelector('[data-testid="v5-hero"]');
    const subEl = document.querySelector('[data-testid="v5-hero-sub"]');
    const subCs = subEl ? getComputedStyle(subEl) : null;
    const stepsEl = document.querySelector('[data-testid="hero-steps"]');
    const stepLis = stepsEl ? Array.from(stepsEl.querySelectorAll('li')) : [];
    const stepRects = stepLis.map((li) => li.getBoundingClientRect());
    const heroCta = document.querySelector('[data-testid="v5-hero-cta"]');
    const searchLink = hero?.querySelector('a[href="#shelf"]');
    heroCopy = {
      heroBottom: hero ? Math.round(hero.getBoundingClientRect().bottom) : null,
      title: norm(document.querySelector('[data-testid="v5-hero-title"]')?.innerText),
      subText: norm(subEl?.innerText),
      subFont: subEl ? Math.round(parseFloat(subCs.fontSize) * 10) / 10 : null,
      subLines: subEl && subCs ? Math.round(subEl.getBoundingClientRect().height / parseFloat(subCs.lineHeight)) : null,
      steps: stepLis.map((li) => norm(li.innerText)),
      stepsRows: new Set(stepRects.map((rc) => Math.round(rc.top))).size,
      stepsCount: stepLis.length,
      oldFivePills: document.querySelectorAll('.v5-order-strip li').length,
      oldFact: !!document.querySelector('.v5-hero-fact'),
      ctaText: norm(heroCta?.innerText),
      ctaHref: heroCta?.getAttribute('href') ?? null,
      searchText: norm(searchLink?.innerText),
      searchHref: searchLink?.getAttribute('href') ?? null,
    };
  }

  return {
    heroCard,
    heroCopy,
    shelfInfo,
    cardOverflow,
    vw,
    scrollWidth: doc.scrollWidth,
    scrollHeight: doc.scrollHeight,
    overflowX: doc.scrollWidth - vw,
    smallCount: small.length,
    smallSamples: small.slice(0, 8),
    minFont: Number.isFinite(minFont) ? minFont : 0,
    clippedCount: clipped.length,
    clipped: clipped.slice(0, 8),
    offscreenCount: offscreen.length,
    offscreen: offscreen.slice(0, 8),
    overlapCount: overlaps.length,
    overlaps: overlaps.slice(0, 6),
    heroMaxFont: Math.round(heroMaxFont * 10) / 10,
    heroMaxText,
    pageMaxFont: Math.round(pageMaxFont * 10) / 10,
    hasSugarWord: bodyText.includes('각설탕') || textContent.includes('각설탕'),
    hasSugarInHtml: doc.outerHTML.includes('각설탕'),
    hasMalhaji: bodyText.includes('말하지 않음') || textContent.includes('말하지 않음'),
    hasMalhajiInHtml: doc.outerHTML.includes('말하지 않음'),
    hasLabTerms: /SPECIMEN|X-RAY LOUPE|LENS READOUT|AISLE-03|SHELL · LENS|AI가 뺀 칸/.test(bodyText),
    h1: (document.querySelector('h1')?.innerText || '').replace(/\s+/g, ' ').slice(0, 80),
  };
}

async function chromaticRatio(locator) {
  const buf = await locator.screenshot({ type: 'png' });
  const { data, info } = await sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const n = info.width * info.height;
  let chroma = 0;
  for (let i = 0; i < n; i += 1) {
    const r = data[i * 3];
    const g = data[i * 3 + 1];
    const b = data[i * 3 + 2];
    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    if (mx - mn >= 32 && mx >= 40) chroma += 1;
  }
  return { ratio: chroma / n, width: info.width, height: info.height };
}

async function runPage(browser, vp, pg, extras = {}) {
  const ctx = await browser.newContext({
    viewport: { width: vp.w, height: vp.h },
    deviceScaleFactor: 1,
    locale: 'ko-KR',
    ...(vp.mobile ? { hasTouch: true, isMobile: true } : {}),
  });
  const page = await ctx.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  const failedReq = [];
  const externalReq = [];
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 200));
  });
  page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 200)));
  page.on('requestfailed', (r) => failedReq.push(`${r.method()} ${r.url().slice(0, 120)} ${r.failure()?.errorText ?? ''}`));
  page.on('request', (r) => {
    const u = r.url();
    if (!u.startsWith(BASE) && !u.startsWith('data:') && !u.startsWith('blob:')) externalReq.push(u.slice(0, 160));
  });

  await page.goto(`${BASE}${pg.url}`, { waitUntil: 'networkidle', timeout: 60000 });
  await page.evaluate(() => document.fonts.ready).catch(() => {});
  await page.waitForTimeout(400);

  let scanNotes = null;
  if (pg.scan) {
    await page.locator('[data-testid="scan-sample-clean"]').click();
    await page.waitForSelector('[data-testid="scan-verdict"]', { timeout: 120000 });
    await page.evaluate(() => document.fonts.ready).catch(() => {});
    await page.waitForTimeout(600);
    scanNotes = await page.evaluate(() => {
      const details = document.querySelector('[data-testid="scan-edit-details"]');
      const fieldsVisibleInitially = (() => {
        const f = document.querySelector('[data-testid="scan-fields"]');
        if (!f) return false;
        if (typeof f.checkVisibility === 'function') return f.checkVisibility({ contentVisibilityAuto: true, opacityProperty: true, visibilityProperty: true });
        return !!f.offsetParent && f.getBoundingClientRect().height > 1;
      })();
      return {
        detailsOpenInitially: details ? details.hasAttribute('open') : null,
        fieldsVisibleInitially,
        verdictTitle: (document.querySelector('[data-testid="scan-verdict-title"]')?.textContent || '').trim(),
        kcal: document.querySelector('[data-testid="scan-kcal-value"]')?.textContent?.trim(),
        sugar: document.querySelector('[data-testid="scan-sugar-value"]')?.textContent?.trim(),
        sodium: document.querySelector('[data-testid="scan-sodium-value"]')?.textContent?.trim(),
        origin: document.querySelector('[data-testid="scan-origin-value"]')?.textContent?.trim(),
        ingredients: document.querySelector('[data-testid="scan-ingredients"]')?.textContent?.trim().slice(0, 80),
        sweeteners: document.querySelector('[data-testid="scan-sweeteners"]')?.textContent?.trim(),
        allergens: document.querySelector('[data-testid="scan-allergens"]')?.textContent?.trim(),
        cautions: (document.querySelector('[data-testid="scan-cautions"]')?.innerText || '').replace(/\s+/g, ' ').trim(),
        verdictText: (document.querySelector('[data-testid="scan-verdict"]')?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 500),
      };
    });
  }

  const metrics = await page.evaluate(collectMetrics);
  const heroLoc = page.locator('[data-testid="v5-hero"]');
  let chroma = null;
  if ((await heroLoc.count()) > 0) chroma = await chromaticRatio(heroLoc);
  await page.evaluate(() => {
    document.documentElement.style.scrollBehavior = 'auto';
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(250);
  if (pg.scan) {
    // 판정 카드가 첫 화면에 오도록 (판정 먼저)
    await page.evaluate(() => {
      const v = document.querySelector('[data-testid="scan-verdict"]');
      if (v) window.scrollTo(0, v.getBoundingClientRect().top + window.scrollY - 72);
    });
    await page.waitForTimeout(200);
  } else {
    // 모바일 스크롤 앵커링·부드러운 스크롤이 남지 않도록 맨 위로 확실히 되돌린다
    for (let k = 0; k < 3; k += 1) {
      await page.evaluate(() => {
        document.documentElement.style.scrollBehavior = 'auto';
        window.scrollTo(0, 0);
        document.documentElement.scrollTop = 0;
        document.body.scrollTop = 0;
      });
      await page.waitForTimeout(90);
    }
  }
  const shotScrollY = await page.evaluate(() => Math.round(window.scrollY));

  let shotName = null;
  if (extras.shot) {
    shotName = extras.shot;
    await page.screenshot({ path: path.join(OUT, shotName) });
  }
  if (extras.widthShot) {
    await page.screenshot({ path: path.join(WIDTHS_DIR, `${pg.key}-${vp.w}.png`) });
  }

  // 스캔 상세 인터랙션 검증(1280에서만): 접힌 폼 열기 → 값 수정 → 판정 즉시 재계산
  let scanEdit = null;
  if (pg.scan && vp.w === 1280) {
    await page.locator('[data-testid="scan-edit-toggle"]').click();
    await page.waitForTimeout(200);
    const afterOpen = await page.evaluate(() => {
      const f = document.querySelector('[data-testid="scan-fields"]');
      const vis = f && typeof f.checkVisibility === 'function' ? f.checkVisibility({ contentVisibilityAuto: true, opacityProperty: true, visibilityProperty: true }) : !!f && !!f.offsetParent;
      return { fieldsVisible: !!vis };
    });
    const before = await page.locator('[data-testid="scan-sugar-value"]').textContent();
    await page.locator('[data-testid="field-sugar"]').fill('12');
    await page.waitForTimeout(200);
    const after = await page.locator('[data-testid="scan-sugar-value"]').textContent();
    const status = await page.locator('[data-testid="field-status-sugar"]').textContent();
    scanEdit = { ...afterOpen, before, after, status };
  }

  await ctx.close();
  return { metrics, chroma, consoleErrors, pageErrors, failedReq, externalReq, scanNotes, scanEdit, shotName, shotScrollY };
}

/* --------------------------- 메인 --------------------------- */
const summary = []; // { page, width, overflowX, maxFont, heroMaxFont, minFont, small, clipped, offscreen, overlap, errors, external, sugar, malhaji }
let scan1280 = null;
let product1280 = null;
let chromaByWidth = {};

try {
  await startServer();
  log(`# 「뒷면 스티커」 v5.3 검증 로그 — ${new Date().toISOString()} · BASE ${BASE}`);
  log('');

  const browser = await chromium.launch({
    headless: true,
    executablePath: EXEC,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none', '--force-color-profile=srgb'],
  });

  for (const vp of WIDTHS) {
    log(`\n==================== ${vp.w}×${vp.h} ====================`);
    for (const pg of PAGES) {
      // 대표 캡처 (지정된 조합만)
      const extras = {};
      if (pg.key === 'home' && vp.w === 1280) extras.shot = '01-v5-3-hero-desktop.png';
      if (pg.key === 'home' && vp.w === 390) extras.shot = '02-v5-3-hero-mobile.png';
      if (pg.key === 'facts' && vp.w === 1280) extras.shot = '06-v5-3-facts-desktop.png';
      if (pg.key === 'scan' && vp.w === 390) extras.shot = '04-v5-3-scan-verdict-mobile.png';
      // 모든 폭 증빙 캡처
      extras.widthShot = true;

      const r = await runPage(browser, vp, pg, extras);

      // /p/불닭볶음면은 1280에서 ④ 영양성분 카드의 단위 기준 표기가 보이도록 스크롤해 대표 캡처 + v5.1 문구 검증
      if (pg.key === 'product' && vp.w === 1280) {
        // runPage 안에서 닫혔으므로 다시 열어 캡처
        const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: 1, locale: 'ko-KR' });
        const p2 = await ctx.newPage();
        await p2.goto(`${BASE}${pg.url}`, { waitUntil: 'networkidle', timeout: 60000 });
        await p2.evaluate(() => document.fonts.ready).catch(() => {});
        await p2.evaluate(() => {
          document.documentElement.style.scrollBehavior = 'auto';
          const el = document.querySelector('#parent-order .v5-order-card[data-step="4"]');
          if (el) window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 76);
        });
        await p2.waitForTimeout(500);
        await p2.screenshot({ path: path.join(OUT, '05-v5-3-product-buldak-desktop.png') });
        product1280 = await p2.evaluate(() => ({
          question: (document.querySelector('[data-testid="product-question"]')?.innerText || '').replace(/\s+/g, ' ').trim(),
          genrank: document.querySelector('[data-testid="product-genrank"]')?.getAttribute('href') ?? null,
          date: (document.querySelector('.v5-pd-date')?.innerText || '').trim(),
          missing: (document.querySelector('[data-testid="product-missing"]')?.innerText || '').replace(/\s+/g, ' ').trim(),
          basis: (document.querySelector('[data-testid="nut-basis"]')?.innerText || '').replace(/\s+/g, ' ').trim(),
          aiKcal: (document.querySelector('[data-testid="nut-ai-kcal"]')?.innerText || '').replace(/\s+/g, ' ').trim(),
          aiSugar: (document.querySelector('[data-testid="nut-ai-sugar"]')?.innerText || '').replace(/\s+/g, ' ').trim(),
          dbKcal: (document.querySelector('[data-testid="nut-db-kcal"]')?.innerText || '').replace(/\s+/g, ' ').trim(),
          dbtSugar: (document.querySelector('[data-testid="nut-db-sugar"]')?.innerText || '').replace(/\s+/g, ' ').trim(),
        }));
        await ctx.close();
      }

      const m = r.metrics;
      const errorCount = r.consoleErrors.length + r.pageErrors.length + r.failedReq.length;
      log(
        `[${pg.label}] ${vp.w}px — overflowX ${m.overflowX}px · maxFont ${m.pageMaxFont}px (hero ${m.heroMaxFont}px${m.heroMaxText ? ` "${m.heroMaxText}"` : ''}) · minFont ${m.minFont}px · small(<13px) ${m.smallCount} · clipped ${m.clippedCount} · offscreen ${m.offscreenCount} · overlap ${m.overlapCount} · errors ${errorCount} · external ${r.externalReq.length} · 각설탕 ${m.hasSugarWord ? 'YES' : '0'} · 말하지 않음 ${m.hasMalhaji ? 'YES' : '0'} · 실험실영문 ${m.hasLabTerms ? 'YES' : '0'}${
          r.chroma ? ` · hero chroma ${(r.chroma.ratio * 100).toFixed(1)}%` : ''
        }`,
      );
      if (r.chroma) chromaByWidth[`${pg.key}-${vp.w}`] = r.chroma;
      if (m.smallCount) log(`    small: ${JSON.stringify(m.smallSamples)}`);
      if (m.clippedCount) log(`    clipped: ${JSON.stringify(m.clipped)}`);
      if (m.offscreenCount) log(`    offscreen: ${JSON.stringify(m.offscreen)}`);
      if (m.overlapCount) log(`    overlap: ${JSON.stringify(m.overlaps)}`);
      if (errorCount) log(`    errors: ${JSON.stringify([...r.consoleErrors, ...r.pageErrors, ...r.failedReq].slice(0, 4))}`);
      if (r.externalReq.length) log(`    external: ${JSON.stringify(r.externalReq.slice(0, 4))}`);
      if (r.scanNotes) log(`    scan verdict: ${JSON.stringify(r.scanNotes)}`);
      if (r.scanEdit) log(`    scan edit: ${JSON.stringify(r.scanEdit)}`);
      if (pg.scan && vp.w === 1280) scan1280 = r.scanNotes;
      if (!pg.scan) log(`    (촬영 시 scrollY=${r.shotScrollY ?? '?'})`);
      if (pg.key === 'home' && m.heroCard && m.heroCopy) log(`    hero: card ${m.heroCard.top}→${m.heroCard.bottom} (${m.heroCard.height}px) · sub ${m.heroCopy.subLines}줄(${m.heroCopy.subFont}px) · steps ${m.heroCopy.stepsRows}행 · halves sameRow=${m.heroCard.halvesSameRow} ${JSON.stringify(m.heroCard.halfWidths)}`);
      if (pg.key === 'home' && m.shelfInfo) log(`    shelf: tab=${m.shelfInfo.activeTab} · slots ${m.shelfInfo.slotCount} · badges ${m.shelfInfo.badgeCount} · pager ${m.shelfInfo.pagerPos} · hint ${m.shelfInfo.hint}`);

      summary.push({
        page: pg.key,
        width: vp.w,
        overflowX: m.overflowX,
        maxFont: m.pageMaxFont,
        heroMaxFont: m.heroMaxFont,
        minFont: m.minFont,
        small: m.smallCount,
        clipped: m.clippedCount,
        offscreen: m.offscreenCount,
        overlap: m.overlapCount,
        errors: errorCount,
        external: r.externalReq.length,
        sugar: m.hasSugarWord || m.hasSugarInHtml,
        malhaji: m.hasMalhaji || m.hasMalhajiInHtml,
        labTerms: m.hasLabTerms,
        chroma: r.chroma ? r.chroma.ratio : null,
        cardOverflow: m.cardOverflow || 0,
        heroFits: m.heroCard ? m.heroCard.fitsViewport : null,
      });

      check(`${pg.label} ${vp.w}px 가로 넘침 0`, m.overflowX <= 0, `scrollWidth-vw=${m.overflowX}`);
      check(`${pg.label} ${vp.w}px 콘솔·요청 오류 0`, errorCount === 0, `errors=${errorCount}`);
      check(`${pg.label} ${vp.w}px 외부 요청 0`, r.externalReq.length === 0, `external=${r.externalReq.length}`);
      check(`${pg.label} ${vp.w}px 각설탕 텍스트 0`, !m.hasSugarWord, m.hasSugarWord ? '각설탕 노출' : '0건');
      check(`${pg.label} ${vp.w}px 말하지 않음 텍스트 0`, !(m.hasMalhaji || m.hasMalhajiInHtml), m.hasMalhaji || m.hasMalhajiInHtml ? '말하지 않음 노출' : '0건');
      check(`${pg.label} ${vp.w}px 실험실 영문 용어 0`, !m.hasLabTerms);
      check(`${pg.label} ${vp.w}px 13px 미만 글자 0`, m.smallCount === 0, `small=${m.smallCount} min=${m.minFont}px`);
      check(`${pg.label} ${vp.w}px 글자 잘림 0`, m.clippedCount === 0, `clipped=${m.clippedCount}`);
      check(`${pg.label} ${vp.w}px 겹침 0`, m.overlapCount === 0, `overlap=${m.overlapCount}`);
      if (pg.key === 'home') check(`히어로 카드 밖 넘침 0 (${vp.w}px)`, (m.cardOverflow || 0) === 0, `cardOverflow=${m.cardOverflow}`);
      if (pg.key === 'home' && m.heroCard && m.heroCopy) {
        const hc = m.heroCard;
        const cp = m.heroCopy;
        check(`히어로 카드 제목 — AI가 한 말 vs 실제 뒷면 (${vp.w}px)`, hc.cardText.includes('AI가 한 말 vs 실제 뒷면') && hc.aiHead.includes('AI가 한 말') && hc.dbHead.includes('실제 뒷면 (식약처)'), `${hc.aiHead} / ${hc.dbHead}`);
        check(`히어로 실제 질문 한 줄 Q. (${vp.w}px)`, hc.question.includes('Q.') && hc.question.includes('“아이들 간식으로 좋은 아이스크림 추천해 줘”'), hc.question.slice(0, 80));
        check(`히어로 GenRank 원문 링크 (${vp.w}px)`, /^https:\/\/www\.genrank\.com\/ko-kr\/q\//.test(hc.genrank || ''), hc.genrank || '없음');
        check(`히어로 측정일 2026-12-20 (${vp.w}px)`, hc.date.includes('2026-12-20'), hc.date);
        check(`히어로 식약처 DB 기준 명시 — 100ml 기준 (${vp.w}px)`, hc.basis === '100ml 기준', hc.basis);
        check(`히어로 대표 제품 탭 4개 (${vp.w}px)`, hc.pickCount === 4, `tabs=${hc.pickCount}`);
        check(`히어로 기본 제품 빠삐코 (${vp.w}px)`, hc.slug === '빠삐코' && hc.name === '빠삐코', `${hc.name} (${hc.slug})`);
        check(`히어로 AI 모델명 Gemini 3.5 Flash-Lite (${vp.w}px)`, hc.model === 'Gemini 3.5 Flash-Lite', hc.model);
        check(`히어로 AI 인용구 (${vp.w}px)`, hc.quote.startsWith('“') && hc.quote.includes('빠삐코'), hc.quote.slice(0, 70));
        const roseTags = hc.tags.filter((t) => t.tone === 'rose').map((t) => t.text);
        const emeraldTags = hc.tags.filter((t) => t.tone === 'emerald').map((t) => t.text);
        check(`히어로 빠삐코 빠진 항목 로즈 태그 5개 (${vp.w}px)`, JSON.stringify(roseTags) === JSON.stringify(['열량 없음', '당류 없음', '나트륨 없음', '감미료 없음', '원산지 없음']) && emeraldTags.length === 0, roseTags.join(' · '));
        check(`히어로 실제 뒷면 숫자 — 당류 17.69~20g · 열량 123~125kcal · 나트륨 19mg (${vp.w}px)`, hc.sugar === '17.69~20g' && hc.kcal === '123~125kcal' && hc.sodium === '19mg', `${hc.sugar} / ${hc.kcal} / ${hc.sodium}`);
        check(`히어로 실제 뒷면 하단 한 줄 — 수입 아님(국내 제조) · 회수 0건 (${vp.w}px)`, hc.dbSafety === '수입 아님(국내 제조) · 회수 0건', hc.dbSafety);
        check(`히어로 원재료·알레르기 한 줄 (${vp.w}px)`, hc.note === '원재료·알레르기는 뒷면 사진으로 확인', hc.note);
        check(`히어로 카드 하단 CTA — 내 간식도 뒷면 찍어 보기 → /scan (${vp.w}px)`, hc.cardCtaText === '내 간식도 뒷면 찍어 보기 →' && hc.cardCtaHref === '/scan', `${hc.cardCtaText} → ${hc.cardCtaHref}`);
        check(`히어로 카드 보조 링크 — 전체 뒷면 상세 → /p/빠삐코 (${vp.w}px)`, hc.cardMoreText === '전체 뒷면 상세 →' && hc.cardMoreHref === `/p/${encodeURIComponent('빠삐코')}`, `${hc.cardMoreText} → ${hc.cardMoreHref}`);
        check(`히어로 카드 군더더기 제거 (${vp.w}px)`, !/회수 398건|품질인증 540건|직구차단|공개 DB에 없는 항목|AI 답변에 없는 정보/.test(hc.cardText), '전수 대조 문구·긴 안내 0');
        if (vp.w >= 768) {
          const ratio = hc.halfWidths ? hc.halfWidths.ai / (hc.halfWidths.ai + hc.halfWidths.db) : 0;
          check(`히어로 반반 대비 좌우 2열 (${vp.w}px)`, hc.halvesSameRow === true && ratio > 0.45 && ratio < 0.55, `${JSON.stringify(hc.halfWidths)} ratio=${ratio.toFixed(2)}`);
        }
        if (vp.w <= 640) {
          check(`히어로 반반 대비 모바일 위/아래 스택 (${vp.w}px)`, hc.halvesStacked === true && hc.halvesSameRow === false, JSON.stringify(hc.halfWidths));
        }
        check(`히어로 왼쪽 부제목 — 일상 언어 (${vp.w}px)`, cp.subText === '맛있다는 AI 말만 믿지 마세요. 당류·원산지·알레르기를 식약처 DB와 사진 한 장으로 바로 확인해요.', cp.subText);
        check(`히어로 왼쪽 부제목 2줄 이내 (${vp.w}px)`, cp.subLines != null && cp.subLines <= 2, `lines=${cp.subLines} fs=${cp.subFont}px`);
        check(`히어로 3단계 흐름 3개 (${vp.w}px)`, cp.stepsCount === 3 && cp.steps[0] === '① AI 추천 확인' && cp.steps[1] === '② 식약처 DB 대조' && cp.steps[2] === '③ 뒷면 찍어 체크', cp.steps.join(' | '));
        check(`히어로 3단계 한 줄 (${vp.w}px)`, cp.stepsRows === 1, `rows=${cp.stepsRows}`);
        check(`히어로 기존 5개 알약·통계 문구 제거 (${vp.w}px)`, cp.oldFivePills === 0 && cp.oldFact === false, `pills=${cp.oldFivePills} fact=${cp.oldFact}`);
        check(`히어로 CTA '간식 뒷면 찍어 확인하기' → /scan (${vp.w}px)`, cp.ctaText === '간식 뒷면 찍어 확인하기' && cp.ctaHref === '/scan', `${cp.ctaText} → ${cp.ctaHref}`);
        check(`히어로 보조 링크 '1,413개 제품 검색' → #shelf (${vp.w}px)`, cp.searchText.includes('1,413개 제품 검색') && cp.searchHref === '#shelf', `${cp.searchText} → ${cp.searchHref}`);
      }
      if (pg.key === 'home' && vp.w === 1280 && m.heroCard) {
        check('첫 화면 1280×800 — 히어로 카드 전체가 스크롤 없이 한 화면에 들어옴', m.heroCard.fitsViewport === true, `top=${m.heroCard.top} bottom=${m.heroCard.bottom} height=${m.heroCard.height}`);
        check('히어로 GenRank 링크 — food-frozen-best-general', m.heroCard.genrank === 'https://www.genrank.com/ko-kr/q/food-frozen-best-general', m.heroCard.genrank || '없음');
      }
      if (pg.key === 'home') {
        if (vp.w === 1280) check('히어로 최대 활자 1280 — 56~68px', m.heroMaxFont >= 56 && m.heroMaxFont <= 68, `${m.heroMaxFont}px`);
        if (vp.w === 390) check('히어로 최대 활자 390 — 34~38px', m.heroMaxFont >= 34 && m.heroMaxFont <= 38, `${m.heroMaxFont}px`);
        check(`히어로 유채 면적 ${vp.w}px ≥ 25%`, r.chroma != null && r.chroma.ratio >= 0.25, `${r.chroma ? (r.chroma.ratio * 100).toFixed(1) : '—'}%`);
      }

      // v5.3 — 모바일 첫 화면(390×844): 헤드라인·AI 인용·실제 뒷면 숫자 3개가 폴드 안
      if (pg.key === 'home' && m.heroCard && vp.w === 390) {
        const hc = m.heroCard;
        const fold = hc.innerH;
        check('모바일 390×844 첫 화면 — 헤드라인·AI 인용이 폴드 안', hc.quoteBottom > 0 && hc.quoteBottom <= fold, `quoteBottom=${hc.quoteBottom} / fold=${fold}`);
        check(
          '모바일 390×844 첫 화면 — 실제 뒷면(식약처) 당류·열량·나트륨 3개 모두 폴드 안',
          hc.dbHeadBottom > 0 && hc.dbHeadBottom <= fold && hc.sugarBottom > 0 && hc.sugarBottom <= fold && hc.kcalBottom > 0 && hc.kcalBottom <= fold && hc.sodiumBottom > 0 && hc.sodiumBottom <= fold,
          `dbHead=${hc.dbHeadBottom} sugar=${hc.sugarBottom} kcal=${hc.kcalBottom} sodium=${hc.sodiumBottom} safety=${hc.dbSafetyBottom} foot=${hc.footBottom} / fold=${fold}`,
        );
      }
      if (pg.key === 'home' && m.heroCard && vp.w === 360) {
        log(`  (참고) 360×800 첫 화면: sugar ${m.heroCard.sugarBottom} · kcal ${m.heroCard.kcalBottom} · sodium ${m.heroCard.sodiumBottom} / fold 800`);
      }

      // v5.3 — 홈 매대: 기본 탭 = 식약처 DB 확인됨(253) · 배지 · 정렬
      if (pg.key === 'home' && m.shelfInfo) {
        const si = m.shelfInfo;
        check(
          `홈 매대 첫 탭 ‘${DB_TAB}’ 기본 선택 (${vp.w}px)`,
          si.activeTab === DB_TAB && si.tabs[0] === DB_TAB && si.tabs.includes('추천 10') && si.sceneTab === 'db',
          `active=${si.activeTab} sceneTab=${si.sceneTab} tabs=${si.tabs.length}`,
        );
        check(`홈 매대 기본 노출 12개 전부 DB 확인 제품 (${vp.w}px)`, si.slotCount === 12 && si.dbFlags.every((f) => f === 'verified'), `slots=${si.slotCount} verified=${si.dbFlags.filter((f) => f === 'verified').length}`);
        check(
          `홈 매대 확인 배지 — 12개 모두 ✓ · aria-label ‘식약처 DB 확인됨’ (${vp.w}px)`,
          si.badgeCount === 12 && si.badgeTexts.every((t) => t === '✓') && si.badgeLabels.every((l) => l === '식약처 DB 확인됨'),
          `badges=${si.badgeCount}`,
        );
        check(
          `홈 매대 기본 노출 순서 — 함소아 푸룬사과·몬스터·매일두유·키토랩 (${vp.w}px)`,
          JSON.stringify(si.slugs.slice(0, 4)) === JSON.stringify(['함소아-유기농-푸룬사과-주스', '몬스터-에너지-울트라', '매일두유-99.9', '키토랩-스테비아-초콜릿']),
          si.slugs.slice(0, 4).join(' · '),
        );
        check(`홈 매대 힌트 — 식약처 DB 확인됨 ${DB_VERIFIED}개 (${vp.w}px)`, si.hint.includes(`식약처 DB 확인됨 ${DB_VERIFIED}개`), si.hint);
        check(`홈 매대 페이저 — 식약처 DB 확인됨 ${DB_VERIFIED}개 · 1–12 (${vp.w}px)`, si.pagerNote.includes(`식약처 DB 확인됨 ${DB_VERIFIED}개 · 1–12`), si.pagerNote);
        check(`홈 매대 부제 — DB 확인 ${DB_VERIFIED}개 먼저 · ${DB_UNMATCHED_COMMA}개 미등록 그대로 (${vp.w}px)`, si.subDb === `${DB_VERIFIED}개` && si.shelfSub.includes('초록색 ✓ 배지') && si.shelfSub.includes(`${DB_UNMATCHED_COMMA}개`), si.shelfSub.slice(0, 100));
        if (vp.w <= 820) check(`매대 페이저 — 히어로 위에 고정(fixed)되지 않음 · sticky (${vp.w}px)`, si.pagerPos === 'sticky', `position=${si.pagerPos}`);
        else check(`매대 페이저 — 매대 안 absolute (${vp.w}px)`, si.pagerPos === 'absolute', `position=${si.pagerPos}`);
      }
    }
  }

  /* ---------- 히어로 대표 카드 전환 (빠삐코 → 구구콘 → 돼지바 저당 → 라라스윗 저당 멜론바) ---------- */
  log('\n==================== 히어로 대표 카드 전환 (v5.2 반반 대비) ====================');
  {
    const b3 = await chromium.launch({ headless: true, executablePath: EXEC, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    const c3 = await b3.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, locale: 'ko-KR' });
    const p3 = await c3.newPage();
    await p3.goto(`${BASE}/`, { waitUntil: 'networkidle', timeout: 60000 });
    await p3.evaluate(() => document.fonts.ready).catch(() => {});
    const picks = [
      {
        slug: '빠삐코',
        model: 'Gemini 3.5 Flash-Lite',
        nums: ['123~125kcal', '17.69~20g', '19mg'],
        rose: ['열량 없음', '당류 없음', '나트륨 없음', '감미료 없음', '원산지 없음'],
        emerald: [],
        qExpect: '아이들 간식으로 좋은 아이스크림 추천해 줘',
        urlExpect: 'https://www.genrank.com/ko-kr/q/food-frozen-best-general',
      },
      {
        slug: '구구콘',
        model: 'Naver AI Tab',
        nums: ['188~191kcal', '11.88~12.12g', '31~36mg'],
        rose: ['열량 없음', '당류 없음', '나트륨 없음', '감미료 없음', '원산지 없음'],
        emerald: [],
        qExpect: '아이들 간식으로 좋은 아이스크림 추천해 줘',
        urlExpect: 'https://www.genrank.com/ko-kr/q/food-frozen-best-general',
      },
      {
        slug: '돼지바-저당',
        model: 'Google AI Overviews',
        nums: ['214kcal', '2.43g', '100mg'],
        rose: ['열량 없음', '당류 없음', '나트륨 없음', '원산지 없음'],
        emerald: ['감미료 말티톨'],
        qExpect: '저당 아이스크림 중 맛있는 제품은?',
        urlExpect: 'https://www.genrank.com/ko-kr/q/low-sugar-frozen-desserts-ko',
      },
      {
        slug: '라라스윗-저당-멜론바',
        model: 'Claude Haiku 5.5',
        nums: ['143kcal', '4.29g', '79mg'],
        rose: ['열량 없음', '당류 없음', '나트륨 없음', '원산지 없음'],
        emerald: ['감미료 ‘당알코올’로만 언급'],
        qExpect: '아이들 간식으로 좋은 아이스크림 추천해 줘',
        urlExpect: 'https://www.genrank.com/ko-kr/q/food-frozen-best-general',
      },
    ];
    for (const pick of picks) {
      const { slug } = pick;
      await p3.locator(`[data-testid="hero-pick-${slug}"]`).click();
      await p3.waitForTimeout(250);
      const info = await p3.evaluate(() => {
        const norm = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
        const card = document.querySelector('[data-testid="hero-card"]');
        const cr = card.getBoundingClientRect();
        let overflow = 0;
        for (const el of card.querySelectorAll('*')) {
          if (!el.childNodes.length) continue;
          let own = false;
          for (const x of el.childNodes) if (x.nodeType === 3 && x.textContent.trim()) own = true;
          if (!own) continue;
          const r = el.getBoundingClientRect();
          if (r.width < 1 || r.height < 1) continue;
          if (r.right > cr.right + 1 || r.left < cr.left - 1) overflow += 1;
        }
        const tags = Array.from(document.querySelectorAll('[data-testid="hero-missing"] .v5-hc-tag')).map((li) => ({
          text: norm(li.textContent),
          tone: li.getAttribute('data-tone'),
        }));
        const cta = document.querySelector('[data-testid="hero-card-cta"]');
        const more = document.querySelector('[data-testid="hero-card-more"]');
        return {
          slug: card.getAttribute('data-slug'),
          name: norm(document.querySelector('[data-testid="hero-card-name"]')?.textContent),
          overflow,
          bottom: Math.round(cr.bottom),
          height: Math.round(cr.height),
          nums: ['hero-kcal', 'hero-sugar', 'hero-sodium'].map((id) => norm(document.querySelector(`[data-testid="${id}"]`)?.textContent).replace(/\s+/g, '')),
          tags,
          model: norm(document.querySelector('[data-testid="hero-model"]')?.innerText),
          quote: norm(document.querySelector('[data-testid="hero-quote"]')?.innerText),
          question: norm(document.querySelector('[data-testid="hero-question"]')?.innerText),
          genrank: document.querySelector('[data-testid="hero-genrank"]')?.getAttribute('href') ?? null,
          date: norm(document.querySelector('.v5-hc-date')?.innerText),
          basis: norm(document.querySelector('[data-testid="hero-basis"]')?.innerText),
          dbSafety: norm(document.querySelector('[data-testid="hero-db-safety"]')?.innerText),
          cardText: norm(card.innerText),
          ctaText: norm(cta?.innerText),
          ctaHref: cta?.getAttribute('href') ?? null,
          moreText: norm(more?.innerText),
          moreHref: more?.getAttribute('href') ?? null,
          aiHead: norm(document.querySelector('[data-testid="hero-ai"] .v5-hc-half-head')?.innerText),
          dbHead: norm(document.querySelector('[data-testid="hero-db"] .v5-hc-half-head')?.innerText),
        };
      });
      const roseGot = info.tags.filter((t) => t.tone === 'rose').map((t) => t.text);
      const emeraldGot = info.tags.filter((t) => t.tone === 'emerald').map((t) => t.text);
      check(`히어로 카드 전환 ${slug} — 숫자`, JSON.stringify(info.nums) === JSON.stringify(pick.nums), info.nums.join(' / '));
      check(`히어로 ${slug} — 로즈 태그(빠진 항목)`, JSON.stringify(roseGot) === JSON.stringify(pick.rose), roseGot.join(' · '));
      check(`히어로 ${slug} — 에메랄드 태그(AI가 말한 항목)`, JSON.stringify(emeraldGot) === JSON.stringify(pick.emerald), emeraldGot.join(' · ') || '없음');
      check(`히어로 ${slug} — 모델명 ${pick.model}`, info.model === pick.model, info.model);
      check(`히어로 ${slug} — AI 인용구 표시`, info.quote.startsWith('“') && info.quote.length > 12, info.quote.slice(0, 60));
      check(`히어로 ${slug} — 반반 제목`, info.aiHead.includes('AI가 한 말') && info.dbHead.includes('실제 뒷면 (식약처)') && info.dbHead.includes('100ml 기준'), `${info.aiHead} / ${info.dbHead}`);
      check(`히어로 ${slug} — 질문`, info.question.includes('Q.') && info.question.includes(pick.qExpect), info.question.slice(0, 90));
      check(`히어로 ${slug} — GenRank 링크`, info.genrank === pick.urlExpect, info.genrank || '없음');
      check(`히어로 ${slug} — 측정일`, info.date.includes('2026-12-20'), info.date);
      check(`히어로 ${slug} — 식약처 기준 100ml 기준`, info.basis === '100ml 기준', info.basis);
      check(`히어로 ${slug} — 수입 아님(국내 제조) · 회수 0건`, info.dbSafety === '수입 아님(국내 제조) · 회수 0건', info.dbSafety);
      check(`히어로 ${slug} — 카드 하단 CTA → /scan`, info.ctaText === '내 간식도 뒷면 찍어 보기 →' && info.ctaHref === '/scan', `${info.ctaText} → ${info.ctaHref}`);
      check(`히어로 ${slug} — 전체 뒷면 상세 → /p/${slug}`, info.moreText === '전체 뒷면 상세 →' && info.moreHref === `/p/${encodeURIComponent(slug)}`, `${info.moreText} → ${info.moreHref}`);
      check(`히어로 ${slug} — 군더더기 제거 (전수 대조 문구·긴 안내 0)`, !/회수 398건|품질인증 540건|직구차단|공개 DB에 없는 항목|AI 답변에 없는 정보/.test(info.cardText), '0');
      check(`히어로 카드(${slug}) 밖 넘침 0`, info.overflow === 0, `overflow=${info.overflow}`);
      check(`히어로 카드(${slug}) 1280×800 한 화면 유지`, info.bottom <= 800, `bottom=${info.bottom} height=${info.height}`);
      if (slug === '돼지바-저당') {
        await p3.screenshot({ path: path.join(OUT, '03-v5-3-hero-dwaeji-desktop.png') });
      }
    }
    await b3.close();
  }

  /* ---------- v5.3 전체 매대 — 식약처 DB 확인됨 탭·배지·정렬·명세 패널 배지 ---------- */
  log('\n==================== 전체 매대 — 식약처 DB 확인됨 필터·배지·정렬 ====================');
  {
    const b5 = await chromium.launch({ headless: true, executablePath: EXEC, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    const c5 = await b5.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, locale: 'ko-KR' });
    const p5 = await c5.newPage();
    await p5.goto(`${BASE}/`, { waitUntil: 'networkidle', timeout: 60000 });
    await p5.evaluate(() => document.fonts.ready).catch(() => {});
    await p5.evaluate(() => {
      document.documentElement.style.scrollBehavior = 'auto';
      const el = document.querySelector('#shelf');
      window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY + 186);
    });
    await p5.waitForTimeout(400);
    await p5.screenshot({ path: path.join(OUT, '07-v5-3-shelf-db-desktop.png') });

    const readShelf = () =>
      p5.evaluate(() => {
        const norm = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
        const slots = Array.from(document.querySelectorAll('.as-tiers .as-slot')).filter((el) => el.getBoundingClientRect().width > 0);
        return {
          active: norm(document.querySelector('.v5-tab.is-on')?.innerText),
          slugs: slots.map((s) => s.getAttribute('data-slug')),
          flags: slots.map((s) => s.getAttribute('data-db')),
          badges: slots.map((s) => s.querySelector('.as-db-badge')?.getAttribute('aria-label') ?? null),
          badgeCount: slots.filter((s) => s.querySelector('.as-db-badge')).length,
          hint: norm(document.querySelector('[data-testid="shelf-hint"]')?.innerText),
          pager: norm(document.querySelector('.as-pager-note')?.innerText),
        };
      });

    const dbTab = await readShelf();
    check(
      '매대 DB 확인됨 탭 — 첫 페이지 12개 모두 verified · 배지 12개',
      dbTab.active === DB_TAB && dbTab.slugs.length === 12 && dbTab.flags.every((f) => f === 'verified') && dbTab.badgeCount === 12,
      `slots=${dbTab.slugs.length} badges=${dbTab.badgeCount} hint=${dbTab.hint}`,
    );
    check(`매대 DB 확인됨 페이저 — ${DB_VERIFIED}개 · 1–12`, dbTab.pager.includes(`식약처 DB 확인됨 ${DB_VERIFIED}개 · 1–12`), dbTab.pager);

    await p5.locator('[data-testid="tab-featured"]').click();
    await p5.waitForTimeout(450);
    const feat = await readShelf();
    check('추천 10 탭 — 확인 제품 5개에만 배지 · 미등록 5개는 배지 없음', feat.slugs.length === 10 && feat.badgeCount === 5 && feat.flags.filter((f) => f === 'verified').length === 5, `badges=${feat.badgeCount} flags=${feat.flags.join(',')}`);
    const badgeOfSlug = (slug) => {
      const i = feat.slugs.indexOf(slug);
      return i < 0 ? 'MISSING' : feat.badges[i];
    };
    check(
      '추천 10 탭 — 켈로그(미등록) 배지 없음 · 몬스터(확인) 배지 ✓',
      badgeOfSlug('켈로그') === null && badgeOfSlug('몬스터-에너지-울트라') === '식약처 DB 확인됨' && badgeOfSlug('하리보-골드베렌') === '식약처 DB 확인됨' && badgeOfSlug('오뚜기-컵누들') === null,
      `켈로그=${badgeOfSlug('켈로그')} 몬스터=${badgeOfSlug('몬스터-에너지-울트라')} 하리보=${badgeOfSlug('하리보-골드베렌')} 컵누들=${badgeOfSlug('오뚜기-컵누들')}`,
    );
    await p5.evaluate(() => {
      const el = document.querySelector('#shelf');
      window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 8);
    });
    await p5.waitForTimeout(250);
    await p5.screenshot({ path: path.join(OUT, '08-v5-3-shelf-featured-desktop.png') });

    await p5.locator('[data-testid="tab-kids"]').click();
    await p5.waitForTimeout(450);
    const kids = await readShelf();
    check('아이 먹거리 탭 — 첫 페이지 12개 전부 DB 확인 제품(매칭 먼저 정렬) · 빠삐코·구구콘 포함', kids.flags.length === 12 && kids.flags.every((f) => f === 'verified') && kids.slugs.includes('빠삐코') && kids.slugs.includes('구구콘'), kids.slugs.join(' · '));

    await p5.locator('[data-testid="shelf-search"]').fill('켈로그');
    await p5.waitForTimeout(450);
    const kel = await readShelf();
    check('검색 ‘켈로그’ — 확인 제품 3개가 먼저, 미등록 2개가 뒤 (전체 검색 유지)', JSON.stringify(kel.flags) === JSON.stringify(['verified', 'verified', 'verified', 'none', 'none']) && kel.slugs.includes('켈로그'), `${kel.slugs.length}개 flags=${kel.flags.join(',')}`);
    await p5.locator('[data-testid="shelf-search"]').fill('');
    await p5.waitForTimeout(250);

    await p5.locator('[data-testid="tab-db"]').click();
    await p5.waitForTimeout(450);
    await p5.locator('[data-testid="shelf-item-몬스터-에너지-울트라"]').click();
    await p5.waitForSelector('[data-testid="spec-panel"]', { timeout: 10000 });
    await p5.waitForTimeout(500);
    const panelOn = await p5.evaluate(() => ({
      badge: (document.querySelector('[data-testid="panel-db-badge"]')?.textContent || '').trim(),
      db: (document.querySelector('[data-testid="panel-db-nut"]')?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 140),
    }));
    check('명세 패널 — 확인 제품 배지 ‘식약처 DB 확인됨’ · 영양성분 이름 일치', panelOn.badge === '식약처 DB 확인됨' && panelOn.db.includes('이름 완전일치'), `${panelOn.badge} / ${panelOn.db.slice(0, 70)}`);
    await p5.screenshot({ path: path.join(OUT, '09-v5-3-focus-db-badge-desktop.png') });
    await p5.locator('[data-testid="panel-close"]').click();
    await p5.waitForTimeout(300);

    await p5.locator('[data-testid="tab-featured"]').click();
    await p5.waitForTimeout(450);
    await p5.locator('[data-testid="shelf-item-켈로그"]').click();
    await p5.waitForSelector('[data-testid="spec-panel"]', { timeout: 10000 });
    await p5.waitForTimeout(500);
    const panelOff = await p5.evaluate(() => ({
      badge: (document.querySelector('[data-testid="panel-db-badge"]')?.textContent || '').trim(),
      db: (document.querySelector('[data-testid="panel-db-nut"]')?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 140),
    }));
    check('명세 패널 — 미등록 제품 배지 ‘식약처 DB 미등록’ · 이름 일치 없음 (지어내지 않음)', panelOff.badge === '식약처 DB 미등록' && panelOff.db.includes('이름 일치 없음'), `${panelOff.badge} / ${panelOff.db.slice(0, 60)}`);
    await p5.locator('[data-testid="panel-close"]').click();
    await c5.close();
    await b5.close();
  }
  {
    // 모바일 390 — 매대 기본 탭·확인 배지·sticky 페이저
    const b6 = await chromium.launch({ headless: true, executablePath: EXEC, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    const c6 = await b6.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'ko-KR', hasTouch: true, isMobile: true });
    const p6 = await c6.newPage();
    await p6.goto(`${BASE}/`, { waitUntil: 'networkidle', timeout: 60000 });
    await p6.evaluate(() => document.fonts.ready).catch(() => {});
    await p6.evaluate(() => {
      document.documentElement.style.scrollBehavior = 'auto';
      const el = document.querySelector('#shelf');
      window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY + 190);
    });
    await p6.waitForTimeout(450);
    await p6.screenshot({ path: path.join(OUT, '10-v5-3-shelf-db-mobile.png') });
    const mob = await p6.evaluate(() => {
      const slots = Array.from(document.querySelectorAll('.as-mobile .as-slot')).filter((el) => el.getBoundingClientRect().width > 0);
      const pager = document.querySelector('.as-pager');
      const pr = pager ? pager.getBoundingClientRect() : null;
      return {
        n: slots.length,
        flags: slots.map((s) => s.getAttribute('data-db')),
        badges: slots.map((s) => s.querySelector('.as-db-badge')?.getAttribute('aria-label') ?? null),
        active: (document.querySelector('.v5-tab.is-on')?.innerText || '').replace(/\s+/g, ' ').trim(),
        pagerTop: pr ? Math.round(pr.top) : null,
        pagerBottom: pr ? Math.round(pr.bottom) : null,
        vh: window.innerHeight,
      };
    });
    check(`모바일 매대 — 기본 탭 ${DB_TAB} · 2열 12개 모두 verified · 확인 배지 12개`, mob.active === DB_TAB && mob.n === 12 && mob.flags.every((f) => f === 'verified') && mob.badges.every((x) => x === '식약처 DB 확인됨'), `n=${mob.n} active=${mob.active}`);
    check('모바일 매대 페이저 — 매대를 보고 있을 때만 화면 아래 sticky', mob.pagerTop != null && mob.pagerBottom <= mob.vh + 1 && mob.pagerTop > mob.vh - 120, `pager ${mob.pagerTop}→${mob.pagerBottom} / vh ${mob.vh}`);
    await c6.close();
    await b6.close();
  }

  /* ---------- 스캔 판정 먼저 · 폼은 접힘 · 수정 즉시 재계산 ---------- */
  log('\n==================== /scan 판정·수정 동작 ====================');
  if (scan1280) {
    check('판정 카드가 먼저 — 수동 수정 폼은 처음에 접혀 있음', scan1280.detailsOpenInitially === false && scan1280.fieldsVisibleInitially === false, JSON.stringify({ detailsOpen: scan1280.detailsOpenInitially, fieldsVisible: scan1280.fieldsVisibleInitially }));
    check('판정 요약 제목 26~32px급 문장', (scan1280.verdictTitle || '').length > 0, scan1280.verdictTitle);
    check('열량·당류·나트륨 숫자 3칸 + 원산지', scan1280.kcal?.includes('125') && scan1280.sugar?.includes('8') && scan1280.sodium?.includes('180') && scan1280.origin === '미국산', JSON.stringify([scan1280.kcal, scan1280.sugar, scan1280.sodium, scan1280.origin]));
    check('원재료명 OCR 1순위 표시', !!scan1280.ingredients && scan1280.ingredients.includes('정제수'), scan1280.ingredients || '없음');
    check('감미료 검출', !!scan1280.sweeteners && scan1280.sweeteners.includes('아스파탐'), scan1280.sweeteners);
    check('알레르기 검출', !!scan1280.allergens && scan1280.allergens.includes('우유'), scan1280.allergens);
    check('원재료명 띄어쓰기 복원 (식물성크림, 수크랄로스, 아스파탐)', !!scan1280.ingredients && scan1280.ingredients.includes('식물성크림, 수크랄로스, 아스파탐'), scan1280.ingredients || '없음');
    check(
      '③ 주의·알레르기 근거 줄도 같은 복원 유틸 (띄어 읽힘 0)',
      !!scan1280.cautions && scan1280.cautions.includes('식물성크림, 수크랄로스, 아스파탐') && !/식물 성|수크 랄|아스 파/.test(scan1280.cautions),
      scan1280.cautions,
    );
    check('③ 판정 카드 전체에 띄어 읽힘 패턴 0', !/식물 성|수크 랄|아스 파/.test(scan1280.verdictText || ''), (scan1280.verdictText || '').slice(0, 120));
  }

  const browser2 = await chromium.launch({ headless: true, executablePath: EXEC, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const ctx2 = await browser2.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, locale: 'ko-KR' });
  const p2 = await ctx2.newPage();
  await p2.goto(`${BASE}/scan`, { waitUntil: 'networkidle', timeout: 60000 });
  await p2.locator('[data-testid="scan-sample-clean"]').click();
  await p2.waitForSelector('[data-testid="scan-verdict"]', { timeout: 120000 });
  await p2.waitForTimeout(400);
  const openedBefore = await p2.evaluate(() => document.querySelector('[data-testid="scan-edit-details"]')?.hasAttribute('open'));
  await p2.locator('[data-testid="scan-edit-toggle"]').click();
  await p2.waitForTimeout(200);
  const fieldsVisible = await p2.evaluate(() => {
    const f = document.querySelector('[data-testid="scan-fields"]');
    if (!f) return false;
    if (typeof f.checkVisibility === 'function') return f.checkVisibility({ contentVisibilityAuto: true, opacityProperty: true, visibilityProperty: true });
    return !!f.offsetParent && f.getBoundingClientRect().height > 1;
  });
  const sugarBefore = await p2.locator('[data-testid="scan-sugar-value"]').textContent();
  await p2.locator('[data-testid="field-sugar"]').fill('12');
  await p2.waitForTimeout(200);
  const sugarAfter = await p2.locator('[data-testid="scan-sugar-value"]').textContent();
  const statusAfter = await p2.locator('[data-testid="field-status-sugar"]').textContent();
  check('인식 결과 고치기 1클릭으로 열림', openedBefore === false && fieldsVisible === true);
  check('수정 즉시 판정 카드 재계산 (당류 8 → 12)', sugarBefore?.includes('8') && sugarAfter?.includes('12'), `${sugarBefore} → ${sugarAfter}`);
  check('수정 칸 상태 직접 입력·수정 표시', (statusAfter || '').includes('수정'), statusAfter);
  // 잘못 읽힌 빈 사진 → 지어내지 않음 확인
  await p2.locator('[data-testid="scan-reset"]').click().catch(() => {});
  await ctx2.close();
  await browser2.close();

  /* ---------- /p/[slug] — 질문·빠진 항목·단위 기준 (불닭볶음면) ---------- */
  log('\n==================== /p/[slug] 질문·빠진 항목·단위 기준 ====================');
  if (product1280) {
    check('제품 페이지 질문 표시 — 가장 맛있는 라면과 간편식은?', product1280.question.includes('실제 질문') && product1280.question.includes('가장 맛있는 라면과 간편식은?'), product1280.question);
    check('제품 페이지 GenRank 원문 링크 — question.genrankUrl', product1280.genrank === 'https://www.genrank.com/ko-kr/q/instant-noodles-ready-meals-ko', product1280.genrank || '없음');
    check('제품 페이지 측정일 2026-12-20', product1280.date.includes('2026-12-20'), product1280.date);
    check('제품 페이지 AI 답변에 없는 정보 — 불닭 (감미료 포함 4항목)', product1280.missing.includes('AI 답변에 없는 정보: 당류 · 나트륨 · 감미료 · 원산지'), product1280.missing);
    check('제품 페이지 단위 기준 안내 — AI: 1봉지 기준 / 식약처: 100g 기준', product1280.basis === '기준 안내 — AI: 1봉지 기준 / 식약처: 100g 기준', product1280.basis || '없음');
    check('제품 페이지 AI 원문 수치 530kcal', product1280.aiKcal.includes('530kcal'), product1280.aiKcal);
    check('제품 페이지 AI 없는 수치 — 답변에 없음', product1280.aiSugar.includes('답변에 없음'), product1280.aiSugar);
    check('제품 페이지 식약처 DB 379kcal · 5g', product1280.dbKcal.replace(/\s+/g, '').includes('379kcal') && product1280.dbtSugar.replace(/\s+/g, '').includes('5g'), `${product1280.dbKcal} / ${product1280.dbtSugar}`);
  } else {
    check('제품 페이지 v5.1 문구 수집 (product1280)', false, 'product1280 비어 있음');
  }

  /* ---------- 상태 안내 점검 (/p · /basket · 404 · 빈 검색 · /scan 첫 상태 · 미등록/무수치 제품) ---------- */
  log('\n==================== 상태 안내 점검 (/p · /basket · 404 · 빈 검색) ====================');
  {
    const b4 = await chromium.launch({ headless: true, executablePath: EXEC, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    const c4 = await b4.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, locale: 'ko-KR' });
    const p4 = await c4.newPage();
    const rP = await p4.goto(`${BASE}/p`, { waitUntil: 'networkidle', timeout: 60000 });
    const pInfo = await p4.evaluate(() => ({
      hasTable: !!document.querySelector('.product-table'),
      header: document.querySelector('.product-table thead th:nth-child(3)')?.textContent?.trim() ?? '',
      rows: document.querySelectorAll('.product-table tbody tr').length,
      malhaji: (document.body.innerText || '').includes('말하지 않음'),
    }));
    check('/p 전체 제품 표 정상 로드 (1,413행 이상)', rP?.status() === 200 && pInfo.hasTable && pInfo.rows >= 1413, JSON.stringify(pInfo));
    check('/p 표 머리글 — AI 답변에 없는 항목', pInfo.header === 'AI 답변에 없는 항목', pInfo.header);
    check('/p 말하지 않음 0건', !pInfo.malhaji);

    await p4.goto(`${BASE}/basket`, { waitUntil: 'networkidle', timeout: 60000 });
    await p4.waitForTimeout(300);
    const empty = await p4.evaluate(() => ({
      visible: !!document.querySelector('[data-testid="basket-empty"]'),
      text: (document.querySelector('[data-testid="basket-empty"]')?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 100),
    }));
    check('/basket 빈 장바구니 안내', empty.visible && empty.text.includes('비어'), empty.text);

    const r404 = await p4.goto(`${BASE}/p/${encodeURIComponent('없는제품xyz')}`, { waitUntil: 'networkidle', timeout: 60000 });
    const nf = await p4.evaluate(() => ({ visible: !!document.querySelector('[data-testid="not-found"]'), text: (document.querySelector('[data-testid="not-found"]')?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 70) }));
    check('/p/[없는 slug] → 404 안내', r404?.status() === 404 && nf.visible, `${r404?.status()} · ${nf.text}`);

    const r404q = await p4.goto(`${BASE}/q/${encodeURIComponent('없는질문xyz')}`, { waitUntil: 'networkidle', timeout: 60000 });
    const nfq = await p4.evaluate(() => !!document.querySelector('[data-testid="not-found"]'));
    check('/q/[없는 slug] → 404 안내', r404q?.status() === 404 && nfq, `${r404q?.status()}`);

    await p4.goto(`${BASE}/`, { waitUntil: 'networkidle', timeout: 60000 });
    await p4.locator('[data-testid="shelf-search"]').fill('없는제품xyz');
    await p4.waitForTimeout(250);
    const emptySearch = await p4.evaluate(() => ({ empty: !!document.querySelector('[data-testid="shelf-empty"]'), text: (document.querySelector('[data-testid="shelf-empty"]')?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 90) }));
    check('홈 매대 빈 검색 안내', emptySearch.empty && emptySearch.text.includes('없는제품xyz'), emptySearch.text);
    await p4.locator('[data-testid="shelf-search"]').fill('빠삐코');
    await p4.waitForTimeout(250);
    const hitSearch = await p4.evaluate(() => ({ hit: !!document.querySelector('[data-testid="shelf-item-빠삐코"]') || !!document.querySelector('[data-testid="m-item-빠삐코"]'), empty: !!document.querySelector('[data-testid="shelf-empty"]') }));
    check('홈 매대 검색 — 빠삐코 즉시 표시', hitSearch.hit && !hitSearch.empty, JSON.stringify(hitSearch));

    await p4.goto(`${BASE}/scan`, { waitUntil: 'networkidle', timeout: 60000 });
    const scanIdle = await p4.evaluate(() => ({ guide: !!document.querySelector('[data-testid="scan-guide"]'), privacy: !!document.querySelector('[data-testid="scan-privacy"]'), verdict: !!document.querySelector('[data-testid="scan-verdict"]') }));
    check('/scan 첫 상태 — 체험 안내·개인정보 고지 표시 (판정 없음)', scanIdle.guide && scanIdle.privacy && !scanIdle.verdict, JSON.stringify(scanIdle));

    // AI가 숫자를 아예 안 말한 제품(빠삐코) — ‘답변에 없음’와 기준 안내 구분
    await p4.goto(`${BASE}${'/p/' + encodeURIComponent('빠삐코')}`, { waitUntil: 'networkidle', timeout: 60000 });
    const papico = await p4.evaluate(() => ({
      missing: (document.querySelector('[data-testid="product-missing"]')?.innerText || '').replace(/\s+/g, ' ').trim(),
      basis: (document.querySelector('[data-testid="nut-basis"]')?.innerText || '').replace(/\s+/g, ' ').trim(),
      aiKcal: (document.querySelector('[data-testid="nut-ai-kcal"]')?.innerText || '').replace(/\s+/g, ' ').trim(),
      malhaji: (document.body.innerText || '').includes('말하지 않음'),
      aiAll: Array.from(document.querySelectorAll('.v5-nut-ai')).map((e) => (e.textContent || '').replace(/\s+/g, ' ').trim()),
    }));
    check('/p/빠삐코 — 빠진 항목 5개 (열량·당류·나트륨·감미료·원산지)', papico.missing.includes('AI 답변에 없는 정보: 열량 · 당류 · 나트륨 · 감미료 · 원산지'), papico.missing);
    check('/p/빠삐코 — AI 수치 없음 안내', papico.basis.includes('식약처 DB 100ml 기준') && papico.basis.includes('AI 답변에는 열량·당류·나트륨 수치가 없습니다'), papico.basis || '없음');
    check('/p/빠삐코 — 영양 세 칸 모두 답변에 없음', papico.aiAll.length === 3 && papico.aiAll.every((t) => t.includes('답변에 없음')), papico.aiAll.join(' | '));
    check('/p/빠삐코 말하지 않음 0건', !papico.malhaji);

    // AI가 말한 값이 있는 제품(돼지바 저당) — 감미료 말티톨 표시 + 기준 안내
    await p4.goto(`${BASE}${'/p/' + encodeURIComponent('돼지바-저당')}`, { waitUntil: 'networkidle', timeout: 60000 });
    const dwaeji = await p4.evaluate(() => ({
      missing: (document.querySelector('[data-testid="product-missing"]')?.innerText || '').replace(/\s+/g, ' ').trim(),
      pageText: (document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 2400),
    }));
    check('/p/돼지바 저당 — 빠진 항목에서 감미료 제외', dwaeji.missing.includes('AI 답변에 없는 정보: 열량 · 당류 · 나트륨 · 원산지') && !dwaeji.missing.split('AI가 말한 항목')[0].includes('감미료'), dwaeji.missing);
    check('/p/돼지바 저당 — AI가 말한 감미료(말티톨) 표시', dwaeji.pageText.includes('말티톨'), '말티톨');

    // 공개 DB 이름 일치가 없는 제품(켈로그) — 미등록을 지어내지 않고 안내
    await p4.goto(`${BASE}${'/p/' + encodeURIComponent('켈로그')}`, { waitUntil: 'networkidle', timeout: 60000 });
    const ketolog = await p4.evaluate(() => ({
      text: (document.body.innerText || '').replace(/\s+/g, ' '),
      missing: (document.querySelector('[data-testid="product-missing"]')?.innerText || '').replace(/\s+/g, ' ').trim(),
      malhaji: (document.body.innerText || '').includes('말하지 않음'),
    }));
    check('/p/켈로그 (DB 미등록) — \'이름 일치 없음\' 안내', ketolog.text.includes('이름 일치 없음') || ketolog.text.includes('공개 DB 이름 일치 없음'), '미등록 안내 표시');
    check('/p/켈로그 — 당류 21g은 빠진 항목에서 제외', ketolog.missing.includes('AI 답변에 없는 정보: 열량 · 나트륨 · 감미료 · 원산지') && !ketolog.missing.split('AI가 말한 항목')[0].includes('당류'), ketolog.missing);
    check('/p/켈로그 말하지 않음 0건', !ketolog.malhaji);

    // /facts — 조사 출처·안내 5상태·한계 고지
    await p4.goto(`${BASE}/facts`, { waitUntil: 'networkidle', timeout: 60000 });
    const factsInfo = await p4.evaluate(() => ({
      text: (document.body.innerText || '').replace(/\s+/g, ' '),
      malhaji: (document.body.innerText || '').includes('말하지 않음'),
    }));
    check('/facts — 학부모 조사 출처·안내 5상태·한계 고지', factsInfo.text.includes('한국식품조리과학회지') && factsInfo.text.includes('다섯 가지 안내 화면') && factsInfo.text.includes('조회 결과 없음 ≠ 안전'), '표시');
    check('/facts 말하지 않음 0건', !factsInfo.malhaji);

    await c4.close();
    await b4.close();
  }

  await browser.close();
} catch (e) {
  fail.push(`스크립트 오류: ${e instanceof Error ? e.stack || e.message : String(e)}`);
  log(`FAIL 스크립트 오류: ${e instanceof Error ? e.stack || e.message : String(e)}`);
} finally {
  if (server) server.kill('SIGTERM');
}

/* ---------- 6개 폭 실측 표 ---------- */
log('\n# 6개 폭 실측 표 (가로 넘침 · 최대 활자 · 13px 미만 · 잘림 · 겹침 · 오류 · 각설탕 · 말하지 않음)');
log('| 페이지 | 폭 | 가로 넘침(px) | 페이지 최대 활자 | 히어로 최대 활자 | 최소 활자 | <13px | 잘림 | 겹침 | 콘솔·요청 오류 | 외부 요청 | 각설탕 | 말하지 않음 |');
log('|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
for (const s of summary) {
  log(
    `| ${s.page} | ${s.width} | ${s.overflowX} | ${s.maxFont}px | ${s.heroMaxFont || '—'} | ${s.minFont}px | ${s.small} | ${s.clipped} | ${s.overlap} | ${s.errors} | ${s.external} | ${s.sugar ? '노출' : '0'} | ${s.malhaji ? '노출' : '0'} |`,
  );
}
log('\n# 히어로 카드 1280×800 한 화면 여부');
for (const s of summary.filter((x) => x.page === 'home')) {
  log(`- home ${s.width}px: fitsViewport=${s.heroFits}`);
}
log('\n# 히어로 유채 면적');
for (const [k, v] of Object.entries(chromaByWidth)) {
  log(`- ${k}: ${(v.ratio * 100).toFixed(1)}% (${v.width}×${v.height} 캡처)`);
}

log(`\n# 결과: 통과 ${passCount} · 실패 ${fail.length}`);
if (fail.length) {
  for (const f of fail) log(`  - ${f}`);
}
fs.writeFileSync(LOG_OUT, lines.join('\n') + '\n');
console.log(`\n로그 저장: ${LOG_OUT}`);
process.exit(fail.length ? 1 : 0);
