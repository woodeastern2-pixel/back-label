#!/usr/bin/env node
/**
 * /scan 즉시 교차 조회용 경량 인덱스 — public/scan-index.json
 *
 * 입력 (이미 저장소에 있는 실데이터만)
 *   data/snapshot.json                         GenRank 2026-12-20 스냅샷 (57질문 · 1413제품)
 *   data/public-raw/recall_i0490.json          식약처 회수·판매중지 398행
 *   data/public-raw/child_cert_i0080_20261031.json  어린이 기호식품 품질인증 540행
 *   data/public-raw/blocked_i2715.json         해외직구 위해식품 차단 5,479행
 *
 * 브라우저는 /scan 화면에서 이 정적 JSON 한 개(같은 출처)만 받아,
 * 사진에서 읽은 제품명·키워드로 snapshot + I0490 + I0080 + I2715 를 즉시 대조한다.
 * 사진·입력값은 서버로 보내지 않는다(요청 본문 0건).
 *
 * 실행: node scripts/build-scan-index.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PROJECT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(PROJECT, 'data');
const RAW = path.join(DATA, 'public-raw');
const OUT = path.join(PROJECT, 'public', 'scan-index.json');

const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

const snap = read(path.join(DATA, 'snapshot.json'));
const recallRaw = read(path.join(RAW, 'recall_i0490.json'));
const certRaw = read(path.join(RAW, 'child_cert_i0080_20261031.json'));
const blockedRaw = read(path.join(RAW, 'blocked_i2715.json'));

const str = (v) => (v === null || v === undefined ? '' : String(v).trim());

const products = snap.products.map((p) => {
  const n = p.mfds?.nutrition ?? null;
  return {
    slug: p.slug,
    name: p.name,
    group: p.group,
    mentions: p.mentionCount ?? 0,
    featured: p.featuredRank ?? null,
    sugar: p.claims?.sugar ?? null,
    kcal: p.claims?.kcal ?? null,
    sweeteners: p.claims?.sweeteners ?? [],
    origin: !!p.claims?.origin,
    db: n
      ? {
          dbName: n.dbName,
          match: n.match,
          rows: n.rows,
          basis: n.basis,
          kcal: n.kcal,
          sugar: n.sugar,
          sodium: n.sodium,
          origin: n.origin,
          origins: n.origins,
          imported: n.imported,
          valuesConflict: n.valuesConflict,
        }
      : null,
    cert: (p.mfds?.cert ?? []).length,
    recall: (p.mfds?.recall ?? []).length,
    blocked: (p.mfds?.blocked ?? []).length,
  };
});

const recall = (recallRaw.rows ?? []).map((r) => {
  const d = r.detail ?? {};
  return {
    name: str(r.prdtnm),
    company: str(r.bsshnm),
    reason: str(r.rtrvlprvns || d['회수사유']),
    grade: str(d['회수등급']),
    date: str(d['등록일'] || r.rtrvlconsd_dcsndtm).slice(0, 10),
    category: str(d['식품분류']),
    barcode: str(d['바코드번호'] || r.brcdno),
  };
});

const cert = (certRaw.rows ?? []).map((c) => ({
  name: str(c.name),
  company: str(c.company),
  type: str(c.type),
  volume: str(c.volume),
}));

const blocked = (blockedRaw.rows ?? []).map((b) => ({
  name: str(b.name),
  company: str(b.company),
  country: str(b.country),
  date: str(b.date),
  ingredientKo: str(b.ingredientKo || b.ingredient),
}));

const out = {
  builtAt: new Date().toISOString(),
  measuredWeek: snap.meta.measuredWeek,
  counts: {
    products: products.length,
    recall: recall.length,
    cert: cert.length,
    blocked: blocked.length,
    nutritionRows: snap.mfds?.endpoints?.NUTRI?.rowsFetched ?? 0,
    questions: snap.meta.totals.questions,
    answers: snap.meta.totals.answers,
  },
  products,
  recall,
  cert,
  blocked,
};

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(out));
const kb = (fs.statSync(OUT).size / 1024).toFixed(0);
console.log(
  `[scan-index] 제품 ${products.length} · 회수 ${recall.length} · 품질인증 ${cert.length} · 해외직구 차단 ${blocked.length} → public/scan-index.json (${kb}KB)`,
);
