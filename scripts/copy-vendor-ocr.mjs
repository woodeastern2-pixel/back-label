#!/usr/bin/env node
/**
 * 촬영 분석(/scan) — 브라우저 안에서만 도는 무료 OCR 자산을 public/ 으로 복사한다.
 *
 *   - tesseract.js worker (public/tesseract/worker.min.js)
 *   - tesseract.js-core LSTM WASM (public/tesseract-core/*) — SIMD·비SIMD 두 벌
 *   - 한국어·영어 학습 데이터 (public/tessdata/{kor,eng}.traineddata.gz)
 *
 * 이렇게 해 두면 /scan 은 외부 CDN을 한 번도 부르지 않고(요청 0건),
 * 사진은 브라우저 밖으로 나가지 않는다. 외부 API 키 0개 · 비용 0원.
 *
 * 실행: node scripts/copy-vendor-ocr.mjs  (npm install 뒤 한 번)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PROJECT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NM = path.join(PROJECT, 'node_modules');

function copy(src, relDest) {
  const dest = path.join(PROJECT, relDest);
  if (!fs.existsSync(src)) {
    throw new Error(`원본이 없습니다: ${src} — npm install 을 먼저 실행하세요.`);
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
  const mb = (fs.statSync(dest).size / 1024 / 1024).toFixed(1);
  console.log(`[vendor-ocr] ${relDest} (${mb}MB)`);
}

const files = [
  ['tesseract.js/dist/worker.min.js', 'public/tesseract/worker.min.js'],
  ['tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'public/tesseract-core/tesseract-core-simd-lstm.wasm.js'],
  ['tesseract.js-core/tesseract-core-simd-lstm.wasm', 'public/tesseract-core/tesseract-core-simd-lstm.wasm'],
  ['tesseract.js-core/tesseract-core-lstm.wasm.js', 'public/tesseract-core/tesseract-core-lstm.wasm.js'],
  ['tesseract.js-core/tesseract-core-lstm.wasm', 'public/tesseract-core/tesseract-core-lstm.wasm'],
  ['@tesseract.js-data/kor/4.0.0/kor.traineddata.gz', 'public/tessdata/kor.traineddata.gz'],
  ['@tesseract.js-data/eng/4.0.0/eng.traineddata.gz', 'public/tessdata/eng.traineddata.gz'],
];

for (const [src, dest] of files) copy(path.join(NM, src), dest);
console.log('[vendor-ocr] 완료 — 외부 CDN·API 키 없이 브라우저 안에서만 OCR');
