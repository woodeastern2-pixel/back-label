import type { MetadataRoute } from 'next';
import { snapshot } from '@/lib/snapshot';
import { SITE_URL } from '@/lib/site';
import { productPath, questionPath } from '@/lib/slug';
import { V10_CATEGORY_DEFS } from '@/lib/v10-categories';

export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date(`${snapshot.meta.measuredWeek}T00:00:00Z`);
  const staticPages: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, lastModified, changeFrequency: 'weekly', priority: 1 },
    { url: `${SITE_URL}/facts`, lastModified, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${SITE_URL}/p`, lastModified, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${SITE_URL}/compare`, lastModified, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/basket`, lastModified, changeFrequency: 'monthly', priority: 0.2 },
    { url: `${SITE_URL}/scan`, lastModified, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${SITE_URL}/states`, lastModified, changeFrequency: 'weekly', priority: 0.6 },
    { url: `${SITE_URL}/verify`, lastModified, changeFrequency: 'weekly', priority: 0.6 },
    // v10 — 간식 카테고리 정적 페이지(실제 데이터가 있는 질문만)
    ...V10_CATEGORY_DEFS.map((d) => ({
      url: `${SITE_URL}/c/${d.key}`,
      lastModified,
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    })),
  ];
  const products: MetadataRoute.Sitemap = snapshot.products.map((p) => ({
    url: `${SITE_URL}${productPath(p.slug)}`,
    lastModified,
    changeFrequency: 'weekly',
    priority: p.featured ? 0.8 : 0.5,
  }));
  const questions: MetadataRoute.Sitemap = snapshot.questions.map((q) => ({
    url: `${SITE_URL}${questionPath(q.slug)}`,
    lastModified,
    changeFrequency: 'weekly',
    priority: 0.7,
  }));
  return [...staticPages, ...questions, ...products];
}
