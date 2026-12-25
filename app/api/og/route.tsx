import { renderOg } from '@/lib/og';
import { decodeSlugParam } from '@/lib/slug';

/**
 * GET /api/og?type=product&slug=켈로그 · /api/og?type=question&slug=food-breakfast-best-general
 *     /api/og?type=facts · (기본) 홈 — 1200×630 PNG, 한글 깨짐 없음(Noto Sans KR 서브셋).
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const type = url.searchParams.get('type') ?? 'home';
  const rawSlug = url.searchParams.get('slug');
  const slug = rawSlug ? decodeSlugParam(rawSlug) : null;
  try {
    const image = await renderOg(type, slug);
    return image;
  } catch {
    const fallback = await renderOg('home', null);
    return fallback;
  }
}
