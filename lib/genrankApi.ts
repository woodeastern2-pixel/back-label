/** Only the server route imports this module at runtime. Browser components import types only. */
import { analyzeText, stripMarkdown } from './detect';
import { nextWeekStart } from './facts';
import { rosterHashOf } from './v9-edition-cache';
import type { Question } from './types';

type Reason =
  | 'unconfigured'
  | 'timeout'
  | 'unavailable'
  | 'limited'
  | 'empty'
  | 'invalid'
  | 'previous'
  | 'stale'
  | 'quota';

/** v9 — 응답에 연결된 인용 항목(질문 전체 답변의 인용). 특정 제품의 근거로 귀속하지 않는다. */
export type CitationItem = { url: string; domain: string; title: string; type: string };
/** v9 — 답변 안 제품 엔티티와 등장 순번(rank). 순번은 답변 안 등장 순서이지 선호 1위가 아니다. */
export type EntityRankItem = { id?: string; slug: string; name: string; rank: number | null };
/** v9 — 측정 모델 구성(roster). 6→8 전환 판별에 쓴다. */
export type ModelInfo = {
  modelId: string;
  name: string;
  provider?: string;
  weight?: number;
  webSearch?: boolean;
  collection?: string;
};
/** v9 — 응답 실패 행(상태가 ok가 아닌 응답). 성공 행과 섞어 세지 않는다. */
export type FailedRow = { modelId: string; model: string; status: string };
/** v9 — 4주 셀. 의미 검증 전에는 화면에 쓰지 않는다(파서만 보존). */
export type Cells4wCell = {
  entityId: string;
  modelId: string;
  trials: number;
  mentions: number;
  meanRank: number | null;
  cited: boolean | null;
};
export type Cells4w = { fromWeek: string; toWeek: string; cells: Cells4wCell[] };

export type Row = {
  model: string;
  /** v9 */
  modelId: string;
  /** v9 — 정상 응답이면 'ok' */
  status: string;
  excerpt: string;
  /** 제품 엔티티 슬러그 목록(기존 호환) */
  entities: string[];
  /** v9 — 엔티티 슬러그 → 답변 안 등장 순번(없으면 null) */
  entityRanks: Record<string, number | null>;
  /** v9 — 답변 안 제품 엔티티(이름·순번 포함) */
  entitiesRanked: EntityRankItem[];
  /** v9 — 이 답변의 인용 항목 */
  citations: CitationItem[];
  stated: string[];
  text: string;
};
type Reading = {
  week: string;
  rows: Row[];
  /** v9 — 실패 응답(있으면) */
  failed: FailedRow[];
  omitted: number;
  /** v9 — 응답 meta에서 읽은 방법론(예: '7.3') */
  methodology: string;
  scope: string;
  language: string;
  /** v9 — 응답의 모델 구성 */
  roster: ModelInfo[];
  /** v9 — 4주 셀(의미 검증 전 UI 숨김) */
  cells4w?: Cells4w;
  measuredAt?: string;
  generatedAt?: string;
};
/** 한 주 측정의 항목별 언급 답변 수 — 스냅샷 기준 주(q.stats)에서 그대로 가져온 값 */
export type Baseline = {
  week: string;
  answers: number;
  sugar: number;
  kcal: number;
  sodium: number;
  sweetener: number;
  origin: number;
  /** v9 — 비교 시 모델 집합·방법론·기준량 검증용(있을 때만) */
  modelIds?: string[];
  methodology?: string;
  basis?: string;
};
export type WeeklyResult = Reading & {
  source: 'live' | 'cache' | 'edition' | 'snapshot';
  reason?: Reason;
  baseline: Baseline;
  question: string;
  slug: string;
  /** v9 — 판별 캐시 키에 쓰는 모델 구성 해시 */
  rosterHash?: string;
};
/** /api/genrank/[slug] 가 브라우저로 보내는 행 — 원문 전체(text)는 빼고, 제품별 인용(quotes)과 항목별 근거 문장(snippets)을 싣는다. */
export type ApiRow = Omit<Row, 'text'> & {
  quotes: Record<string, string>;
  snippets: Partial<Record<'kcal' | 'sugar' | 'sodium' | 'sweetener' | 'origin', string>>;
  /** v8.1 — 이 응답에 등장한 제품의 이름과 식약처 공개 DB 영양성분 수록 여부 */
  entityMeta?: Record<string, { name: string; db: boolean }>;
  /** v9 — 카탈로그 매칭 여부와 무관하게 이 답변에 등장한 모든 제품 엔티티(등장 순번 포함) */
  candidates?: EntityRankItem[];
};
export type WeeklyApiResult = Omit<WeeklyResult, 'rows' | 'cells4w'> & { rows: ApiRow[] };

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

