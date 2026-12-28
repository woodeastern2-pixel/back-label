#!/usr/bin/env node
/**
 * v9 — 배포 포함 판별 에디션(2026-12-27 GenRank API v2 응답 4종)의 manifest와
 * data/entity-index.json 을 만든다. 네트워크 호출 없음(쿼터 0).
 *
 *   node scripts/build-v9-edition-index.mjs
 *
 * 입력: data/v9-editions/2026-12-27/*.json (2026-12-29 00:40 KST 서버 측 실측 응답)
 * 출력: data/v9-editions/manifest.json · data/entity-index.json
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ED = path.join(ROOT, 'data/v9-editions');
const WEEK = '2026-12-27';
const CAPTURED_AT = '2026-12-29T00:41:00+09:00';
const SCHEMA = 'v9-edition-1';

function fnv1a(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

export function rosterHashOf(models) {
  const ids = (Array.isArray(models) ? models : [])
    .map((m) => (m && typeof m.model_id === 'string' ? m.model_id : ''))
    .filter(Boolean)
    .sort();
  return fnv1a(ids.join(','));
}

function sha256(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

function load(rel) {
  const p = path.join(ED, rel);
  const buf = readFileSync(p);
  return { raw: JSON.parse(buf.toString('utf8')), bytes: buf.length, sha256: sha256(buf) };
}

const results = load(`${WEEK}/results-food-frozen-best-general.json`);
const overview = load(`${WEEK}/overview-빠삐코.json`);
const history = load(`${WEEK}/history-food-frozen-best-general.json`);
const esearch = load(`${WEEK}/esearch-빠삐코.json`);

const rosterHash = rosterHashOf(results.raw.models);
const method = results.raw.meta?.methodology_version ?? results.raw.methodology_version;

const editions = [
  {
    kind: 'question-results',
    path: '/questions/food-frozen-best-general/results',
    params: { language: 'ko' },
    file: `${WEEK}/results-food-frozen-best-general.json`,
    ...pick(results),
  },
  {
    kind: 'entity-overview',
    path: `/entities/${overview.raw.entity.id}/overview`,
    params: { language: 'ko' },
    file: `${WEEK}/overview-빠삐코.json`,
    ...pick(overview),
  },
  {
    kind: 'question-history',
    path: '/questions/food-frozen-best-general/history',
    params: { language: 'ko', weeks: '4' },
    file: `${WEEK}/history-food-frozen-best-general.json`,
    ...pick(history),
  },
  {
    kind: 'entity-search',
    path: '/entities/search',
    params: { q: '빠삐코', language: 'ko' },
    file: `${WEEK}/esearch-빠삐코.json`,
    ...pick(esearch),
  },
];

function pick(x) {
  return { bytes: x.bytes, sha256: x.sha256 };
}

const manifest = {
  schema: SCHEMA,
  builtAt: new Date().toISOString(),
  language: 'ko',
  scope: 'national',
  week: WEEK,
  methodology: method,
  rosterHash,
  capturedAt: CAPTURED_AT,
  source: 'GenRank.com API v2 · 서버 측 실측 2026-12-29 00:40 KST (쿼터 4콜)',
  editions: editions.map((e) => ({
    ...e,
    language: 'ko',
    scope: 'national',
    week: WEEK,
    methodology: method,
    rosterHash,
    schema: SCHEMA,
    capturedAt: CAPTURED_AT,
  })),
};
writeFileSync(path.join(ED, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');

// ---------- entity-index.json ----------
const snapshot = JSON.parse(readFileSync(path.join(ROOT, 'data/snapshot.json'), 'utf8'));
const byEntitySlug = new Map(snapshot.products.map((p) => [p.entitySlug, p]));

// 12-27 판 응답에 포함된 엔티티 ID(기존 실측 JSON에서만 — 새 호출 0)
const idPool = new Map();
for (const e of results.raw.entities ?? []) idPool.set(e.slug, { id: e.id, name: e.name, source: 'results-2026-12-27' });
for (const e of history.raw.entities ?? []) if (!idPool.has(e.slug)) idPool.set(e.slug, { id: e.id, name: e.name, source: 'history-2026-12-27' });
for (const e of overview.raw.co_mentions ?? []) if (!idPool.has(e.slug)) idPool.set(e.slug, { id: e.id, name: e.name, source: 'overview-co_mentions-2026-12-27' });
for (const e of esearch.raw.entities ?? []) if (!idPool.has(e.slug)) idPool.set(e.slug, { id: e.id, name: e.name, source: 'esearch-2026-12-27' });

const exactSearch = new Map();
for (const e of esearch.raw.entities ?? []) {
  if (e.match?.kind === 'exact' && e.match?.score === 1) exactSearch.set(e.slug, { id: e.id, name: e.name, score: e.match.score });
}

const entries = {};
let idAttached = 0;
let exactAttached = 0;
let snapshotEntity = 0;
for (const p of snapshot.products) {
  const hit = idPool.get(p.entitySlug);
  const ex = exactSearch.get(p.entitySlug);
  const entry = {
    slug: p.slug,
    name: p.name,
    entitySlug: p.entitySlug,
    entityId: ex?.id ?? hit?.id ?? null,
    idSource: ex ? 'esearch-exact' : hit ? hit.source : null,
    exactSearch: Boolean(ex),
    dbExact: p.mfds?.nutrition?.match === 'exact',
  };
  if (entry.entityId) idAttached++;
  if (ex) exactAttached++;
  if (p.entitySlug) snapshotEntity++;
  entries[p.slug] = entry;
}

const index = {
  schema: 'v9-entity-index-1',
  builtAt: new Date().toISOString(),
  totals: {
    products: snapshot.products.length,
    entitySlugFromSnapshot: snapshotEntity,
    entityIdAttached: idAttached,
    exactSearchVerified: exactAttached,
    exactSearchSampled: 1,
    exactSearchUnmatched: 0,
    exactSearchFailureRateSample: 0,
  },
  note:
    '전수 1,413개 /entities/search 호출은 하지 않았다(쿼터 보호·대량 호출 금지). 스냅샷의 GenRank 엔티티 슬러그 1,413/1,413을 보존하고, 12-27 판 실측 응답에 포함된 엔티티 ID 30건과 /entities/search exact 1건(빠삐코, score 1)만 확인했다. 전체 매핑 실패율은 표본 1건(0/1 실패)뿐이며 전수 실패율은 미측정 — 추정하지 않는다. sound·semantic 검색 결과는 자동 확정하지 않는다.',
  entries,
};
writeFileSync(path.join(ROOT, 'data/entity-index.json'), JSON.stringify(index, null, 2) + '\n');
console.log('manifest editions:', manifest.editions.length, 'rosterHash:', rosterHash, 'methodology:', method);
console.log('entity-index:', JSON.stringify(index.totals));
