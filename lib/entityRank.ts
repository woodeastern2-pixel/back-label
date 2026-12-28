/**
 * v9 — GenRank 엔티티(제품) 노출 순위: /entities/{id}/overview 정규화 + /entities/search exact 매칭.
 *
 * - 순위는 GenRank 카테고리(예: 아이스크림 및 빙과) 노출 순위다. 영양·품질 순위가 아니다.
 * - /entities/search 결과에서 exact(또는 확인된 alias 완전일치)만 자동 확정한다. sound·semantic·부분 name은 버린다.
 * - 배포 포함 판(2026-12-27)을 먼저 읽고, 없으면 판별 캐시 어댑터가(키가 있고 쿼터 안일 때만) 업스트림을 1회 확인한다.
 */
import entityIndex from '@/data/entity-index.json';
import { findBundledEdition, loadBundledEdition, createEditionClient, V9_API_BASE, type EditionClientOptions } from './v9-edition-cache';

export interface EntityIndexEntry {
  slug: string;
  name: string;
  entitySlug: string;
  entityId: string | null;
  idSource: string | null;
  exactSearch: boolean;
  dbExact: boolean;
}
export interface EntityIndex {
  schema: string;
  builtAt: string;
  totals: {
    products: number;
    entitySlugFromSnapshot: number;
    entityIdAttached: number;
    exactSearchVerified: number;
    exactSearchSampled: number;
    exactSearchUnmatched: number;
    exactSearchFailureRateSample: number;
  };
  note: string;
  entries: Record<string, EntityIndexEntry>;
}

export const ENTITY_INDEX = entityIndex as unknown as EntityIndex;

export function lookupEntityIndex(localSlug: string): EntityIndexEntry | null {
  return ENTITY_INDEX.entries[localSlug] ?? null;
}

export interface EntityTrendPoint {
  week: string;
  methodology: string;
  rank: number;
  total: number;
}
export interface EntityCategoryRank {
  key: string;
  nameKo: string;
  rank: number;
  total: number;
  score: number | null;
  mentions4w: number | null;
  questions: number | null;
}
export interface EntityOverviewView {
  entityId: string;
  entitySlug: string;
  name: string;
  description: string;
  aliases: string[];
  week: string;
  methodology: string;
  scope: string;
  language: string;
  /** 카테고리 노출 순위 — 예: products-food-frozen 96위 / 556 */
  primaryCategory: EntityCategoryRank | null;
  categories: EntityCategoryRank[];
  trend: EntityTrendPoint[];
  scoreSummary: { inclusionRate4w: number | null; trials4w: number; mentions4w: number; questions: number } | null;
  coMentions: { slug: string; name: string; answers: number; questions: number }[];
  sources: { domain: string; type: string; answers: number }[];
  questions: { slug: string; text: string; meanRank: number | null }[];
  partial: string[];
  generatedAt: string | null;
}

function obj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}
function num(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}
function str(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback;
}

export type OverviewParse = { ok: true; view: EntityOverviewView; week: string; methodology: string } | { ok: false; reason: 'invalid' };

/** /entities/{id}/overview 응답 검증·정규화. 필수: entity.id, categories[].key/rank/total, meta.week_start. */
export function parseEntityOverview(raw: unknown): OverviewParse {
  if (!obj(raw) || !obj(raw.entity) || typeof raw.entity.id !== 'string') return { ok: false, reason: 'invalid' };
  const meta = obj(raw.meta) ? raw.meta : {};
  const week = str(raw.week_start, str(meta.week_start));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(week)) return { ok: false, reason: 'invalid' };
  const methodology = str(raw.methodology_version, str(meta.methodology_version, '7.2'));
  const cats: EntityCategoryRank[] = [];
  if (Array.isArray(raw.categories)) {
    for (const c of raw.categories) {
      if (!obj(c) || typeof c.key !== 'string' || typeof c.rank !== 'number' || typeof c.total !== 'number') continue;
      cats.push({
        key: c.key,
        nameKo: str(c.name_ko, c.key),
        rank: c.rank,
        total: c.total,
        score: typeof c.score === 'number' ? c.score : null,
        mentions4w: typeof c.mentions_4w === 'number' ? c.mentions_4w : null,
        questions: typeof c.questions === 'number' ? c.questions : null,
      });
    }
  }
  if (!cats.length) return { ok: false, reason: 'invalid' };
  // 가장 세부(level 3 → level 1) 카테고리를 앞면 대표 순위로: 응답 순서상 첫 항목이 가장 세부.
  const primaryCategory = cats[0];
  const trend: EntityTrendPoint[] = [];
  if (Array.isArray(raw.trend)) {
    for (const t of raw.trend) {
      if (!obj(t) || !obj(t.category) || t.category.key !== primaryCategory.key || !Array.isArray(t.points)) continue;
      for (const p of t.points) {
        if (!obj(p) || typeof p.rank !== 'number' || typeof p.total !== 'number' || typeof p.week_start !== 'string') continue;
        trend.push({
          week: p.week_start,
          methodology: str(p.methodology_version, ''),
          rank: p.rank,
          total: p.total,
        });
      }
    }
  }
  trend.sort((a, b) => (a.week < b.week ? -1 : a.week > b.week ? 1 : 0));

  const ss = obj(raw.entity.score_summary) ? raw.entity.score_summary : null;
  const scoreSummary = ss
    ? {
        inclusionRate4w: typeof ss.inclusion_rate_4w === 'number' ? ss.inclusion_rate_4w : null,
        trials4w: num(ss.trials_4w),
        mentions4w: num(ss.mentions_4w),
        questions: num(ss.questions),
      }
    : null;

  const coMentions = Array.isArray(raw.co_mentions)
    ? raw.co_mentions.filter(obj).map((c) => ({
        slug: str(c.slug), name: str(c.name), answers: num(c.answers), questions: num(c.questions),
      }))
    : [];
  const sources = Array.isArray(raw.sources)
    ? raw.sources.filter(obj).map((s) => ({ domain: str(s.domain), type: str(s.type), answers: num(s.answers) }))
    : [];
  const questions = Array.isArray(raw.questions)
    ? raw.questions.filter(obj).map((q) => ({
        slug: str(q.slug), text: str(q.text), meanRank: typeof q.mean_rank === 'number' ? q.mean_rank : null,
      }))
    : [];

  return {
    ok: true,
    week,
    methodology,
    view: {
      entityId: raw.entity.id,
      entitySlug: str(raw.entity.slug),
      name: str(raw.entity.name),
      description: str(raw.entity.description),
      aliases: Array.isArray(raw.entity.aliases) ? raw.entity.aliases.filter((a): a is string => typeof a === 'string') : [],
      week,
      methodology,
      scope: str(meta.scope, 'national'),
      language: str(meta.language, 'ko'),
      primaryCategory,
      categories: cats,
      trend,
      scoreSummary,
      coMentions,
      sources,
      questions,
      partial: Array.isArray(raw.partial) ? raw.partial.map(String) : [],
      generatedAt: typeof meta.generated_at === 'string' ? meta.generated_at : null,
    },
  };
}

