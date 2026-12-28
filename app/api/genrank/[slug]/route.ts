import 'server-only';
import { baselineOf, createGenRankClient, parseResult, type WeeklyResult } from '@/lib/genrankApi';
import {
  V9_API_BASE,
  createEditionClient,
  findBundledEdition,
  kstWeekStart,
  rosterHashOf,
  type EditionResult,
} from '@/lib/v9-edition-cache';
import { getQuestion, productMap } from '@/lib/snapshot';
import { evidenceSnippets } from '@/lib/liveDiscovery';
import { findMentionQuote } from '@/lib/liveQuote';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const getLatest = createGenRankClient(process.env.GENRANK_API_KEY);
const editionClient = createEditionClient({ key: process.env.GENRANK_API_KEY, language: 'ko', scope: 'national' });
const catalog = new Map([...productMap.values()].map(p => [p.entitySlug, p.slug]));

/**
 * v9 — 질문 응답 판을 판별 캐시(배포 포함 2026-12-27)에서 먼저 읽는다.
 *  · 캐시 우선: 현재 주 판이 있으면 업스트림 0회.
 *  · 새 주가 되어야 할 때(needsRefresh)만 키·쿼터 가드를 통과해 업스트림 1회.
 *  · 판이 없는 질문(나머지 56개)은 기존 createGenRankClient(키 있으면 실시간, 없으면 12-20 스냅샷)로 간다.
 */
async function loadQuestionReading(q: NonNullable<ReturnType<typeof getQuestion>>): Promise<WeeklyResult | null> {
  const path = `/questions/${encodeURIComponent(q.slug)}/results`;
  const lookup = { kind: 'question-results' as const, path, params: { language: 'ko' } };
  const bundled = findBundledEdition({ ...lookup, language: 'ko', scope: 'national' });
  if (!bundled && !process.env.GENRANK_API_KEY?.trim()) return null;

  const spec = {
    lookup,
    upstreamUrl: `${V9_API_BASE}${path}?language=ko`,
    validate: (raw: unknown) => {
      const p = parseResult(raw, q, q.weekStart, Date.now());
      if (typeof p === 'string') {
        return { ok: false as const, reason: p === 'previous' ? ('previous' as const) : p === 'empty' ? ('empty' as const) : ('invalid' as const) };
      }
      return {
        ok: true as const,
        week: p.week,
        methodology: p.methodology,
        rosterHash: rosterHashOf(p.roster.map((m) => ({ model_id: m.modelId }))),
      };
    },
    needsRefresh: (bw: string) => kstWeekStart(Date.now()) > bw,
    acceptWeek: q.weekStart,
  };
  const r: EditionResult = await editionClient.get(spec);
  if (!r.raw) return null;
  const parsed = parseResult(r.raw, q, q.weekStart, Date.now());
  if (typeof parsed === 'string') return null;
  const reason = mapReason(r.reason);
  return {
    ...parsed,
    source: r.source === 'live' ? 'live' : 'edition',
    ...(reason ? { reason } : {}),
    question: q.text,
    slug: q.slug,
    baseline: baselineOf(q),
    rosterHash: rosterHashOf(parsed.roster.map((m) => ({ model_id: m.modelId }))),
  };
}

function mapReason(r: string | undefined): WeeklyResult['reason'] {
  switch (r) {
    case 'unconfigured':
    case 'timeout':
    case 'limited':
    case 'empty':
    case 'invalid':
    case 'unavailable':
      return r;
    case 'quota':
      return 'limited';
    case 'stale':
    case 'previous':
      return 'previous';
    default:
      return undefined;
  }
}

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const question = getQuestion((await params).slug);
  if (!question) return Response.json({ error: '등록한 질문이 아닙니다.' }, { status: 404 });
  const result = (await loadQuestionReading(question)) ?? (await getLatest(question));
  // The page uses local product slugs, which can differ from the GenRank entity slug.
  // 원문 전체(text)는 내보내지 않고, 제품별 인용(quotes)과 항목별 근거 문장(snippets)만 싣는다.
  // v9 — 셀 단위 4주 데이터(cells4w)는 의미 검증 전이므로 브라우저로 내보내지 않는다(서버 파서에만 보존).
  const { rows: rawRows, cells4w: _cells4w, ...rest } = result;
  const rows = rawRows.map(({ text, entitiesRanked, ...row }) => {
    const quotes: Record<string, string> = {};
    const entities: string[] = [];
    const entityMeta: Record<string, { name: string; db: boolean }> = {};
    for (const e of entitiesRanked) {
      const local = catalog.get(e.slug);
      if (!local) continue;
      entities.push(local);
      const product = productMap.get(local);
      const name = product?.name ?? e.name ?? e.slug;
      entityMeta[local] = { name, db: Boolean(product?.mfds.nutrition) };
      const quote = findMentionQuote(text, name);
      if (quote) quotes[local] = quote;
    }
    return {
      ...row,
      entities,
      entityMeta,
      quotes,
      snippets: evidenceSnippets(text),
      // v9 — 카탈로그 매칭과 무관하게 이 답변에 등장한 모든 제품 엔티티(등장 순번 포함, 선호 순위 아님)
      candidates: entitiesRanked.map((e) => ({ ...e })),
    };
  });
  // Do not let a cached response labelled as a fresh request cross the next Korean Sunday.
  const sunday = Date.parse(result.week + 'T00:00:00+09:00') + 7 * 86400000;
  const ttl = Math.max(0, Math.min(3600, Math.floor((sunday - Date.now()) / 1000)));
  return Response.json({ ...rest, rows }, {
    headers: { 'Cache-Control': result.reason || !ttl ? 'no-store' : `public, max-age=0, s-maxage=${ttl}` },
  });
}
