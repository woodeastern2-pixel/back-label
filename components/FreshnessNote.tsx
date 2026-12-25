import { measurementFreshness } from '@/lib/freshness';

interface Props {
  latestWeek: string;
  /** 기준 시각 (ISO). 서버 렌더에서는 빌드 시각이 아니라 오늘 날짜를 넘긴다. */
  now: string;
  /** 'line' = 한 줄 안내, 'box' = 고지 상자 */
  variant?: 'line' | 'box';
}

/** 측정 주 갱신 안내 — 새 측정이 아직 도착하지 않으면 지난 자료임을 밝힌다. */
export function FreshnessNote({ latestWeek, now, variant = 'line' }: Props) {
  const info = measurementFreshness(latestWeek, now);
  if (variant === 'box') {
    return (
      <div
        className="panel"
        data-testid="freshness-box"
        data-status={info.status}
        style={{ borderColor: info.status === 'stale' ? 'var(--ochre)' : 'var(--ink)' }}
      >
        <h4>{info.status === 'stale' ? '새 측정 미도착 — 지난 자료 표시 중' : '최신 측정 주'}</h4>
        <p>{info.message}</p>
      </div>
    );
  }
  return (
    <p className="mono muted" data-testid="freshness-line" data-status={info.status} style={{ margin: '8px 0 0', fontSize: 13 }}>
      {info.message}
    </p>
  );
}
