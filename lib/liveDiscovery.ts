/**
 * v7 「이 서비스 아니면 알 수 없는 발견」 — /api/genrank/[slug] 실시간 응답(모델별 답변)에서
 * 런타임에 다시 세는 순수 함수 모음. 숫자는 전부 rows에서 계산한다(하드코딩 0).
 *
 *   - 항목별 언급/누락: AI 6곳 중 몇 곳이 열량·당류·나트륨·감미료 이름·원산지를 말했나
 *   - 모델별 누락률 매트릭스: 모델 × 항목 (말함 ✓ / 빠뜨림 —)
 *   - 엇갈린 원문: 한 곳은 말하고 다른 곳은 빠뜨린 항목의 실제 추천문 문장(원문 인용)
 */
import { analyzeText, stripMarkdown } from './detect';
import type { Question } from './types';

export type DiscoveryKey = 'kcal' | 'sugar' | 'sodium' | 'sweetener' | 'origin';

export const DISCOVERY_ITEMS: { key: DiscoveryKey; label: string; short: string; stated: string }[] = [
  { key: 'kcal', label: '열량 수치', short: '열량', stated: '열량' },
  { key: 'sugar', label: '당류 수치', short: '당류', stated: '당류' },
  { key: 'sodium', label: '나트륨 수치', short: '나트륨', stated: '나트륨' },
  { key: 'sweetener', label: '감미료 이름', short: '감미료 이름', stated: '감미료 이름' },
  { key: 'origin', label: '원산지', short: '원산지', stated: '원산지' },
];

export interface LiveRowLike {
  model: string;
  stated: string[];
  entities?: string[];
  excerpt?: string;
  quotes?: Record<string, string>;
  snippets?: Partial<Record<DiscoveryKey, string>>;
}

export interface DiscoveryItem {
  key: DiscoveryKey;
  label: string;
  short: string;
  stated: string;
  /** 말한 모델 수 (분자) */
  statedCount: number;
  /** 빠뜨린 모델 수 (분모 - 분자) */
  omittedCount: number;
  /** 분모 = 답변한 모델 수 */
  total: number;
}

export interface DiscoverySummary {
  total: number;
  items: DiscoveryItem[];
  matrix: { model: string; short: string; stated: string[]; missing: DiscoveryKey[] }[];
  /** 0 < statedCount < total 인 항목 (엇갈린 항목) 중 첫 번째 */
  split: DiscoveryItem | null;
  /** statedCount === 0 인 항목 */
  allMissing: DiscoveryItem[];
  /** 전부 말한 항목 (statedCount === total) */
  allStated: DiscoveryItem[];
}

