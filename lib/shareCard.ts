/** 공유용 PNG 카드 — "앞면 vs 뒷면 3줄 대조 + 각설탕" (1080×1350) · v2 모던 클린. */
import type { Product } from './types';
import { DAILY_SUGAR_REFERENCE_G, sugarCubes, sugarDailyPct, type SugarCubeInfo } from './sugar';
import { SAFETY_NOTICE, SITE_NAME } from './site';
import { nutritionKcalText, nutritionOriginText, nutritionSugarText } from './publicDb';

export type AiMark = '기재됨' | '누락';
export type DbMark = '확인' | '미확인';

export interface ShareCardRow {
  label: string;
  ai: string;
  aiMark: AiMark;
  db: string;
  dbMark: DbMark;
}

export interface ShareCardModel {
  siteName: string;
  productName: string;
  quote: string | null;
  quoteBy: string | null;
  badge: string;
  rows: ShareCardRow[];
  sugarLine: string | null;
  sugar: SugarCubeInfo | null;
  measuredWeek: string;
  mfdsLine: string;
  notice: string;
}

function fmtNum(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);
}

/** 제품 하나 → 공유 카드에 들어갈 3줄 대조 모델 (순수 함수 · 단위 테스트 대상). */
export function buildShareCardModel(
  product: Pick<Product, 'name' | 'quote' | 'claims' | 'missing' | 'mfds'>,
  measuredWeek: string,
): ShareCardModel {
  const c = product.claims;
  const nut = product.mfds.nutrition ?? null;
  const dbKcal = nutritionKcalText(nut);
  const dbSugar = nutritionSugarText(nut);
  const dbOrigin = nutritionOriginText(nut);
  const rows: ShareCardRow[] = [
    {
      label: '열량',
      ai: c.kcal !== null ? `${fmtNum(c.kcal)}kcal` : '답변에 없음',
      aiMark: c.kcal !== null ? '기재됨' : '누락',
      db: dbKcal ?? '미확인',
      dbMark: dbKcal ? '확인' : '미확인',
    },
    {
      label: '당류',
      ai: c.sugar !== null ? `${fmtNum(c.sugar)}g` : '답변에 없음',
      aiMark: c.sugar !== null ? '기재됨' : '누락',
      db: dbSugar ?? '미확인',
      dbMark: dbSugar ? '확인' : '미확인',
    },
    {
      label: '원산지',
      ai: c.origin ? '원산지 언급' : '답변에 없음',
      aiMark: c.origin ? '기재됨' : '누락',
      db: dbOrigin ?? '미확인',
      dbMark: dbOrigin ? '확인' : '미확인',
    },
  ];
  const sugar = c.sugar !== null ? sugarCubes(c.sugar) : null;
  const parts: string[] = [];
  if (nut) parts.push('영양성분 ' + (nut.rows > 1 ? `${nut.rows}건 범위` : '1건'));
  if (product.mfds.cert.length) parts.push(`품질인증 ${product.mfds.cert.length}`);
  if (product.mfds.recall.length) parts.push(`회수 ${product.mfds.recall.length}`);
  if (product.mfds.blocked.length) parts.push(`차단 ${product.mfds.blocked.length}`);
  const mfdsLine =
    parts.length > 0
      ? `공개 공식 DB 이름 일치: ${parts.join(' · ')} — 조회 결과 없음은 안전 보증 아님`
      : '공개 공식 DB(영양성분·품질인증·회수·차단) 이름 일치 없음 — 조회 결과 없음은 안전 보증이 아님';
  const missing = product.missing.length > 0 ? product.missing.join(' · ') : '없음';
  return {
    siteName: SITE_NAME,
    productName: product.name,
    quote: product.quote?.text ?? null,
    quoteBy: product.quote ? `${product.quote.modelName} · ${product.quote.questionText}` : null,
    badge: `AI가 뺀 칸: ${missing}`,
    rows,
    sugarLine: sugar ? `당류 ${fmtNum(c.sugar as number)}g = ${sugar.label} (각설탕 1개=3g)` : null,
    sugar,
    measuredWeek,
    mfdsLine,
    notice: SAFETY_NOTICE,
  };
}

/* ------------------------------- 브라우저 캔버스 (v2 모던 클린) ------------------------------- */

const BG = '#F5F6F8';
const CARD = '#FFFFFF';
const INK = '#111827';
const INK2 = '#374151';
const MUTED = '#6B7280';
const FAINT = '#9CA3AF';
const LINE = '#E5E7EB';
const LINE_SOFT = '#ECEEF2';
const ROSE = '#E11D48';
const ROSE_BG = '#FFF1F2';
const ROSE_INK = '#BE123C';
const EMERALD = '#059669';
const EMERALD_BG = '#ECFDF5';
const EMERALD_INK = '#047857';
const SLATE = '#475569';
const SLATE_BG = '#F1F5F9';
const SURFACE2 = '#F8FAFC';