function parseCitation(raw: unknown): CitationItem | null {
  if (!object(raw) || typeof raw.url !== 'string' || !raw.url) return null;
  let domain = typeof raw.domain === 'string' ? raw.domain : '';
  if (!domain) {
    try {
      domain = new URL(raw.url).hostname;
    } catch {
      domain = '';
    }
  }
  return {
    url: raw.url,
    domain,
    title: typeof raw.title === 'string' ? raw.title : '',
    type: typeof raw.type === 'string' ? raw.type : 'unknown',
  };
}

function parseEntityRank(raw: unknown): EntityRankItem | null {
  if (!object(raw) || typeof raw.slug !== 'string' || !raw.slug) return null;
  if (raw.role && raw.role !== 'answer') return null;
  return {
    ...(typeof raw.id === 'string' ? { id: raw.id } : {}),
    slug: raw.slug,
    name: typeof raw.name === 'string' ? raw.name : raw.slug,
    rank: typeof raw.rank === 'number' && Number.isFinite(raw.rank) ? raw.rank : null,
  };
}

function parseRoster(raw: unknown, fallback: Question): ModelInfo[] {
  const out: ModelInfo[] = [];
  if (Array.isArray(raw)) {
    for (const m of raw) {
      if (!object(m) || typeof m.model_id !== 'string' || !m.model_id) continue;
      out.push({
        modelId: m.model_id,
        name: typeof m.name === 'string' ? m.name : m.model_id,
        ...(typeof m.provider === 'string' ? { provider: m.provider } : {}),
        ...(typeof m.weight === 'number' ? { weight: m.weight } : {}),
        ...(typeof m.web_search === 'boolean' ? { webSearch: m.web_search } : {}),
        ...(typeof m.collection === 'string' ? { collection: m.collection } : {}),
      });
    }
  }
  if (out.length) return out;
  return fallback.answers.map((a) => ({ modelId: a.modelId, name: a.modelName, provider: a.provider }));
}

function parseCells4w(raw: unknown): Cells4w | undefined {
  if (!object(raw) || !Array.isArray(raw.cells)) return undefined;
  const cells: Cells4wCell[] = [];
  for (const c of raw.cells) {
    if (!object(c) || typeof c.entity_id !== 'string' || typeof c.model_id !== 'string') continue;
    cells.push({
      entityId: c.entity_id,
      modelId: c.model_id,
      trials: typeof c.trials === 'number' ? c.trials : 0,
      mentions: typeof c.mentions === 'number' ? c.mentions : 0,
      meanRank: typeof c.mean_rank === 'number' ? c.mean_rank : null,
      cited: typeof c.cited === 'boolean' ? c.cited : null,
    });
  }
  return {
    fromWeek: typeof raw.from_week === 'string' ? raw.from_week : '',
    toWeek: typeof raw.to_week === 'string' ? raw.to_week : '',
    cells,
  };
}

function row(
  model: string,
  raw: string,
  entities: string[],
  extras: Partial<Pick<Row, 'modelId' | 'status' | 'entityRanks' | 'entitiesRanked' | 'citations'>> = {},
): Row {
  const a = analyzeText(raw);
  const text = stripMarkdown(raw);
  const entitiesRanked = extras.entitiesRanked ?? [];
  const entityRanks: Record<string, number | null> =
    extras.entityRanks ?? Object.fromEntries(entities.map((s) => [s, null]));
  return {
    model,
    modelId: extras.modelId ?? model,
    status: extras.status ?? 'ok',
    entities,
    entityRanks,
    entitiesRanked,
    citations: extras.citations ?? [],
    excerpt: text.replace(/\s+/g, ' ').trim().slice(0, 180),
    stated: [a.statedSugar && '당류', a.statedKcal && '열량', a.statedSodium && '나트륨',
      a.sweeteners.length > 0 && '감미료 이름', a.origin && '원산지'].filter((x): x is string => !!x),
    text,
  };
}
export function snapshotReading(q: Question): Reading {
  return {
    week: q.weekStart,
    omitted: 0,
    failed: [],
    methodology: '7.2',
    scope: 'national',
    language: 'ko',
    roster: q.answers.map((a) => ({ modelId: a.modelId, name: a.modelName, provider: a.provider })),
    rows: q.answers.map((a) => {
      const entitiesRanked: EntityRankItem[] = a.entities.map((e) => ({ slug: e.slug, name: e.name, rank: e.rank ?? null }));
      return row(a.modelName, a.text, a.entities.map((e) => e.slug), {
        modelId: a.modelId,
        status: 'ok',
        entitiesRanked,
        entityRanks: Object.fromEntries(entitiesRanked.map((e) => [e.slug, e.rank])),
        citations: (a.citations ?? []).map(parseCitation).filter((c): c is CitationItem => !!c),
      });
    }),
  };
}
export function baselineOf(q: Question): Baseline {
  return {
    week: q.weekStart, answers: q.stats.answers, sugar: q.stats.sugarStated, kcal: q.stats.kcalStated,
    sodium: q.stats.sodiumStated, sweetener: q.stats.sweetenerSpecific, origin: q.stats.originStated,
    modelIds: q.answers.map((a) => a.modelId),
    methodology: '7.2',
  };
}

