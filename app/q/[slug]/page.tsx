import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LiveDiscovery } from '@/components/LiveDiscovery';
import { buildDiscoveryInitial } from '@/lib/liveDiscovery';
import { getQuestion, snapshot, toShelfProduct } from '@/lib/snapshot';
import { SWEETENER_NAMES } from '@/lib/detect';
import { decodeSlugParam, genrankQuestionUrl, productPath } from '@/lib/slug';
import type { Question } from '@/lib/types';
import { GROUP_NAME } from '@/lib/aisle';

export const dynamicParams = true;

/**
 * v5.3.1 — 질문 페이지도 주문형(서버리스) 렌더다.
 * 57개를 정적으로 미리 그리면 Amplify Gen3 Edge 라우팅 규칙에 2,200~4,000자가 넘는 정규식 묶음이 생겨
 * "Routing rules contain 4 rule(s) the edge would not serve" 로 배포가 거절된다(규칙 길이 한도).
 */
export function generateStaticParams() {
  return [];
}

const GROUP_LABEL: Record<string, string> = GROUP_NAME;

function qDescription(q: Question): string {
  const s = q.stats;
  return `GenRank.com ${snapshot.meta.measuredWeek} 측정 · “${q.text}” AI 6곳 답변 ${s.answers}개 원문. 열량 수치 ${s.kcalStated}, 당류 g ${s.sugarStated}, 원산지 ${s.originStated}, 감미료 이름 ${s.sweetenerSpecific}, 감미료 언급 없음 ${s.sweetenerNone}(${s.sweetenerNonePct}%).`;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const q = getQuestion(slug);
  if (!q) return { title: '질문을 찾지 못했습니다', robots: { index: false } };
  const og = `/api/og?type=question&slug=${encodeURIComponent(q.slug)}`;
  return {
    title: `“${q.text}” — AI 6곳 답변 대조`,
    description: qDescription(q),
    alternates: { canonical: `/q/${encodeURIComponent(q.slug)}` },
    openGraph: { url: `/q/${encodeURIComponent(q.slug)}`, title: `“${q.text}” · 뒷면 스티커`, description: qDescription(q), images: [{ url: og, width: 1200, height: 630, alt: q.text }] },
    twitter: { card: 'summary_large_image', title: `“${q.text}” · 뒷면 스티커`, description: qDescription(q), images: [og] },
  };
}

