#!/usr/bin/env node
/**
 * 「뒷면 스티커」 파격 콘셉트 3안 — Playwright 실제 렌더링 캡처 + 검증
 *
 *   PATH=/workspace/.cache/node-v24.24.0-linux-x64/bin:$PATH \
 *   LD_LIBRARY_PATH=/workspace/.cache/pw-libs/usr/lib/x86_64-linux-gnu \
 *   node work/genrank-2027/back-label/concepts/capture.mjs [01|02|03|board|all]
 *
 * 정적 서버를 스스로 띄워 concepts/*.html 을 실제로 렌더링하고,
 * 콘솔 오류 0 · 폰트 로드 · 가로 넘침 0 을 확인한 뒤 shots/ 에 저장한다.
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire('/workspace/.cache/pw/');
const { chromium } = require('playwright');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');           // work/genrank-2027/back-label
const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

const EXEC = process.env.CHROME ?? '/workspace/.cache/pw-browsers/chromium_headless_shell-1187/chrome-linux/headless_shell';
const PORT = Number(process.env.PORT ?? 8791);
const BASE = `http://127.0.0.1:${PORT}`;

const MIME = { '.html':'text/html; charset=utf-8', '.js':'text/javascript', '.mjs':'text/javascript',
  '.css':'text/css', '.woff2':'font/woff2', '.json':'application/json', '.png':'image/png', '.svg':'image/svg+xml', '.gif':'image/gif' };

function startServer(){
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      try {
        const u = decodeURIComponent((req.url || '/').split('?')[0]);
        const fp = path.normalize(path.join(ROOT, u));
        if (!fp.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
        if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end('404'); return; }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream', 'Cache-Control':'no-store' });
        fs.createReadStream(fp).pipe(res);
      } catch (e) { res.writeHead(500); res.end(String(e)); }
    });
    srv.listen(PORT, '127.0.0.1', () => resolve(srv));
  });
}

const report = { pass: 0, fail: [] };
function check(name, ok, detail=''){
  if (ok) { report.pass++; console.log(`  ok   ${name}${detail ? ' — ' + detail : ''}`); }
  else { report.fail.push(`${name}${detail ? ' — ' + detail : ''}`); console.log(`  FAIL ${name}${detail ? ' — ' + detail : ''}`); }
}

async function openPage(browser, file, vp, opts = {}){
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, locale: 'ko-KR', ...opts });
  const page = await ctx.newPage();
  const errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('requestfailed', r => errs.push('requestfailed: ' + r.url() + ' ' + (r.failure()?.errorText || '')));
  await page.goto(`${BASE}/concepts/${file}`, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(450);
  return { ctx, page, errs };
}

async function fontReport(page){
  return await page.evaluate(async () => {
    await document.fonts.ready;
    const fam = {};
    document.fonts.forEach(f => { const k = f.family.replace(/['"]/g, ''); fam[k] = fam[k] || []; if (!fam[k].includes(f.weight)) fam[k].push(f.weight); });
    return { status: document.fonts.status, fam, loaded: [...document.fonts].filter(f => f.status === 'loaded').length };
  });
}

async function overflowReport(page){
  return await page.evaluate(() => ({
    docW: document.documentElement.scrollWidth,
    winW: window.innerWidth,
    docH: document.documentElement.scrollHeight,
    winH: window.innerHeight,
    overflowX: document.documentElement.scrollWidth - window.innerWidth,
  }));
}

/* text clipping check: any element whose text overflows its own box horizontally/vertically */
async function clipReport(page){
  return await page.evaluate(() => {
    const out = [];
    const sel = 'h1,h2,h3,h4,p,span,div,em,b,strong,small,li,button';
    document.querySelectorAll(sel).forEach(el => {
      if (!el.childNodes.length) return;
      const hasText = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 0);
      if (!hasText) return;
      const cs = getComputedStyle(el);
      if (cs.display === 'inline' || cs.display === 'none' || cs.visibility === 'hidden') return;
      if (cs.overflow === 'visible' && cs.overflowX === 'visible') return; // we only flag clipped boxes
      if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) {
        out.push({ tag: el.tagName, cls: el.className, txt: el.textContent.trim().slice(0, 40), sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight });
      }
    });
    return out;
  });
}

