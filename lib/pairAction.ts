import type { ApiRow, WeeklyApiResult } from './genrankApi';
import type { Side } from './decision';
import { extractKcal, extractSugar } from './detect';

type NumericKey = 'sugar' | 'kcal';
const LABEL = { sugar: '당류', kcal: '열량' };

export interface PairActionInput {
  live?: WeeklyApiResult | null;
  questionSlug: string;
  pairSlugs?: readonly [string, string];
  criterion?: string;
  comparable?: boolean | null;
  baselineWeek: string;
  expectedAnswers?: number;
}

export interface PairAction {
  kind: 'evidence' | 'flip' | 'baseline' | 'unavailable';
  label: string;
  message: string;
  evidence: { model: string; text: string; side: Side }[];
  missing: Side[];
  mentions: { a: number; b: number; together: number; total: number } | null;
}

function isMap(x: unknown): x is Record<string, unknown> {
  return !!x && typeof x === 'object' && !Array.isArray(x);
}

function strings(x: unknown): x is string[] {
  return Array.isArray(x) && x.every(v => typeof v === 'string' && v.trim());
}

/** 손상된 응답의 빈 필드나 중복 모델을 '미기재'로 세지 않는다. */
export function validApiRows(rows: unknown): boolean {
  if (!Array.isArray(rows) || !rows.length) return false;
  const names = new Set<string>();
  for (const r of rows) {
    if (!isMap(r) || typeof r.model !== 'string' || !r.model.trim() ||
        !strings(r.stated) || !strings(r.entities)) return false;
    const name = r.model.trim().toLowerCase();
    if (names.has(name)) return false;
    names.add(name);
    if (r.excerpt !== undefined && typeof r.excerpt !== 'string') return false;
    if (r.stated.some(x => !['당류', '열량', '나트륨', '감미료 이름', '원산지'].includes(x))) return false;
    for (const quotes of [r.quotes, r.snippets]) {
      if (quotes !== undefined && (!isMap(quotes) || !Object.values(quotes).every(s => typeof s === 'string'))) return false;
    }
    if (r.entityMeta !== undefined && (!isMap(r.entityMeta) || !Object.values(r.entityMeta).every(m =>
      isMap(m) && typeof m.name === 'string' && !!m.name.trim() && typeof m.db === 'boolean' &&
      (m.missing === undefined || (strings(m.missing) && m.missing.every(k => Object.hasOwn(LABEL, k))))))) return false;
  }
  return true;
}

export function validMeasurementWeek(week: string): boolean {
  if (typeof week !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(week)) return false;
  const d = new Date(week + 'T00:00:00Z');
  return d.getUTCDay() === 0 && d.toISOString().slice(0, 10) === week;
}

// findMentionQuote는 다음 제품의 줄까지 이어 붙일 수 있다. 제품명 바로 뒤의
// 수치/단위만 인정하고, 다른 문장·다른 제품·질문 전체 snippets는 가져오지 않는다.
const value = String.raw`\d+(?:\.\d+)?(?:\s*[~–-]\s*\d+(?:\.\d+)?)?\s*`;
const sugar = String.raw`당류(?:는|가|\s*함량)?\s*[:：]?\s*` + value + 'g(?![a-z%])';
const kcal = String.raw`(?:열량(?:은|이)?\s*[:：]?\s*)?` + value + 'kcal(?![a-z])';
const basis = String.raw`(?:(?:\d+개(?:\(\d+ml\))?|\d+(?:ml|g))\s*(?:당|기준)\s*)?`;
const sep = String.raw`[\s,:：·|/()-]*`;
function boundQuote(quote: string | undefined, name: string, key: NumericKey): string | null {
  if (!quote || !name) return null;
  const product = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*');
  const [primary, other] = key === 'sugar' ? [sugar, kcal] : [kcal, sugar];
  const re = new RegExp('(?:^|[^0-9a-z가-힣])(' + product + '(?:은|는|이|가|의)?' + sep +
    basis + '(?:' + other + sep + ')?' + primary + ')', 'i');
  return re.exec(quote)?.[1] ?? null;
}

type Meta = NonNullable<ApiRow['entityMeta']>;

/**
 * 한쪽만 미기재인 경우의 추가 검증. 원문 전체에서 해당 수치가 딱 하나이고
 * 그 수치의 주인이 한 제품으로만 확인될 때만 다른 제품을 미기재로 표시한다.
 * 원문은 서버에 두고 제품 메타에 해당 항목명만 덧붙인다.
 */
