'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GroupKey } from '@/lib/types';
import type { ShelfProduct } from '@/lib/snapshot';
import {
  DB_TAB,
  DB_VERIFIED_LABEL,
  PAGE_SIZE,
  SIGNATURES,
  chunkRows,
  isDbVerified,
  paginate,
  productDims,
  productsForTab,
  searchProducts,
  shortNameParts,
  signatureOf,
  tabLabel,
  type FactLine,
  type ShelfTabKey,
} from '@/lib/aisle';
import { addBasketItem, readBasket, removeBasketItem, BASKET_EVENT } from '@/lib/basket';
import { genrankQuestionUrl, productPath } from '@/lib/slug';
import type { SafetyTotals } from '@/lib/parentCheck';
import { PackArt } from './PackArt';
import { XRayStage } from './XRayStage';
import { SpecPanel } from './SpecPanel';

export interface AisleProps {
  products: ShelfProduct[];
  tabCounts: Record<ShelfTabKey, number>;
  week: string;
  factsByGroup: Record<GroupKey, FactLine>;
  totals: { models: number; questions: number; answers: number };
  dbNote: string;
  /** v5 홈: 포스터 히어로 아래 '1,413개 제품 검색 & 묶음 필터' 섹션에 Embedded로 들어간다 */
  embedded?: boolean;
  safetyTotals?: SafetyTotals;
}

interface TabDef {
  key: ShelfTabKey;
  label: string;
}

const TABS: TabDef[] = [
  { key: 'db', label: DB_VERIFIED_LABEL },
  { key: 'featured', label: '추천' },
  { key: 'kids', label: '아이 먹거리' },
  { key: 'zero', label: '제로·저당' },
  { key: 'import', label: '수입 과자' },
  { key: 'protein', label: '단백질·건강' },
  { key: 'coffee', label: '커피·차' },
  { key: 'convenience', label: '편의점 간식' },
];

function SearchIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <circle cx="5" cy="5" r="3.4" stroke="currentColor" strokeWidth="1.4" />
      <path d="M7.6 7.6L10.4 10.4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

