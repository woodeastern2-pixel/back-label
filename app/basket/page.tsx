import type { Metadata } from 'next';
import { BasketView, type CatalogEntry } from '@/components/BasketView';
import { snapshot } from '@/lib/snapshot';
import { SITE_URL } from '@/lib/site';

export const metadata: Metadata = {
  title: '내 장바구니',
  description: '뒷면 스티커에서 담은 제품을 모아 보고, 다음 GenRank.com 측정일(매주 일요일) 리마인더 .ics를 저장합니다. 이 브라우저에만 저장됩니다.',
  alternates: { canonical: '/basket' },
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
    catalog[p.slug] = { slug: p.slug, name: p.name, group: p.group, line: bits.join(' · ') };
  }

  return (
    <div className="wrap wrap--narrow v5-basket">
      <header className="page-head">
        <p className="kicker">내 장바구니 · 측정 주 {snapshot.meta.measuredWeek}</p>
        <h1 className="page-title">우리 집 장바구니</h1>
        <p className="page-lead">
          담아 둔 제품의 앞면 인용과 뒷면 판정을 한곳에서 봅니다. 다음 GenRank.com 측정 주({snapshot.meta.nextExpectedWeek})가
          시작되면 다시 확인하라는 주간 리마인더를 캘린더(.ics)로 저장할 수 있습니다.
        </p>
      </header>
      <BasketView catalog={catalog} nextWeek={snapshot.meta.nextExpectedWeek} week={snapshot.meta.measuredWeek} siteUrl={SITE_URL} />
    </div>
  );
}
