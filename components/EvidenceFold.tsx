import Link from 'next/link';
import type { V9Lens } from '@/lib/v9-answer-lens';
import { productPath, scanPath } from '@/lib/slug';

interface Props {
  lens: V9Lens;
}

/**
 * 뒷면 ③ — 식약처 공개 DB exact 값·단위와 AI 답변에서 확인되지 않은 항목 → 「포장 확인」.
 * 수치는 data/snapshot.json 의 mfds.nutrition(2026-12-23 기준)에서만 온다.
 */
export function EvidenceFold({ lens }: Props) {
  return (
    <section className="v9-evidence" data-testid="v9-evidence" aria-labelledby="v9-evidence-title">
      <h2 className="v9-h2" id="v9-evidence-title" tabIndex={-1}>
        <span className="v9-step">뒷면 ③</span> 식약처 공개 DB exact 값 · AI에 없으면 포장 확인
      </h2>
      <p className="v9-evidence-sub" data-testid="v9-db-headline">
        {lens.dbHeadline}
      </p>

      <div className="v9-db" data-testid="v9-db-table" role="group" aria-label="항목별 식약처 공개 DB 값과 이 질문 AI 답변의 언급 수">
        <div className="v9-db-head" aria-hidden="true">
          <span>항목</span>
          <span>식약처 공개 DB exact</span>
          <span>질문 답변 언급</span>
          <span>판정</span>
        </div>
        <dl className="v9-db-rows">
          {lens.dbFields.map((f) => (
            <div
              key={f.key}
              className="v9-dbrow"
              data-testid={`v9-db-${f.key}`}
              data-db-has={f.dbHas ? '1' : '0'}
              data-needs-label={f.needsLabel ? '1' : '0'}
            >
              <dt>{f.label}</dt>
              <dd className="v9-db-val">
                {f.dbHas && f.value ? (
                  <>
                    <b data-testid={`v9-db-${f.key}-value`}>{`${f.value}${f.unit ? ` ${f.unit}` : ''}`}</b>
                    {f.basis && (f.key === 'kcal' || f.key === 'sugar' || f.key === 'sodium') ? <small>{f.basis} 기준</small> : null}
                  </>
                ) : (
                  <span className="v9-db-none">DB 미수록</span>
                )}
              </dd>
              <dd className="v9-db-ai">
                <b>
                  {f.aiStated}/{f.answers}
                </b>
                <small>질문 전체 기준</small>
              </dd>
              <dd className="v9-db-verdict">
                <span className="v9-stamp">{f.needsLabel ? '포장 확인' : '대조 가능'}</span>
                <small data-testid={`v9-db-${f.key}-guidance`}>{f.guidance}</small>
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <p className="v9-evidence-note" data-testid="v9-evidence-note">
        미언급 ≠ 위험 · 이 값은 영양/품질 순위가 아닙니다. 감미료 이름은 식약처 영양성분 DB에 없어 라벨 원재료명에서만
        확인됩니다. 같은 이름의 공식 행이 여러 개면 범위로 적었습니다.
      </p>

      <p className="v9-evidence-links">
        <Link href={scanPath(lens.product.slug)} className="v9-link-btn" data-testid="v9-scan-link">
          {lens.product.name} 뒷면 찍어서 라벨 확인 →
        </Link>
        <Link href={productPath(lens.product.slug)} className="v9-link-quiet" data-testid="v9-product-link">
          제품 상세 보기 →
        </Link>
      </p>
    </section>
  );
}
