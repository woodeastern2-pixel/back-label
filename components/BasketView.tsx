'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { clearBasket, readBasket, removeBasketItem, type BasketItem } from '@/lib/basket';
import { buildIcs, downloadText, nextReminderDay } from '@/lib/ics';
import { productPath, scanPath } from '@/lib/slug';
import { QuestionSource } from './QuestionSource';

export interface CatalogEntry {
  slug: string;
  name: string;
  group: string;
  questionSlug: string;
  line: string;
}

interface Props {
  catalog: Record<string, CatalogEntry>;
  week: string;
  siteUrl: string;
}

/** 장바구니 — localStorage에만 저장 (계정 없음). 읽기 실패 시 [다시 시도] 안내. */
export function BasketView({ catalog, week, siteUrl }: Props) {
  const [items, setItems] = useState<BasketItem[] | null>(null);
  const [readError, setReadError] = useState(false);
  const [status, setStatus] = useState<string>('');

  const load = useCallback(() => {
    try {
      setItems(readBasket());
      setReadError(false);
    } catch {
      setReadError(true);
      setItems(null);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const remove = (slug: string) => {
    try {
      setItems(removeBasketItem(slug));
      setStatus('장바구니에서 뺐어요.');
    } catch {
      setStatus('장바구니에서 빼지 못했어요. 다시 시도해 주세요.');
    }
  };

  const clear = () => {
    try {
      setItems(clearBasket());
      setStatus('장바구니를 비웠어요.');
    } catch {
      setStatus('장바구니를 비우지 못했어요. 다시 시도해 주세요.');
    }
  };

  const saveAllIcs = () => {
    try {
      const nextWeek = nextReminderDay();
      const names = (items ?? []).map((x) => catalog[x.slug]?.name ?? x.name);
      const ics = buildIcs({ names, url: `${siteUrl}/basket`, nextDate: nextWeek });
      downloadText(`뒷면스티커-다음측정-${nextWeek}.ics`, ics);
      setStatus(`다음 측정일(${nextWeek} 09:00) 주간 리마인더 .ics를 저장했어요.`);
    } catch {
      setStatus('캘린더 파일을 만들지 못했어요. 다시 시도해 주세요.');
    }
  };

  if (readError) {
    return (
      <div className="empty-box" role="alert" data-testid="basket-read-error">
        <h2>장바구니를 읽지 못했어요</h2>
        <p>브라우저 저장 공간을 읽는 중 문제가 생겼습니다. 시크릿 모드이거나 저장 공간이 막혀 있으면 이렇게 될 수 있어요.</p>
        <button type="button" className="btn btn--red" onClick={load} data-testid="basket-retry">
          다시 시도
        </button>
      </div>
    );
  }

  if (items === null) {
    return <p className="muted">장바구니를 불러오는 중…</p>;
  }

  if (items.length === 0) {
    return (
      <div className="empty-box" data-testid="basket-empty">
        <h2>장바구니가 비어 있어요</h2>
        <p>제품을 고르고 ‘장바구니에 담기’를 누르면 여기에 모입니다. 이 브라우저에만 저장됩니다.</p>
        <Link href="/" className="btn btn--dark">
          뒷면 스티커 보러 가기
        </Link>
      </div>
    );
  }

  return (
    <div data-testid="basket-filled">
      <div className="basket-bar">
        <button type="button" className="btn btn--dark" onClick={saveAllIcs} data-testid="basket-ics">
          다음 측정일 캘린더(.ics) 저장
        </button>
        <button type="button" className="btn" onClick={clear} data-testid="basket-clear">
          장바구니 비우기
        </button>
        <Link href="/" className="btn">
          제품 더 보기
        </Link>
      </div>
      <ul className="basket-list">
        {items.map((it) => {
          const entry = catalog[it.slug];
          return (
            <li className="basket-item" key={it.slug}>
              <div className="b-main">
                <Link className="b-name" href={productPath(it.slug)}>
                  {entry?.name ?? it.name}
                </Link>
                <div className="b-sub">{entry ? entry.line : `GenRank.com ${week} 측정 · 이 스냅샷에 없는 제품`}</div>
                {entry ? (
                  <div className="basket-next">
                    <Link href={scanPath(entry.slug)}>뒷면 찍기</Link>
                    <QuestionSource slug={entry.questionSlug} label={entry.name} />
                  </div>
                ) : null}
              </div>
              <button type="button" className="rm" onClick={() => remove(it.slug)} aria-label={`${entry?.name ?? it.name} 빼기`}>
                빼기
              </button>
            </li>
          );
        })}
      </ul>
      <p className="status-line" role="status" style={{ textAlign: 'left', width: 'auto', margin: '10px 0 0' }}>
        {status}
      </p>
      <p className="safety-line" style={{ textAlign: 'left', padding: 0, marginTop: 14 }}>
        장바구니는 이 브라우저(localStorage)에만 저장됩니다. 아이디·이메일은 받지 않습니다. 담긴 제품의 최신 뒷면은 각 제품 페이지에서
        다시 확인하세요.
      </p>
    </div>
  );
}