/* =========================================================
   01 · 편의점 계산대 스캐너
========================================================= */
async function capture01(browser){
  console.log('\n== 01-pos-scanner ==');
  const { ctx, page, errs } = await openPage(browser, '01-pos-scanner.html', { width: 1440, height: 900 });
  const fonts = await fontReport(page);
  check('01 fonts loaded', fonts.loaded > 0, `${fonts.loaded} faces · ${fonts.status}`);
  const ov = await overflowReport(page);
  check('01 desktop overflowX 0', ov.overflowX === 0, JSON.stringify(ov));

  await page.screenshot({ path: path.join(SHOTS, '01-pos-scanner-desktop.png') });

  // action: click the product → scan → label prints
  await page.locator('.pkg.is-active').click();
  await page.waitForTimeout(2400);
  const state = await page.evaluate(() => ({
    printed: document.body.classList.contains('printed'),
    labelOut: document.getElementById('labelPaper').classList.contains('is-out'),
    labelH: document.getElementById('labelPaper').getBoundingClientRect().height,
    labelBottom: Math.round(document.getElementById('labelPaper').getBoundingClientRect().bottom),
    activeId: document.querySelector('.pkg.is-active')?.id,
    scanCount: document.getElementById('scanCount').textContent,
    glass: document.getElementById('glassState').textContent,
    hasSugar: document.getElementById('labelContent').textContent.includes('21 g'),
    hasMissing: (document.getElementById('labelContent').textContent.match(/누락/g) || []).length,
  }));
  check('01 scan printed label', state.printed && state.labelOut, JSON.stringify(state));
  check('01 label inside viewport', state.labelBottom <= 900, `bottom ${state.labelBottom}`);
  check('01 next product active', state.activeId === 'pkg-monster', state.activeId);
  await page.screenshot({ path: path.join(SHOTS, '01-pos-scanner-after.png') });

  const clips = await clipReport(page);
  check('01 desktop no clipped text', clips.length === 0, JSON.stringify(clips.slice(0, 4)));
  check('01 desktop console errors 0', errs.length === 0, errs.join(' | '));
  await ctx.close();

  // mobile
  const m = await openPage(browser, '01-pos-scanner.html', { width: 390, height: 844 });
  const mov = await overflowReport(m.page);
  check('01 mobile overflowX 0', mov.overflowX === 0, JSON.stringify(mov));
  await m.page.locator('.pkg.is-active').click();
  await m.page.waitForTimeout(2400);
  await m.page.screenshot({ path: path.join(SHOTS, '01-pos-scanner-mobile.png'), fullPage: true });
  const mstate = await m.page.evaluate(() => {
    const lp = document.getElementById('labelPaper');
    const r = lp.getBoundingClientRect();
    return { printed: document.body.classList.contains('printed'), labelH: Math.round(r.height), docH: document.documentElement.scrollHeight, out: lp.classList.contains('is-out') };
  });
  check('01 mobile label printed', mstate.printed && mstate.out, JSON.stringify(mstate));
  check('01 mobile console errors 0', m.errs.length === 0, m.errs.join(' | '));
  await m.ctx.close();
}

