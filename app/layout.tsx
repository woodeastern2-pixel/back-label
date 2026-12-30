import type { Metadata, Viewport } from 'next';
import './globals.css';
import './v3.css';
import './v4.css';
import './v5.css';
import './v7.css';
import './v8.css';
import './v8_1.css';
import './v8_2.css';
import './v8_3.css';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE, SITE_URL } from '@/lib/site';
import { snapshot } from '@/lib/snapshot';

const TITLE = `${SITE_NAME} — ${SITE_TAGLINE}`;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: TITLE,
    template: `%s · ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: ['뒷면 스티커', 'AI 추천 간식', '뒷면 라벨', '원재료명', '식품첨가물', '알레르기 유발물질', '영양성분', '어린이 품질인증', 'GenRank', '식약처 공개 DB', '식품안전나라', '아이 간식', '감미료', '원산지', '열량', '2026-12-20'],
  alternates: { canonical: '/' },
  openGraph: {
    title: TITLE,
    description: SITE_DESCRIPTION,
    type: 'website',
    locale: 'ko_KR',
    siteName: SITE_NAME,
    url: '/',
    images: [{ url: '/opengraph-image', width: 1200, height: 630, alt: `${SITE_NAME} — ${SITE_TAGLINE}` }],
  },
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: SITE_DESCRIPTION,
    images: ['/opengraph-image'],
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: '#14533c',
  width: 'device-width',
  initialScale: 1,
};

const JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebApplication',
      '@id': `${SITE_URL}/#app`,
      name: SITE_NAME,
      alternateName: SITE_TAGLINE,
      url: `${SITE_URL}/`,
      description: SITE_DESCRIPTION,
      applicationCategory: 'LifestyleApplication',
      operatingSystem: 'Web',
      inLanguage: 'ko',
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'KRW' },
      about: { '@type': 'Organization', name: 'GenRank.com', url: 'https://www.genrank.com/ko-kr' },
      datePublished: snapshot.meta.measuredWeek,
    },
    {
      '@type': 'Dataset',
      '@id': `${SITE_URL}/facts#dataset`,
      name: `뒷면 스티커 — GenRank.com ${snapshot.meta.measuredWeek} 측정 응답 집계`,
      description: `GenRank.com API v2 실제 응답 ${snapshot.meta.totals.answers}개(질문 ${snapshot.meta.totals.questions}개, 제품 엔티티 ${snapshot.meta.totals.products}개)에서 규칙으로 다시 센 집계`,
      isBasedOn: 'https://www.genrank.com/ko-kr',
      temporalCoverage: snapshot.meta.measuredWeek,
      inLanguage: 'ko',
    },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" data-scroll-behavior="smooth">
      <body>
        <SiteHeader />
        {children}
        <SiteFooter />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      </body>
    </html>
  );
}
