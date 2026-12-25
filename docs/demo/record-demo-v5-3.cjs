// 「뒷면 스티커」 v5.3 시연 영상 녹화 스크립트 (Playwright recordVideo · 1280×720)
// 실행 (라이브):
//   PATH=/workspace/.cache/node-v24.24.0-linux-x64/bin:$PATH \
//   LD_LIBRARY_PATH=/workspace/.cache/pw-libs/usr/lib/x86_64-linux-gnu \
//   BASE=https://back-label.amplify.app node docs/demo/record-demo-v5-3.cjs
// 실행 (로컬 빌드, BASE 미지정 시 next start 자동 기동):
//   node docs/demo/record-demo-v5-3.cjs
// 결과: docs/demo/raw/back-label-demo-v5-3-raw.webm + docs/demo/marks-v5-3.json
const { chromium } = require('/workspace/.cache/pw/node_modules/playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const OUT = __dirname;
const RAW_DIR = path.join(OUT, 'raw');
const EXEC = process.env.CHROME ?? '/workspace/.cache/pw-browsers/chromium_headless_shell-1187/chrome-linux/headless_shell';
const PORT = 3178;
const LOCAL = !process.env.BASE;
const BASE = process.env.BASE ?? `http://127.0.0.1:${PORT}`;

async function ensureServer() {
  if (!LOCAL) return null;
  const project = path.resolve(OUT, '..', '..');
  const nodeDir = path.dirname(process.execPath);
  const server = spawn('npx', ['next', 'start', '-p', String(PORT)], {
    cwd: project,
    env: { ...process.env, PATH: `${nodeDir}:${process.env.PATH ?? ''}` },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stderr.on('data', () => {});
  const deadline = Date.now() + 40000;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`${BASE}/`, { signal: AbortSignal.timeout(1500) });
      if (r.ok) return server;
    } catch {
      /* 아직 */
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error('next start not ready');
}

(async () => {
  const server = await ensureServer();
  fs.mkdirSync(RAW_DIR, { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    executablePath: EXEC,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none', '--force-color-profile=srgb'],
  });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
    locale: 'ko-KR',
    recordVideo: { dir: RAW_DIR, size: { width: 1280, height: 720 } },
  });
  const page = await context.newPage();
  const marks = [];
  const t0 = Date.now();
  const mark = (label) => {
    const t = (Date.now() - t0) / 1000;
    marks.push({ label, t: +t.toFixed(2) });
    console.log('MARK', label, t.toFixed(2));
  };
  const wait = (ms) => page.waitForTimeout(ms);
  const smooth = async (y, ms = 620) => {
    await page.evaluate(
      ([ty, dur]) =>
        new Promise((res) => {
          const start = window.scrollY;
          const t = performance.now();
          const tick = (now) => {
            const p = Math.min(1, (now - t) / dur);
            const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
            window.scrollTo(0, Math.max(0, start + (ty - start) * e));
            if (p < 1) requestAnimationFrame(tick);
            else res();
          };
          requestAnimationFrame(tick);
        }),
      [y, ms],
    );
  };
  const toEl = async (sel, offset = 96, ms = 620) => {
    const box = await page.locator(sel).first().boundingBox();
    if (!box) return;
    const y = await page.evaluate(({ b, o }) => window.scrollY + b.y - o, { b: box, o: offset });
    await smooth(y, ms);
  };

  try {
    /* 1) 첫 화면 — 3초 반반 대비 (빠삐코) */
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle', timeout: 60000 });
    await page.evaluate(() => document.fonts.ready).catch(() => {});
    await wait(4300);
    mark('01_hero 빠삐코');

    /* 2) 대표 제품 전환 — 돼지바 저당 (감미료 말티톨 에메랄드 태그 · 2.43g/214kcal/100mg) */
    await page.locator('[data-testid="hero-pick-돼지바-저당"]').click();
    await wait(3700);
    mark('02_돼지바 저당');

    /* 3) 다시 빠삐코 */
    await page.locator('[data-testid="hero-pick-빠삐코"]').click();
    await wait(1900);
    mark('03_빠삐코 복귀');

    /* 4) 전체 매대 — 기본 탭 ‘식약처 DB 확인됨 203’ (매칭 완료 제품 먼저 · ✓ 확인 씰) */
    await toEl('[data-testid="shelf-toolbar"]', 76, 800);
    await wait(4800);
    mark('04_매대 DB 확인됨 203');
    await smooth((await page.evaluate(() => window.scrollY)) + 240, 700);
    await wait(2600);
    mark('04b_매대 아래 줄');
    await toEl('[data-testid="shelf-toolbar"]', 76, 600);
    await wait(450);

    /* 5) 매대 제품 클릭 → 명세 패널 ‘✓ 식약처 DB 확인됨’ + 식약처 DB 영양성분 */
    await page.locator('[data-testid="shelf-item-몬스터-에너지-울트라"]').click();
    await page.waitForSelector('[data-testid="spec-panel"]', { timeout: 10000 });
    await smooth((await page.evaluate(() => window.scrollY)) + 240, 600);
    await wait(800);
    mark('05_명세 패널 식약처 DB 확인됨');
    await wait(3900);
    await page.locator('[data-testid="panel-close"]').click();
    await wait(500);

    /* 6) /p/불닭볶음면 — ④ 영양성분: AI 1봉지 530kcal vs 식약처 100g 379kcal · 기준 안내 */
    await page.goto(`${BASE}/p/${encodeURIComponent('불닭볶음면')}`, { waitUntil: 'networkidle', timeout: 60000 });
    await page.evaluate(() => document.fonts.ready).catch(() => {});
    await wait(3000);
    mark('06_불닭 상세 진입');
    await toEl('#parent-order .v5-order-card[data-step="4"]', 78, 900);
    await wait(1700);
    mark('06_불닭 영양성분 ④');
    await wait(6100);

    /* 7) /scan — 샘플 라벨 OCR → 한눈에 보는 판정 결과 */
    await page.goto(`${BASE}/scan`, { waitUntil: 'networkidle', timeout: 60000 });
    await page.evaluate(() => document.fonts.ready).catch(() => {});
    await wait(2600);
    mark('07_scan 첫 화면');
    await page.locator('[data-testid="scan-sample-clean"]').click();
    await wait(400);
    mark('07_scan OCR 시작');
    await page.waitForSelector('[data-testid="scan-verdict"]', { timeout: 120000 });
    await wait(500);
    await toEl('[data-testid="scan-verdict"]', 72, 600);
    await wait(900);
    mark('07_scan 판정 카드');
    await wait(6200);
    await smooth((await page.evaluate(() => window.scrollY)) + 430, 700);
    await wait(4400);
    mark('07_scan 아래 단계');
    await smooth((await page.evaluate(() => window.scrollY)) + 430, 700);
    await wait(4400);
    mark('07_scan DB 대조');
    await wait(3600);

    /* 8) 엔딩 카드 */
    const host = BASE.replace(/^https?:\/\//, '').replace(/\/$/, '');
    await page.setContent(
      `<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>
      html,body{margin:0;height:100%;background:#14533c;color:#e9f2ee;font-family:'Noto Sans CJK KR',sans-serif;display:flex;align-items:center;justify-content:center}
      .wrap{width:1060px;padding:46px 54px;border-top:3px solid #e9f2ee;border-bottom:3px solid #e9f2ee;text-align:center}
      .tag{letter-spacing:.12em;color:#bfe0d0;font-size:16px;font-weight:700}
      h1{font-size:62px;margin:14px 0 4px;font-weight:900;letter-spacing:-.04em;color:#fff}
      .sub{font-size:25px;color:#d3e5dc;margin:0 0 22px}
      .url{margin-top:6px;font-size:28px;font-weight:800;background:#0e3f2d;border:1px solid rgba(255,255,255,.4);border-radius:999px;padding:12px 30px;display:inline-block;color:#fff}
      .gh{margin-top:14px;font-size:17px;color:#bfe0d0}
      .facts{margin-top:24px;display:flex;gap:14px;justify-content:center}
      .f{flex:1;background:rgba(255,255,255,.08);border-radius:14px;padding:12px 8px;font-size:16px;color:#e9f2ee;line-height:1.45}
      .f b{display:block;font-size:23px;color:#fff}
      .src{margin-top:22px;font-size:15px;color:#a9cfbd}
      .red{color:#ff8f85;font-weight:800}
    </style></head><body><div class="wrap">
      <div class="tag">GENRANK.COM 2027 · 개발 트랙 · 참가번호 0092</div>
      <h1>뒷면 스티커 <span class="red">v5.3</span></h1>
      <p class="sub">AI 추천 간식, 뒷면 먼저 보세요 — 앞면의 AI 말과 식약처 공개 DB·뒷면 라벨을 나란히</p>
      <div class="url">${host}</div>
      <div class="gh">github.com/woodeastern2-pixel/back-label</div>
      <div class="facts">
        <div class="f">GenRank.com 2026-12-20 측정<b>AI 6곳 · 답변 342개</b>질문 57 · 제품 1,413개</div>
        <div class="f">식약처 공개 DB 4종<b>350,238행 전수 대조</b>영양성분 매칭 203/1,413 (14.4%)</div>
        <div class="f">무료 브라우저 OCR<b>tesseract.js kor+eng</b>서버 업로드 0 · 비용 0원</div>
      </div>
      <div class="src">값은 지어내지 않습니다 — 이름이 맞지 않으면 ‘미등록’ · 조회 결과 없음 ≠ 안전</div>
    </div></body></html>`,
      { waitUntil: 'domcontentloaded', timeout: 15000 },
    );
    await wait(500);
    mark('08_end');
    await wait(7200);
  } catch (e) {
    console.log('STEP_ERROR', e.message);
  }

  const video = context.pages()[0]?.video?.() ?? page.video();
  await context.close();
  const videoPath = await video.path();
  const dest = path.join(RAW_DIR, 'back-label-demo-v5-3-raw.webm');
  fs.copyFileSync(videoPath, dest);
  fs.writeFileSync(path.join(OUT, 'marks-v5-3.json'), JSON.stringify({ base: BASE, t0, marks }, null, 2));
  await browser.close();
  if (server) server.kill('SIGKILL');
  console.log('DONE', dest);
  process.exit(0);
})().catch((e) => {
  console.error('FATAL', e);
  process.exit(1);
});
