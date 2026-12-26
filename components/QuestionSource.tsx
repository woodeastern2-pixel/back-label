import { genrankQuestionUrl } from '@/lib/slug';

/**
 * 제품명 옆에 붙는 GenRank 원문 질문 직결 링크.
 * v7 — 모든 제품 카드·상세·비교 카드에서 ‘GenRank 원문 질문 보기 ↗’ 문구를 그대로 보여 준다.
 * 주소는 질문 슬러그에서 실제 GenRank 질문 페이지(https://www.genrank.com/ko-kr/q/<slug>)로 바로 연결된다.
 */
export function QuestionSource({ slug, label, compact = false }: { slug: string; label: string; compact?: boolean }) {
  return (
    <a
      className="question-source"
      href={genrankQuestionUrl(slug)}
      target="_blank"
      rel="noopener noreferrer"
      title={`GenRank.com 질문 원문 열기 · 출처: GenRank.com`}
      aria-label={`${label} · GenRank 원문 질문 보기 (새 창)`}
      data-genrank-url={genrankQuestionUrl(slug)}
    >
      {compact ? 'GenRank 원문 ↗' : 'GenRank 원문 질문 보기 ↗'}
    </a>
  );
}