type Ctx = CanvasRenderingContext2D;

function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function wrapLines(ctx: Ctx, text: string, maxWidth: number, maxLines: number): string[] {
  const lines: string[] = [];
  let current = '';
  for (const word of text.split(/(\s+)/)) {
    const next = current + word;
    if (ctx.measureText(next).width > maxWidth && current.trim() !== '') {
      lines.push(current.trimEnd());
      current = word.trimStart();
      if (lines.length === maxLines) break;
    } else {
      current = next;
    }
  }
  if (lines.length < maxLines && current.trim() !== '') lines.push(current.trimEnd());
  if (lines.length === maxLines) {
    const rest = text.slice(lines.join(' ').length).trim();
    if (rest.length > 0) {
      let last = lines[maxLines - 1];
      while (ctx.measureText(`${last}…`).width > maxWidth && last.length > 1) last = last.slice(0, -1);
      lines[maxLines - 1] = `${last}…`;
    }
  }
  return lines;
}

/** 모던 알약(pill) 라벨 */
function pill(
  ctx: Ctx,
  x: number,
  y: number,
  label: string,
  bg: string,
  color: string,
  size: number,
  padX = 14,
  h = size + 18,
): number {
  ctx.font = `700 ${size}px "Pretendard Variable", Pretendard, sans-serif`;
  const w = Math.ceil(ctx.measureText(label).width) + padX * 2;
  rr(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + padX, y + h / 2 + 1);
  ctx.textBaseline = 'alphabetic';
  return w;
}

function softShadow(ctx: Ctx): void {
  ctx.shadowColor = 'rgba(15, 23, 42, 0.10)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 14;
}
function noShadow(ctx: Ctx): void {
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
}

/** 미니멀 3D 각설탕 큐브 — 윗면 흰색 · 왼쪽 연회색 · 오른쪽 짙은 회색. */
function cube(ctx: Ctx, x: number, y: number, s: number): void {
  const cx = x + s / 2;
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineJoin = 'round';
  // top
  ctx.beginPath();
  ctx.moveTo(cx, y);
  ctx.lineTo(x + s, y + s * 0.25);
  ctx.lineTo(cx, y + s * 0.5);
  ctx.lineTo(x, y + s * 0.25);
  ctx.closePath();
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.stroke();
  // left
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.25);
  ctx.lineTo(cx, y + s * 0.5);
  ctx.lineTo(cx, y + s);
  ctx.lineTo(x, y + s * 0.75);
  ctx.closePath();
  ctx.fillStyle = '#E2E8F0';
  ctx.fill();
  ctx.stroke();
  // right
  ctx.beginPath();
  ctx.moveTo(cx, y + s * 0.5);
  ctx.lineTo(x + s, y + s * 0.25);
  ctx.lineTo(x + s, y + s * 0.75);
  ctx.lineTo(cx, y + s);
  ctx.closePath();
  ctx.fillStyle = '#CBD5E1';
  ctx.fill();
  ctx.stroke();
}