export function shortModel(name: string): string {
  const n = String(name ?? '');
  if (/claude/i.test(n)) return 'Claude';
  if (/gemini/i.test(n)) return 'Gemini';
  if (/gpt|chatgpt/i.test(n)) return 'GPT';
  if (/google/i.test(n)) return '구글AI';
  if (/naver.*tab/i.test(n)) return 'AI탭';
  if (/naver.*brief/i.test(n)) return '브리핑';
  if (/naver/i.test(n)) return '네이버';
  return n.split(/[\s(]/)[0].slice(0, 8) || n;
}

export function discoveryFromRows(rows: LiveRowLike[]): DiscoverySummary {
  const total = rows.length;
  const items: DiscoveryItem[] = DISCOVERY_ITEMS.map((it) => {
    const statedCount = rows.filter((r) => (r.stated ?? []).includes(it.stated)).length;
    return { ...it, statedCount, omittedCount: total - statedCount, total };
  });
  const matrix = rows.map((r) => ({
    model: r.model,
    short: shortModel(r.model),
    stated: r.stated ?? [],
    missing: DISCOVERY_ITEMS.filter((it) => !(r.stated ?? []).includes(it.stated)).map((it) => it.key),
  }));
  const split = items.find((i) => i.statedCount > 0 && i.statedCount < total) ?? null;
  return {
    total,
    items,
    matrix,
    split,
    allMissing: items.filter((i) => i.statedCount === 0),
    allStated: items.filter((i) => total > 0 && i.statedCount === total),
  };
}

/** 이 답변에서 빠진 항목 이름 (전체 답변 기준 — 제품별 성분이 아님) */
export function missingItemLabels(stated: string[]): string[] {
  return DISCOVERY_ITEMS.filter((it) => !stated.includes(it.stated)).map((it) => it.short);
}

/** 한 줄 발견 문장 — 분자/분모를 그대로 적는다. 말한 항목은 모두 빠짐없이 적는다. */
export function discoveryHeadline(d: DiscoverySummary): string {
  if (!d.total) return '';
  const parts: string[] = [];
  if (d.allMissing.length) {
    parts.push(`${d.allMissing.map((i) => i.short).join('·')} 말한 답변 0/${d.total}`);
  }
  const splits = d.items.filter((i) => i.statedCount > 0 && i.statedCount < d.total);
  const byCount = new Map<number, string[]>();
  for (const it of splits) {
    const arr = byCount.get(it.statedCount) ?? [];
    arr.push(it.short);
    byCount.set(it.statedCount, arr);
  }
  for (const count of [...byCount.keys()].sort((a, b) => b - a)) {
    parts.push(`${byCount.get(count)!.join('·')} ${count}/${d.total}`);
  }
  if (d.allStated.length) parts.push(`${d.allStated.map((i) => i.short).join('·')} ${d.total}/${d.total}`);
  return `AI ${d.total}곳 중 — ${parts.join(' · ')}`;
}

/** 원문에서 항목별 근거가 들어간 문장 하나를 그대로 뽑는다 (요약·변형 없음, 길면 자름). */
export function evidenceSnippets(rawText: string, max = 96): Partial<Record<DiscoveryKey, string>> {
  const text = stripMarkdown(rawText);
  // 줄바꿈과 문장 끝(. ! ?) 기준으로 나눈 뒤, lib/detect 규칙으로 같은 방식(analyzeText)으로 판정한다.
  const sentences = text
    .split(/\n+|(?<=[.!?])\s+/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => s.length >= 4);
  const out: Partial<Record<DiscoveryKey, string>> = {};
  for (const s of sentences) {
    const a = analyzeText(s);
    if (out.kcal === undefined && a.statedKcal) out.kcal = clip(s, max);
    if (out.sugar === undefined && a.statedSugar) out.sugar = clip(s, max);
    if (out.sodium === undefined && a.statedSodium) out.sodium = clip(s, max);
    if (out.sweetener === undefined && a.sweeteners.length > 0) out.sweetener = clip(s, max);
    if (out.origin === undefined && a.origin) out.origin = clip(s, max);
    if (out.kcal && out.sugar && out.sodium && out.sweetener && out.origin) break;
  }
  return out;
}

function clip(s: string, max: number): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const sp = cut.lastIndexOf(' ');
  return `${(sp > max * 0.6 ? cut.slice(0, sp) : cut).trimEnd()}…`;
}

/**
 * 엇갈린 항목(split)의 원문 대비 — 말한 모델의 근거 문장과, 빠뜨린 모델의 첫 80자.
 * 둘 다 rows에 들어 있는 실제 응답 원문에서만 가져온다.
 */
export function contrastQuotes(
  rows: LiveRowLike[],
  split: DiscoveryItem | null,
): { yes: { model: string; text: string } | null; no: { model: string; text: string } | null } {
  if (!split || !rows.length) return { yes: null, no: null };
  const yesRow = rows.find((r) => (r.stated ?? []).includes(split.stated));
  const noRow = rows.find((r) => !(r.stated ?? []).includes(split.stated));
  const yesText = yesRow ? yesRow.snippets?.[split.key] ?? yesRow.excerpt ?? null : null;
  const noText = noRow ? noRow.excerpt ?? null : null;
  return {
    yes: yesRow && yesText ? { model: yesRow.model, text: yesText } : null,
    no: noRow && noText ? { model: noRow.model, text: noText.length > 84 ? `${noText.slice(0, 84).trimEnd()}…` : noText } : null,
  };
}

/** 스냅샷 기준 주 통계로 같은 요약을 만든다 — API 실패 시 폴백 표기용. */
export function discoveryFromBaseline(b: {
  answers: number;
  kcal: number;
  sugar: number;
  sodium: number;
  sweetener: number;
  origin: number;
}): DiscoverySummary {
  const counts: Record<DiscoveryKey, number> = {
    kcal: b.kcal,
    sugar: b.sugar,
    sodium: b.sodium,
    sweetener: b.sweetener,
    origin: b.origin,
  };
  const total = b.answers;
  const items: DiscoveryItem[] = DISCOVERY_ITEMS.map((it) => ({
    ...it,
    statedCount: counts[it.key],
    omittedCount: Math.max(0, total - counts[it.key]),
    total,
  }));
  return {
    total,
    items,
    matrix: [],
    split: items.find((i) => i.statedCount > 0 && i.statedCount < total) ?? null,
    allMissing: items.filter((i) => i.statedCount === 0),
    allStated: items.filter((i) => total > 0 && i.statedCount === total),
  };
}

