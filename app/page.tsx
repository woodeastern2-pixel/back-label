import type { Metadata } from 'next';
import { PosterHome } from '@/components/PosterHome';
import { snapshot, toShelfProduct } from '@/lib/snapshot';
import { buildDiscoveryInitial } from '@/lib/liveDiscovery';
import { SIGNATURES, dbNoteFrom, factLineFor, isDbVerified, type FactLine, type ShelfTabKey } from '@/lib/aisle';
import type { SafetyTotals } from '@/lib/parentCheck';
import report from '@/data/public-db-report.json';
import type { GroupKey } from '@/lib/types';
import { SITE_URL } from '@/lib/site';
import './home-v6.css';

export const metadata: Metadata = {
  title: { absolute: '뒷면 스티커 — AI 추천 간식, 뒷면 먼저 보세요' },
  description:
    `GenRank.com ${snapshot.meta.measuredWeek} 측정 AI 6곳의 실제 답변 ${snapshot.meta.totals.answers}개와 식약처 공식 데이터를 대조합니다. 아이 먹거리 AI 답변 54개 중 열량·원산지 0개, 감미료 이름 1개 — 부모가 먼저 보는 순서(원재료명·감미료·알레르기·영양성분·원산지·회수·어린이 품질인증)대로 AI 답변과 식약처 공개 DB를 나란히 비교하고, 뒷면 라벨을 찍어 확인합니다. 생활 먹거리 ${snapshot.meta.totals.questions}질문 · 제품 ${snapshot.meta.totals.products.toLocaleString()}개 실데이터.`,
  alternates: { canonical: '/' },
};

export const dynamic = 'force-static';

/** 히어로 대표 대비 카드에 바로 바꿔 보는 제품 4개 — 실제 학부모 질문(아이 간식·저당 아이스크림)에 나온 제품 중 식약처 공식 DB 매칭이 되는 것만 */
const HERO_SLUGS: { slug: string; short: string }[] = [
  { slug: '빠삐코', short: '빠삐코' },
  { slug: '구구콘', short: '구구콘' },
  { slug: '돼지바-저당', short: '돼지바 저당' },
  { slug: '라라스윗-저당-멜론바', short: '라라스윗 멜론바' },
];

export default function HomePage() {
  const products = snapshot.products.map(toShelfProduct);
  const db = dbNoteFrom(snapshot.mfds);

  const factsByGroup = Object.fromEntries(
    snapshot.groupOrder.map((key) => [key, factLineFor(key, snapshot.facts[key].stats)]),
  ) as Record<GroupKey, FactLine>;

  const tabCounts = {
    db: products.filter((p) => isDbVerified(p)).length,
    featured: SIGNATURES.length,
    ...Object.fromEntries(snapshot.groupOrder.map((key) => [key, products.filter((p) => p.groups.includes(key)).length])),
  } as Record<ShelfTabKey, number>;

  const ep = snapshot.mfds.endpoints;
  const safetyTotals: SafetyTotals = {
    recall: ep.I0490?.rowsFetched ?? 398,
    cert: ep.I0080?.rowsFetched ?? 540,
    blocked: ep.I2715?.rowsFetched ?? 5479,
  };
  // 브라우저에는 원문 전체나 공공 DB의 후보명 대신 질문 링크와 구분에 필요한 코드만 전달한다.
  const questions = Object.fromEntries(snapshot.questions.map(({ slug, text, genrankUrl }) => [slug, { text, genrankUrl }]));
  const questionProducts = Object.fromEntries(snapshot.questions.map(({ slug, productSlugs }) => [slug, productSlugs]));
  const questionStats = Object.fromEntries(
    snapshot.questions.map(({ slug, stats }) => [
      slug,
      {
        answers: stats.answers,
        kcal: stats.kcalStated,
        sugar: stats.sugarStated,
        sodium: stats.sodiumStated,
        sweetener: stats.sweetenerSpecific,
        origin: stats.originStated,
      },
    ]),
  );
  const unmatched = new Set(products.filter((p) => !isDbVerified(p)).map((p) => p.slug));
  const defaultQuestion = snapshot.questions.find((q) => q.slug === 'food-frozen-best-general') ?? snapshot.questions[0];
  const discoveryInitial = defaultQuestion ? buildDiscoveryInitial(defaultQuestion) : null;
  // v8.1 — 식약처 공개 DB 영양성분 기준일(제품별 sourceDate 중 가장 최근 값 그대로)
  const dbSourceDate =
    snapshot.products
      .map((p) => p.mfds.nutrition?.sourceDate)
      .filter((d): d is string => Boolean(d))
      .sort()
      .at(-1) ?? null;
  const review: Record<string, 'short' | 'candidate'> = {};
  for (const { slug, reason } of report.unmatched) {
    if (!unmatched.has(slug) || reason === 'no-name-match') continue;
    review[slug] = reason === 'too-short' ? 'short' : 'candidate';
  }

  return (
    <PosterHome
      products={products}
      tabCounts={tabCounts}
      week={snapshot.meta.measuredWeek}
      factsByGroup={factsByGroup}
      totals={{
        models: snapshot.meta.totals.models,
        questions: snapshot.meta.totals.questions,
        answers: snapshot.meta.totals.answers,
      }}
      dbNote={db.note}
      dbSourceDate={dbSourceDate}
      examples={HERO_SLUGS.filter(({ slug }) => products.some((p) => p.slug === slug))}
      questions={questions}
      questionProducts={questionProducts}
      questionStats={questionStats}
      discoveryInitial={discoveryInitial}
      siteUrl={SITE_URL}
      review={review}
      safetyTotals={safetyTotals}
    />
  );
}