function ClearIcon() {
  return (
    <svg width="8" height="8" viewBox="0 0 8 8" aria-hidden="true">
      <path d="M1.2 1.2l5.6 5.6M6.8 1.2L1.2 6.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

interface SlotProps {
  product: ShelfProduct;
  ps: number;
  onPick: (slug: string) => void;
  picked: boolean;
  mobile?: boolean;
}

function ShelfSlot({ product, ps, onPick, picked, mobile }: SlotProps) {
  const dims = productDims(product);
  const sig = signatureOf(product.slug);
  const short = sig?.short ?? shortNameParts(product.name).brand;
  const no = sig?.no ?? null;
  const verified = isDbVerified(product);
  return (
    <div
      className={`as-slot${picked ? ' is-picked' : ''}${mobile ? ' as-slot--m' : ''}`}
      style={{ '--w': dims.w, '--h': dims.h, '--ps': ps } as React.CSSProperties}
      data-slug={product.slug}
      data-sig={sig?.key ?? 'tpl'}
      data-db={verified ? 'verified' : 'none'}
    >
      <button
        type="button"
        className="as-pkg"
        aria-label={`${product.name} — 눌러서 뒷면 보기`}
        onClick={(e) => {
          e.stopPropagation();
          onPick(product.slug);
        }}
        data-testid={`${mobile ? 'm-item' : 'shelf-item'}-${product.slug}`}
      >
        <PackArt product={{ slug: product.slug, name: product.name, type: product.type }} />
      </button>
      {/* v5.3 — 식약처 공개 DB(영양성분) 이름 일치 제품만: ✓ 확인 배지. 미등록에는 달지 않는다.
          문구 ‘식약처 DB 확인됨’은 aria-label·title 과 필터 탭·명세 패널 배지·범례에 그대로 보인다. */}
      {verified ? (
        <span className="as-db-badge" data-testid={`${mobile ? 'm' : 'shelf'}-db-badge-${product.slug}`} aria-label={DB_VERIFIED_LABEL} title={DB_VERIFIED_LABEL}>
          ✓
        </span>
      ) : null}
      {!mobile ? (
        <span className="as-shelf-tag">
          <span className="as-shelf-tag-text" aria-hidden="true">
            {no ? <b>{no}</b> : null}
            <span>{short}</span>
          </span>
          <a
            className="as-tag-src"
            href={genrankQuestionUrl(product.quote?.questionSlug ?? product.questions[0] ?? '')}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${product.name} · GenRank 원문 질문 보기 (새 창)`}
            title="GenRank 원문 질문 보기"
            onClick={(e) => e.stopPropagation()}
          >
            원문↗
          </a>
        </span>
      ) : null}
    </div>
  );
}

export function AisleShelf({ products, tabCounts, week, factsByGroup, totals, dbNote, embedded, safetyTotals }: AisleProps) {
  // v5.3 — 기본 탭은 식약처 DB 확인됨(매칭 253개). 아무 제품이나 눌러도 ‘미등록’이 먼저 나오지 않게.
  const [tab, setTab] = useState<ShelfTabKey>(DB_TAB);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [focusedSlug, setFocusedSlug] = useState<string | null>(null);
  const [basketSlugs, setBasketSlugs] = useState<string[]>([]);
  const [sceneSize, setSceneSize] = useState({ w: 0, h: 0 });

  const sceneRef = useRef<HTMLElement | null>(null);

  const searchMode = query.trim().length > 0;
  const isSignatureView = !searchMode && tab === 'featured';
  const showPager = !isSignatureView;

  const activeList = useMemo(() => {
    if (searchMode) return searchProducts(products, query);
    return productsForTab(products, tab);
  }, [products, tab, query, searchMode]);

  const paged = useMemo(() => paginate(activeList, page, PAGE_SIZE), [activeList, page]);
  const safePage = paged.page;

  const focused = useMemo(() => (focusedSlug ? products.find((p) => p.slug === focusedSlug) ?? null : null), [products, focusedSlug]);
  const focusedFact = focused ? factsByGroup[focused.group] : null;

  /* ---------- URL ?p= 동기화 ---------- */
  const syncUrl = useCallback((slug: string | null) => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (slug) url.searchParams.set('p', slug);
    else url.searchParams.delete('p');
    window.history.replaceState(null, '', `${url.pathname}${url.search}`);
  }, []);

  const openFocus = useCallback(
    (slug: string) => {
      setFocusedSlug(slug);
      syncUrl(slug);
    },
    [syncUrl],
  );

  const closeFocus = useCallback(() => {
    setFocusedSlug((prev) => {
      if (prev) syncUrl(null);
      return null;
    });
  }, [syncUrl]);

  /* ---------- 진입 시 ?p= 제품을 그대로 연다 ---------- */
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const slug = sp.get('p');
    if (!slug) return;
    const hit = products.find((p) => p.slug === slug);
    if (!hit) return;
    if (signatureOf(slug)) {
      setTab('featured');
      setFocusedSlug(slug);
      return;
    }
    const t: ShelfTabKey = isDbVerified(hit) ? DB_TAB : hit.group;
    setTab(t);
    const list = productsForTab(products, t);
    const idx = list.findIndex((p) => p.slug === slug);
    setPage(idx >= 0 ? Math.floor(idx / PAGE_SIZE) : 0);
    setFocusedSlug(slug);
  }, [products]);

  /* ---------- 장바구니 상태 ---------- */
  useEffect(() => {
    const sync = () => {
      try {
        setBasketSlugs(readBasket().map((x) => x.slug));
      } catch {
        setBasketSlugs([]);
      }
    };
    sync();
    window.addEventListener(BASKET_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(BASKET_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const toggleBasket = useCallback((p: ShelfProduct) => {
    try {
      const items = readBasket();
      const has = items.some((x) => x.slug === p.slug);
      if (has) removeBasketItem(p.slug);
      else addBasketItem({ slug: p.slug, name: p.name, addedAt: new Date().toISOString(), savedWeek: week });
      setBasketSlugs(readBasket().map((x) => x.slug));
    } catch {
      /* 저장 공간 권한이 막힌 경우 — 기존 장바구니 페이지에서 다시 시도 안내 */
    }
  }, [week]);

  /* ---------- ESC 닫기 ---------- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeFocus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [closeFocus]);

  /* ---------- 무대 크기 측정 → 선반 비율 계산 ---------- */
  useEffect(() => {
    const el = sceneRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setSceneSize({ w: Math.round(r.width), h: Math.round(r.height) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  const changeTab = (key: ShelfTabKey) => {
    setTab(key);
    setPage(0);
    setQuery('');
    closeFocus();
  };

  const changeQuery = (value: string) => {
    setQuery(value);
    setPage(0);
    if (focusedSlug) closeFocus();
  };

  const onSceneClick = (e: React.MouseEvent<HTMLElement>) => {
    if (!focusedSlug) return;
    const t = e.target as Element;
    if (t.closest('.as-pkg') || t.closest('.as-panel') || t.closest('.as-focus-left') || t.closest('.xr-stage') || t.closest('.as-pager')) return;
    closeFocus();
  };

  /* ---------- 데스크톱 시그니처 3단(개념 03과 같은 비율) ---------- */
  const sigScale = sceneSize.h > 0 ? Math.max(0.55, Math.min(1, (sceneSize.h - 52) / 794)) : 1;
  const signatureList = useMemo(() => productsForTab(products, 'featured'), [products]);
  const tier1 = signatureList.filter((p) => signatureOf(p.slug)?.tier === 1);
  const tier2 = signatureList.filter((p) => signatureOf(p.slug)?.tier === 2);
  const tier3 = signatureList.filter((p) => signatureOf(p.slug)?.tier === 3);

  /* ---------- 데스크톱 카테고리/검색 그리드(3단 × 4열, 12개/페이지) ---------- */
  const gridRows = useMemo(() => chunkRows(paged.items, 4), [paged.items]);
  const gridRowScales = gridRows.map((row) => {
    if (!row.length) return 0.8;
    const maxH = Math.max(...row.map((p) => productDims(p).h));
    const maxW = Math.max(...row.map((p) => productDims(p).w));
    if (!sceneSize.w || !sceneSize.h) return Math.max(0.4, Math.min(0.9, 230 / maxH, 250 / maxW));
    const usableH = sceneSize.h - (showPager ? 46 : 0);
    const rowH = (usableH - 44 - 16) / 3;
    const innerH = rowH - 24 - 10;
    const pad = Math.min(84, Math.max(24, sceneSize.w * 0.06));
    const gap = Math.min(72, Math.max(20, sceneSize.w * 0.05));
    const availW = (sceneSize.w - pad * 2 - gap * 3) / 4;
    return Math.max(0.4, Math.min(1, innerH / maxH, (availW - 4) / maxW));
  });

  /* ---------- 모바일 2열 컴팩트 선반 ---------- */
  const mobileItems = isSignatureView ? signatureList : paged.items;
  const mobileRows = useMemo(() => chunkRows(mobileItems, 2), [mobileItems]);
  const mobileScales = mobileRows.map((row) => {
    if (!row.length) return 0.5;
    const maxH = Math.max(...row.map((p) => productDims(p).h));
    const maxW = Math.max(...row.map((p) => productDims(p).w));
    const vw = sceneSize.w || 390;
    const availW = (vw - 24 - 18) / 2;
    return Math.max(0.32, Math.min(0.56, 164 / maxH, (availW - 6) / maxW));
  });

  const basketSet = useMemo(() => new Set(basketSlugs), [basketSlugs]);
  const basketCount = basketSlugs.length;

  const hintText = focused
    ? ''
    : searchMode
      ? `‘${query.trim()}’ 검색 결과 ${activeList.length}개`
      : tab === 'featured'
        ? '제품을 눌러 뒷면을 확인하세요 — 켈로그를 눌러 보세요'
        : `${tabLabel(tab)} ${activeList.length}개 · ${paged.start}–${paged.end} 표시 중`;

  const pagerNote = searchMode
    ? `검색 결과 ${paged.total}개 · ${paged.start}–${paged.end}`
    : `${tabLabel(tab)} ${paged.total}개 · ${paged.start}–${paged.end}`;

  return (
    <div className={`as-root${embedded ? ' as-root--embed' : ''}`} data-testid="aisle-home">
      {embedded ? (
        <header className="v5-shelf-bar" data-testid="shelf-toolbar">
          <div className="v5-tabs" role="tablist" aria-label="제품 묶음">
            {TABS.map((t) => {
              const selected = !searchMode && tab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  className={`v5-tab${selected ? ' is-on' : ''}`}
                  onClick={() => changeTab(t.key)}
                  data-testid={`tab-${t.key}`}
                >
                  {t.label}
                  <span className="n">{tabCounts[t.key]}</span>
                </button>
              );
            })}
          </div>
          <label className="v5-search">
            <SearchIcon />
            <input
              type="search"
              value={query}
              onChange={(e) => changeQuery(e.target.value)}
              placeholder={`${products.length.toLocaleString()}개 제품 검색`}
              aria-label="제품 검색"
              data-testid="shelf-search"
              autoComplete="off"
            />
            {query ? (
              <button type="button" className="v5-search-clear" onClick={() => changeQuery('')} aria-label="검색어 지우기" data-testid="search-clear">
                <ClearIcon />
              </button>
            ) : null}
          </label>
          <Link href="/basket" className="v5-shelf-link" data-testid="hud-basket">
            내 장바구니
            {basketCount > 0 ? <span className="v5-bcount">{basketCount}</span> : null}
          </Link>
        </header>
      ) : null}

      <main
        className={`as-scene${focused ? ' is-focused' : ''}${showPager ? ' has-pager' : ''}`}
        ref={sceneRef}
        onClick={onSceneClick}
        data-testid="shelf-scene"
        data-focused={focusedSlug ?? ''}
        data-tab={searchMode ? 'search' : tab}
        aria-label="매대 — 제품 뒷면 스티커"
      >
        <div className="as-wall" aria-hidden="true" />
        <div className="as-floor" aria-hidden="true" />
        <div className="as-post l" aria-hidden="true" />
        <div className="as-post r" aria-hidden="true" />
        <div className="as-ceiling" aria-hidden="true">
          <div className="as-track" />
          <span className="as-lamp" style={{ left: '22%' }} />
          <span className="as-lamp" style={{ left: '41%' }} />
          <span className="as-lamp" style={{ left: '59%' }} />
          <span className="as-lamp" style={{ left: '78%' }} />
        </div>

        {!focused ? (
          <div className="as-hint" data-testid="shelf-hint">
            <i />
            <span>{hintText}</span>
          </div>
        ) : null}

        {activeList.length === 0 ? (
          <div className="as-empty" data-testid="shelf-empty">
            <b>‘{query.trim()}’에 맞는 제품이 없습니다</b>
            <p>제품 이름이나 브랜드의 일부를 다른 낱말로 검색해 보세요. {products.length}개 제품 엔티티 전체에서 찾습니다.</p>
            <button type="button" className="as-empty-btn" onClick={() => changeTab(DB_TAB)}>
              {DB_VERIFIED_LABEL}으로 돌아가기
            </button>
          </div>
        ) : null}

        {/* ---------- 데스크톱: 시그니처 3단 매대 ---------- */}
        {isSignatureView ? (
          <div className="as-tiers as-tiers--sig" style={{ '--s': sigScale } as React.CSSProperties}>
            {[
              { cls: 't1', items: tier1 },
              { cls: 't2', items: tier2 },
              { cls: 't3', items: tier3 },
            ].map((tier) => (
              <section className={`as-tier ${tier.cls}`} key={tier.cls}>
                <div className="as-row">
                  {tier.items.map((p) => (
                    <ShelfSlot key={p.slug} product={p} ps={sigScale} onPick={openFocus} picked={focusedSlug === p.slug} />
                  ))}
                </div>
                <div className="as-board" />
              </section>
            ))}
          </div>
        ) : (
          <div className="as-tiers as-tiers--grid">
            {[0, 1, 2].map((ri) => {
              const row = gridRows[ri] ?? [];
              const ps = gridRowScales[ri] ?? 0.8;
              return (
                <section className={`as-tier as-tier--grid`} key={ri} data-row={ri}>
                  <div className="as-grid-row">
                    {row.map((p) => (
                      <ShelfSlot key={p.slug} product={p} ps={ps} onPick={openFocus} picked={focusedSlug === p.slug} />
                    ))}
                  </div>
                  <div className="as-board" />
                </section>
              );
            })}
          </div>
        )}

        {/* ---------- 모바일: 2열 컴팩트 선반 ---------- */}
        {mobileItems.length > 0 ? (
          <div className="as-mobile" data-testid="shelf-mobile">
            {mobileRows.map((row, ri) => (
              <div className="as-m-row" key={ri}>
                <div className="as-m-row-items">
                  {row.map((p) => (
                    <ShelfSlot key={p.slug} product={p} ps={mobileScales[ri] ?? 0.5} onPick={openFocus} picked={focusedSlug === p.slug} mobile />
                  ))}
                </div>
                <div className="as-m-board" />
              </div>
            ))}
          </div>
        ) : null}

        {showPager ? (
          <div className="as-pager" data-testid="shelf-pager">
            <span className="as-pager-note">{pagerNote}</span>
            <button type="button" className="as-pg-btn" disabled={safePage <= 0} onClick={() => setPage(safePage - 1)} data-testid="pager-prev">
              이전
            </button>
            <span className="as-pg-count" data-testid="pager-count">
              {safePage + 1} / {paged.pages}
            </span>
            <button type="button" className="as-pg-btn" disabled={safePage >= paged.pages - 1} onClick={() => setPage(safePage + 1)} data-testid="pager-next">
              다음
            </button>
          </div>
        ) : null}

        {/* ---------- 포커스: 피사계 심도 + 중앙 왼쪽 줌인 스펙시먼 + 우측 명세 패널 ---------- */}
        {focused && focusedFact ? (
          <div className="as-focus-layer">
            <div className="as-focus-left" data-testid="focus-specimen">
              <XRayStage
                variant="focus"
                product={focused}
                week={week}
                fact={focusedFact}
                totals={totals}
                labelHref={productPath(focused.slug)}
              />
            </div>
            <SpecPanel
              product={focused}
              fact={focusedFact}
              week={week}
              dbNote={dbNote}
              inBasket={basketSet.has(focused.slug)}
              onToggleBasket={() => toggleBasket(focused)}
              onClose={closeFocus}
              safetyTotals={safetyTotals}
            />
          </div>
        ) : null}
      </main>
    </div>
  );
}