/**
 * v8 — 첫 HTML(SSR)에 바로 그릴 스냅샷 기준 주의 발견 데이터.
 * data/snapshot.json 의 질문 답변(analysis·text)에서만 만들며 숫자를 새로 지어내지 않는다.
 */
export interface DiscoveryInitial {
  slug: string;
  week: string;
  question: string;
  rows: LiveRowLike[];
}

/** 스냅샷 답변 → 실시간 API 행과 같은 모양(제품 인용 quotes은 발견 블록에서 쓰지 않는다). */
export function snapshotRows(q: Question): LiveRowLike[] {
  return q.answers.map((a) => ({
    model: a.modelName,
    stated: [
      a.analysis.statedSugar && '당류',
      a.analysis.statedKcal && '열량',
      a.analysis.statedSodium && '나트륨',
      a.analysis.sweeteners.length > 0 && '감미료 이름',
      a.analysis.origin && '원산지',
    ].filter((x): x is string => Boolean(x)),
    excerpt: stripMarkdown(a.text).replace(/\s+/g, ' ').trim().slice(0, 180),
    snippets: evidenceSnippets(a.text),
  }));
}

const initialCache = new Map<string, DiscoveryInitial>();

/** 서버 컴포넌트에서 한 번 만들어 클라이언트로 직렬화해 넘긴다. 같은 질문은 캐시. */
export function buildDiscoveryInitial(q: Question): DiscoveryInitial {
  const hit = initialCache.get(q.slug);
  if (hit) return hit;
  const init: DiscoveryInitial = { slug: q.slug, week: q.weekStart, question: q.text, rows: snapshotRows(q) };
  initialCache.set(q.slug, init);
  return init;
}

/** 발견 항목별 원문 근거 문장 — 그 항목을 말한 첫 답변의 실제 문장을 그대로 쓴다. */
export interface EvidenceLine {
  key: DiscoveryKey;
  label: string;
  short: string;
  count: number;
  total: number;
  model: string;
  text: string;
}

export function evidenceLines(rows: LiveRowLike[], d: DiscoverySummary): EvidenceLine[] {
  const out: EvidenceLine[] = [];
  for (const it of d.items) {
    if (it.statedCount === 0) continue;
    const row = rows.find((r) => (r.stated ?? []).includes(it.stated));
    const text = row ? row.snippets?.[it.key] ?? row.excerpt ?? '' : '';
    if (!row || !text) continue;
    out.push({ key: it.key, label: it.label, short: it.short, count: it.statedCount, total: it.total, model: row.model, text });
  }
  return out;
}

/** 기준 주(스냅샷) 대비 실시간 응답에서 달라진 항목 — 장바구니 ‘변경 사항 체크’용. */
export interface ChangeNote {
  key: DiscoveryKey;
  label: string;
  before: number;
  after: number;
}

export function diffFromBaseline(
  baseline: { answers: number; kcal: number; sugar: number; sodium: number; sweetener: number; origin: number },
  rows: LiveRowLike[],
): ChangeNote[] {
  const now = discoveryFromRows(rows);
  const before: Record<DiscoveryKey, number> = {
    kcal: baseline.kcal,
    sugar: baseline.sugar,
    sodium: baseline.sodium,
    sweetener: baseline.sweetener,
    origin: baseline.origin,
  };
  const out: ChangeNote[] = [];
  for (const it of now.items) {
    if (it.statedCount !== before[it.key]) out.push({ key: it.key, label: it.short, before: before[it.key], after: it.statedCount });
  }
  return out;
}

/* ==========================================================================
   v8.1 — 실시간 발견 블록의 「지난 주 → 이번 주」 변화와 정직 사례.
   모든 수치는 rows에서 다시 세고, 모델 이름과 원문 근거 문장이 함께 확인되는 항목만 내보낸다.
   ========================================================================== */

export interface ChangeEvidence {
  key: DiscoveryKey;
  label: string;
  short: string;
  before: number;
  after: number;
  total: number;
  models: string[];
  quotes: { model: string; text: string }[];
}

/**
 * 지난 주(스냅샷 기준 주) 대비 이번 주 실시간 응답에서 달라진 항목.
 * '말했다'고센 모델마다 원문 근거 문장(snippets)이 있어야만 내보낸다 — 근거 없는 수치 변화는 표시하지 않는다.
 */
