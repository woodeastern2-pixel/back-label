#!/usr/bin/env node
/**
 * npm run build && node scripts/record-v8_3.mjs
 * 390×844 Chromium, 2× 화면 녹화, 무음 MP4 + 분리 자막. ffmpeg 필요.
 * BASE를 지정하지 않으면 로컬 프로덕션을 실행한다. PUBLIC_API=1은 로컬 화면에서
 * 대표 질문 GET만 공개 서버로 프록시한다. 실제 응답을 수정하거나 대체하지 않는다.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, writeFile } from 'node:fs/promises';
import { previewOrigin, api } from './preview-origin.mjs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { chromium } from 'playwright';

const out = process.env.VIDEO_OUT || '.cache/demo-v8_3';
const melon = '라라스윗-저당-멜론바';
const fps = 30;
let preview, browser;
const frames = [], cues = [], errors = [];
const clock = () => Date.now() / 1000;

function stamp(sec) {
  return new Date(Math.round(sec * 1000)).toISOString().slice(11, 23).replace('.', ',');
}

async function encode(end) {
  const start = frames[0].time;
  const duration = end - start;
  assert.ok(duration > 0 && duration < 60);
  for (const { data } of frames) {
    assert.equal(data.readUInt32BE(16), 780);
    assert.equal(data.readUInt32BE(20), 1688);
  }
  // Chromium은 화면이 바뀔 때만 프레임을 보낸다. 실제 시각에 맞춰 정지 구간을 채운다.
  function* stream() {
    let i = 0;
    for (let t = 0; t < duration * fps; t++) {
      while (i + 1 < frames.length && frames[i + 1].time <= start + t / fps) i++;
      yield frames[i].data;
    }
  }
  const encoder = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-i', 'pipe:0',
    '-an', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_trc', 'bt709',
    '-color_primaries', 'bt709', '-c:v', 'libx264', '-threads', '4', '-preset', 'medium', '-crf', '16',
    '-movflags', '+faststart', out + '/back-label-demo-v8-3.mp4'], { stdio: ['pipe', 'ignore', 'inherit'] });
  const done = once(encoder, 'exit');
  await pipeline(Readable.from(stream()), encoder.stdin);
  assert.equal((await done)[0], 0);
  const srt = cues.map(({ time, line }, i) =>
    [i + 1, stamp(Math.max(0, time - start)) + ' --> ' + stamp((cues[i + 1]?.time ?? end) - start - 0.08), line, ''].join('\n'));
  await writeFile(out + '/captions-v8-3.srt', srt.join('\n'));
  console.log(out, duration.toFixed(2) + 's', frames.length, '화면 변경 프레임');
}

try {
  await mkdir(out, { recursive: true });
  preview = await previewOrigin({ port: Number(process.env.PREVIEW_PORT || 3207) });
  const { base } = preview;
  browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--force-device-scale-factor=2', '--disable-dev-shm-usage'] });
  const page = await browser.newPage({ locale: 'ko-KR', timezoneId: 'Asia/Seoul', viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2, hasTouch: true, isMobile: true, reducedMotion: 'no-preference' });
  page.setDefaultTimeout(12000);
  page.on('pageerror', err => errors.push(err.message));
  const el = id => page.getByTestId(id);
  const cue = line => cues.push({ time: clock(), line });
  async function reveal(id) {
    await el(id).waitFor();
    const box = await el(id).boundingBox();
    if (box.y < 64 || box.y + box.height > 810) {
      await el(id).evaluate(e => e.scrollIntoView({ block: 'center', behavior: 'smooth' }));
      await wait(900);
    }
  }
  async function tap(id) {
    await reveal(id);
    console.log('tap', id, (clock() - frames[0].time).toFixed(2));
    // 접근성을 위한 터치 표시만 잠깐 덧그린다. 클릭은 실제 버튼과 이벤트를 사용한다.
    await el(id).evaluate(e => {
      const b = e.getBoundingClientRect();
      const p = document.createElement('span');
      p.setAttribute('aria-hidden', 'true');
      p.style.cssText = 'pointer-events:none;position:fixed;z-index:2147483647;width:34px;height:34px;border:2.5px solid white;box-shadow:0 0 0 2px #133e39,0 3px 12px #00191255;border-radius:50%;background:#ffc74445';
      p.style.top = b.y + b.height / 2 - 17 + 'px';
      p.style.left = b.x + b.width / 2 - 17 + 'px';
      document.body.appendChild(p);
      p.animate([{ transform: 'scale(.65)', opacity: 0 }, { transform: 'scale(1)', opacity: 1, offset: .25 },
        { transform: 'scale(.72)', opacity: 1, offset: .42 }, { transform: 'scale(1.45)', opacity: 0 }],
        { duration: 540, easing: 'ease-out' }).onfinish = () => p.remove();
    });
    await wait(130);
    await el(id).tap();
  }
  const live = page.waitForResponse(r => new URL(r.url()).pathname === api);
  await page.goto(base, { waitUntil: 'networkidle' });
  await (await live).finished();
  await page.evaluate(() => document.fonts.ready);
  await el('blank-a').waitFor();
  await wait(500);

  const cdp = await page.context().newCDPSession(page);
  cdp.on('Page.screencastFrame', ({ sessionId, data, metadata }) => {
    void cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    frames.push({ time: metadata.timestamp, data: Buffer.from(data, 'base64') });
  });
  await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1, maxWidth: 780, maxHeight: 1688 });
  cue('아이 간식 하나, 어떤 기준으로 고르세요?');
  await wait(2100);
  cue('빈칸을 하나씩 뒤집어\n식약처 공개값을 확인해요.');
  await tap('blank-a');
  await wait(1350);
  assert.equal(await el('reveal-b').isVisible(), false);
  await tap('blank-b');
  await wait(500);
  assert.equal(await el('hero-card').getAttribute('data-lower'), 'B');
  cue('100ml당 당류가 낮은 건 라라스윗이에요.');
  await reveal('criterion-switch');
  await wait(2100);
  await tap('criterion-switch');
  await wait(340);
  assert.equal(await el('hero-card').getAttribute('data-lower'), 'A');
  cue('열량으로 보면 빠삐코가 더 낮아요.');
  await wait(2550);
  await tap('criterion-switch');
  await wait(420);
  assert.equal(await el('hero-card').getAttribute('data-lower'), 'B');
  assert.equal(await el('decision-form').count(), 0);
  cue('오늘은 당류를 기준으로 고를게요.');
  await reveal('decision-change');
  await wait(1450);
  await tap('decision-change');
  await wait(530);
  await reveal('decision-save');
  const reason = await el('decision-reason').inputValue();
  assert.match(reason, /당류 4\.29g/);
  cue('직접 고른 뒤에만 이유가 채워져요.');
  await wait(2250);
  await tap('decision-save');
  await wait(600);
  cue('다음 장보기 때 다시 볼 수 있게 저장해요.');
  await reveal('my-decision-card-link');
  await wait(1950);
  await tap('my-decision-card-link');
  await el('basket-filled').waitFor();
  await wait(1350);
  cue('새로고침해도 선택과 이유가 남아요.');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await el('basket-filled').waitFor();
  assert.equal(await el('basket-reason-' + melon).inputValue(), reason);
  await reveal('recheck-' + melon);
  await wait(2100);
  cue('이번 주 답변에서 같은 기준을 다시 확인해요.');
  await tap('recheck-' + melon);
  await Promise.all([el('recheck-result-' + melon).waitFor(), wait(1650)]);
  await reveal('basket-action');
  if (await el('basket-action').getAttribute('data-kind') === 'baseline') {
    cue('이번 주엔 두 제품이 함께 나오지 않아\n기준 주 비교를 이어가요.');
    await wait(2450);
  }
  cue('답변이 달라져도 내 선택은 그대로예요.');
  assert.equal(await el('basket-reason-' + melon).inputValue(), reason);
  assert.match(await el('basket-decision').innerText(), /변경/);
  await wait(2300);
  const end = clock();
  await cdp.send('Page.stopScreencast');
  assert.deepEqual([...errors, ...preview.errors], []);
  await encode(end);
} finally {
  await browser?.close();
  preview?.close();
}