export interface ExactEntityMatch {
  id: string;
  slug: string;
  name: string;
  kind: 'exact' | 'alias';
  score: number;
}

/** /entities/search 응답에서 exact(또는 확인된 alias 완전일치)만 고른다. sound·semantic·부분 name은 자동 확정하지 않는다. */
export function pickExactEntity(raw: unknown, query: string): ExactEntityMatch | null {
  if (!obj(raw) || !Array.isArray(raw.entities)) return null;
  const q = String(query ?? '').trim();
  if (!q) return null;
  for (const e of raw.entities) {
    if (!obj(e) || typeof e.id !== 'string' || typeof e.slug !== 'string') continue;
    const name = str(e.name);
    const aliases = Array.isArray(e.aliases) ? e.aliases.filter((a): a is string => typeof a === 'string') : [];
    const match = obj(e.match) ? e.match : {};
    const kind = str(match.kind);
    const score = typeof match.score === 'number' ? match.score : 0;
    if (kind === 'exact' && (name === q || str(e.slug) === q)) {
      return { id: e.id, slug: e.slug, name, kind: 'exact', score };
    }
    if ((kind === 'exact' || kind === 'alias') && aliases.includes(q)) {
      return { id: e.id, slug: e.slug, name, kind: 'alias', score };
    }
  }
  return null;
}

/** 배포 포함 판에서 로컬 제품 slug의 엔티티 overview를 읽는다(동기·SSR). 없으면 null. */
export function getBundledEntityOverview(localSlug: string): { entry: EntityIndexEntry; view: EntityOverviewView; capturedAt: string } | null {
  const entry = lookupEntityIndex(localSlug);
  if (!entry?.entityId) return null;
  const path = `/entities/${entry.entityId}/overview`;
  const meta = findBundledEdition({ kind: 'entity-overview', path, params: { language: 'ko' } });
  if (!meta) return null;
  const found = loadBundledEdition({ kind: 'entity-overview', path, params: { language: 'ko' } });
  if (!found) return null;
  const parsed = parseEntityOverview(found.raw);
  if (!parsed.ok) return null;
  return { entry, view: parsed.view, capturedAt: found.meta.capturedAt };
}

export interface EntityClientResult {
  view: EntityOverviewView | null;
  source: 'edition' | 'live' | 'cache' | 'none' | 'snapshot';
  reason?: string;
  week?: string;
  calls: number;
}

export function createEntityRankClient(opts: EditionClientOptions = {}) {
  const edition = createEditionClient(opts);
  async function get(localSlug: string): Promise<EntityClientResult> {
    const entry = lookupEntityIndex(localSlug);
    if (!entry) return { view: null, source: 'none', reason: 'unmatched', calls: 0 };
    if (!entry.entityId) {
      // ID가 확인되지 않은 제품은 추정하지 않는다. 배포 포함 판이 있으면 그걸 쓴다.
      const bundled = getBundledEntityOverview(localSlug);
      return bundled
        ? { view: bundled.view, source: 'edition', week: bundled.view.week, calls: 0 }
        : { view: null, source: 'none', reason: 'unmatched', calls: 0 };
    }
    const path = `/entities/${entry.entityId}/overview`;
    const spec = {
      lookup: { kind: 'entity-overview' as const, path, params: { language: 'ko' } },
      upstreamUrl: `${V9_API_BASE}${path}?language=ko`,
      validate: (raw: unknown) => {
        const p = parseEntityOverview(raw);
        if (!p.ok) return { ok: false as const, reason: 'invalid' as const };
        return { ok: true as const, week: p.week, methodology: p.methodology, rosterHash: 'roster-independent' };
      },
    };
    const r = await edition.get(spec);
    if (!r.raw) {
      const reason = r.source === 'none' && (r.reason === 'unconfigured' || !r.reason) ? 'no-edition' : (r.reason ?? 'unmatched');
      return { view: null, source: 'none', reason, week: r.week, calls: r.calls };
    }
    const p = parseEntityOverview(r.raw);
    if (!p.ok) return { view: null, source: 'none', reason: 'invalid', calls: r.calls };
    return { view: p.view, source: r.source === 'live' ? 'live' : r.source, reason: r.reason, week: r.week, calls: r.calls };
  }
  return { get, edition };
}
