import Link from 'next/link';
import type { Metadata } from 'next';
import { snapshot } from '@/lib/snapshot';
import { dbHitCount } from '@/lib/publicDb';
import { productPath } from '@/lib/slug';
import { QuestionSource } from '@/components/QuestionSource';

export const metadata: Metadata = {
  title: `전체 제품 ${snapshot.meta.totals.products.toLocaleString()}개 뒷면 스티커`,
  description: `GenRank.com ${snapshot.meta.measuredWeek} 측정에서 AI가 추천한 제품 엔티티 ${snapshot.meta.totals.products}개. 제품마다 AI 답변 인용과 식약처 공개 DB 대조 결과를 부모 확인 순서대로 봅니다.`,
  alternates: { canonical: '/p' },
  twitter: { card: 'summary_large_image', title: '전체 제품 · 뒷면 스티커', images: ['/api/og?type=catalog'] },
  openGraph: {
    title: '전체 제품 · 뒷면 스티커',
    url: '/p',
    images: [{ url: '/api/og?type=catalog', width: 1200, height: 630, alt: '전체 제품' }],
  },
};

export const dynamic = 'force-static';

function fmt(n: number | null): string {
  if (n === null) return '—';
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);
}

export default function ProductsIndex() {
  return (
    <div className="wrap v5-p-index">
      <header className="page-head">
        <p className="kicker">출처: GenRank.com · <time>{snapshot.meta.measuredWeek}</time> 측정</p>
        <h1 className="page-title">제품 {snapshot.meta.totals.products.toLocaleString()}개의 뒷면 스티커</h1>
        <p className="page-lead">
          제품을 선택해 AI가 빠뜨린 정보와 식약처 자료를 확인하세요. 각 제품의 원문 링크는 해당 제품이 언급된 질문으로 연결됩니다.
        </p>
        <div className="v5-group-links">
          {snapshot.groups.map((g) => (
            <a href={`#${g.key}`} key={g.key}>
              {g.name} ({g.productCount.toLocaleString()})
            </a>
          ))}
        </div>
      </header>

      {snapshot.groupOrder.map((key) => {
        const g = snapshot.groups.find((x) => x.key === key)!;
        const list = snapshot.products.filter((p) => p.groups.includes(key));
        return (
          <section key={key} id={key} className="v5-p-group">
            <h2 className="section-title">
              <span className="idx">{g.name}</span> {list.length.toLocaleString()}개 · 질문 {g.questionCount}개 · 답변 {g.answerCount}개
            </h2>
            <div className="fact-table-wrap" style={{ marginTop: 0 }}>
              <table className="product-table" aria-label={g.name}>
                <thead>
                  <tr>
                    <th>제품</th>
                    <th>AI 언급</th>
                    <th>AI 답변에 없는 항목</th>
                    <th>AI 답변 원문 수치</th>
                    <th>식약처 DB 일치</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((p) => {
                    const c = p.claims;
                    const vals = [
                      c.kcal !== null ? `${fmt(c.kcal)}kcal` : null,
                      c.sugar !== null ? `당류 ${fmt(c.sugar)}g` : null,
                      c.sweeteners.length ? c.sweeteners.join('·') : null,
                    ].filter(Boolean);
                    return (
                      <tr key={p.slug}>
                        <td>
                          <Link className="pname" href={productPath(p.slug)} prefetch={false}>
                            {p.name}
                          </Link>
                          <QuestionSource slug={p.quote?.questionSlug ?? p.questions[0]} label={p.name} compact />
                        </td>
                        <td className="v5-pt-muted" data-label="AI 언급">
                          {p.modelCount}곳 · {p.mentionCount}회
                        </td>
                        <td data-label="빠진 항목">{p.missing.length ? p.missing.join(' · ') : '없음'}</td>
                        <td data-label="AI 원문">{vals.length ? vals.join(' / ') : '—'}</td>
                        <td className="v5-pt-num" data-label="식약처 일치">{dbHitCount(p.mfds) || '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
    </div>
  );
}
