import type { Metadata } from 'next';
import { PosterHome } from '@/components/PosterHome';
import { snapshot } from '@/lib/snapshot';
import { buildV91HomeModel } from '@/lib/v91-home';
import './v9.css';

export const dynamic = 'force-static';

const model = buildV91HomeModel();

export const metadata: Metadata = {
  title: { absolute: 'AI 6곳, 어떤 아이스크림을 말했을까? — 뒷면 스티커' },
  description:
    `GenRank.com ${model?.week ?? '2026-12-27'} 판(방법론 ${model?.methodology ?? '7.3'}) AI 6곳 답변에서 이름이 나온 아이스크림 3개 — ` +
    '라라스윗 저당 멜론바(6곳 중 1곳) · 구구콘(6곳 중 1곳) · 상하목장 얼려먹는 아이스크림 (밀크 / 초코)(6곳 중 2곳). ' +
    `식약처 공개 DB(기준일 ${model?.dbDate ?? '2026-12-23'})의 당류·열량과 AI 원문·인용을 카드로 비교합니다. ` +
    'AI가 말한 횟수이며 건강·품질 순위가 아닙니다. 출처: GenRank.com. 생활 먹거리 ' +
    `${snapshot.meta.totals.questions}질문 · 제품 ${snapshot.meta.totals.products.toLocaleString()}개 실데이터.`,
  alternates: { canonical: '/' },
};

export default function HomePage() {
  // 이름 검색용 압축 목록 [slug, name] — 1,413개. 원문·인용은 넘기지 않는다.
  const searchIndex: [string, string][] = snapshot.products.map((p) => [p.slug, p.name]);
  return <PosterHome model={model} searchIndex={searchIndex} />;
}
