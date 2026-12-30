/** Only the server route imports this module at runtime. Browser components import types only. */
import { analyzeText, stripMarkdown } from './detect';
import { nextWeekStart } from './facts';
import type { Question } from './types';

type Reason = 'unconfigured' | 'timeout' | 'unavailable' | 'limited' | 'empty' | 'invalid' | 'previous';
export type Row = { model: string; excerpt: string; entities: string[]; stated: string[]; text: string };
type Reading = { week: string; rows: Row[]; omitted: number };
/** 한 주 측정의 항목별 언급 답변 수 — 스냅샷 기준 주(q.stats)에서 그대로 가져온 값 */
export type Baseline = {
  week: string;
  answers: number;
  sugar: number;
  kcal: number;
  sodium: number;
  sweetener: number;
  origin: number;
};
export type WeeklyResult = Reading & {
  source: 'live' | 'cache' | 'snapshot';
  reason?: Reason;
  baseline: Baseline;
  question: string;
  slug: string;
};
/** /api/genrank/[slug] 가 브라우저로 보내는 행 — 원문 전체(text)는 빼고, 제품별 인용(quotes)과 항목별 근거 문장(snippets)을 싣는다. */
export type ApiRow = Omit<Row, 'text'> & {
  quotes: Record<string, string>;
  snippets: Partial<Record<'kcal' | 'sugar' | 'sodium' | 'sweetener' | 'origin', string>>;
  /** v8.1 — 이 응답에 등장한 제품의 이름과 식약처 공개 DB 영양성분 수록 여부 */
  entityMeta?: Record<string, { name: string; db: boolean; missing?: ('sugar' | 'kcal')[] }>;
};
export type WeeklyApiResult = Omit<WeeklyResult, 'rows'> & { rows: ApiRow[] };

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
function kstDay(now: number) {
  return new Date(now + 9 * HOUR).toISOString().slice(0, 10);
}
function validWeek(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return date.getUTCDay() === 0 && date.toISOString().slice(0, 10) === value;
}
function object(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}
function row(model: string, raw: string, entities: string[]): Row {
  const a = analyzeText(raw);
  const text = stripMarkdown(raw);
  return {
    model, entities,
    excerpt: text.replace(/\s+/g, ' ').trim().slice(0, 180),
    stated: [a.statedSugar && '당류', a.statedKcal && '열량', a.statedSodium && '나트륨',
      a.sweeteners.length > 0 && '감미료 이름', a.origin && '원산지'].filter((x): x is string => !!x),
    text,
  };
}
function snapshotReading(q: Question): Reading {
  return { week: q.weekStart, omitted: 0,
    rows: q.answers.map(a => row(a.modelName, a.text, a.entities.map(e => e.slug))) };
}
function baselineOf(q: Question): Baseline {
  return {
    week: q.weekStart, answers: q.stats.answers, sugar: q.stats.sugarStated, kcal: q.stats.kcalStated,
    sodium: q.stats.sodiumStated, sweetener: q.stats.sweetenerSpecific, origin: q.stats.originStated,
  };
}

/** Do not use recommendations as nutrition facts. Count only evidence in successful answers from ONE week. */
function parseResult(raw: unknown, q: Question, minWeek: string, now: number): Reading | Reason {
  if (!object(raw) || !object(raw.question) || raw.question.slug !== q.slug ||
      !validWeek(raw.week_start) || raw.week_start > kstDay(now) || !Array.isArray(raw.responses)) return 'invalid';
  if (raw.week_start < minWeek) return 'previous';
  const models = new Map(q.answers.map(a => [a.modelId, a.modelName]));
  if (Array.isArray(raw.models)) for (const m of raw.models) {
    if (object(m) && typeof m.model_id === 'string' && typeof m.name === 'string') models.set(m.model_id, m.name);
  }
  const rows: Row[] = [];
  const seen = new Set<string>();
  for (const a of raw.responses) {
    if (!object(a) || a.status !== 'ok' || typeof a.model_id !== 'string' || !a.model_id ||
        seen.has(a.model_id) || typeof a.response_text !== 'string' || !a.response_text.trim() ||
        (a.week_start && a.week_start !== raw.week_start) || !Array.isArray(a.entities)) continue;
    const entities = a.entities.filter(object).filter(e => !e.role || e.role === 'answer')
      .map(e => e.slug).filter((s): s is string => typeof s === 'string' && !!s);
    rows.push(row(models.get(a.model_id) ?? a.model_id, a.response_text, entities));
    seen.add(a.model_id);
  }
  return rows.length ? { week: raw.week_start, rows, omitted: raw.responses.length - rows.length } : 'empty';
}

