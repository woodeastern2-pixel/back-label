import type { Metadata } from 'next';
import { BasketView, type CatalogEntry } from '@/components/BasketView';
import { snapshot } from '@/lib/snapshot';
import { safetyPin } from '@/lib/safetyPin';
import { SITE_URL } from '@/lib/site';

export const metadata: Metadata = {
  title: '내 장바구니',
  description: '뒷면 스티커에서 담은 제품을 모아 보고, 다음 GenRank.com 측정일(매주 일요일) 리마인더 .ics를 저장합니다. 이 브라우저에만 저장됩니다.',
  alternates: { canonical: '/basket' },
  twitter: { card: 'summary_large_image', title: '우리 집 장바구니 · 뒷면 스티커', images: ['/api/og?type=basket'] },
  openGraph: {
    title: '우리 집 장바구니 · 뒷면 스티커',
    url: '/basket',
    images: [{ url: '/api/og?type=basket', width: 1200, height: 630, alt: '우리 집 장바구니' }],
  },
};

export const dynamic = 'force-static';

function fmt(n: number | null): string {
  if (n === null) return '—';
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);
}

export default function BasketPage() {
  const catalog: Record<string, CatalogEntry> = {};
  for (const p of snapshot.products) {
    const bits: string[] = [];
    if (p.quote) bits.push(`“${p.quote.text.slice(0, 54)}${p.quote.text.length > 54 ? '…' : ''}” — ${p.quote.modelName}`);
    bits.push(`AI 답변에 없는 항목: ${p.missing.length ? p.missing.join('·') : '없음'}`);
    if (p.claims.sugar !== null) bits.push(`당류 ${fmt(p.claims.sugar)}g`);
    const pin = safetyPin(p);
    catalog[p.slug] = {
      slug: p.slug,
      name: p.name,
      group: p.group,
      line: bits.join(' · '),
      questionSlug: p.quote?.questionSlug ?? p.questions[0],
      confirmed: pin.confirmed,
      scanNeeded: pin.scanNeeded,
      verified: Boolean(p.mfds.nutrition),
    };
  }

  return (
    <div className="wrap wrap--narrow v5-basket">
      <header className="page-head">
        <p className="kicker">출처: GenRank.com · <time>{snapshot.meta.measuredWeek}</time> 측정</p>
        <h1 className="page-title">우리 집 장바구니</h1>
        <p className="page-lead">
          장을 볼 때 담아 둔 제품의 뒷면을 다시 찍거나 제품명을 눌러 새 AI 답변을 확인하세요.
          매주 일요일 오전 9시(한국 시간)에 확인하도록 캘린더에 알림을 추가할 수 있습니다.
        </p>
      </header>
      <BasketView catalog={catalog} week={snapshot.meta.measuredWeek} siteUrl={SITE_URL} />
    </div>
  );
}
