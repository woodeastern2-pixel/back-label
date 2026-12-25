'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { isDbVerified, searchProducts } from '@/lib/aisle';
import type { ShelfProduct } from '@/lib/snapshot';

export type Review = Record<string, 'short' | 'candidate'>;

function dbLabel(p: ShelfProduct, review: Review) {
  if (isDbVerified(p)) return '식약처 DB 일치';
  if (review[p.slug] === 'candidate') return '이름 확인 필요';
  if (review[p.slug] === 'short') return '짧은 이름';
  return '라벨 확인 필요';
}

/** 검색어는 브라우저 안에서만 처리한다. 비슷한 이름을 자동으로 선택하지 않는다. */
export function HomeSearch({ products, review, onPick }: {
  products: ShelfProduct[];
  review: Review;
  onPick: (p: ShelfProduct) => void;
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [limit, setLimit] = useState(6);
  const form = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  const term = query.trim();
  const matches = useMemo(() => {
    const hits = searchProducts(products, term);
    // 중복·유사 이름이 있어도 검색한 전체 이름을 목록 맨 위로 올린다.
    const exact = hits.findIndex((p) => p.name === term);
    if (exact > 0) hits.unshift(...hits.splice(exact, 1));
    return hits;
  }, [products, term]);

  const choose = (p: ShelfProduct) => {
    setQuery('');
    setOpen(false);
    onPick(p);
  };

  const expanded = open && !!term;
  useEffect(() => {
    if (!expanded) return;
    // 일부 모바일 브라우저는 버튼을 누를 때 입력창의 relatedTarget을 null로 보낸다.
    const dismissOutside = (e: PointerEvent) => {
      if (e.target instanceof Node && !form.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', dismissOutside);
    return () => document.removeEventListener('pointerdown', dismissOutside);
  }, [expanded]);

  return (
    <form
      ref={form}
      className="home-search"
      role="search"
      aria-label="제품 뒷면 바로 비교"
      onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && expanded) {
          e.preventDefault();
          input.current?.focus();
          setOpen(false);
        }
      }}
      onSubmit={(e) => {
        e.preventDefault();
        if (!term) { input.current?.focus(); return; }
        if (matches.length === 1) { choose(matches[0]); return; }
        setOpen(true);
        requestAnimationFrame(() => first.current?.focus());
      }}
    >
      <div className="home-input">
        <svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" fill="none" aria-hidden="true">
          <circle cx="10" cy="10" r="7"/><path d="m15 15 6 6" strokeLinecap="round"/>
        </svg>
        <input
          ref={input}
          type="search"
          data-testid="home-search"
          autoComplete="off"
          aria-label="제품명이나 브랜드 검색"
          placeholder="제품명 또는 브랜드"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setOpen(true); setLimit(6); }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' && matches.length) {
              e.preventDefault();
              setOpen(true);
              requestAnimationFrame(() => first.current?.focus());
            }
          }}
        />
        <button type="submit">찾기</button>
      </div>
      {expanded && (
        <div
          className="home-results"
          data-testid="home-results"
          onKeyDown={(e) => {
            if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
            const items = Array.from(e.currentTarget.querySelectorAll('button'));
            const index = items.findIndex((item) => item === e.target);
            if (index < 0) return;
            e.preventDefault();
            const next = index + (e.key === 'ArrowUp' ? -1 : 1);
            if (next < 0) input.current?.focus();
            else items[next]?.focus();
          }}
        >
          <p role="status">{matches.length
            ? `검색 결과 ${matches.length}개 · 제품을 눌러 비교하세요.`
            : '일치하는 제품이 없어요. 이름을 줄이거나 뒷면을 찍어 보세요.'}</p>
          {!matches.length && <Link href="/scan">뒷면 사진으로 확인하기 →</Link>}
          {matches.slice(0, limit).map((p, i) => (
            <button
              type="button" key={p.slug}
              ref={i === 0 ? first : undefined}
              data-testid={`home-result-${p.slug}`}
              onClick={() => choose(p)}
            >
              <b>{p.name}</b>
              <span>{dbLabel(p, review)} →</span>
            </button>
          ))}
          {matches.length > limit && (
            <button type="button" className="home-more" onClick={() => setLimit(limit + 12)}>더 보기</button>
          )}
        </div>
      )}
    </form>
  );
}
