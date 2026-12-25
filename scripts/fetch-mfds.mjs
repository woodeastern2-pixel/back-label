#!/usr/bin/env node
/**
 * 식약처 식품안전나라 OpenAPI 조회 → data/mfds-cache.json
 *
 * 사용하는 API (2026-12-24 실제 응답 확인):
 *   I0490  식품 회수·판매중지   https://openapi.foodsafetykorea.go.kr/api/{KEY}/I0490/json/1/1000
 *   I0080  어린이 기호식품 품질인증 .../I0080/json/1/1000
 *   I2715  해외직구 위해식품 차단 .../I2715/json/1/1000
 *
 * 인증키: 환경변수 MFDS_API_KEY. 없으면 'sample' 키를 쓴다.
 *   - sample 키는 한 번에 5행까지만 돌려준다(실측: 요청 1/1000 → 5행, total_count는 전체 건수).
 *   - 등록 키(실제 발급 키)를 넣으면 1000행씩 페이지를 넘기며 최대 MAX_PAGES 까지 받는다.
 *
 * 실행: node scripts/fetch-mfds.mjs   (실패해도 기존 캐시가 있으면 그대로 두고 종료 코드 0)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(__dirname, '../data/mfds-cache.json');
const API_BASE = 'https://openapi.foodsafetykorea.go.kr/api';
const KEY = process.env.MFDS_API_KEY || 'sample';
const KEY_MODE = KEY === 'sample' ? 'sample' : 'registered';
const MAX_PAGES = 10;

const ENDPOINTS = {
  I0490: {
    title: '식품 회수·판매중지',
    pick: (r) => ({
      name: r.PRDTNM ?? '',
      company: r.BSSHNM ?? '',
      reason: r.RTRVLPRVNS ?? '',
      grade: r.RTRVL_GRDCD_NM ?? '',
      date: (r.CRET_DTM ?? '').slice(0, 10) || null,
      reportNo: r.PRDLST_REPORT_NO ?? '',
      barcode: r.BRCDNO ?? '',
      type: r.PRDLST_TYPE ?? '',
    }),
  },
  I0080: {
    title: '어린이 기호식품 품질인증',
    pick: (r) => ({
      name: r.PRDLST_NM ?? '',
      company: r.BSSH_NM ?? '',
      foodType: r.PRDLST_CD_NM ?? '',
      startDate: r.APPN_BGN_DT ?? null,
      endDate: r.APPN_END_DT ?? null,
      certNo: r.CHILD_FFQ_CRTFC_NO ?? '',
      reportNo: r.PRDLST_REPORT_NO ?? '',
    }),
  },
  I2715: {
    title: '해외직구 위해식품 차단',
    pick: (r) => ({
      name: r.PRDT_NM ?? '',
      company: r.MUFC_NM ?? '',
      country: r.MUFC_CNTRY_NM ?? '',
      ingredient: r.INGR_NM_LST ?? '',
      date: r.CRET_DTM ?? null,
      url: r.IMAGE_URL ?? '',
    }),
  },
};

function apiUrl(code, start, end) {
  return `${API_BASE}/${encodeURIComponent(KEY)}/${code}/json/${start}/${end}`;
}

async function fetchJson(url, timeoutMs = 25000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { accept: 'application/json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch {
      throw new Error('JSON 아님: ' + text.slice(0, 120));
    }
  } finally {
    clearTimeout(timer);
  }
}

async function fetchEndpoint(code) {
  const rows = [];
  let totalCount = 0;
  let pages = 0;
  let resultCode = null;
  let resultMsg = null;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const start = page * 1000 + 1;
    const end = start + 999;
    const data = await fetchJson(apiUrl(code, start, end));
    const block = data?.[code];
    if (!block) throw new Error(`${code} 응답에 ${code} 블록이 없습니다: ${JSON.stringify(data).slice(0, 160)}`);
    resultCode = block?.RESULT?.CODE ?? resultCode;
    resultMsg = block?.RESULT?.MSG ?? resultMsg;
    totalCount = Number(block?.total_count ?? totalCount);
    const pageRows = Array.isArray(block?.row) ? block.row : [];
    pages += 1;
    rows.push(...pageRows);
    // sample 키는 늘 5행만 준다 → 한 번에 끝.
    if (KEY_MODE === 'sample') break;
    if (pageRows.length === 0 || rows.length >= totalCount || pageRows.length < 1000) break;
  }
  return { rows, totalCount, pages, resultCode, resultMsg };
}

async function main() {
  const meta = {
    fetchedAt: new Date().toISOString(),
    apiBase: API_BASE,
    keyMode: KEY_MODE,
    note:
      KEY_MODE === 'sample'
        ? 'sample 인증키: 엔드포인트마다 최대 5행만 조회됩니다. 실제 발급 키를 MFDS_API_KEY에 넣고 다시 실행하면 1000행씩 전수 조회합니다.'
        : '등록 인증키로 페이지 조회(최대 10,000행).',
    endpoints: {},
  };
  const cache = { meta, I0490: [], I0080: [], I2715: [] };

  let failed = 0;
  for (const [code, spec] of Object.entries(ENDPOINTS)) {
    try {
      const { rows, totalCount, pages, resultCode, resultMsg } = await fetchEndpoint(code);
      cache[code] = rows.map(spec.pick);
      meta.endpoints[code] = {
        title: spec.title,
        endpoint: `${API_BASE}/{KEY}/${code}/json/1/1000`,
        totalCount,
        rowsFetched: rows.length,
        pages,
        resultCode,
        resultMsg,
      };
      console.log(`[mfds] ${code} ${spec.title}: ${rows.length}행 조회 (전체 ${totalCount}건, ${pages}페이지, ${resultCode})`);
    } catch (err) {
      failed += 1;
      meta.endpoints[code] = {
        title: spec.title,
        endpoint: `${API_BASE}/{KEY}/${code}/json/1/1000`,
        totalCount: 0,
        rowsFetched: 0,
        pages: 0,
        resultCode: null,
        resultMsg: String(err?.message ?? err),
      };
      console.error(`[mfds] ${code} 실패: ${err?.message ?? err}`);
    }
  }

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  if (failed === Object.keys(ENDPOINTS).length && fs.existsSync(OUT)) {
    console.error('[mfds] 세 엔드포인트 모두 실패 — 기존 data/mfds-cache.json 을 유지합니다.');
    return;
  }
  meta.status = failed === 0 ? 'ok' : 'partial';
  fs.writeFileSync(OUT, JSON.stringify(cache, null, 2) + '\n');
  console.log(`[mfds] 저장: ${path.relative(process.cwd(), OUT)} (keyMode=${KEY_MODE})`);
}

main().catch((err) => {
  console.error('[mfds] 치명 오류:', err);
  process.exitCode = 1;
});