/* =========================================================
   02 · X-Ray 돋보기 투시
========================================================= */
async function anchorPoint(page, id){
  return await page.evaluate((id) => {
    const r = document.getElementById(id).getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, id);
}

async function capture02(browser){
  console.log('\n== 02-xray-loupe ==');
  const { ctx, page, errs } = await openPage(browser, '02-xray-loupe.html', { width: 1440, height: 900 });
  const fonts = await fontReport(page);
  check('02 fonts loaded', fonts.loaded > 0, `${fonts.loaded} faces · ${fonts.status}`);
  const ov = await overflowReport(page);
  check('02 desktop overflowX 0', ov.overflowX === 0, JSON.stringify(ov));
  await page.waitForTimeout(300);

  const info0 = await page.evaluate(() => window.__lensInfo());
  check('02 lens starts on hero cluster', Math.hypot(info0.lx - info0.heroPt.x, info0.ly - info0.heroPt.y) < 5,
    `lens (${info0.lx.toFixed(1)},${info0.ly.toFixed(1)}) hero (${info0.heroPt.x.toFixed(1)},${info0.heroPt.y.toFixed(1)})`);
  await page.screenshot({ path: path.join(SHOTS, '02-xray-loupe-desktop.png') });

  // real pointer drag: hero → quote anchor
  const hero = await anchorPoint(page, 'anchorHero');
  const quote = await anchorPoint(page, 'anchorQuote');
  await page.mouse.move(hero.x, hero.y);
  await page.mouse.down();
  for (let i = 1; i <= 16; i++){
    await page.mouse.move(hero.x + (quote.x - hero.x) * i / 16, hero.y + (quote.y - hero.y) * i / 16);
    await page.waitForTimeout(16);
  }
  await page.mouse.up();
  await page.waitForTimeout(900);
  const info1 = await page.evaluate(() => window.__lensInfo());
  check('02 drag moves lens to quote zone', Math.hypot(info1.lx - info1.quotePt.x, info1.ly - info1.quotePt.y) < 6,
    `lens (${info1.lx.toFixed(1)},${info1.ly.toFixed(1)}) quote (${info1.quotePt.x.toFixed(1)},${info1.quotePt.y.toFixed(1)})`);
  const ro = await page.evaluate(() => ({ main: document.getElementById('roMain').textContent, x: document.getElementById('roX').textContent, y: document.getElementById('roY').textContent }));
  check('02 readout updates with lens', ro.main.includes('AI 답변 원문'), JSON.stringify(ro));
  await page.screenshot({ path: path.join(SHOTS, '02-xray-loupe-after.png') });
  const clips = await clipReport(page);
  check('02 desktop no clipped text', clips.length === 0, JSON.stringify(clips.slice(0, 4)));
  check('02 desktop console errors 0', errs.length === 0, errs.join(' | '));
  await ctx.close();

  // mobile (with touch)
  const m = await openPage(browser, '02-xray-loupe.html', { width: 390, height: 844 }, { hasTouch: true, isMobile: true });
  const mov = await overflowReport(m.page);
  check('02 mobile overflowX 0', mov.overflowX === 0, JSON.stringify(mov));
  const minfo = await m.page.evaluate(() => window.__lensInfo());
  check('02 mobile lens starts on hero', Math.hypot(minfo.lx - minfo.heroPt.x, minfo.ly - minfo.heroPt.y) < 5, JSON.stringify({ lx: minfo.lx, ly: minfo.ly, hx: minfo.heroPt.x, hy: minfo.heroPt.y }));
  await m.page.screenshot({ path: path.join(SHOTS, '02-xray-loupe-mobile.png') });

  // touch drag via CDP → verify lens follows finger
  const mq = await anchorPoint(m.page, 'anchorQuote');
  const mh = await anchorPoint(m.page, 'anchorHero');
  const cdp = await m.ctx.newCDPSession(m.page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: mh.x, y: mh.y }] });
  for (let i = 1; i <= 8; i++){
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: mh.x + (mq.x - mh.x) * i / 8, y: mh.y + (mq.y - mh.y) * i / 8 }] });
    await m.page.waitForTimeout(20);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await m.page.waitForTimeout(800);
  const minfo2 = await m.page.evaluate(() => window.__lensInfo());
  const moved = Math.hypot(minfo2.lx - minfo.heroPt.x, minfo2.ly - minfo.heroPt.y) > 40;
  check('02 mobile touch drag moves lens', moved, `lens (${minfo2.lx.toFixed(1)},${minfo2.ly.toFixed(1)})`);
  check('02 mobile console errors 0', m.errs.length === 0, m.errs.join(' | '));
  await m.ctx.close();

  // ---------- GIF: lens sweeping over the product ----------
  if (process.env.SKIP_GIF !== '1'){
    await recordXrayGif(browser);
  }
}

