'use client';

import Link from 'next/link';
import { useEffect } from 'react';

/** 읽기 실패 + 다시 시도 — 페이지를 그리다 문제가 생겼을 때의 안내. */
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('페이지 오류', error.digest ?? '');
  }, [error]);

  return (
    <div className="err-wrap">
      <div className="err-card" role="alert" data-testid="error-page">
        <div className="err-code">읽기 실패</div>
        <h1>화면을 읽지 못했어요</h1>
        <p>스냅샷을 그리다 문제가 생겼습니다. 잠시 후 다시 시도해 주세요. 이미 저장된 다른 페이지와 장바구니는 그대로입니다.</p>
        <div className="btn-row">
          <button type="button" className="btn btn--red" onClick={reset} data-testid="error-retry">
            다시 시도
          </button>
          <Link href="/" className="btn">
            뒷면 스티커 홈으로
          </Link>
        </div>
      </div>
    </div>
  );
}
