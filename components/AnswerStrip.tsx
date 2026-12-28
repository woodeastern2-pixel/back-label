'use client';

import type { V9Lens, LensModelView } from '@/lib/v9-answer-lens';

interface Props {
  lens: V9Lens;
  modelId: string;
  onSelect: (id: string) => void;
  onSwitch: () => void;
}

function stateLabel(m: LensModelView): string {
  if (m.status === 'failed') return `응답 실패${m.failureStatus ? ` (${m.failureStatus})` : ''}`;
  if (m.status === 'missing') return '응답 없음';
  if (m.mentioned) return `언급 · ${m.mentionRank ?? '?'}번째 등장`;
  return '이 답변 언급 없음';
}

/**
 * 뒷면 ① 모델별 제품 언급/미언급/실패 + ② 선택한 모델의 짧은 원문·인용 링크.
 * [다른 AI 답변 보기] 한 탭으로 같은 질문의 다른 모델 후보·근거를 비교한다(순서 ≠ 선호).
 */
export function AnswerStrip({ lens, modelId, onSelect, onSwitch }: Props) {
  const cur = lens.models.find((m) => m.modelId === modelId) ?? lens.models[0];
  const total = lens.models.length;
  const ms = lens.mentionSummary;

  return (
    <section className="v9-answers" data-testid="v9-answer-strip" aria-labelledby="v9-answers-title">
      <h2 className="v9-h2" id="v9-answers-title">
        <span className="v9-step">뒷면 ①</span> {`같은 질문, AI ${total}곳은 이 제품을 말했나`}
      </h2>
      <p className="v9-mention-summary" data-testid="v9-mention-summary">
        <b>{lens.product.name}</b>를 말한 답변{' '}
        <b data-testid="v9-mention-count">
          {ms.mentioned}/{total}
        </b>
        {ms.failed > 0 ? ` · 응답 실패 ${ms.failed}` : ''}
        {ms.missing > 0 ? ` · 응답 없음 ${ms.missing}` : ''} — 미언급이 위험이나 품질 나쁨을 뜻하지 않습니다.
      </p>

      <ul className="v9-model-strip" data-testid="v9-model-strip" aria-label="모델별 제품 언급 여부">
        {lens.models.map((m, i) => (
          <li key={m.modelId}>
            <button
              type="button"
              className={`v9-model-chip${m.modelId === cur.modelId ? ' is-on' : ''}`}
              data-testid={`v9-model-chip-${i}`}
              data-model-id={m.modelId}
              data-status={m.status}
              data-mentioned={m.mentioned ? '1' : '0'}
              aria-pressed={m.modelId === cur.modelId}
              onClick={() => onSelect(m.modelId)}
            >
              <span className="v9-m-name">{m.name}</span>
              <span className="v9-m-state">{stateLabel(m)}</span>
            </button>
          </li>
        ))}
      </ul>

      <div className="v9-current" data-testid="v9-current-model" data-model-id={cur.modelId} data-status={cur.status} data-mentioned={cur.mentioned ? '1' : '0'}>
        <p className="v9-current-k">
          <span className="v9-step">②</span> <b>{cur.name}</b> 답변 — {stateLabel(cur)}
        </p>

        {cur.status === 'ok' ? (
          <>
            <blockquote className="v9-quote" data-testid="v9-quote">
              “{cur.excerpt}”
            </blockquote>
            <p className="v9-quote-note" data-testid="v9-quote-note">
              질문 전체 답변의 일부 인용 · 특정 제품의 근거로 귀속하지 않습니다.
            </p>

            <p className="v9-cands" data-testid="v9-candidates">
              <span className="v9-cands-k">이 답변 후보(등장 순번):</span>{' '}
              {cur.candidates.length
                ? cur.candidates.map((c) => `${c.rank ?? '?'}. ${c.name}`).join(' · ')
                : '제품 엔티티 없음'}
            </p>

            <div className="v9-cits" data-testid="v9-citations">
              <p className="v9-cits-k">이 답변의 인용 {cur.citationCount}건</p>
              {cur.citations.length ? (
                <ul>
                  {cur.citations.map((c) => (
                    <li key={c.url}>
                      <a href={c.url} target="_blank" rel="noopener noreferrer">
                        {c.domain} · {c.title || c.domain} ↗
                      </a>{' '}
                      <i>{c.type}</i>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="v9-cits-none">인용 링크 없음</p>
              )}
              {cur.citationCount > cur.citations.length ? (
                <p className="v9-cits-more">외 {cur.citationCount - cur.citations.length}건</p>
              ) : null}
            </div>

            <p className="v9-order-note" data-testid="v9-order-note">
              등장 순번은 답변 안 순서일 뿐 추천 1순위(선호)가 아닙니다. 인용은 질문 전체 답변의 인용입니다.
            </p>
          </>
        ) : (
          <p className="v9-fail-note" data-testid="v9-fail-note">
            이 모델은 이 판에서 정상 응답을 남기지 않았습니다. 다른 AI 답변을 눌러 비교하세요.
          </p>
        )}

        <div className="v9-switch-row">
          <button type="button" className="v9-switch-btn" data-testid="v9-model-switch" onClick={onSwitch}>
            다른 AI 답변 보기 →
          </button>
          <span className="v9-switch-hint">한 번 누르면 다음 모델의 답변·후보·인용으로 바뀝니다.</span>
        </div>
      </div>
    </section>
  );
}
