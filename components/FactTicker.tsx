import Link from 'next/link';
import { snapshot } from '@/lib/snapshot';

function Num({ value }: { value: number | string }) {
  return <b className={value === 0 || value === '0' ? 'is-zero' : undefined}>{value}</b>;
}

/** 첫 화면 1줄 팩트 알약 바 — 실제 스냅샷 집계에서 문장을 만든다 (숫자 하드코딩 없음). */
export function FactTicker() {
  const { kids, zero, import: imp } = snapshot.facts;
  const text = [
    `아이 먹거리 ${kids.answers}답변: 열량 ${kids.stats.kcalStated} · 원산지 ${kids.stats.originStated} · 감미료 이름 ${kids.stats.sweetenerSpecific}`,
    `제로·저당 ${zero.answers}답변: 감미료 이름 ${zero.stats.sweetenerSpecific} · 언급 없음 ${zero.stats.sweetenerNone}(${zero.stats.sweetenerNonePct}%)`,
    `수입 과자 ${imp.answers}답변: 원산지 ${imp.stats.originStated}`,
  ].join(' ｜ ');
  return (
    <div className="ticker" role="note" aria-label="이번 측정 핵심 수치">
      <div className="ticker-inner">
        <span className="ticker-stamp">{snapshot.meta.measuredWeek} 측정</span>
        <span className="ticker-text" title={text} data-testid="ticker-text">
          <span className="tk-label">아이 먹거리 {kids.answers}답변</span> 열량 <Num value={kids.stats.kcalStated} /> · 원산지{' '}
          <Num value={kids.stats.originStated} /> · 감미료 이름 <Num value={kids.stats.sweetenerSpecific} />
          <span className="tk-sep">｜</span>
          <span className="tk-label">제로·저당 {zero.answers}답변</span> 감미료 이름 <Num value={zero.stats.sweetenerSpecific} /> · 언급 없음{' '}
          <Num value={`${zero.stats.sweetenerNone}(${zero.stats.sweetenerNonePct}%)`} />
          <span className="tk-sep">｜</span>
          <span className="tk-label">수입 과자 {imp.answers}답변</span> 원산지 <Num value={imp.stats.originStated} />
        </span>
        <Link href="/facts" className="ticker-link">
          근거 보기 →
        </Link>
      </div>
    </div>
  );
}