async function recordXrayGif(browser){
  console.log('\n-- 02 xray-drag-demo.gif --');
  const RAW = '/workspace/.cache/xray-gif-raw';
  fs.rmSync(RAW, { recursive: true, force: true });
  fs.mkdirSync(RAW, { recursive: true });
  const { ctx, page } = await openPage(browser, '02-xray-loupe.html', { width: 1440, height: 900 });
  await page.waitForTimeout(300);
  const hero = await anchorPoint(page, 'anchorHero');
  const quote = await anchorPoint(page, 'anchorQuote');
  // clip region around specimen (with the lens able to travel)
  const clip = { x: 360, y: 78, width: 760, height: 796 };

  // sweep waypoints (page coords)
  const pts = [
    { x: 538, y: 300 },
    { x: 600, y: 348 },
    { x: hero.x, y: hero.y },
    { x: 800, y: 322 },
    { x: 838, y: 430 },
    { x: 760, y: 540 },
    { x: quote.x, y: quote.y },
    { x: 560, y: 566 },
    { x: 500, y: 430 },
    { x: 600, y: 330 },
    { x: hero.x, y: hero.y },
  ];
  await page.mouse.move(pts[0].x, pts[0].y);
  await page.mouse.down();
  const FRAMES = 44;
  let frame = 0;
  const segs = pts.length - 1;
  for (let i = 0; i < FRAMES; i++){
    const f = i / (FRAMES - 1) * segs;
    const k = Math.min(Math.floor(f), segs - 1);
    const t = f - k;
    const x = pts[k].x + (pts[k + 1].x - pts[k].x) * t;
    const y = pts[k].y + (pts[k + 1].y - pts[k].y) * t;
    await page.mouse.move(x, y);
    await page.waitForTimeout(55);
    const fp = path.join(RAW, `f${String(frame).padStart(3, '0')}.png`);
    await page.screenshot({ path: fp, clip });
    frame++;
  }
  await page.mouse.up();
  await ctx.close();

  // ffmpeg palette-optimised gif (scale to 620px width, 18fps)
  const { execFileSync } = await import('node:child_process');
  const palette = path.join(RAW, 'palette.png');
  const gif = path.join(SHOTS, 'xray-drag-demo.gif');
  const vf = 'scale=620:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=160:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle';
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '18', '-i', path.join(RAW, 'f%03d.png'), '-vf', vf, '-loop', '0', gif]);
  const sz = fs.statSync(gif).size;
  check('02 gif written', sz > 50000, `${(sz / 1024 / 1024).toFixed(2)} MB · ${frame} frames`);
}

