#!/usr/bin/env node
/**
 * flip-demo.gif — 앞면 → 3D 뒤집기(rotateY) → 뒷면 공개 부드러운 모션 녹화 + GIF 인코딩.
 *
 *   PATH=/workspace/.cache/node-v24.24.0-linux-x64/bin:$PATH \
 *   LD_LIBRARY_PATH=/workspace/.cache/pw-libs/usr/lib/x86_64-linux-gnu \
 *   node scripts/record-flip-gif.mjs
 *
 * 사전 조건: npm run build. 스크립트가 next start 를 직접 띄우고 녹화 후 종료한다.
 * 결과: docs/screenshots/flip-demo.gif (720px 폭 · 20fps · ffmpeg palettegen)
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

process.env.PLAYWRIGHT_BROWSERS_PATH = process.env.PLAYWRIGHT_BROWSERS_PATH || '/workspace/.cache/pw-browsers';
const require = createRequire('/workspace/.cache/pw/');
const { chromium } = require('playwright');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT = path.resolve(__dirname, '..');
const RAW_OUT = process.env.RAW_OUT ?? '/workspace/.cache/back-label-gif-raw';
const GIF_OUT = process.env.GIF_OUT ?? path.join(PROJECT, 'docs', 'screenshots', 'flip-demo.gif');
const EXEC = process.env.CHROME ?? '/workspace/.cache/pw-browsers/chromium_headless_shell-1187/chrome-linux/headless_shell';
const PORT = Number(process.env.PORT ?? 3157);
const BASE = `http://127.0.0.1:${PORT}`;
fs.mkdirSync(RAW_OUT, { recursive: true });
fs.mkdirSync(path.dirname(GIF_OUT), { recursive: true });

// 녹화 크기 = 뷰포트 (카드가 크게 보이고 뒷면 범례까지 나오는 크기)
const VW = 1000;
const VH = 760;

let server = null;
async function startServer() {
  const nodeDir = path.dirname(process.execPath);
  const env = { ...process.env, PATH: `${nodeDir}:${process.env.PATH ?? ''}` };
  server = spawn('npx', ['next', 'start', '-p', String(PORT)], { cwd: PROJECT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stdout.on('data', () => {});
  server.stderr.on('data', () => {});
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
  throw new Error('next start 준비 실패');
}

async function main() {
  await startServer();
  const browser = await chromium.launch({
    headless: true,
    executablePath: EXEC,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'],
  });
  const ctx = await browser.newContext({
    viewport: { width: VW, height: VH },
    deviceScaleFactor: 1,
    locale: 'ko-KR',
    recordVideo: { dir: RAW_OUT, size: { width: VW, height: VH } },
  });
  const page = await ctx.newPage();
  const video = page.video();
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));

  const marks = [];
  const t0 = Date.now();
  const mark = (label) => {
    marks.push({ label, t: Date.now() - t0 });
    console.log('MARK', label, ((Date.now() - t0) / 1000).toFixed(2));
  };

  await page.goto(`${BASE}/`, { waitUntil: 'networkidle', timeout: 60000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1400);
  mark('click');
  await page.getByTestId('flip-btn').click();
  await page.waitForTimeout(900); // 0.78s 플립이 끝날 때까지
  mark('flipped');
  await page.waitForTimeout(1800);
  mark('end');

  await ctx.close();
  const videoPath = await video.path();
  const raw = path.join(RAW_OUT, 'flip-raw.webm');
  fs.copyFileSync(videoPath, raw);
  fs.writeFileSync(path.join(RAW_OUT, 'marks.json'), JSON.stringify({ marks, errors }, null, 2));
  await browser.close();
  if (server) server.kill();

  const clickT = marks.find((m) => m.label === 'click').t;
  const endT = marks.find((m) => m.label === 'end').t;
  // 클릭 직전 0.9초부터 끝 + 0.3초까지
  const startSec = Math.max(0, (clickT - 900) / 1000);
  const durationSec = (endT - clickT + 900 + 300) / 1000;
  const vf = [
    'fps=20',
    'scale=720:-2:flags=lanczos',
    'split[s0][s1]',
    '[s0]palettegen=max_colors=128:stats_mode=diff[p]',
    '[s1][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle',
  ].join(',');
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-ss', startSec.toFixed(3), '-t', durationSec.toFixed(3), '-i', raw, '-vf', vf, '-loop', '0', GIF_OUT], { stdio: 'inherit' });
  const size = fs.statSync(GIF_OUT).size;
  console.log(`GIF ${GIF_OUT} ${(size / 1024).toFixed(0)}KB (${(size / 1024 / 1024).toFixed(2)}MB) trim ${startSec.toFixed(2)}s + ${durationSec.toFixed(2)}s · 녹화 오류 ${errors.length}`);
  if (errors.length) console.log(errors);
}

main().catch((err) => {
  console.error(err);
  if (server) server.kill();
  process.exitCode = 1;
});
