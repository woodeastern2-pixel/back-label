import type { Metadata } from 'next';
import { PosterHome } from '@/components/PosterHome';
import { snapshot } from '@/lib/snapshot';
import { buildV91HomeModel } from '@/lib/v91-home';
import { chipsFor, V10_DEFAULT_CATEGORY } from '@/lib/v10-categories';
import { buildV10SearchIndex } from '@/lib/v10-search-index';
import './v9.css';
import './v10.css';

/**
 * v10 — 홈은 `dynamic = 'force-static'`.
 * 빌드 시 배포 포함 판별 JSON(data/v9-editions/2026-12-27/results-food-frozen-best-general.json)과
 * data/snapshot.json(식약처 공개 DB · 간식 카테고리 스냅샷)으로 정적 생성한다. 실시간 API 재호출·자동 갱신 없음.
 */
export const dynamic = 'force-static';

const model = buildV91HomeModel();

export const metadata: Metadata = {
  title: { absolute: 'AI 6곳, 어떤 아이스크림을 말했을까? — 뒷면 스티커' },
  description:
    `GenRank.com ${model?.week ?? '2026-12-27'} 판(방법론 ${model?.methodology ?? '7.3'}) AI 6곳 답변에서 이름이 나온 제품 ${model?.totalEntities ?? 24}개 중 ` +
    `${model?.cards.length ?? 3}개(${model?.selectionBasis ?? '이름 일치 2 · 최다 언급 묶음 1'})를 먼저 보여 드려요 — 라라스윗 저당 멜론바 · 구구콘 · 상하목장 얼려먹는 아이스크림 (밀크 / 초코). ` +
    `식약처 공개 DB(기준일 ${model?.dbDate ?? '2026-12-23'}, 100ml당 · 포장 1개 분량 아님)의 당류·열량·나트륨과 AI 원문·인용을 카드로 비교하고, ` +
    '아이스크림·과자·젤리·과일주스·떡뻥·쌀과자·저당 아이스크림 간식 카테고리를 바꿔 볼 수 있어요. 두 제품 비교와 내 아이 기준 저장도 제공합니다. ' +
    'AI가 말한 횟수이며 건강·품질 순위가 아닙니다. 출처: GenRank.com. ' +
    `생활 먹거리 ${snapshot.meta.totals.questions}질문 · 제품 ${snapshot.meta.totals.products.toLocaleString()}개 실데이터.`,
  alternates: { canonical: '/' },
};

export default function HomePage() {
  const searchIndex = buildV10SearchIndex();
  const chips = chipsFor(V10_DEFAULT_CATEGORY);
  return <PosterHome model={model} searchIndex={searchIndex} chips={chips} />;
}
