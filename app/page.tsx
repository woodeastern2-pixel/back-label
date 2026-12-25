import type { Metadata } from 'next';
import { PosterHome } from '@/components/PosterHome';
import { snapshot, toShelfProduct } from '@/lib/snapshot';
import { SIGNATURES, dbNoteFrom, factLineFor, isDbVerified, type FactLine, type ShelfTabKey } from '@/lib/aisle';
import { heroView, type HeroProductView, type SafetyTotals } from '@/lib/parentCheck';
import type { GroupKey } from '@/lib/types';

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
  const questionUrl = (slug: string | undefined | null) =>
    (slug ? snapshot.questions.find((q) => q.slug === slug)?.genrankUrl ?? null : null);
  const heroProducts: HeroProductView[] = HERO_SLUGS.map(({ slug, short }) => {
    const p = products.find((x) => x.slug === slug);
    if (!p) return null;
    const qSlug = p.quote?.questionSlug ?? p.questions[0] ?? null;
    return heroView(p, short, safetyTotals, questionUrl(qSlug));
  }).filter((x): x is HeroProductView => Boolean(x));

  const ks = snapshot.facts.kids.stats;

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
      heroProducts={heroProducts}
      kidsFact={{
        answers: ks.answers,
        kcal: ks.kcalStated,
        origin: ks.originStated,
        sweetener: ks.sweetenerSpecific,
        none: ks.sweetenerNone,
        nonePct: ks.sweetenerNonePct,
      }}
      signatures={SIGNATURES.map((s) => s.slug)}
      safetyTotals={safetyTotals}
    />
  );
}
