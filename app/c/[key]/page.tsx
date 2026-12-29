import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PosterHome } from '@/components/PosterHome';
import { buildV10CategoryModel } from '@/lib/v91-home';
import { V10_CATEGORY_DEFS, categoryDef, chipsFor } from '@/lib/v10-categories';
import { buildV10SearchIndex } from '@/lib/v10-search-index';
import '../../v9.css';
import '../../v10.css';

/**
 * v10 — 간식 카테고리 정적 페이지(/c/{key}).
 * data/snapshot.json 의 실제 질문 답변(2026-12-20 GenRank 판 스냅샷 · 방법론 7.2)으로
 * 엔티티 수·상위 후보·식약처 exact 여부·나머지 전체를 같은 엔진에서 다시 계산한다.
 */
export const dynamic = 'force-static';
export const dynamicParams = false;

export function generateStaticParams() {
  return V10_CATEGORY_DEFS.map((d) => ({ key: d.key }));
}

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }): Promise<Metadata> {
  const { key } = await params;
  const def = categoryDef(key);
  const model = buildV10CategoryModel(key);
  if (!def || !model) return { title: '간식 카테고리를 찾지 못했습니다', robots: { index: false } };
  const desc =
    `GenRank.com ${model.week} 판(방법론 ${model.methodology}) AI ${model.totalModels}곳 답변에서 “${model.question.text}”에 나온 제품 ${model.totalEntities}개 중 ` +
    `${model.cards.length}개(${model.selectionBasis})를 먼저 보여 드려요. 식약처 공개 DB(기준일 ${model.dbDate}) 이름 정확 일치 수치만 숫자로 표시하며, ` +
    '나머지 전체 목록·AI 원문·인용도 볼 수 있습니다. 출처: GenRank.com.';
  return {
    title: `${model.title} — 뒷면 스티커`,
    description: desc,
    alternates: { canonical: `/c/${def.key}` },
    openGraph: { url: `/c/${def.key}`, title: model.title, description: desc },
  };
}

export default async function CategoryPage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const def = categoryDef(key);
  const model = buildV10CategoryModel(key);
  if (!def || !model) notFound();
  const searchIndex = buildV10SearchIndex();
  const chips = chipsFor(key);
  return <PosterHome model={model} searchIndex={searchIndex} chips={chips} />;
}