export function changeEvidence(
  rows: LiveRowLike[],
  baseline: { answers: number; kcal: number; sugar: number; sodium: number; sweetener: number; origin: number },
): ChangeEvidence[] {
  const now = discoveryFromRows(rows);
  const before: Record<DiscoveryKey, number> = {
    kcal: baseline.kcal,
    sugar: baseline.sugar,
    sodium: baseline.sodium,
    sweetener: baseline.sweetener,
    origin: baseline.origin,
  };
  const out: ChangeEvidence[] = [];
  for (const it of now.items) {
    const prev = before[it.key] ?? 0;
    if (it.statedCount === prev) continue;
    const hit = rows.filter((r) => (r.stated ?? []).includes(it.stated));
    const quotes = hit
      .map((r) => ({ model: r.model, text: r.snippets?.[it.key] ?? '' }))
      .filter((q) => q.text.trim().length > 0);
    // 모델·원문 근거가 모두 확인될 때만 변화로 표시한다.
    if (!hit.length || quotes.length !== hit.length) continue;
    out.push({
      key: it.key,
      label: it.label,
      short: it.short,
      before: prev,
      after: it.statedCount,
      total: it.total,
      models: hit.map((r) => r.model),
      quotes,
    });
  }
  return out;
}

export interface HonestMeta {
  name: string;
  /** 식약처 공개 DB(영양성분)에 이 제품 이름의 수치 행이 있는지 */
  db: boolean;
}

/**
 * v8.1 — AI가 이번 주 응답에서 수치를 말했는데 식약처 공개 DB에는 없는 제품.
 * 지어내지 않고 'AI 말함 · 식약처 DB 미수록 · 직접 촬영 필요'로만 표시한다.
 */
export interface HonestCase {
  slug: string;
  name: string;
  model: string;
  serving: string | null;
  sugar: string | null;
  kcal: string | null;
  quote: string;
}

function clipQuote(s: string, max = 120): string {
  const t = stripMarkdown(s).replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max).trimEnd()}…` : t;
}

/** 원문 문장에서 '1개(150mL)당 당류는 3g, 열량은 150kcal' 같은 표기만 그대로 읽는다. */
export function parseStatedNumbers(text: string): { serving: string | null; sugar: string | null; kcal: string | null } {
  const t = stripMarkdown(text ?? '').replace(/\s+/g, ' ');
  const servingMatch = t.match(/(?:1개|한 개)\(?[^()]{0,10}\)?\s*(?:당|기준)/) ?? t.match(/1개\(([^)]+)\)\s*당/);
  const serving = servingMatch ? (servingMatch[1] ? `1개(${servingMatch[1]})` : servingMatch[0].replace(/\s*당$/, '').trim()) : null;
  const sugarMatch = t.match(/당류(?:는|가)?\s*([\d.]+)\s*g/i);
  const kcalMatch = t.match(/(?:열량(?:은|이)?\s*)?([\d.]+)\s*kcal/i);
  return {
    serving,
    sugar: sugarMatch ? `${sugarMatch[1]}g` : null,
    kcal: kcalMatch ? `${kcalMatch[1]}kcal` : null,
  };
}

export function honestCases(
  rows: (LiveRowLike & { entityMeta?: Record<string, HonestMeta>; quotes?: Record<string, string> })[] | null | undefined,
): HonestCase[] {
  if (!rows?.length) return [];
  const seen = new Set<string>();
  const out: HonestCase[] = [];
  for (const r of rows) {
    const meta = r.entityMeta ?? {};
    const stated = r.stated ?? [];
    if (!stated.includes('당류') && !stated.includes('열량')) continue;
    for (const [slug, m] of Object.entries(meta)) {
      if (m.db || seen.has(slug)) continue;
      const quote = r.quotes?.[slug] ?? '';
      if (!quote) continue;
      const nums = parseStatedNumbers(quote);
      if (!nums.sugar && !nums.kcal) continue;
      seen.add(slug);
      out.push({ slug, name: m.name, model: r.model, serving: nums.serving, sugar: nums.sugar, kcal: nums.kcal, quote: clipQuote(quote) });
    }
  }
  return out;
}

/** v8.1 — 출처 라인: 이번 주 실시간 조회 / 최근 정상 조회 / 기준 주 스냅샷을 측정 주와 함께 적는다. */
export function sourceLine(source: 'live' | 'cache' | 'edition' | 'snapshot', week: string): string {
  if (source === 'live') return `이번 주 ${week} 실시간 조회 · GenRank.com API`;
  if (source === 'cache' || source === 'edition') return `이번 주 ${week} 최근 정상 조회 · GenRank.com API`;
  return `기준 주 ${week} 스냅샷 · GenRank.com API`;
}