type Entry = { good?: Reading; retry: number; reason?: Reason };
/** Coalesce requests within a warm instance. Only the 57 known questions can reach this client. */
export function createGenRankClient(
  key: string | undefined, fetch: typeof globalThis.fetch = globalThis.fetch, now = Date.now, timeout = 3500,
) {
  const entries = new Map<string, Entry>();
  const pending = new Map<string, Promise<WeeklyResult>>();
  let pausedUntil = 0;

  async function read(q: Question): Promise<WeeklyResult> {
    const entry = entries.get(q.slug) ?? { retry: 0 };
    const result = (source: WeeklyResult['source'], reason?: Reason): WeeklyResult => ({
      ...(entry.good ?? snapshotReading(q)), source, reason, question: q.text, slug: q.slug,
      baseline: baselineOf(q),
    });
    const fallback = (reason?: Reason) => result(entry.good ? 'cache' : 'snapshot', reason);
    if (!key?.trim()) return fallback('unconfigured');
    if (now() < entry.retry) return fallback(entry.reason);
    if (now() < pausedUntil) return fallback('limited');

    function fail(reason: Reason, delay = MINUTE) {
      entry.retry = now() + delay;
      entry.reason = reason;
      entries.set(q.slug, entry);
      return fallback(reason);
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      // Omitting "week" selects GenRank's most recent completed Korean edition.
      const response = await fetch(
        `https://www.genrank.com/api/v2/questions/${encodeURIComponent(q.slug)}/results?language=ko`,
        { headers: { Authorization: `Bearer ${key.trim()}`, Accept: 'application/json' },
          signal: controller.signal, cache: 'no-store', redirect: 'error' },
      );
      if (!response.ok) {
        const seconds = Number(response.headers.get('retry-after'));
        const delay = Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : MINUTE;
        if (response.status === 429) pausedUntil = now() + delay;
        return fail(response.status === 429 ? 'limited' : 'unavailable', delay);
      }
      if (response.headers.has('x-genrank-stale') && !/^(0|false)$/i.test(response.headers.get('x-genrank-stale')!))
        return fail('previous', HOUR);
      const body = await response.text();
      if (!body.trim()) return fail('empty');
      let raw: unknown;
      try { raw = JSON.parse(body); } catch { return fail('invalid'); }
      const current = parseResult(raw, q, entry.good?.week ?? q.weekStart, now());
      if (typeof current === 'string') return fail(current, HOUR);
      entry.good = current;
      entry.reason = undefined;
      // Sunday 00:00 KST, or six hours later if the new edition is still being measured.
      const boundary = Date.parse(nextWeekStart(current.week) + 'T00:00:00+09:00');
      entry.retry = boundary > now() && !current.omitted ? boundary : now() + 6 * HOUR;
      entries.set(q.slug, entry);
      return result('live');
    } catch {
      return fail(controller.signal.aborted ? 'timeout' : 'unavailable');
    } finally {
      clearTimeout(timer);
    }
  }

  return (q: Question) => {
    const inflight = pending.get(q.slug);
    if (inflight) return inflight;
    const next = read(q).finally(() => pending.delete(q.slug));
    pending.set(q.slug, next);
    return next;
  };
}