/**
 * v9 — 응답 판별 파서. 기존 parseResult를 확장해 citations · entities[].rank · 실패 행 ·
 * cells_4w · 방법론 · roster를 보존한다. 기존 규칙(같은 주·정상 응답·모델당 1개·질문 일치)은 그대로다.
 */
export function parseResult(raw: unknown, q: Question, minWeek: string, now: number): Reading | Reason {
  if (!object(raw) || !object(raw.question) || raw.question.slug !== q.slug ||
      !validWeek(raw.week_start) || raw.week_start > kstDay(now) || !Array.isArray(raw.responses)) return 'invalid';
  if (raw.week_start < minWeek) return 'previous';
  const meta = object(raw.meta) ? raw.meta : {};
  const models = new Map(q.answers.map(a => [a.modelId, a.modelName]));
  if (Array.isArray(raw.models)) for (const m of raw.models) {
    if (object(m) && typeof m.model_id === 'string' && typeof m.name === 'string') models.set(m.model_id, m.name);
  }
  const rows: Row[] = [];
  const failed: FailedRow[] = [];
  const failedSeen = new Set<string>();
  const seen = new Set<string>();
  for (const a of raw.responses) {
    if (object(a) && typeof a.model_id === 'string' && a.model_id && typeof a.status === 'string' && a.status !== 'ok') {
      if (!failedSeen.has(a.model_id)) {
        failed.push({ modelId: a.model_id, model: models.get(a.model_id) ?? a.model_id, status: a.status });
        failedSeen.add(a.model_id);
      }
      continue;
    }
    if (!object(a) || a.status !== 'ok' || typeof a.model_id !== 'string' || !a.model_id ||
        seen.has(a.model_id) || typeof a.response_text !== 'string' || !a.response_text.trim() ||
        (a.week_start && a.week_start !== raw.week_start) || !Array.isArray(a.entities)) continue;
    const entitiesRanked = a.entities.filter(object).map(parseEntityRank).filter((e): e is EntityRankItem => !!e);
    const entities = entitiesRanked.map((e) => e.slug);
    const citations = Array.isArray(a.citations)
      ? a.citations.map(parseCitation).filter((c): c is CitationItem => !!c)
      : [];
    rows.push(row(models.get(a.model_id) ?? a.model_id, a.response_text, entities, {
      modelId: a.model_id,
      status: 'ok',
      entitiesRanked,
      entityRanks: Object.fromEntries(entitiesRanked.map((e) => [e.slug, e.rank])),
      citations,
    }));
    seen.add(a.model_id);
  }
  if (!rows.length) return 'empty';
  const methodology =
    typeof raw.methodology_version === 'string'
      ? raw.methodology_version
      : typeof meta.methodology_version === 'string'
        ? meta.methodology_version
        : '7.2';
  return {
    week: raw.week_start,
    rows,
    failed,
    omitted: raw.responses.length - rows.length,
    methodology,
    scope: typeof meta.scope === 'string' ? meta.scope : 'national',
    language: typeof meta.language === 'string' ? meta.language : 'ko',
    roster: parseRoster(raw.models, q),
    ...(parseCells4w(raw.cells_4w) ? { cells4w: parseCells4w(raw.cells_4w) } : {}),
    ...(typeof meta.measured_at === 'string' ? { measuredAt: meta.measured_at } : {}),
    ...(typeof meta.generated_at === 'string' ? { generatedAt: meta.generated_at } : {}),
  };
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
    const result = (source: WeeklyResult['source'], reason?: Reason, reading?: Reading): WeeklyResult => {
      const r = reading ?? entry.good ?? snapshotReading(q);
      return {
        ...r,
        source,
        reason,
        question: q.text,
        slug: q.slug,
        baseline: baselineOf(q),
        rosterHash: rosterHashOf(r.roster.map((m) => ({ model_id: m.modelId }))),
      };
    };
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
      return result('live', undefined, current);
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
