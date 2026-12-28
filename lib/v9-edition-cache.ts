/**
 * v9 — 판(edition) 단위 영속 캐시 어댑터 + 쿼터 가드.
 *
 * 저장소가 외부 유료 KV 없이도 동작하도록 두 층으로 둔다.
 *  L1  data/v9-editions/*.json — GenRank API v2 실측 응답을 그대로 배포에 포함(판별 JSON). 읽기 전용.
 *  L2  메모리(서버 인스턴스) — 이번 실행에서 갱신·검증된 최신 판. ETag·304·원자 교체.
 *  (선택) fileStore(dir) — 쓰기 가능한 환경(로컬·배치)에서 L1 옆에 판별 파일을 갱신.
 *
 * 방문자 요청은 캐시 우선(업스트림 호출 0). 새 판이 필요할 때만 아래 가드를 통과해야 업스트림을 부른다.
 *  - 쿼터: 분당 8 · 일 80 · 월 800 (GenRank 발급 한도 10/분·100/일·1,000/월 안쪽의 안전 상한)
 *  - 동시 요청 합치기(singleflight) — 같은 키는 업스트림 1회
 *  - 429/503 Retry-After 동안 전체 일시 정지 · X-GenRank-Stale 응답 거부 · ETag 304는 기존 판 유지
 *  - 스키마·언어·scope·week·methodology·roster hash를 키에 포함 — 다른 모델 구성(6→8)은 다른 판
 */
import manifestJson from '@/data/v9-editions/manifest.json';
import results1227 from '@/data/v9-editions/2026-12-27/results-food-frozen-best-general.json';
import overview1227 from '@/data/v9-editions/2026-12-27/overview-빠삐코.json';
import history1227 from '@/data/v9-editions/2026-12-27/history-food-frozen-best-general.json';
import esearch1227 from '@/data/v9-editions/2026-12-27/esearch-빠삐코.json';

export const EDITION_SCHEMA = 'v9-edition-1';
export const V9_API_BASE = 'https://www.genrank.com/api/v2';

export type EditionKind =
  | 'question-results'
  | 'entity-overview'
  | 'question-history'
  | 'entity-history'
  | 'entity-search'
  | 'runs';

export interface EditionMeta {
  kind: EditionKind;
  path: string;
  params: Record<string, string>;
  file: string;
  bytes: number;
  sha256?: string;
  language: string;
  scope: string;
  week: string;
  methodology: string;
  rosterHash: string;
  schema: string;
  capturedAt: string;
  source?: string;
}
export interface EditionManifest {
  schema: string;
  builtAt: string;
  language: string;
  scope: string;
  week: string;
  methodology: string;
  rosterHash: string;
  capturedAt: string;
  source: string;
  editions: EditionMeta[];
}

const RAW_BY_FILE: Record<string, unknown> = {
  '2026-12-27/results-food-frozen-best-general.json': results1227,
  '2026-12-27/overview-빠삐코.json': overview1227,
  '2026-12-27/history-food-frozen-best-general.json': history1227,
  '2026-12-27/esearch-빠삐코.json': esearch1227,
};

export const BUNDLED_MANIFEST = manifestJson as unknown as EditionManifest;

/** 이번 한국 주(일요일 시작)의 week_start — 예: 2026-12-29(화) → 2026-12-27. */
export function kstWeekStart(now: number = Date.now()): string {
  const k = new Date(now + 9 * 3600_000);
  const sunday = new Date(Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate() - k.getUTCDay()));
  return sunday.toISOString().slice(0, 10);
}

