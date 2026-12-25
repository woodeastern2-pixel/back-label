#!/usr/bin/env node
/**
 * 「뒷면 스티커」 v4 — 디자인 전면 재수정 스크린샷 캡처.
 *
 *   PATH=/workspace/.cache/node-v24.24.0-linux-x64/bin:$PATH \
 *   LD_LIBRARY_PATH=/workspace/.cache/pw-libs/usr/lib/x86_64-linux-gnu \
 *   node scripts/capture-v4.mjs
 *
 * 사전: npm run build
 * 산출물: docs/screenshots-v4/01~06 (아래 compose-before-after-v4.py 로 00-before-after-desktop.png 생성)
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
const OUT = path.join(PROJECT, 'docs', 'screenshots-v4');
fs.mkdirSync(OUT, { recursive: true });

const PORT = Number(process.env.PORT ?? 3171);
const BASE = `http://127.0.0.1:${PORT}`;
const EXEC = process.env.CHROME ?? '/workspace/.cache/pw-browsers/chromium_headless_shell-1187/chrome-linux/headless_shell';
const HARIBO = encodeURIComponent('하리보-골드베렌');
const BULDAK = encodeURIComponent('불닭볶음면');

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
      /* 아직 준비 전 */
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error('next start 가 준비되지 않았습니다');
}

const browser = await (async () => {
  if (process.env.BASE) return null;
  await startServer();
  return chromium.launch({
    headless: true,
    executablePath: EXEC,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none', '--force-color-profile=srgb'],
  });
})();
const pw = browser ?? (await chromium.launch({ headless: true, executablePath: EXEC, args: ['--no-sandbox'] }));

async function shot(name, url, vp, after) {
  const ctx = await pw.newContext({ viewport: vp, deviceScaleFactor: 1, locale: 'ko-KR', ...(vp.width <= 430 ? { hasTouch: true, isMobile: true } : {}) });
  const page = await ctx.newPage();
  await page.goto(`${BASE}${url}`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.evaluate(() => document.fonts.ready).catch(() => {});
  await page.waitForTimeout(900);
  if (after) await after(page);
  await page.screenshot({ path: path.join(OUT, name) });
  await ctx.close();
  console.log(`  saved ${name}`);
}

try {
  console.log('v4 스크린샷 캡처 — docs/screenshots-v4/');
  await shot('01-v4-shelf-desktop.png', '/', { width: 1440, height: 900 });
  await shot('02-v4-focus-xray-haribo.png', `/?p=${HARIBO}`, { width: 1440, height: 900 });
  await shot('03-v4-buldak-xray-desktop.png', `/p/${BULDAK}`, { width: 1440, height: 900 });
  await shot('04-v4-scan-result-desktop.png', '/scan', { width: 1440, height: 900 }, async (page) => {
    await page.click('[data-testid="scan-sample-clean"]');
    await page.waitForFunction(
      () => (document.querySelector('[data-testid=scan-file-label-text]')?.textContent ?? '').includes('label-clean.png') && !!document.querySelector('[data-testid=scan-result]'),
      null,
      { timeout: 120000 },
    );
    await page.waitForTimeout(500);
    await page.evaluate(() => {
      const el = document.querySelector('.scan-result');
      window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 66, behavior: 'instant' });
    });
    await page.waitForTimeout(300);
  });
  await shot('05-v4-scan-mobile.png', '/scan', { width: 390, height: 844 }, async (page) => {
    await page.click('[data-testid="scan-sample-clean"]');
    await page.waitForFunction(
      () => (document.querySelector('[data-testid=scan-file-label-text]')?.textContent ?? '').includes('label-clean.png') && !!document.querySelector('[data-testid=scan-result]'),
      null,
      { timeout: 120000 },
    );
    await page.waitForTimeout(500);
    await page.evaluate(() => {
      const el = document.querySelector('.scan-result');
      window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 62, behavior: 'instant' });
    });
    await page.waitForTimeout(300);
  });
  await shot('06-v4-facts-desktop.png', '/facts', { width: 1440, height: 900 }, async (page) => {
    await page.evaluate(() => {
      const el = document.querySelector('[data-fact="protein"]');
      if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 78, behavior: 'instant' });
    });
    await page.waitForTimeout(300);
  });
  console.log('완료. 다음: python3 scripts/compose-before-after-v4.py');
} finally {
  await pw.close().catch(() => {});
  if (server) server.kill();
}
setTimeout(() => process.exit(0), 200);
