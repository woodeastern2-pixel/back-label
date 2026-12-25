import { genrankQuestionUrl } from '@/lib/slug';

/** 제품명 대신 실제로 인용한 질문의 GenRank.com 원문을 연다. */
export function QuestionSource({ slug, label, compact = false }: { slug: string; label: string; compact?: boolean }) {
  return (
    <a
      className="question-source"
      href={genrankQuestionUrl(slug)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${label} · GenRank.com 질문 원문 열기 (새 창)`}
    >
      {compact ? '원문 ↗' : '출처: GenRank.com ↗'}
    </a>
  );
}