export function withVerifiedMissing(text: string, meta: Meta, quotes: ApiRow['quotes']): Meta {
  const out: Meta = { ...meta };
  for (const key of ['sugar', 'kcal'] as const) {
    const values = key === 'sugar' ? extractSugar(text) : extractKcal(text);
    if (values.length !== 1) continue;
    const lines = text.split('\n');
    const owners = Object.keys(meta).filter(slug => lines.some(line => boundQuote(line, meta[slug].name, key)));
    if (owners.length !== 1) continue;
    for (const [slug, m] of Object.entries(out)) {
      if (slug === owners[0] || !quotes[slug]?.includes(m.name)) continue;
      out[slug] = { ...m, missing: [...(m.missing ?? []), key] };
    }
  }
  return out;
}

function unavailable(): PairAction {
  return { kind: 'unavailable', label: '비교 불가·포장 확인', message: '포장의 원재료명과 영양정보를 확인해 주세요.',
    evidence: [], missing: [], mentions: null };
}

/** 같은 질문·같은 답변에 나온 A/B에 한정한다. 결정과 DB 값은 읽거나 갱신하지 않는다. */
export function pairAction(input: PairActionInput): PairAction {
  const { live, questionSlug, pairSlugs, criterion, comparable, baselineWeek } = input;
  if (!live || !questionSlug || live.slug !== questionSlug || !pairSlugs || !strings(pairSlugs) ||
      pairSlugs.length !== 2 || pairSlugs[0] === pairSlugs[1] || comparable !== true ||
      (criterion !== 'sugar' && criterion !== 'kcal') ||
      (live.source !== 'live' && live.source !== 'cache') || live.reason || live.omitted !== 0 ||
      !validMeasurementWeek(live.week) || !validMeasurementWeek(baselineWeek) ||
      live.week < baselineWeek || live.baseline?.week !== baselineWeek ||
      live.baseline.answers !== (input.expectedAnswers ?? live.baseline.answers) ||
      !validApiRows(live.rows) || live.rows.length !== live.baseline.answers) return unavailable();

  const [a, b] = pairSlugs;
  const both = live.rows.filter(r => r.entities.includes(a) && r.entities.includes(b));
  const mentions = {
    a: live.rows.filter(r => r.entities.includes(a)).length,
    b: live.rows.filter(r => r.entities.includes(b)).length,
    together: both.length, total: live.rows.length,
  };
  if (!both.length) {
    const date = baselineWeek.slice(5).replace('-', '/');
    return { kind: 'baseline', label: '기준 주 비교 보기',
      message: `이번 주엔 두 제품이 함께 나오지 않아 ${date} 기준으로 비교해요.`,
      evidence: [], missing: [], mentions };
  }

  const label = LABEL[criterion];
  const missing = new Set<Side>(['A', 'B']);
  for (const row of both) {
    const evidence: PairAction['evidence'] = [];
    const stated = row.stated.includes(label);
    if (!stated && row.snippets?.[criterion]) return unavailable();
    for (const side of ['A', 'B'] as const) {
      const slug = side === 'A' ? a : b;
      const meta = row.entityMeta?.[slug];
      const text = boundQuote(row.quotes?.[slug], meta?.name ?? slug.replace(/-/g, ' '), criterion);
      const absent = !stated || meta?.missing?.includes(criterion);
      if (text && absent) return unavailable(); // 원문 집계와 인용이 모순되면 판단하지 않는다.
      if (!absent) missing.delete(side);
      if (text) evidence.push({ model: row.model, text, side });
    }
    // 제3의 제품에만 수치가 붙어 있으면 이 쌍의 개별 누락으로 안내하지 않는다.
    if (stated && !evidence.length) missing.clear();
    if (evidence.length === 2) return { kind: 'evidence', label: '답변 근거 보기',
      message: `같은 답변에서 두 제품의 ${label} 수치를 확인했어요.`, evidence, missing: [], mentions };
  }
  if (!missing.size) return unavailable();
  return { kind: 'flip', label: '해당 빈칸 뒤집기',
    message: `두 제품이 함께 나온 답변에 ${missing.size === 1 ? [...missing][0] + '의 ' : ''}${label} 수치가 없어요.`,
    evidence: [], missing: [...missing], mentions };
}