/* =========================================================
   03 · 성수동 컨셉 매대
========================================================= */
async function capture03(browser){
  console.log('\n== 03-aisle-shelf ==');
  const { ctx, page, errs } = await openPage(browser, '03-aisle-shelf.html', { width: 1440, height: 900 });
  const fonts = await fontReport(page);
  check('03 fonts loaded', fonts.loaded > 0, `${fonts.loaded} faces · ${fonts.status}`);
  const ov = await overflowReport(page);
  check('03 desktop overflowX 0', ov.overflowX === 0, JSON.stringify(ov));
  const nSlots = await page.locator('.slot').count();
  check('03 shelf has 10 products', nSlots === 10, `slots=${nSlots}`);
  const clips0 = await clipReport(page);
  check('03 desktop no clipped text (default)', clips0.length === 0, JSON.stringify(clips0.slice(0, 4)));
  await page.screenshot({ path: path.join(SHOTS, '03-aisle-shelf-desktop.png') });

  // focus: click KELLOGG
  await page.locator('.slot[data-id="kellogg"] .pkg').click();
  await page.waitForTimeout(1000);
  const st = await page.evaluate(() => window.__shelfState());
  const pr = await page.evaluate(() => {
    const el = document.getElementById('panel'); const r = el.getBoundingClientRect();
    const txt = el.innerText;
    return { r: { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) },
      has21: txt.includes('21') && txt.includes('각설탕 7개'), miss: (txt.match(/누락/g) || []).length,
      ok: (txt.match(/기재/g) || []).length, title: document.getElementById('paTitle').textContent };
  });
  check('03 focus opens panel for kellogg', st.focused && st.pickedId === 'kellogg' && pr.title === '켈로그 콘푸로스트 라이트슈거', JSON.stringify(st));
  check('03 panel inside 1440x900', pr.r.l >= 0 && pr.r.r <= 1440 && pr.r.t >= 0 && pr.r.b <= 900, JSON.stringify(pr.r));
  check('03 panel carries real kellogg facts', pr.has21 && pr.miss === 3 && pr.ok === 1, JSON.stringify({ has21: pr.has21, miss: pr.miss, ok: pr.ok }));
  const blurred = await page.evaluate(() => {
    const other = document.querySelector('.slot[data-id="monster"]');
    return getComputedStyle(other).filter;
  });
  check('03 other products blur in focus', blurred.includes('blur'), blurred);
  await page.screenshot({ path: path.join(SHOTS, '03-aisle-shelf-focus.png') });

  // another product + close
  await page.locator('.slot[data-id="monster"] .pkg').click();
  await page.waitForTimeout(500);
  const st2 = await page.evaluate(() => window.__shelfState());
  check('03 focus switches to another product', st2.pickedId === 'monster', JSON.stringify(st2));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  const st3 = await page.evaluate(() => window.__shelfState());
  check('03 Escape closes panel', !st3.focused && st3.pickedId === null, JSON.stringify(st3));
  check('03 desktop console errors 0', errs.length === 0, errs.join(' | '));
  await ctx.close();

  // mobile
  const m = await openPage(browser, '03-aisle-shelf.html', { width: 390, height: 844 }, { hasTouch: true, isMobile: true });
  const mov = await overflowReport(m.page);
  check('03 mobile overflowX 0', mov.overflowX === 0, JSON.stringify(mov));
  await m.page.screenshot({ path: path.join(SHOTS, '03-aisle-shelf-mobile.png') });
  await m.page.locator('.slot[data-id="kellogg"] .pkg').tap();
  await m.page.waitForTimeout(900);
  const mst = await m.page.evaluate(() => {
    const el = document.getElementById('panel'); const r = el.getBoundingClientRect();
    return { focused: document.getElementById('scene').classList.contains('is-focused'), r: { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) }, h: Math.round(r.height) };
  });
  check('03 mobile tap opens panel inside viewport', mst.focused && mst.r.l >= 0 && mst.r.r <= 390 && mst.r.b <= 844, JSON.stringify(mst));
  check('03 mobile console errors 0', m.errs.length === 0, m.errs.join(' | '));
  await m.page.screenshot({ path: path.join(SHOTS, '03-aisle-shelf-mobile-focus.png') });
  await m.ctx.close();
}

