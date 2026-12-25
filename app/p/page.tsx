import Link from 'next/link';
import type { Metadata } from 'next';
import { snapshot } from '@/lib/snapshot';
import { dbHitCount } from '@/lib/publicDb';
import { productPath } from '@/lib/slug';

export const metadata: Metadata = {
  title: `전체 제품 ${snapshot.meta.totals.products.toLocaleString()}개 뒷면 스티커`,
  description: `GenRank.com ${snapshot.meta.measuredWeek} 측정에서 AI가 추천한 제품 엔티티 ${snapshot.meta.totals.products}개. 제품마다 AI 답변 인용과 식약처 공개 DB 대조 결과를 부모 확인 순서대로 봅니다.`,
  alternates: { canonical: '/p' },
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
        <p className="kicker">전체 제품 · GenRank.com {snapshot.meta.measuredWeek} 측정</p>
        <h1 className="page-title">제품 엔티티 {snapshot.meta.totals.products.toLocaleString()}개의 뒷면 스티커</h1>
        <p className="page-lead">
          GenRank.com이 {snapshot.meta.totals.questions}개 질문의 응답에서 추출한 제품 엔티티 전부입니다. 이름을 누르면 AI 답변 원문과 식약처 공식
          DB를 부모 확인 순서(원재료명·감미료·알레르기·영양성분·원산지·회수·품질인증)대로 나란히 볼 수 있습니다. 수치·감미료는 그 제품 이름이 실제로
          나온 응답 문장에서만 뽑았습니다.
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
              <table className="product-table" style={{ minWidth: 640 }}>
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
                          <Link className="pname" href={productPath(p.slug)}>
                            {p.name}
                          </Link>
                        </td>
                        <td className="v5-pt-muted">
                          {p.modelCount}곳 · {p.mentionCount}회
                        </td>
                        <td>{p.missing.length ? p.missing.join(' · ') : '없음'}</td>
                        <td>{vals.length ? vals.join(' / ') : '—'}</td>
                        <td className="v5-pt-num">{dbHitCount(p.mfds) || '—'}</td>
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
