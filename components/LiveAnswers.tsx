'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { WeeklyResult } from '@/lib/genrankApi';
import { genrankQuestionUrl, questionPath } from '@/lib/slug';
import { nextWeekStart } from '@/lib/facts';
import './live.css';

const reasons = {
  unconfigured: '저장된 측정 자료를 보고 있습니다.',
  timeout: '응답이 늦어 이전 자료를 표시합니다.',
  unavailable: '새 답변을 불러오지 못했습니다.',
  limited: '조회 한도에 도달했습니다. 잠시 후 다시 방문해 주세요.',
  empty: '이번 응답에 읽을 수 있는 답변이 없습니다.',
  invalid: '측정 주 또는 응답 형식을 확인할 수 없습니다.',
  previous: '새 측정이 아직 도착하지 않았습니다.',
};
const labels = { live: '실시간 조회', cache: '최근 정상 조회', snapshot: '스냅샷 기준일' };

export function LiveAnswers({ questionSlug, productSlug }: { questionSlug: string; productSlug?: string }) {
  const [data, setData] = useState<WeeklyResult | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!questionSlug) return;
    const abort = new AbortController();
    let active = true;
    setError('');
    const timer = setTimeout(() => abort.abort(), 7000);
    fetch('/api/genrank/' + encodeURIComponent(questionSlug), { signal: abort.signal })
      .then(async r => {
        if (!r.ok) throw new Error();
        const payload: WeeklyResult = await r.json();
        if (payload.slug !== questionSlug || !payload.rows?.length) throw new Error();
        if (active) setData(payload);
      })
      .catch(() => {
        if (active) setError(abort.signal.aborted ? reasons.timeout : reasons.unavailable);
      })
      .finally(() => clearTimeout(timer));
    return () => { active = false; abort.abort(); clearTimeout(timer); };
  }, [questionSlug, attempt]);

  if (!questionSlug) return null;
  const view = data?.slug === questionSlug ? data : null;
  const rows = view?.rows ?? [];
  const mentions = rows.filter(r => productSlug && r.entities.includes(productSlug)).length;
  const sugars = rows.filter(r => r.stated.includes('당류')).length;
  const status = error || (view?.reason ? reasons[view.reason] : '');
  return (
    <section className="weekly" data-testid="weekly" aria-label="질문별 주간 변화">
      <div className="weekly-top" aria-live="polite">
        <strong>AI 답변 주간 점검</strong>
        {view ? <span className="weekly-badge" data-source={view.source}>{labels[view.source]} {view.week}</span>
          : !error && <span>새 측정 주를 확인하고 있어요…</span>}
        {status && <span>{status}</span>}
        {error && <button type="button" onClick={() => setAttempt(n => n + 1)}>다시 조회</button>}
      </div>
      {view && <>
        <p className="weekly-question">{view.question}</p>
        <p>답변 {rows.length}개 중 {productSlug && <>이 제품이 목록에 있는 답변 <b>{mentions}개</b> · </>}
          당류 수치가 있는 답변 <b>{sugars}개</b>
          {view.omitted > 0 && <> · 빈 응답 등 {view.omitted}건 제외</>}
        </p>
        {view.week !== view.baseline.week && <p>기준 주({view.baseline.week})에는 답변 {view.baseline.answers}개 중 {view.baseline.sugar}개에 당류 수치가 있었습니다. 제품 카드와 식약처 대조는 기준 주 자료입니다.</p>}
        <details key={questionSlug}>
          <summary>AI별로 빠진 정보 확인하기</summary>
          <p>각 답변 전체에서 찾은 표시 항목입니다. 여러 제품이 섞여 있어 특정 제품의 성분은 라벨에서 확인해 주세요.</p>
          <ul>{rows.map((r, i) => <li key={i}>
            <strong>{r.model}</strong> {productSlug && r.entities.includes(productSlug) && <b> · 이 제품 언급</b>}
            <div>답변에 없는 항목 · {['당류', '열량', '나트륨', '감미료 이름', '원산지'].filter(x => !r.stated.includes(x)).join(', ') || '없음'}</div>
            <p>{r.excerpt}{r.excerpt.length === 180 ? '…' : ''}</p>
          </li>)}</ul>
          {view.source !== 'snapshot' && <p>이 자료의 다음 측정 주는 {nextWeekStart(view.week)}입니다. 새 측정이 완료되면 방문할 때 갱신합니다.</p>}
        </details>
      </>}
      <div className="weekly-links">
        {productSlug && <Link href={questionPath(questionSlug)}>기준 주 답변 전문</Link>}
        <a href={genrankQuestionUrl(questionSlug)} target="_blank" rel="noopener noreferrer">출처: GenRank.com · 질문 원문 ↗</a>
      </div>
    </section>
  );
}
