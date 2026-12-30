import type { Metadata } from 'next';
import { BasketView, type CatalogEntry, type QuestionBaseline } from '@/components/BasketView';
import { snapshot } from '@/lib/snapshot';
import { safetyPin } from '@/lib/safetyPin';
import { SITE_URL } from '@/lib/site';

export const metadata: Metadata = {
  title: '내 장바구니',
  description:
    '뒷면 스티커에서 담은 제품과 내 결정을 모아 보고, 「이번 주 다시 확인」으로 새 GenRank.com 측정 주의 근거 변화를 대조합니다. 결론은 자동으로 바뀌지 않으며 이 브라우저에만 저장됩니다.',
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
  // v8.2 — 기준 주(2026-12-20) 응답에서 제품 엔티티가 붙은 답변 수 (질문별 · 제품별).
  // 재확인에서 ‘이번 주 제품 언급’과 비교할 기준 값이다.
  const entityCounts = new Map<string, Map<string, number>>();
  for (const q of snapshot.questions) {
    const m = new Map<string, number>();
    for (const a of q.answers) {
      for (const e of a.entities) m.set(e.slug, (m.get(e.slug) ?? 0) + 1);
    }
    entityCounts.set(q.slug, m);
  }

  const catalog: Record<string, CatalogEntry> = {};
  for (const p of snapshot.products) {
    const bits: string[] = [];
    if (p.quote) bits.push(`“${p.quote.text.slice(0, 54)}${p.quote.text.length > 54 ? '…' : ''}” — ${p.quote.modelName}`);
    bits.push(`AI 답변에 없는 항목: ${p.missing.length ? p.missing.join('·') : '없음'}`);
    if (p.claims.sugar !== null) bits.push(`당류 ${fmt(p.claims.sugar)}g`);
    const pin = safetyPin(p);
    const n = p.mfds.nutrition;
    const baselineMentions: Record<string, number> = {};
    for (const q of p.questions) baselineMentions[q] = entityCounts.get(q)?.get(p.entitySlug) ?? 0;
    if (p.quote?.questionSlug && baselineMentions[p.quote.questionSlug] === undefined) {
      baselineMentions[p.quote.questionSlug] = entityCounts.get(p.quote.questionSlug)?.get(p.entitySlug) ?? 0;
    }
    catalog[p.slug] = {
      slug: p.slug,
      name: p.name,
      group: p.group,
      line: bits.join(' · '),
      questionSlug: p.quote?.questionSlug ?? p.questions[0],
      confirmed: pin.confirmed,
      scanNeeded: pin.scanNeeded,
      verified: Boolean(n),
      dbSourceDate: n?.sourceDate ?? null,
      dbMatch: n?.match ?? null,
      dbBasis: n?.basis ?? null,
      baselineMentions,
    };
  }

  const questionBaseline: Record<string, QuestionBaseline> = {};
  for (const q of snapshot.questions) {
    questionBaseline[q.slug] = {
      week: q.weekStart,
      answers: q.stats.answers,
      sugar: q.stats.sugarStated,
      kcal: q.stats.kcalStated,
      sodium: q.stats.sodiumStated,
      sweetener: q.stats.sweetenerSpecific,
      origin: q.stats.originStated,
    };
  }

  return (
    <div className="wrap wrap--narrow v5-basket">
      <header className="page-head">
        <p className="kicker">출처: GenRank.com · <time>{snapshot.meta.measuredWeek}</time> 측정</p>
        <h1 className="page-title">우리 집 장바구니</h1>
        <p className="page-lead">
          저장해 둔 내 결정을 그대로 두고, <b>「이번 주 다시 확인」</b>으로 새 GenRank.com 측정 주에서 근거가 달라졌는지만 대조합니다.
          결론은 자동으로 바뀌지 않으며 바뀐 근거를 본 뒤 변경·유지·보류를 직접 저장합니다. 이 브라우저에만 저장됩니다.
        </p>
      </header>
      <BasketView catalog={catalog} week={snapshot.meta.measuredWeek} siteUrl={SITE_URL} questionBaseline={questionBaseline} />
    </div>
  );
}
