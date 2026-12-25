'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { GroupKey } from '@/lib/types';
import type { ShelfProduct } from '@/lib/snapshot';
import { Desk } from './Desk';

export interface ShelfTab {
  key: GroupKey;
  name: string;
  questionCount: number;
}

interface Props {
  products: ShelfProduct[];
  tabs: ShelfTab[];
  week: string;
  nextWeek: string;
  mfdsShort: string;
}

/** 홈 첫 화면: 코너 탭(아이 먹거리 / 제로·저당 / 수입 과자) → 제품 포장지 카드 → 뒤집기. */
export function HomeShelf({ products, tabs, week, nextWeek, mfdsShort }: Props) {
  const [tab, setTab] = useState<GroupKey>(tabs[0]?.key ?? 'kids');
  const [index, setIndex] = useState(0);

  const lists = useMemo(() => {
    const out = {} as Record<GroupKey, ShelfProduct[]>;
    for (const t of tabs) out[t.key] = products.filter((p) => p.group === t.key);
    return out;
  }, [products, tabs]);

  const syncUrl = useCallback((slug: string | undefined) => {
    if (!slug || typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    url.searchParams.set('p', slug);
    window.history.replaceState(null, '', `${url.pathname}${url.search}`);
  }, []);

  // 공유 URL(?p=제품slug)로 들어오면 그 카드를 연다
  useEffect(() => {
    const slug = new URLSearchParams(window.location.search).get('p');
    if (!slug) return;
    const hit = products.find((p) => p.slug === slug);
    if (!hit) return;
    const list = lists[hit.group] ?? [];
    const i = list.findIndex((p) => p.slug === slug);
    if (i >= 0) {
      setTab(hit.group);
      setIndex(i);
    }
    // 최초 1회만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const list = lists[tab] ?? [];
  const safeIndex = Math.min(index, Math.max(0, list.length - 1));

  const changeTab = (key: GroupKey) => {
    setTab(key);
    setIndex(0);
    syncUrl(lists[key]?.[0]?.slug);
  };

  const changeIndex = (i: number) => {
    setIndex(i);
    syncUrl(list[i]?.slug);
  };

  return (
    <section className="shelf" aria-label="제품 뒷면 스티커 진열">
      <div className="aisle">
        <div className="aisle-tabs" role="tablist" aria-label="매장 코너">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              className="aisle-tab"
              onClick={() => changeTab(t.key)}
              data-testid={`tab-${t.key}`}
            >
              {t.name}
              <span className="n">{lists[t.key]?.length ?? 0}</span>
            </button>
          ))}
        </div>
        <span className="aisle-count" data-testid="counter">
          {safeIndex + 1} / {list.length}
        </span>
      </div>

      <Desk
        products={list}
        index={safeIndex}
        onIndexChange={changeIndex}
        week={week}
        nextWeek={nextWeek}
        mfdsShort={mfdsShort}
        mode="shelf"
      />
    </section>
  );
}