/** 1080×1350 PNG Blob. 브라우저에서만 호출한다. */
export async function renderShareCardPng(model: ShareCardModel): Promise<Blob> {
  if (typeof document === 'undefined') throw new Error('share card needs a browser');
  if (document.fonts && document.fonts.ready) await document.fonts.ready;

  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas 2d context unavailable');

  const SANS = '"Pretendard Variable", Pretendard, sans-serif';
  const M = 60;
  const innerW = W - M * 2;

  // 캔버스 배경 — 초미세 쿨그레이
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);

  /* ---------- 헤더 ---------- */
  // 로고 마크 (매트 차콜 라운드 스퀘어 + 겹친 카드 두 장)
  rr(ctx, M, 46, 56, 56, 16);
  ctx.fillStyle = INK;
  ctx.fill();
  rr(ctx, M + 13, 58, 20, 32, 6);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  rr(ctx, M + 25, 58, 21, 32, 6);
  ctx.fillStyle = ROSE;
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(M + 30, 68, 11, 2.4);
  ctx.fillRect(M + 30, 74, 11, 2.4);

  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = INK;
  ctx.font = `800 44px ${SANS}`;
  ctx.fillText(model.siteName, M + 72, 86);

  ctx.textAlign = 'right';
  ctx.fillStyle = MUTED;
  ctx.font = `600 20px ${SANS}`;
  ctx.fillText(`GenRank.com · ${model.measuredWeek} 측정`, W - M, 74);
  ctx.fillStyle = FAINT;
  ctx.font = `500 18px ${SANS}`;
  ctx.fillText('앞면 ⇄ 뒷면 대조 카드', W - M, 100);
  ctx.textAlign = 'left';

  ctx.fillStyle = LINE;
  ctx.fillRect(M, 126, innerW, 1.5);

  /* ---------- 앞면 ---------- */
  let y = 158;
  pill(ctx, M, y, '앞면 · AI가 말한 것', ROSE_BG, ROSE_INK, 20, 16, 40);
  y += 40 + 22;

  let nameSize = 64;
  ctx.font = `800 ${nameSize}px ${SANS}`;
  let nameLines = wrapLines(ctx, model.productName, innerW, 2);
  if (nameLines.length > 1) {
    nameSize = 52;
    ctx.font = `800 ${nameSize}px ${SANS}`;
    nameLines = wrapLines(ctx, model.productName, innerW, 2);
  }
  ctx.fillStyle = INK;
  for (const line of nameLines) {
    y += nameSize;
    ctx.fillText(line, M, y);
    y += 8;
  }
  y += 14;

  // AI 인용 카드
  const quoteText = model.quote ? `“${model.quote}”` : '이 제품은 AI 답변의 추천 목록에 이름만 올랐습니다.';
  const qLines = model.quote ? wrapLines(ctx, quoteText, innerW - 76, nameLines.length > 1 ? 2 : 3) : wrapLines(ctx, quoteText, innerW - 76, 2);
  const lineH = 42;
  const quoteBy = model.quoteBy ? `— ${model.quoteBy}` : 'GenRank.com 측정 응답';
  const boxH = 22 + qLines.length * lineH + 14 + 26 + 20;
  softShadow(ctx);
  rr(ctx, M, y, innerW, boxH, 22);
  ctx.fillStyle = CARD;
  ctx.fill();
  noShadow(ctx);
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1.5;
  rr(ctx, M, y, innerW, boxH, 22);
  ctx.stroke();
  // 왼쪽 얇은 바
  rr(ctx, M + 20, y + 22, 4, boxH - 44, 2);
  ctx.fillStyle = INK;
  ctx.fill();

  let qy = y + 22;
  ctx.fillStyle = INK2;
  ctx.font = `500 29px ${SANS}`;
  for (const line of qLines) {
    qy += 31;
    ctx.fillText(line, M + 42, qy);
    qy += lineH - 31;
  }
  qy += 8;
  ctx.fillStyle = FAINT;
  ctx.font = `500 20px ${SANS}`;
  ctx.fillText(quoteBy, M + 42, qy + 16);
  y += boxH + 18;

  // 누락 알약
  ctx.font = `700 22px ${SANS}`;
  const badgeW = Math.ceil(ctx.measureText(model.badge).width) + 36;
  rr(ctx, M, y, badgeW, 44, 22);
  ctx.fillStyle = ROSE_BG;
  ctx.fill();
  ctx.fillStyle = ROSE_INK;
  ctx.textBaseline = 'middle';
  ctx.fillText(model.badge, M + 18, y + 23);
  ctx.textBaseline = 'alphabetic';
  y += 44 + 26;

  /* ---------- 뒷면 ---------- */
  pill(ctx, M, y, '뒷면 · 영양정보 · 공개 DB 대조', '#E2E8F0', INK, 20, 16, 40);
  y += 40 + 16;

  const tableTop = y;
  const headH = 46;
  const rowH = 88;
  const tableH = headH + rowH * model.rows.length;

  softShadow(ctx);
  rr(ctx, M, tableTop, innerW, tableH, 22);
  ctx.fillStyle = CARD;
  ctx.fill();
  noShadow(ctx);
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1.5;
  rr(ctx, M, tableTop, innerW, tableH, 22);
  ctx.stroke();

  // 헤더 라인 — 선명한 블랙
  rr(ctx, M, tableTop, innerW, headH, 22);
  ctx.fillStyle = INK;
  ctx.fill();
  ctx.fillRect(M, tableTop + headH - 22, innerW, 22);

  const colLabel = M + 26;
  const colAi = M + 250;
  const colDb = M + 700;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 19px ${SANS}`;
  ctx.textBaseline = 'middle';
  ctx.fillText('항목', colLabel, tableTop + headH / 2 + 1);
  ctx.fillText('AI가 말한 것', colAi, tableTop + headH / 2 + 1);
  ctx.fillText('공개 DB', colDb, tableTop + headH / 2 + 1);
  ctx.textBaseline = 'alphabetic';

  model.rows.forEach((row, i) => {
    const ry = tableTop + headH + i * rowH;
    if (i > 0) {
      ctx.fillStyle = LINE_SOFT;
      ctx.fillRect(M + 24, ry, innerW - 48, 1.5);
    }
    const mid = ry + rowH / 2;
    ctx.fillStyle = INK;
    ctx.font = `800 30px ${SANS}`;
    ctx.fillText(row.label, colLabel, mid + 10);

    ctx.font = `700 27px ${SANS}`;
    ctx.fillStyle = row.aiMark === '기재됨' ? INK : FAINT;
    ctx.textBaseline = 'middle';
    ctx.fillText(row.ai, colAi, mid - 12);
    ctx.textBaseline = 'alphabetic';
    pill(
      ctx,
      colAi,
      mid + 6,
      row.aiMark,
      row.aiMark === '기재됨' ? EMERALD_BG : ROSE_BG,
      row.aiMark === '기재됨' ? EMERALD_INK : ROSE_INK,
      18,
      11,
      30,
    );

    if (row.dbMark === '확인') {
      ctx.font = `700 26px ${SANS}`;
      ctx.fillStyle = INK;
      ctx.textBaseline = 'middle';
      ctx.fillText(row.db, colDb, mid - 12);
      ctx.textBaseline = 'alphabetic';
      pill(ctx, colDb, mid + 8, 'DB 일치', EMERALD_BG, EMERALD_INK, 18, 11, 30);
    } else {
      pill(ctx, colDb, mid - 15, '미확인', SLATE_BG, SLATE, 20, 14, 34);
    }
  });
  y = tableTop + tableH + 24;

  /* ---------- 당류 시각 환산 ---------- */
  if (model.sugar && model.sugar.grams > 0) {
    const pct = sugarDailyPct(model.sugar.grams);
    ctx.font = `800 27px ${SANS}`;
    ctx.fillStyle = INK;
    ctx.fillText(`당류 ${fmtNum(model.sugar.grams)}g`, M, y + 24);
    const amtW = ctx.measureText(`당류 ${fmtNum(model.sugar.grams)}g`).width;
    ctx.fillStyle = FAINT;
    ctx.fillText('·', M + amtW + 12, y + 24);
    ctx.fillStyle = ROSE_INK;
    ctx.fillText(model.sugar.label, M + amtW + 34, y + 24);
    // 게이지 바
    const gaugeY = y + 40;
    rr(ctx, M, gaugeY, innerW * 0.62, 10, 5);
    ctx.fillStyle = LINE;
    ctx.fill();
    const fillW = Math.max(10, innerW * 0.62 * (pct / 100));
    rr(ctx, M, gaugeY, fillW, 10, 5);
    ctx.fillStyle = ROSE;
    ctx.fill();
    ctx.font = `500 18px ${SANS}`;
    ctx.fillStyle = FAINT;
    ctx.fillText(`1일 기준치 참고 · ${DAILY_SUGAR_REFERENCE_G}g의 ${pct}% · 각설탕 1개=3g`, M + innerW * 0.62 + 16, gaugeY + 11);

    // 각설탕 큐브
    const size = 36;
    const gap = 8;
    const maxPerRow = Math.floor((innerW + gap) / (size + gap));
    const n = model.sugar.blocks;
    const cy0 = gaugeY + 24;
    for (let i = 0; i < n; i += 1) {
      const cx = M + (i % maxPerRow) * (size + gap);
      const cy = cy0 + Math.floor(i / maxPerRow) * (size + gap);
      cube(ctx, cx, cy, size);
    }
    y = cy0 + Math.ceil(n / maxPerRow) * (size + gap) + 4;
  } else if (model.sugar) {
    ctx.font = `800 27px ${SANS}`;
    ctx.fillStyle = INK;
    ctx.fillText(model.sugarLine ?? `당류 0g · ${model.sugar.label}`, M, y + 24);
    y += 48;
  }

  /* ---------- 꼬리말 (아래 고정) ---------- */
  const footY = H - 176;
  ctx.fillStyle = LINE;
  ctx.fillRect(M, footY, innerW, 1.5);
  ctx.font = `500 19px ${SANS}`;
  ctx.fillStyle = MUTED;
  const noticeLines = wrapLines(ctx, model.notice, innerW, 2);
  let fy = footY + 34;
  for (const line of noticeLines) {
    ctx.fillText(line, M, fy);
    fy += 27;
  }
  ctx.font = `500 17px ${SANS}`;
  ctx.fillStyle = FAINT;
  ctx.fillText(model.mfdsLine, M, fy + 4);
  ctx.font = `600 17px ${SANS}`;
  ctx.fillText(`출처 GenRank.com · 측정 주 ${model.measuredWeek} · 뒷면 스티커`, M, H - 40);
  ctx.textAlign = 'right';
  ctx.font = `700 17px ${SANS}`;
  ctx.fillStyle = FAINT;
  ctx.fillText('back-label.amplifyapp.com', W - M, H - 40);
  ctx.textAlign = 'left';

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('PNG blob 생성 실패'));
    }, 'image/png');
  });
}

export function downloadBlob(filename: string, blob: Blob): void {
  const a = document.createElement('a');
  const href = URL.createObjectURL(blob);
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 2000);
}
