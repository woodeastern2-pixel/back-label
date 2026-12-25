#!/usr/bin/env node
/**
 * /scan OCR 검증용 한국어 식품 뒷면 라벨 테스트 PNG 생성.
 *
 *  public/scan-samples/
 *    label-clean.png       깔끔한 기준 라벨 (샘플 버튼 1)
 *    label-hard.png        약간 기울어진(2.2°) + 저대비 + 노이즈 (샘플 버튼 2)
 *    label-tilt.png        2.5° 회전만
 *    label-lowcontrast.png 저대비만 (대비 ≈ 35%)
 *    label-noise.png       노이즈만
 *
 * 정답(ground truth): 제품명 하루단백 초코 쉐이크 · 열량 125 kcal · 당류 8 g ·
 * 나트륨 180 mg · 원산지 미국산 · 감미료 수크랄로스·아스파탐 · 주의성분 우유·대두
 *
 * 실행: node scripts/build-scan-fixtures.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const PROJECT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(PROJECT, 'public', 'scan-samples');
fs.mkdirSync(OUT, { recursive: true });

const W = 900;
const H = 1200;
const FONT = 'Noto Sans CJK KR';

const lines = [
  { x: 64, y: 96, size: 44, weight: 800, text: '하루단백 초코 쉐이크' },
  { x: 64, y: 152, size: 22, weight: 500, text: '단백질 보충 음료 · 250 mL' },
  { x: 64, y: 238, size: 30, weight: 800, text: '영양정보' },
  { x: 64, y: 286, size: 24, weight: 500, text: '총 내용량 250 mL · 1회 제공량 250 mL' },
  { x: 64, y: 366, size: 30, weight: 700, text: '열량 125 kcal' },
  { x: 64, y: 424, size: 30, weight: 700, text: '나트륨 180 mg 9%' },
  { x: 64, y: 482, size: 30, weight: 700, text: '탄수화물 12 g 4%' },
  { x: 64, y: 540, size: 30, weight: 700, text: '당류 8 g 8%' },
  { x: 64, y: 598, size: 30, weight: 700, text: '지방 3.2 g 6%' },
  { x: 64, y: 656, size: 30, weight: 700, text: '단백질 20 g 36%' },
  { x: 64, y: 760, size: 24, weight: 500, text: '원재료명: 정제수, 분리유청단백질(미국산), 코코아분말,' },
  { x: 64, y: 800, size: 24, weight: 500, text: '식물성크림, 수크랄로스, 아스파탐(페닐알라닌 함유)' },
  { x: 64, y: 884, size: 28, weight: 700, text: '원산지: 미국산' },
  { x: 64, y: 960, size: 24, weight: 500, text: '주의사항: 우유, 대두 함유. 임산부 및 어린이는' },
  { x: 64, y: 1000, size: 24, weight: 500, text: '과량 섭취를 피하세요.' },
  { x: 64, y: 1118, size: 20, weight: 500, text: '유통전문판매원: 하루식품 · 소비기한: 전면 표기일까지' },
];

function buildSvg(textColor = '#141414') {
  const body = lines
    .map(
      (l) =>
        `<text x="${l.x}" y="${l.y}" font-family="${FONT}" font-size="${l.size}" font-weight="${l.weight}" fill="${textColor}">${l.text}</text>`,
    )
    .join('\n');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <rect width="${W}" height="${H}" fill="#ffffff"/>
  <rect x="34" y="34" width="${W - 68}" height="${H - 68}" fill="none" stroke="${textColor}" stroke-width="3"/>
  ${body}
</svg>`;
}

async function makeBase() {
  return sharp(Buffer.from(buildSvg('#141414'))).png().toBuffer();
}

async function makeNoiseBuffer() {
  // 가우시안 느낌의 회색 노이즈 (결정적 시드로 매번 같은 이미지)
  let seed = 123456789;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  const channels = 3;
  const buf = Buffer.alloc(W * H * channels);
  for (let i = 0; i < W * H; i += 1) {
    const v = Math.round(128 + (rand() - 0.5) * 190);
    const c = Math.max(0, Math.min(255, v));
    buf[i * 3] = c;
    buf[i * 3 + 1] = c;
    buf[i * 3 + 2] = c;
  }
  return sharp(buf, { raw: { width: W, height: H, channels } }).png().toBuffer();
}

async function main() {
  const base = await makeBase();
  const noise = await makeNoiseBuffer();

  // 1) 깔끔한 기준
  await sharp(base).png().flatten({ background: '#ffffff' }).toFile(path.join(OUT, 'label-clean.png'));

  // 2) 기울기만 (2.5°)
  const tilt = await sharp(base).rotate(2.5, { background: '#ffffff' }).png().toBuffer();
  await sharp(tilt).png().toFile(path.join(OUT, 'label-tilt.png'));

  // 3) 저대비만 (검정 20 → 150, 흰색 255 → 205 근처로 압축)
  const low = await sharp(base).linear(0.34, 142).png().toBuffer();
  await sharp(low).png().toFile(path.join(OUT, 'label-lowcontrast.png'));

  // 4) 노이즈만 (overlay 35%)
  const noisy = await sharp(base).composite([{ input: noise, blend: 'overlay', opacity: 0.35 }]).png().toBuffer();
  await sharp(noisy).png().toFile(path.join(OUT, 'label-noise.png'));

  // 5) 어려운 샘플 = 기울기 2.2° + 저대비 + 노이즈
  const hard = await sharp(tilt)
    .linear(0.42, 130)
    .composite([{ input: noise, blend: 'overlay', opacity: 0.3 }])
    .png()
    .toBuffer();
  await sharp(hard).png().flatten({ background: '#ffffff' }).toFile(path.join(OUT, 'label-hard.png'));

  // 6) 글자가 전혀 읽히지 않는 사진(빈 배경 + 노이즈) — ‘지어내지 않음’ 확인용
  await sharp(noise)
    .linear(0.45, 150)
    .blur(0.6)
    .png()
    .toFile(path.join(OUT, 'label-blank.png'));

  for (const f of fs.readdirSync(OUT).sort()) {
    const s = sharp(path.join(OUT, f));
    const m = await s.metadata();
    console.log(`[scan-fixture] ${f} ${m.width}x${m.height} ${(fs.statSync(path.join(OUT, f)).size / 1024).toFixed(0)}KB`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
