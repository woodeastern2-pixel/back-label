'use client';

import Link from 'next/link';
import { useState } from 'react';
import { readBasket } from '@/lib/basket';
import { addDays, measurementFreshness } from '@/lib/freshness';

/** /facts 아래 「다섯 가지 안내 화면」 — 실제 화면에서 쓰는 문구·동작 그대로 보여 준다. */
export function ErrorStates({ latestWeek }: { latestWeek: string }) {
  const nextWeek = addDays(latestWeek, 7);
  const stale = measurementFreshness(latestWeek, addDays(nextWeek, 1));
  const [readState, setReadState] = useState<'idle' | 'ok' | 'err'>('idle');
  const [readCount, setReadCount] = useState(0);
  const [slowOn, setSlowOn] = useState(false);
  const [tiltMsg, setTiltMsg] = useState<string | null>(null);

  const tryRead = () => {
    try {
      const items = readBasket();
      setReadCount(items.length);
      setReadState('ok');
    } catch {
      setReadState('err');
    }
  };

  const tryTilt = () => {
    const W = window as unknown as { DeviceOrientationEvent?: unknown };
    if (typeof W.DeviceOrientationEvent === 'undefined') {
      setTiltMsg('이 기기에서는 기울이기 센서를 쓸 수 없어요. 버튼으로 뒤집어 주세요.');
    } else {
      setTiltMsg('기울이기 센서가 있는 기기에서는 좌우로 기울이면 뒤집혀요. 센서 이벤트가 1.2초 오지 않으면 위 문구가 뜹니다.');
    }
  };

  return (
    <div className="states-grid" data-testid="error-states">
      <div className="state-card" data-state="empty">
        <div className="st-code">안내 01 · 빈 결과</div>
        <h4>찾는 제품이 스냅샷에 없습니다</h4>
        <p>
          GenRank.com이 이번 측정에서 추출한 제품 엔티티 안에 그 이름이 없거나 철자가 다릅니다. 지어낸 카드를 만들지 않고
          전체 목록으로 안내합니다.
        </p>
        <div style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Link href="/p" className="btn">
            전체 제품 보기
          </Link>
          <Link href="/p/없는-제품" className="btn btn--dark">
            빈 결과 화면 열어 보기
          </Link>
        </div>
        <p className="state-note">실제 경로: /p/[없는 slug] · /q/[없는 slug] → 404 안내 화면</p>
      </div>

      <div className="state-card" data-state="slow">
        <div className="st-code">안내 02 · 느린 응답</div>
        <h4>조금 느려지고 있어요… 카드를 그리는 중입니다</h4>
        <p>
          뒷면 카드 PNG는 브라우저에서 직접 그립니다. 그리기가 0.6초를 넘기면 저장 버튼 아래 상태 줄이 이 문구로 바뀌고,
          끝나면 저장 완료 안내로 바뀝니다.
        </p>
        <button type="button" className="state-action" onClick={() => setSlowOn((v) => !v)} data-testid="slow-demo">
          {slowOn ? '상태 줄 원래대로' : '느린 응답 문구 보기'}
        </button>
        {slowOn ? (
          <p role="status" className="state-note" style={{ color: 'var(--ochre)', fontWeight: 700 }}>
            조금 느려지고 있어요… 카드를 그리는 중입니다.
          </p>
        ) : null}
      </div>

      <div className="state-card" data-state="read-error">
        <div className="st-code">안내 03 · 읽기 실패 + 다시 시도</div>
        <h4>장바구니를 읽지 못했어요. 다시 시도해 주세요</h4>
        <p>
          localStorage 읽기·쓰기나 PNG 생성이 실패하면 화면이 멈추지 않고 이 안내와 [다시 시도] 버튼을 보여 줍니다.
        </p>
        <button type="button" className="state-action" onClick={tryRead} data-testid="read-demo">
          지금 장바구니 다시 읽기
        </button>
        {readState === 'ok' ? (
          <p role="status" className="state-note" style={{ color: 'var(--green)', fontWeight: 700 }}>
            읽기 성공 — 장바구니 {readCount}개
          </p>
        ) : null}
        {readState === 'err' ? (
          <p role="status" className="state-note" style={{ color: 'var(--red-deep)', fontWeight: 700 }}>
            읽기 실패 — 다시 시도해 주세요.
          </p>
        ) : null}
      </div>

      <div className="state-card" data-state="tilt-unavailable">
        <div className="st-code">안내 04 · 기울이기 센서 불가</div>
        <h4>이 기기에서는 기울이기 센서를 쓸 수 없어요</h4>
        <p>
          기울이기는 선택 기능입니다. 센서가 없거나 권한이 거부되면 버튼으로 뒤집으라고 안내하고, 카드 뒤집기 버튼은 그대로
          동작합니다.
        </p>
        <button type="button" className="state-action" onClick={tryTilt} data-testid="tilt-demo">
          기울이기 확인
        </button>
        {tiltMsg ? (
          <p role="status" className="state-note" style={{ color: 'var(--ochre)', fontWeight: 700 }}>
            {tiltMsg}
          </p>
        ) : null}
      </div>

      <div className="state-card" data-state="stale" style={{ gridColumn: '1 / -1' }}>
        <div className="st-code">안내 05 · 새 측정 미도착 시 지난 자료</div>
        <h4>{stale.message}</h4>
        <p>
          GenRank.com 측정 주는 일요일에 바뀝니다. 다음 측정 주({nextWeek})가 시작된 뒤 새 응답이 도착하기 전에는, 이번 측정
          자료({latestWeek})를 ‘지난 자료’라고 밝히고 보여 줍니다. 지금은 최신 주입니다.
        </p>
        <p className="state-note">
          판정 기준: 오늘 날짜 ≥ 다음 측정 주({nextWeek})이면 지난 자료 표시 · 문구는 lib/freshness.ts 한 곳에서 만듭니다.
        </p>
      </div>
    </div>
  );
}
