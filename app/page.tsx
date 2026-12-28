import type { Metadata } from 'next';
import { PosterHome } from '@/components/PosterHome';
import { snapshot } from '@/lib/snapshot';
import { buildV9FallbackLens, buildV9HomeLens } from '@/lib/v9-home';
import './home-v6.css';
import './v9.css';

export const dynamic = 'force-static';

const lensNow = buildV9HomeLens();
const lens = lensNow ?? buildV9FallbackLens();
const heroRank = lens?.rank?.rank ?? null;
const heroTotal = lens?.rank?.total ?? null;

export const metadata: Metadata = {
  title: { absolute: 'AI 추천에도 뒷면이 있다 — 뒷면 스티커' },
  description:
    `GenRank.com ${lens?.week ?? '2026-12-27'} 판(방법론 ${lens?.methodology ?? '7.3'})에서 ${lens?.product.name ?? '빠삐코'} 아이스크림 노출 순위 ${heroRank ?? 96}위/${heroTotal ?? 556}. ` +
    '같은 질문에 AI 6곳이 이 제품을 말했는지, 답변 원문·인용 링크, 식약처 공개 DB exact 값(2026-12-23)과 포장 확인 항목을 한 장의 뒷면 스티커로 대조합니다. ' +
    '노출 순위는 영양·품질 순위가 아닙니다. 출처: GenRank.com. 생활 먹거리 ' +
    `${snapshot.meta.totals.questions}질문 · 제품 ${snapshot.meta.totals.products.toLocaleString()}개 실데이터.`,
  alternates: { canonical: '/' },
};

export default function HomePage() {
  if (!lens) {
    return (
      <div className="wrap wrap--narrow">
        <h1>뒷면 스티커</h1>
        <p>지금 표시할 GenRank 측정 판이 없습니다. 잠시 후 다시 확인해 주세요.</p>
      </div>
    );
  }
  return (
    <PosterHome
      lens={lens}
      catalog={{
        products: snapshot.meta.totals.products,
        dbMatched: snapshot.mfds.matched.nutrition,
        questions: snapshot.meta.totals.questions,
        answers: snapshot.meta.totals.answers,
        week: snapshot.meta.measuredWeek,
      }}
    />
  );
}
