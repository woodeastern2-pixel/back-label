#!/usr/bin/env node
/** v5 보조 캡처 — 매대 · 포커스 X-Ray · 상세 렌즈 · /scan 수정 폼 · 하리보 카드. */
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire('/workspace/.cache/pw/');
const { chromium } = require('playwright');
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT = path.resolve(__dirname, '..');
const OUT = path.join(PROJECT, 'docs', 'screenshots-v5');
const PORT = Number(process.env.PORT ?? 3178);
const BASE = `http://127.0.0.1:${PORT}`;
const EXEC = '/workspace/.cache/pw-browsers/chromium_headless_shell-1187/chrome-linux/headless_shell';

const nodeDir = path.dirname(process.execPath);
const server = spawn('npx', ['next', 'start', '-p', String(PORT)], {
  cwd: PROJECT,
  env: { ...process.env, PATH: `${nodeDir}:${process.env.PATH ?? ''}` },
  stdio: ['ignore', 'pipe', 'pipe'],
});
for (let i = 0; i < 60; i += 1) {
  try {
    const r = await fetch(`${BASE}/`, { signal: AbortSignal.timeout(1500) });
    if (r.ok) break;
  } catch {
    /* wait */
  }
  await new Promise((r) => setTimeout(r, 300));
}

const browser = await chromium.launch({ headless: true, executablePath: EXEC, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
try {
  // 1) 데스크톱: 매대 · 포커스 · 하리보 카드
  const c = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'ko-KR' });
  const p = await c.newPage();
  await p.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready).catch(() => {});
  await p.locator('[data-testid="hero-pick-하리보-골드베렌"]').click();
  await p.waitForTimeout(400);
  await p.screenshot({ path: path.join(OUT, '10-v5-hero-haribo-desktop.png') });
  await p.evaluate(() => {
    document.documentElement.style.scrollBehavior = 'auto';
    const el = document.querySelector('#shelf');
    window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 70);
  });
  await p.waitForTimeout(600);
  await p.screenshot({ path: path.join(OUT, '06-v5-shelf-desktop.png') });
  await p.locator('[data-testid="shelf-item-켈로그"]').click();
  await p.waitForTimeout(900);
  await p.screenshot({ path: path.join(OUT, '07-v5-focus-xray-desktop.png') });
  await c.close();

  // 2) 상세 렌즈
  const c2 = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'ko-KR' });
  const p2 = await c2.newPage();
  await p2.goto(`${BASE}/p/${encodeURIComponent('불닭볶음면')}`, { waitUntil: 'networkidle' });
  await p2.evaluate(() => {
    document.documentElement.style.scrollBehavior = 'auto';
    const el = document.querySelector('.v5-lens-stage');
    window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 70);
  });
  await p2.waitForTimeout(700);
  await p2.screenshot({ path: path.join(OUT, '08-v5-product-lens-desktop.png') });
  await c2.close();

  // 3) /scan 모바일 수정 폼 (판정 카드 아래 접힌 폼을 연 상태)
  const c3 = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', hasTouch: true, isMobile: true });
  const p3 = await c3.newPage();
  await p3.goto(`${BASE}/scan`, { waitUntil: 'networkidle' });
  await p3.locator('[data-testid="scan-sample-clean"]').click();
  await p3.waitForSelector('[data-testid="scan-verdict"]', { timeout: 120000 });
  await p3.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; });
  await p3.locator('[data-testid="scan-edit-toggle"]').click();
  await p3.waitForTimeout(400);
  await p3.evaluate(() => {
    const el = document.querySelector('[data-testid="scan-edit-details"]');
    window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 70);
  });
  await p3.waitForTimeout(300);
  await p3.screenshot({ path: path.join(OUT, '09-v5-scan-edit-mobile.png') });
  await c3.close();
  console.log('extras saved');
} finally {
  await browser.close();
  server.kill('SIGTERM');
  process.exit(0);
}
