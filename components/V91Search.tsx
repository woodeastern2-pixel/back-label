'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useRef, useState } from 'react';
import { productPath } from '@/lib/slug';

function norm(s: string): string {
  return String(s ?? '').toLowerCase().replace(/\s+/g, '');
}

/**
 * v9.1 「내가 든 제품 찾기」 — AI 답변에 안 나온 제품이라도 이름으로 찾아 식약처 영양정보를 바로 본다.
 * 검색어는 브라우저 안에서만 처리하고(서버 전송 0), 일치하는 제품이 없으면 뒷면 찍기로 안내한다.
 */
export function V91Search({ index }: { index: [string, string][] }) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const term = norm(query.trim());

  const matches = useMemo(() => {
    if (!term) return [];
    return index.filter(([, name]) => norm(name).includes(term)).slice(0, 6);
  }, [index, term]);

  const show = open && !!query.trim();
  const go = (slug: string) => {
    setOpen(false);
    router.push(productPath(slug));
  };

  return (
    <form
      ref={formRef}
      className="v91-search"
      role="search"
      aria-label="내가 든 제품 찾기"
      onSubmit={(e) => {
        e.preventDefault();
        if (!term) {
          inputRef.current?.focus();
          return;
        }
        if (matches.length) go(matches[0][0]);
        else setOpen(true);
      }}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && show) {
          e.preventDefault();
          setOpen(false);
          inputRef.current?.focus();
        }
      }}
    >
      <label className="v91-search-label" htmlFor="v91-search-input">
        내가 든 제품 찾기
      </label>
      <div className="v91-search-row">
        <div className="v91-search-box">
          <svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" fill="none" aria-hidden="true">
            <circle cx="10" cy="10" r="7" />
            <path d="m15 15 6 6" strokeLinecap="round" />
          </svg>
          <input
            ref={inputRef}
            id="v91-search-input"
            type="search"
            data-testid="v91-search-input"
            autoComplete="off"
            enterKeyHint="search"
            placeholder="제품 이름 (예: 구구콘)"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            aria-controls="v91-search-results"
            aria-expanded={show}
          />
        </div>
        <Link href="/scan" className="v91-scan-btn" data-testid="v91-scan">
          <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" fill="none" aria-hidden="true">
            <path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16" strokeLinecap="round" />
            <circle cx="12" cy="12" r="3" />
          </svg>
          뒷면 찍기
        </Link>
      </div>
      {show ? (
        <div className="v91-search-results" id="v91-search-results" data-testid="v91-search-results">
          <p role="status">
            {matches.length
              ? `찾은 제품 ${matches.length}개 — 눌러서 영양정보를 확인하세요.`
              : '일치하는 제품이 없어요. 이름을 줄이거나 뒷면을 찍어 보세요.'}
          </p>
          {matches.length ? (
            <ul>
              {matches.map(([slug, name]) => (
                <li key={slug}>
                  <Link href={productPath(slug)} data-testid={`v91-search-hit-${slug}`} onClick={() => setOpen(false)}>
                    <b>{name}</b>
                    <span>영양정보 보기 →</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Link href="/scan" className="v91-search-fallback">
              뒷면 사진으로 확인하기 →
            </Link>
          )}
        </div>
      ) : null}
    </form>
  );
}
