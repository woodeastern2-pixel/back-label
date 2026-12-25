#!/usr/bin/env node
/**
 * OG 이미지(1200×630) 전용 한글 서브셋 폰트 만들기.
 *   원본: /usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.ttf (SIL OFL 1.1)
 *   산출: assets/fonts/NotoSansKR-og.ttf
 * 글리프 범위 = KS X 1001 한글 2,350자(assets/fonts/og-wide-chars.txt) + 스냅샷에 실제로 나오는 모든 글자 + 화면 고정 문구.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT = path.resolve(__dirname, '..');
const SRC = process.env.OG_SRC_FONT || '/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.ttf';
const OUT = path.join(PROJECT, 'assets/fonts/NotoSansKR-og.ttf');
const CHARS_OUT = path.join(PROJECT, 'assets/fonts/og-chars-used.txt');

const baseChars = fs.existsSync(path.join(PROJECT, 'assets/fonts/og-wide-chars.txt'))
  ? fs.readFileSync(path.join(PROJECT, 'assets/fonts/og-wide-chars.txt'), 'utf8')
  : '';

let snapChars = '';
const snapPath = path.join(PROJECT, 'data/snapshot.json');
if (fs.existsSync(snapPath)) {
  const snap = JSON.parse(fs.readFileSync(snapPath, 'utf8'));
  const chunks = [];
  for (const p of snap.products ?? []) {
    chunks.push(p.name);
    if (p.quote?.text) chunks.push(p.quote.text);
    if (p.quote?.questionText) chunks.push(p.quote.questionText);
  }
  for (const q of snap.questions ?? []) chunks.push(q.text, q.categoryName);
  snapChars = chunks.join('');
}

const fixed = `뒷면 스티커 앞면 AI가 말한 것 공개 DB 대조 미확인 확인 누락 기재됨 각설탕 개 분량 당류 열량 원산지 감미료 이름 조회 결과 없음 안전 보증 아님 GenRank 측정 주 질문 답변 제품 아이 먹거리 제로 저당 수입 과자 — · ⇄ → “ ” ‘ ’ … · 「」 【】 ㎡ ㎖ × ± ≠ ≤ ≥ ~ ％`;

const set = new Set();
for (const ch of baseChars + snapChars + fixed) {
  for (const c of ch) if (c.codePointAt(0) >= 0x20) set.add(c);
}
const chars = [...set].sort().join('');
fs.writeFileSync(CHARS_OUT, chars);

execFileSync(
  'pyftsubset',
  [
    SRC,
    `--text-file=${CHARS_OUT}`,
    '--layout-features=*',
    '--no-hinting',
    '--desubroutinize',
    '--notdef-outline',
    `--output-file=${OUT}`,
  ],
  { stdio: 'inherit' },
);
const kb = (fs.statSync(OUT).size / 1024).toFixed(0);
console.log(`[og-font] ${path.relative(PROJECT, OUT)} · 글자 ${chars.length}자 · ${kb}KB`);
