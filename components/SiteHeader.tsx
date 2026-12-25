'use client';

import Link from 'next/link';
import '@/app/checks.css';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { BASKET_EVENT, readBasket } from '@/lib/basket';

export function LogoMark() {
  return (
    <svg className="logo-mark" viewBox="0 0 28 28" aria-hidden="true" focusable="false">
      <rect x="1" y="1" width="26" height="26" rx="7" fill="#14533C" />
      <rect x="6" y="6.5" width="10" height="15" rx="2.5" fill="#E9F2EE" />
      <path d="M9.2 11h3.8M9.2 14h3.8" stroke="#14533C" strokeWidth="1.3" strokeLinecap="round" />
      <rect x="12" y="6.5" width="10" height="15" rx="2.5" fill="#C9352B" stroke="#14533C" strokeWidth="1.4" />
      <path d="M15.2 11h3.8M15.2 14h3.8M15.2 17h2.2" stroke="#FFFFFF" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

type NavDef = { href: string; label: string; testid?: string };

const NAV: NavDef[] = [
  { href: '/scan', label: '뒷면 찍기', testid: 'nav-scan' },
  { href: '/facts', label: '찾아낸 사실', testid: 'nav-facts' },
  { href: '/p', label: '전체 제품', testid: 'nav-products' },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [count, setCount] = useState(0);

  useEffect(() => {
    const sync = () => {
      try {
        setCount(readBasket().length);
      } catch {
        setCount(0);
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

  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link href="/" className="logo" aria-label="뒷면 스티커 홈">
          <LogoMark />
          <span className="logo-text">뒷면 스티커</span>
        </Link>
        <a className="site-source" href="https://www.genrank.com/ko-kr" target="_blank" rel="noopener noreferrer">
          출처: GenRank.com
        </a>
        <nav className="nav" aria-label="주 메뉴">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="nav-link" aria-current={pathname === n.href || pathname.startsWith(`${n.href}/`) ? 'page' : undefined} data-testid={n.testid}>
              {n.label}
            </Link>
          ))}
          <Link href="/basket" className="nav-link" aria-current={pathname === '/basket' ? 'page' : undefined}>
            장바구니
            {count > 0 ? (
              <span className="nav-count" data-testid="basket-count">
                {count}
              </span>
            ) : null}
          </Link>
        </nav>
      </div>
    </header>
  );
}