/** FNV-1a 32비트 — 순수 함수라 브라우저·테스트에서도 같은 키가 나온다. */
export function fnv1a(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/** 모델 구성(roster) 지문 — 응답의 models[].model_id를 정렬해 해시. 6→8 모델 전환 시 값이 달라진다. */
export function rosterHashOf(models: unknown): string {
  const ids = (Array.isArray(models) ? models : [])
    .map((m) => (m && typeof m === 'object' && typeof (m as { model_id?: unknown }).model_id === 'string' ? (m as { model_id: string }).model_id : ''))
    .filter(Boolean)
    .sort();
  return fnv1a(ids.join(','));
}

function sortedParams(params: Record<string, string | number | undefined> | undefined): string {
  return Object.entries(params ?? {})
    .filter(([, v]) => v !== undefined && v !== null && String(v) !== '')
    .map(([k, v]) => [k, String(v)] as const)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join('&');
}

/** 판 캐시 키: schema · 언어 · scope · 종류 · 경로 · 파라미터 · week · methodology · roster hash. */
export function editionKey(input: {
  kind: EditionKind | string;
  path: string;
  params?: Record<string, string | number | undefined>;
  language: string;
  scope: string;
  week: string;
  methodology: string;
  rosterHash: string;
  schema?: string;
}): string {
  return [
    input.schema ?? EDITION_SCHEMA,
    input.language,
    input.scope,
    input.kind,
    input.path,
    sortedParams(input.params) || '-',
    input.week,
    input.methodology,
    input.rosterHash,
  ].join('|');
}

export interface EditionQuery {
  kind: EditionKind;
  path?: string;
  params?: Record<string, string | number | undefined>;
  week?: string;
  language?: string;
  scope?: string;
  methodology?: string;
}

function paramsMatch(entryParams: Record<string, string>, query: Record<string, string | number | undefined> | undefined): boolean {
  const q = Object.fromEntries(
    Object.entries(query ?? {})
      .filter(([, v]) => v !== undefined && v !== null && String(v) !== '')
      .map(([k, v]) => [k, String(v)]),
  );
  const keys = Object.keys(q);
  const ek = Object.keys(entryParams);
  if (keys.length !== ek.length) return false;
  return keys.every((k) => entryParams[k] === q[k]);
}

/** 배포 포함 판(최신 주 우선) 찾기. 없으면 null. */
export function findBundledEdition(query: EditionQuery): EditionMeta | null {
  const list = BUNDLED_MANIFEST.editions
    .filter((e) => e.kind === query.kind)
    .filter((e) => (query.path ? e.path === query.path : true))
    .filter((e) => paramsMatch(e.params ?? {}, query.params ?? { language: 'ko' }))
    .filter((e) => (query.week ? e.week === query.week : true))
    .filter((e) => (query.language ? e.language === query.language : true))
    .filter((e) => (query.scope ? e.scope === query.scope : true))
    .filter((e) => (query.methodology ? e.methodology === query.methodology : true))
    .sort((a, b) => (a.week < b.week ? 1 : a.week > b.week ? -1 : 0));
  return list[0] ?? null;
}

export function bundledRaw(meta: EditionMeta): unknown {
  return RAW_BY_FILE[meta.file] ?? null;
}

export function loadBundledEdition(query: EditionQuery): { meta: EditionMeta; raw: unknown } | null {
  const meta = findBundledEdition(query);
  if (!meta) return null;
  const raw = bundledRaw(meta);
  return raw ? { meta, raw } : null;
}

// ---------------------------------------------------------------------------
// 쿼터 가드
// ---------------------------------------------------------------------------

export interface QuotaLimits {
  perMinute: number;
  perDay: number;
  perMonth: number;
}
/** GenRank 발급 한도(10/분·100/일·1,000/월) 안쪽의 안전 상한. 실제 헤더가 오면 그쪽을 우선한다. */
export const DEFAULT_QUOTA: QuotaLimits = { perMinute: 8, perDay: 80, perMonth: 800 };

export interface QuotaGuard {
  readonly limits: QuotaLimits;
  tryConsume(): { ok: boolean; reason?: 'minute' | 'day' | 'month' };
  remaining(): { minute: number; day: number; month: number; used: { minute: number; day: number; month: number } };
  syncHeaders(headers: Headers): void;
}

function kstDateKey(now: number): { day: string; month: string } {
  const iso = new Date(now + 9 * 3600_000).toISOString();
  return { day: iso.slice(0, 10), month: iso.slice(0, 7) };
}

export function createQuotaGuard(limits: QuotaLimits = DEFAULT_QUOTA, now: () => number = Date.now): QuotaGuard {
  let stamps: number[] = [];
  let headerRemaining: { day?: number; month?: number; minute?: number } = {};

  function prune(t: number) {
    const monthAgo = t - 31 * 24 * 3600_000;
    stamps = stamps.filter((s) => s > monthAgo);
  }
  function counts(t: number) {
    prune(t);
    const { day, month } = kstDateKey(t);
    let minute = 0, d = 0, m = 0;
    for (const s of stamps) {
      if (s > t - 60_000) minute++;
      const k = kstDateKey(s);
      if (k.day === day) d++;
      if (k.month === month) m++;
    }
    return { minute, day: d, month: m };
  }

  return {
    limits,
    tryConsume() {
      const t = now();
      const c = counts(t);
      if (c.minute >= limits.perMinute) return { ok: false, reason: 'minute' };
      if (c.day >= limits.perDay) return { ok: false, reason: 'day' };
      if (c.month >= limits.perMonth) return { ok: false, reason: 'month' };
      // 서버가 알려 준 남은 한도가 있으면 그것도 지킨다.
      if (typeof headerRemaining.day === 'number' && c.day >= headerRemaining.day) return { ok: false, reason: 'day' };
      if (typeof headerRemaining.month === 'number' && c.month >= headerRemaining.month) return { ok: false, reason: 'month' };
      stamps.push(t);
      return { ok: true };
    },
    remaining() {
      const t = now();
      const c = counts(t);
      return {
        minute: Math.max(0, limits.perMinute - c.minute),
        day: Math.max(0, limits.perDay - c.day),
        month: Math.max(0, limits.perMonth - c.month),
        used: c,
      };
    },
    syncHeaders(headers: Headers) {
      const pick = (...names: string[]) => {
        for (const n of names) {
          const v = headers.get(n);
          if (v !== null && v !== '' && Number.isFinite(Number(v))) return Number(v);
        }
        return undefined;
      };
      const day = pick('x-ratelimit-remaining-day', 'x-genrank-quota-remaining-day', 'x-ratelimit-remaining-daily');
      const month = pick('x-ratelimit-remaining-month', 'x-genrank-quota-remaining-month', 'x-ratelimit-remaining-monthly');
      const minute = pick('x-ratelimit-remaining-minute', 'x-ratelimit-remaining', 'x-genrank-quota-remaining-minute');
      if (day !== undefined) headerRemaining.day = day;
      if (month !== undefined) headerRemaining.month = month;
      if (minute !== undefined) headerRemaining.minute = minute;
    },
  };
}

// ---------------------------------------------------------------------------
// 업스트림(GenRank API v2) 안전 호출
// ---------------------------------------------------------------------------

export type UpstreamReason =
  | 'unconfigured'
  | 'quota'
  | 'timeout'
  | 'unavailable'
  | 'limited'
  | 'empty'
  | 'invalid'
  | 'stale';

export interface UpstreamOutcome {
  raw: unknown | null;
  reason?: UpstreamReason;
  status?: number;
  etag?: string;
  notModified?: boolean;
  retryAfterMs?: number;
  /** 이번 호출에서 실제로 나간 업스트림 요청 수(0 또는 1) */
  calls: number;
}

export interface UpstreamOptions {
  key?: string;
  fetch?: typeof globalThis.fetch;
  now?: () => number;
  timeout?: number;
  quota?: QuotaGuard;
  /** 공유 일시 정지 시각(ms) — 429/503 Retry-After를 인스턴스 안에서 공유한다. */
  pause?: { until: number };
}

/** 429·503의 Retry-After(초) — 없으면 기본 60초. */
export function retryAfterMs(headers: Headers, fallback = 60_000): number {
  const raw = headers.get('retry-after');
  if (raw) {
    const n = Number(raw);
    if (Number.isFinite(n) && n > 0) return Math.max(1000, n * 1000);
    const date = Date.parse(raw);
    if (Number.isFinite(date)) return Math.max(1000, date - Date.now());
  }
  return fallback;
}

function isStaleHeader(headers: Headers): boolean {
  const v = headers.get('x-genrank-stale');
  return Boolean(v && !/^(0|false)$/i.test(v.trim()));
}

/** 한 번의 안전한 GET. 쿼터·타임아웃·429/503·stale를 모두 여기서 처리한다. */
export async function upstreamGet(
  url: string,
  opts: UpstreamOptions & { etag?: string } = {},
): Promise<UpstreamOutcome> {
  const key = opts.key?.trim();
  const now = opts.now ?? Date.now;
  const quota = opts.quota ?? createQuotaGuard(DEFAULT_QUOTA, now);
  const pause = opts.pause ?? { until: 0 };
  if (!key) return { raw: null, reason: 'unconfigured', calls: 0 };
  if (now() < pause.until) return { raw: null, reason: 'limited', calls: 0 };
  const gate = quota.tryConsume();
  if (!gate.ok) return { raw: null, reason: 'quota', calls: 0 };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeout ?? 3500);
  const doFetch = opts.fetch ?? globalThis.fetch;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${key}`,
    Accept: 'application/json',
  };
  if (opts.etag) headers['If-None-Match'] = opts.etag;
  try {
    const res = await doFetch(url, { headers, signal: controller.signal, cache: 'no-store', redirect: 'error' });
    quota.syncHeaders(res.headers);
    const etag = res.headers.get('etag') ?? undefined;
    if (res.status === 304) return { raw: null, etag, notModified: true, status: 304, calls: 1 };
    if (res.status === 429) {
      const ms = retryAfterMs(res.headers);
      pause.until = now() + ms;
      return { raw: null, reason: 'limited', status: 429, retryAfterMs: ms, calls: 1 };
    }
    if (res.status >= 500) {
      const ms = retryAfterMs(res.headers);
      pause.until = now() + ms;
      return { raw: null, reason: 'unavailable', status: res.status, retryAfterMs: ms, calls: 1 };
    }
    if (!res.ok) return { raw: null, reason: 'unavailable', status: res.status, calls: 1 };
    if (isStaleHeader(res.headers)) return { raw: null, reason: 'stale', status: res.status, calls: 1 };
    const text = await res.text();
    if (!text.trim()) return { raw: null, reason: 'empty', status: res.status, calls: 1 };
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      return { raw: null, reason: 'invalid', status: res.status, calls: 1 };
    }
    return { raw, etag, status: res.status, calls: 1 };
  } catch {
    return { raw: null, reason: controller.signal.aborted ? 'timeout' : 'unavailable', calls: 1 };
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------
// 판 저장소 L2 (메모리) — 검증된 최신 판 원자 교체
// ---------------------------------------------------------------------------

export interface StoredEdition {
  raw: unknown;
  etag?: string;
  storedAt: number;
  week: string;
  methodology: string;
  rosterHash: string;
}

export interface EditionStore {
  get(key: string): StoredEdition | null;
  set(key: string, entry: StoredEdition): void;
}

export function createMemoryEditionStore(): EditionStore & { writes: number } {
  const map = new Map<string, StoredEdition>();
  const store = {
    writes: 0,
    get(key: string) {
      return map.get(key) ?? null;
    },
    set(key: string, entry: StoredEdition) {
      map.set(key, entry);
      store.writes++;
    },
  };
  return store;
}

// ---------------------------------------------------------------------------
// 통합 클라이언트 — 방문자 캐시 우선, 필요할 때만 업스트림 1회(동시 요청 합치기)
// ---------------------------------------------------------------------------

export interface EditionClientOptions {
  key?: string;
  fetch?: typeof globalThis.fetch;
  now?: () => number;
  timeout?: number;
  quota?: QuotaGuard;
  store?: EditionStore;
  pause?: { until: number };
  language?: string;
  scope?: string;
}

export interface EditionSpec {
  lookup: EditionQuery;
  upstreamUrl: string;
  /** 응답 검증 — 통과하면 판 메타를 돌려주고, 실패하면 사유. */
  validate: (raw: unknown) =>
    | { ok: true; week: string; methodology: string; rosterHash: string }
    | { ok: false; reason: 'invalid' | 'empty' | 'previous' };
  /** 이 판을 지금 다시 받아야 하는가(주 경계·주간 갱신). 기본은 캐시 우선(false). */
  needsRefresh?: (bundledWeek: string) => boolean;
  acceptWeek?: string;
}

export interface EditionResult {
  raw: unknown | null;
  source: 'edition' | 'live' | 'cache' | 'none';
  reason?: UpstreamReason | 'not_modified' | 'previous';
  week?: string;
  methodology?: string;
  capturedAt?: string;
  etag?: string;
  calls: number;
}

export function createEditionClient(opts: EditionClientOptions = {}) {
  const now = opts.now ?? Date.now;
  const quota = opts.quota ?? createQuotaGuard(DEFAULT_QUOTA, now);
  const store = opts.store ?? createMemoryEditionStore();
  const pause = opts.pause ?? { until: 0 };
  const inflight = new Map<string, Promise<EditionResult>>();
  const language = opts.language ?? 'ko';
  const scope = opts.scope ?? 'national';

  function fromBundled(spec: EditionSpec, reason?: UpstreamReason, calls = 0): EditionResult | null {
    const found = loadBundledEdition({ ...spec.lookup, language, scope });
    if (!found) return null;
    return {
      raw: found.raw,
      source: 'edition',
      reason,
      week: found.meta.week,
      methodology: found.meta.methodology,
      capturedAt: found.meta.capturedAt,
      calls,
    };
  }

  async function run(spec: EditionSpec, force: boolean): Promise<EditionResult> {
    const bundled = loadBundledEdition({ ...spec.lookup, language, scope });
    const cacheKey = editionKey({
      kind: spec.lookup.kind,
      path: spec.lookup.path ?? '',
      params: spec.lookup.params,
      language,
      scope,
      week: bundled?.meta.week ?? spec.acceptWeek ?? 'latest',
      methodology: bundled?.meta.methodology ?? 'latest',
      rosterHash: bundled?.meta.rosterHash ?? 'latest',
    });
    const l2 = store.get(cacheKey);
    const shouldTryUpstream = Boolean(opts.key?.trim()) && (force || !bundled || (spec.needsRefresh?.(bundled.meta.week) ?? false));
    const fallback = (reason?: UpstreamReason, calls = 0): EditionResult => {
      if (l2) {
        return {
          raw: l2.raw,
          source: 'cache',
          reason,
          week: l2.week,
          methodology: l2.methodology,
          etag: l2.etag,
          capturedAt: new Date(l2.storedAt).toISOString(),
          calls,
        };
      }
      return (
        fromBundled(spec, reason, calls) ?? {
          raw: null,
          source: 'none',
          reason: reason ?? 'unconfigured',
          calls,
        }
      );
    };

    if (!shouldTryUpstream) {
      if (l2) {
        return {
          raw: l2.raw,
          source: 'cache',
          week: l2.week,
          methodology: l2.methodology,
          etag: l2.etag,
          capturedAt: new Date(l2.storedAt).toISOString(),
          calls: 0,
        };
      }
      const b = fromBundled(spec, opts.key?.trim() ? undefined : 'unconfigured');
      return b ?? { raw: null, source: 'none', reason: opts.key?.trim() ? undefined : 'unconfigured', calls: 0 };
    }

    const flightKey = `${cacheKey}|${spec.upstreamUrl}`;
    const pending = inflight.get(flightKey);
    if (pending) return pending;
    const task = (async (): Promise<EditionResult> => {
      const out = await upstreamGet(spec.upstreamUrl, {
        key: opts.key,
        fetch: opts.fetch,
        now,
        timeout: opts.timeout,
        quota,
        pause,
        etag: l2?.etag,
      });
      if (out.notModified && l2) {
        return {
          raw: l2.raw,
          source: 'cache',
          reason: 'not_modified',
          week: l2.week,
          methodology: l2.methodology,
          etag: out.etag ?? l2.etag,
          capturedAt: new Date(l2.storedAt).toISOString(),
          calls: out.calls,
        };
      }
      if (out.raw === null) return fallback(out.reason, out.calls);
      const v = spec.validate(out.raw);
      if (!v.ok) return fallback(v.reason === 'previous' ? 'stale' : v.reason, out.calls);
      if (spec.acceptWeek && v.week < spec.acceptWeek) return fallback('stale', out.calls);
      if (l2 && v.week < l2.week) return fallback('stale', out.calls);
      // 검증 통과한 판만 원자적으로 교체한다.
      store.set(cacheKey, { raw: out.raw, storedAt: now(), week: v.week, methodology: v.methodology, rosterHash: v.rosterHash, etag: out.etag });
      return {
        raw: out.raw,
        source: 'live',
        week: v.week,
        methodology: v.methodology,
        etag: out.etag,
        calls: out.calls,
      };
    })().finally(() => inflight.delete(flightKey));
    inflight.set(flightKey, task);
    return task;
  }

  return {
    /** 방문자 경로 — 캐시 우선. 새 판이 필요할 때만 가드를 통과해 업스트림 1회. */
    get(spec: EditionSpec) {
      return run(spec, false);
    },
    /** 배치 갱신 경로 — 강제로 최신 판을 확인한다(쿼터 가드 동일). */
    refresh(spec: EditionSpec) {
      return run(spec, true);
    },
    quota,
    store,
    pause,
  };
}
