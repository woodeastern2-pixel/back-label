/** 측정 주 갱신 안내 — "새 측정이 아직 도착하지 않았을 때 지난 자료를 보여 줍니다" 상태 판정. */

export interface FreshnessInfo {
  status: 'current' | 'stale';
  latestWeek: string;
  nextWeek: string;
  /** 화면에 그대로 쓰는 한 줄 */
  message: string;
}

function parseDate(iso: string): Date {
  return new Date(`${iso.slice(0, 10)}T00:00:00Z`);
}

export function addDays(iso: string, days: number): string {
  const d = parseDate(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function measurementFreshness(latestWeek: string, nowIso: string): FreshnessInfo {
  const now = nowIso.slice(0, 10);
  const nextWeek = addDays(latestWeek, 7);
  if (now >= nextWeek) {
    return {
      status: 'stale',
      latestWeek,
      nextWeek,
      message: `이번 주 새 측정이 아직 도착하지 않아 지난 자료(${latestWeek})를 보여 줍니다.`,
    };
  }
  return {
    status: 'current',
    latestWeek,
    nextWeek,
    message: `최신 측정 주 ${latestWeek} · 다음 측정 예정 ${nextWeek}`,
  };
}
