import type { Metadata } from 'next';
import { BasketView, type CatalogEntry, type QuestionBaseline } from '@/components/BasketView';
import { snapshot } from '@/lib/snapshot';
import { safetyPin } from '@/lib/safetyPin';
import { nutritionKcalText, nutritionSugarText } from '@/lib/publicDb';
import { SITE_URL } from '@/lib/site';
import './basket.css';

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
  // 질문별 답변 번호만 전달한다. 개별 언급이 같아도 두 제품의 동시 언급은 달라질 수 있다.
  const entityRows = new Map<string, Map<string, number[]>>();
  for (const q of snapshot.questions) {
    const m = new Map<string, number[]>();
    for (const [index, a] of q.answers.entries()) {
      for (const slug of new Set(a.entities.map((e) => e.slug))) {
        m.set(slug, [...(m.get(slug) ?? []), index]);
      }
    }
    entityRows.set(q.slug, m);
  }

  const catalog: Record<string, CatalogEntry> = {};
  for (const p of snapshot.products) {
    const bits: string[] = [];
    if (p.quote) bits.push(`“${p.quote.text.slice(0, 54)}${p.quote.text.length > 54 ? '…' : ''}” — ${p.quote.modelName}`);
    bits.push(`AI 답변에 없는 항목: ${p.missing.length ? p.missing.join('·') : '없음'}`);
    if (p.claims.sugar !== null) bits.push(`당류 ${fmt(p.claims.sugar)}g`);
    const pin = safetyPin(p);
    const n = p.mfds.nutrition;
    const baselineRows = Object.fromEntries(p.questions.map(q => [q, entityRows.get(q)?.get(p.entitySlug) ?? []]));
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
      ...(n?.match === 'exact' ? { values: { sugar: nutritionSugarText(n), kcal: nutritionKcalText(n) } } : {}),
      baselineRows,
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
    <div className="wrap wrap--narrow v5-basket basket83">
      <header className="page-head">
        <p className="kicker">출처: GenRank.com · <time>{snapshot.meta.measuredWeek}</time> 측정</p>
        <h1 className="page-title">우리 집 장바구니</h1>
        <p className="page-lead">
          <b>이번 주 다시 확인</b>을 누르면 같은 질문에서 내가 고른 기준을 다시 살펴봐요. 저장한 결정과 영양값은 그대로예요.
        </p>
      </header>
      <noscript>이 브라우저에 저장한 결정과 이유를 보려면 자바스크립트를 켜 주세요. <a href="/">기준 주 비교로 돌아가기</a></noscript>
      <BasketView catalog={catalog} week={snapshot.meta.measuredWeek} siteUrl={SITE_URL} questionBaseline={questionBaseline} />
    </div>
  );
}