/* =========================================================
   Compare board — 3안 나란히
========================================================= */
async function captureBoard(browser){
  console.log('\n== compare board ==');
  const html = `<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8">
<style>
@font-face{font-family:'Pretendard Variable';src:url('../public/fonts/PretendardVariable.woff2') format('woff2-variations');font-weight:45 920;font-display:swap;}
@font-face{font-family:'IBM Plex Mono';src:url('../public/fonts/IBMPlexMono-400.woff2') format('woff2');font-weight:400;font-display:swap;}
@font-face{font-family:'IBM Plex Mono';src:url('../public/fonts/IBMPlexMono-500.woff2') format('woff2');font-weight:500;font-display:swap;}
@font-face{font-family:'IBM Plex Mono';src:url('../public/fonts/IBMPlexMono-600.woff2') format('woff2');font-weight:600;font-display:swap;}
*{box-sizing:border-box;margin:0;padding:0;}
body{width:2708px; background:#101214; color:#f1f2f3; font-family:'Pretendard Variable',sans-serif; -webkit-font-smoothing:antialiased;}
.board{padding:52px 56px 44px;}
.top{display:flex; justify-content:space-between; align-items:flex-end; padding-bottom:26px; border-bottom:1px solid rgba(255,255,255,.16);}
.tk{font-family:'IBM Plex Mono',monospace; font-size:13px; font-weight:600; letter-spacing:.22em; color:#8fd8f5; margin-bottom:12px;}
h1{font-size:48px; font-weight:900; letter-spacing:-.035em; line-height:1.08;}
h1 em{font-style:normal; color:#ffd25a;}
.meta{text-align:right; font-family:'IBM Plex Mono',monospace; font-size:12.5px; line-height:1.9; letter-spacing:.08em; color:#98a0a8;}
.meta b{color:#e8ebee; font-weight:600;}
.grid{display:grid; grid-template-columns:repeat(3, 1fr); gap:42px; margin-top:34px;}
.card{position:relative;}
.shot{position:relative; border-radius:14px; overflow:hidden; background:#000; box-shadow:0 0 0 1px rgba(255,255,255,.14), 0 30px 60px rgba(0,0,0,.5);}
.shot img{display:block; width:100%; height:auto;}
.tag{position:absolute; left:14px; top:14px; display:flex; align-items:center; gap:8px; padding:6px 11px 6px 8px; border-radius:999px; background:rgba(8,10,12,.72); backdrop-filter:blur(8px); border:1px solid rgba(255,255,255,.2); font-family:'IBM Plex Mono',monospace; font-size:11px; font-weight:600; letter-spacing:.12em; color:#eef1f4;}
.tag b{display:grid; place-items:center; width:22px; height:22px; border-radius:50%; background:#ffd25a; color:#14161a; font-size:11px;}
.cap{padding:22px 4px 0;}
.cap h2{font-size:29px; font-weight:900; letter-spacing:-.03em; line-height:1.15;}
.cap h2 span{color:#8fd8f5; font-family:'IBM Plex Mono',monospace; font-size:15px; font-weight:600; letter-spacing:.1em; margin-right:12px; vertical-align:3px;}
.cap .sub{margin-top:6px; font-family:'IBM Plex Mono',monospace; font-size:12px; letter-spacing:.05em; color:#8b939b;}
.cap ul{list-style:none; margin-top:14px; display:flex; flex-direction:column; gap:7px;}
.cap li{position:relative; padding-left:15px; font-size:15.5px; line-height:1.5; font-weight:600; letter-spacing:-.01em; color:#c9cfd5;}
.cap li::before{content:""; position:absolute; left:0; top:8px; width:6px; height:6px; border-radius:50%; background:#ffd25a;}
.cap li b{color:#f4f5f6; font-weight:800;}
.cap li.red::before{background:#ff6a60;}
.cap li.blue::before{background:#8fd8f5;}
.foot{margin-top:34px; padding-top:20px; border-top:1px solid rgba(255,255,255,.16); display:flex; justify-content:space-between; align-items:center; font-family:'IBM Plex Mono',monospace; font-size:12px; letter-spacing:.06em; color:#9099a1;}
.foot b{color:#e8ebee; font-weight:600;}
.dot{display:inline-block; width:7px; height:7px; border-radius:50%; margin-right:8px; vertical-align:1px;}
</style></head><body>
<div class="board">
  <div class="top">
    <div>
      <div class="tk">GENRANK 2027 · BACK-LABEL · CONCEPT BOARD 01</div>
      <h1>「뒷면 스티커」 — <em>같은 데이터, 전혀 다른 세 개의 공간</em></h1>
    </div>
    <div class="meta">실데이터 <b>2026-12-20 측정</b> · GenRank.com API v2<br>AI 6곳 · <b>21문항 / 126답변 / 502 제품</b> · 켈로그 콘푸로스트 라이트슈거<br>1440×900 실제 브라우저 렌더 · Playwright 캡처</div>
  </div>
  <div class="grid">
    <div class="card">
      <div class="shot"><img src="shots/01-pos-scanner-after.png"><div class="tag"><b>1</b>POS SCANNER · 계산대 스캐너</div></div>
      <div class="cap">
        <h2><span>01</span>편의점 계산대 스캐너</h2>
        <div class="sub">BRUSHED STEEL · THERMAL LABEL PRINTER · SCAN LINE</div>
        <ul>
          <li><b>공간</b> — 차가운 스테인리스 계산대 위, 초록 스캔 라인이 가로지르는 스캔 유리창</li>
          <li class="blue"><b>조작</b> — 제품을 클릭·드래그로 스캔 라인에 통과 → 플래시 후 감열 라벨이 스르륵 출력</li>
          <li class="red"><b>장면</b> — “열량 누락 · 원산지 누락 · 당류 21g = 각설탕 7개” 빨간 스탬프가 찍힌 라벨</li>
        </ul>
      </div>
    </div>
    <div class="card">
      <div class="shot"><img src="shots/02-xray-loupe-desktop.png"><div class="tag"><b>2</b>X-RAY LOUPE · 광학 돋보기</div></div>
      <div class="cap">
        <h2><span>02</span>X-Ray 돋보기 투시</h2>
        <div class="sub">ANODIZED ALUMINIUM · Ø320 OPTICAL LENS · RADIOGRAPH</div>
        <ul>
          <li><b>공간</b> — 라이카·디터 람스식 정밀 광학 실험실. 매트 알루미늄 그레이 스튜디오</li>
          <li class="blue"><b>조작</b> — 320px 원형 렌즈를 마우스·터치로 움직이면 투시 창이 실시간으로 따라다님</li>
          <li class="red"><b>장면</b> — 렌즈 안에서만 껍데기가 벗겨져 7개 각설탕 스택 + “당류 21g” + 미기재 경고</li>
        </ul>
      </div>
    </div>
    <div class="card">
      <div class="shot"><img src="shots/03-aisle-shelf-focus.png"><div class="tag"><b>3</b>AISLE SHELF · 성수동 컨셉 매대</div></div>
      <div class="cap">
        <h2><span>03</span>성수동 컨셉 매대</h2>
        <div class="sub">WHITE ALUMINIUM · LIGHT OAK · 10 REAL PRODUCTS · DEPTH OF FIELD</div>
        <ul>
          <li><b>공간</b> — 애플스토어 × 성수동 편집숍. 3단 오크 선반 위 10개 제품, 스포트라이트 그림자</li>
          <li class="blue"><b>조작</b> — 켈로그를 클릭 → 나머지 매대가 피사계 심도처럼 블러, 제품이 앞으로 확대</li>
          <li class="red"><b>장면</b> — 옆에 뜨는 플로팅 명세 패널 — 인용 원문 · 누락 3항목 · 각설탕 7개</li>
        </ul>
      </div>
    </div>
  </div>
  <div class="foot">
    <span><span class="dot" style="background:#ffd25a"></span><b>공통</b> — 실데이터 100% (가짜 숫자 0) · Pretendard Variable + IBM Plex Mono 로컬 폰트 · 이모지 0 · 카드 격자 0</span>
    <span><b>FACT A</b> 아이 먹거리 54답변 — 열량 0 · 원산지 0 · 감미료 이름 1 &nbsp;│&nbsp; <b>FACT B</b> 제로·저당 66답변 — 감미료 이름 16 · 언급 없음 42(64%) &nbsp;│&nbsp; <b>FACT C</b> 수입 과자 6답변 — 원산지 0</span>
  </div>
</div>
</body></html>`;
  fs.writeFileSync(path.join(__dirname, 'compare-board.html'), html);
  const { ctx, page, errs } = await openPage(browser, 'compare-board.html', { width: 2708, height: 1000 });
  await page.waitForTimeout(500);
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.screenshot({ path: path.join(SHOTS, '00-three-concepts-compare.png'), fullPage: true });
  check('board screenshot', true, `2708×${h}`);
  check('board console errors 0', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

async function main(){
  const which = (process.argv[2] || 'all').toLowerCase();
  const srv = await startServer();
  const browser = await chromium.launch({
    headless: true, executablePath: EXEC,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none', '--force-color-profile=srgb'],
  });
  try {
    if (which === 'all' || which === '01') await capture01(browser);
    if (which === 'all' || which === '02') await capture02(browser);
    if (which === 'all' || which === '03') await capture03(browser);
    if (which === 'all' || which === 'board') await captureBoard(browser);
  } finally {
    await browser.close();
    srv.close();
  }
  console.log(`\nRESULT pass=${report.pass} fail=${report.fail.length}`);
  if (report.fail.length) { report.fail.forEach(f => console.log(' - ' + f)); process.exitCode = 1; }
}
main().catch(e => { console.error(e); process.exit(1); });
