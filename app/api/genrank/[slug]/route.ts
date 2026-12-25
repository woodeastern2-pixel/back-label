import 'server-only';
import { createGenRankClient } from '@/lib/genrankApi';
import { getQuestion, productMap } from '@/lib/snapshot';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const getLatest = createGenRankClient(process.env.GENRANK_API_KEY);
const catalog = new Map([...productMap.values()].map(p => [p.entitySlug, p.slug]));

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const question = getQuestion((await params).slug);
  if (!question) return Response.json({ error: '등록한 질문이 아닙니다.' }, { status: 404 });
  const result = await getLatest(question);
  // The page uses local product slugs, which can differ from the GenRank entity slug.
  const rows = result.rows.map(row => ({
    ...row, entities: row.entities.flatMap(id => catalog.has(id) ? [catalog.get(id)!] : []),
  }));
  // Do not let a cached response labelled as a fresh request cross the next Korean Sunday.
  const sunday = Date.parse(result.week + 'T00:00:00+09:00') + 7 * 86400000;
  const ttl = Math.max(0, Math.min(3600, Math.floor((sunday - Date.now()) / 1000)));
  return Response.json({ ...result, rows }, {
    headers: { 'Cache-Control': result.reason || !ttl ? 'no-store' : `public, max-age=0, s-maxage=${ttl}` },
  });
}
