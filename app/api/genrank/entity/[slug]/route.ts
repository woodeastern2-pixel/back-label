import 'server-only';
import { createEntityRankClient, lookupEntityIndex } from '@/lib/entityRank';
import { getProduct } from '@/lib/snapshot';
import { decodeSlugParam } from '@/lib/slug';

/**
 * v9 — GET /api/genrank/entity/빠삐코
 *   GenRank API v2 /entities/{id}/overview?language=ko 의 판별 캐시(2026-12-27)를 먼저 읽는다.
 *   방문자 요청으로 업스트림을 부르지 않는다(키 없음·쿼터·429·503이어도 배포 포함 판으로 응답).
 *   엔티티 ID가 확인되지 않은 제품은 비슷한 이름으로 자동 연결하지 않고 matched:false를 돌려준다.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const client = createEntityRankClient({ key: process.env.GENRANK_API_KEY });

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const slug = decodeSlugParam((await params).slug);
  const product = getProduct(slug);
  if (!product) return Response.json({ error: '등록한 제품이 아닙니다.' }, { status: 404 });

  const entry = lookupEntityIndex(slug);
  const r = await client.get(slug);
  if (!r.view) {
    return Response.json(
      {
        slug,
        name: product.name,
        entitySlug: entry?.entitySlug ?? product.entitySlug,
        entityId: entry?.entityId ?? null,
        matched: false,
        source: r.source,
        reason: r.reason ?? 'unmatched',
        week: null,
        message: '이 제품의 GenRank 엔티티 순위판이 아직 확인되지 않았습니다. 비슷한 이름으로 자동 연결하지 않습니다.',
      },
      { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=600' } },
    );
  }
  const v = r.view;
  return Response.json(
    {
      slug,
      name: product.name,
      entitySlug: entry?.entitySlug ?? product.entitySlug,
      entityId: v.entityId,
      matched: true,
      source: r.source,
      ...(r.reason ? { reason: r.reason } : {}),
      week: v.week,
      methodology: v.methodology,
      language: v.language,
      scope: v.scope,
      rank: v.primaryCategory?.rank ?? null,
      total: v.primaryCategory?.total ?? null,
      categoryKey: v.primaryCategory?.key ?? null,
      categoryName: v.primaryCategory?.nameKo ?? null,
      disclaimer: 'GenRank 아이스크림 노출 순위 · 영양/품질 순위 아님',
      overview: v,
    },
    { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=3600' } },
  );
}