function displayText(raw: string): string {
  return String(raw ?? '')
    .replace(/\[([^\]]*)\]\((?:https?:\/\/|\/)[^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\[강조 표시 (?:시작|끝)\]/g, '')
    .replace(/\*\*|__|`/g, '')
    .replace(/\r/g, '');
}

const SWEET_ALT = SWEETENER_NAMES.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
const HL_SOURCE = `(\\d[\\d,]*(?:\\.\\d+)?\\s*(?:kcal|킬로칼로리))|(당류[^\\n0-9]{0,12}?\\d+(?:\\.\\d+)?\\s*g(?![a-zA-Z%]))|(${SWEET_ALT}|감미료|대체당|인공당|당알코올)|(원산지)`;

/** 원문에서 규칙에 걸린 부분을 형광펜처럼 표시한다. (열량 노랑 · 당류 빨강 · 감미료 주황 · 원산지 초록) */
function Highlighted({ raw }: { raw: string }) {
  const text = displayText(raw);
  const re = new RegExp(HL_SOURCE, 'gi');
  const parts: React.ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  let key = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const cls = m[1] ? 'k' : m[2] ? 's' : m[3] ? 'w' : 'o';
    parts.push(
      <mark key={key++} className={cls}>
        {m[0]}
      </mark>,
    );
    last = m.index + m[0].length;
    if (m[0].length === 0) re.lastIndex += 1;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}

function fmt(n: number | null): string {
  if (n === null) return '—';
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);
}

export default async function QuestionPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const q = getQuestion(decodeSlugParam(slug));
  if (!q) notFound();
  const s = q.stats;
  // 같은 질문에서 AI가 추천한 제품 중 식약처 DB 확인이 된 것 상위 3개 — AI가 한 말 vs 식약처 공식값 나란히
  const pinProducts = q.productSlugs
    .map((slug) => snapshot.products.find((p) => p.slug === slug))
    .filter((p): p is NonNullable<typeof p> => Boolean(p) && Boolean(p!.mfds.nutrition))
    .slice(0, 3)
    .map(toShelfProduct);

  return (
    <div className="wrap v5-q">
      <header className="page-head">
        <p className="crumb" style={{ marginBottom: 8 }}>
          <Link href="/">뒷면 스티커</Link> / <Link href="/facts">찾아낸 사실</Link> / {GROUP_LABEL[q.group]}
          {q.categoryName ? ` · ${q.categoryName}` : ''}
        </p>
        <h1 className="page-title">“{q.text}”</h1>
        <p className="page-lead">
          출처: GenRank.com · {snapshot.meta.measuredWeek} 측정 · AI {q.answers.length}곳의 응답 원문 전문입니다. 노란 형광펜은 열량(kcal),
          분홍 형광펜은 당류 g, 주황은 감미료, 초록은 ‘원산지’ — 아래 숫자는 이 원문에서 규칙으로 다시 센 값입니다.{' '}
          <a href={genrankQuestionUrl(q.slug)} target="_blank" rel="noopener noreferrer" style={{ fontWeight: 700, textDecoration: 'underline' }}>
            GenRank 원문 질문 보기 ↗
          </a>
        </p>
      </header>

      <LiveDiscovery
        questionSlug={q.slug}
        questionText={q.text}
        genrankUrl={genrankQuestionUrl(q.slug)}
        week={snapshot.meta.measuredWeek}
        initial={buildDiscoveryInitial(q)}
        fallback={{
          answers: s.answers,
          kcal: s.kcalStated,
          sugar: s.sugarStated,
          sodium: s.sodiumStated,
          sweetener: s.sweetenerSpecific,
          origin: s.originStated,
        }}
        pinProducts={pinProducts}
      />
      <h2 className="section-title">기준 주 {q.weekStart} 응답 분석</h2>
      <div className="stat-strip" data-testid="q-stats">
        <span className="s">
          <b>{s.answers}</b>
          <span>답변</span>
        </span>
        <span className="s">
          <b>{s.kcalStated}</b>
          <span>열량 수치</span>
        </span>
        <span className="s">
          <b>{s.sugarStated}</b>
          <span>당류 g</span>
        </span>
        <span className="s">
          <b>{s.sodiumStated}</b>
          <span>나트륨 mg</span>
        </span>
        <span className="s">
          <b>{s.originStated}</b>
          <span>원산지</span>
        </span>
        <span className="s">
          <b>{s.countryStated}</b>
          <span>나라 이름</span>
        </span>
        <span className="s">
          <b>{s.sweetenerSpecific}</b>
          <span>감미료 이름</span>
        </span>
        <span className="s">
          <b>{s.sweetenerGenericOnly}</b>
          <span>뭉뚱그림</span>
        </span>
        <span className="s">
          <b>{s.sweetenerNone}</b>
          <span>언급 없음 ({s.sweetenerNonePct}%)</span>
        </span>
      </div>

      <h2 className="section-title">
        <span className="idx">답변</span> AI {q.answers.length}곳 응답 원문
      </h2>
      {q.answers.map((a, i) => (
        <article className="answer-card" key={`${a.modelId}-${i}`} data-testid="answer-card">
          <div className="answer-head">
            <div className="who">
              {a.modelName}
              <small>{a.provider}</small>
            </div>
            <div className="answer-flags">
              {a.analysis.kcal.length > 0 ? <span className="chip chip--ochre">열량 {a.analysis.kcal.map(fmt).join('/')}kcal</span> : <span className="chip">열량 누락</span>}
              {a.analysis.sugar.length > 0 ? <span className="chip chip--red">당류 {a.analysis.sugar.map(fmt).join('/')}g</span> : null}
              {a.analysis.sodium.length > 0 ? <span className="chip">나트륨 {a.analysis.sodium.map((n) => n.toLocaleString()).join('/')}mg</span> : null}
              {a.analysis.sweeteners.length > 0 ? (
                a.analysis.sweeteners.map((sw) => (
                  <span className="chip chip--ochre" key={sw}>
                    {sw}
                  </span>
                ))
              ) : a.analysis.genericSweetener ? (
                <span className="chip">감미료 뭉뚱그림</span>
              ) : (
                <span className="chip">감미료 언급 없음</span>
              )}
              {a.analysis.origin ? <span className="chip chip--green">원산지 언급</span> : <span className="chip">원산지 누락</span>}
            </div>
          </div>
          <div className="answer-body">
            <Highlighted raw={a.text} />
          </div>
          {a.citations.length > 0 ? (
            <div className="answer-cites">
              인용 {a.citations.length}건:{' '}
              {a.citations.slice(0, 4).map((c, j) => (
                <span key={j}>
                  {j > 0 ? ' · ' : ''}
                  <a href={c.url} target="_blank" rel="noopener noreferrer">
                    {c.domain ?? `출처 ${j + 1}`}
                  </a>
                </span>
              ))}
              {a.citations.length > 4 ? ` 외 ${a.citations.length - 4}건` : ''}
            </div>
          ) : null}
        </article>
      ))}

      <h2 className="section-title">
        <span className="idx">제품</span> 이 질문 답변에 나온 제품 {q.productSlugs.length}개
      </h2>
      <ul className="product-chips" data-testid="q-products">
        {q.productSlugs.map((ps) => {
          const p = snapshot.products.find((x) => x.slug === ps);
          if (!p) return null;
          return (
            <li key={ps}>
              <Link href={productPath(ps)} prefetch={false}>
                {p.name}
                <span className="m">{p.mentionCount}</span>
              </Link>
            </li>
          );
        })}
      </ul>

      <p className="v5-back-link">
        <Link href="/facts" style={{ fontWeight: 700, textDecoration: 'underline' }}>
          ← 찾아낸 사실로
        </Link>{' '}
        ·{' '}
        <Link href="/" style={{ fontWeight: 700, textDecoration: 'underline' }}>
          뒷면 스티커 홈으로
        </Link>
      </p>
    </div>
  );
}
