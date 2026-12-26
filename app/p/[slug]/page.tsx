import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LiveDiscovery } from '@/components/LiveDiscovery';
import { buildDiscoveryInitial } from '@/lib/liveDiscovery';
import { ProductLive } from '@/components/ProductLive';
import { QuestionSource } from '@/components/QuestionSource';
import { SaveProduct } from '@/components/SaveProduct';
import { XRayStage } from '@/components/XRayStage';
import { getProduct, snapshot, toShelfProduct } from '@/lib/snapshot';
import { decodeSlugParam, genrankQuestionUrl, productPath, questionPath, scanPath } from '@/lib/slug';
import { SAFETY_NOTICE, SITE_URL } from '@/lib/site';
import { dbNoteFrom, factLineFor, groupName, kindLabel } from '@/lib/aisle';
import { nutritionBaseLine, nutritionSummaryText, recallHitLine, certHitLine, blockedHitLine } from '@/lib/publicDb';
import {
  PARENT_CHECK_SOURCES,
  aiAllergenLine,
  aiNutrients,
  aiOriginLine,
  aiSweetenerLine,
  dbAdditiveLine,
  dbAllergenLine,
  dbBasis,
  dbNutrients,
  dbOriginLine,
  missingEvidence,
  mentionedEvidence,
  nutritionBasisNote,
  safetySummary,
  type SafetyTotals,
} from '@/lib/parentCheck';
import type { Product } from '@/lib/types';

/**
 * v5.3.1 — 제품 페이지는 전부 주문형(서버리스) 렌더다.
 * (이유: AWS Amplify Gen3 Edge 는 라우팅 규칙의 URI 에 한글을 받지 않고(220개 규칙 거절), 라우트 설정도 409,600바이트가 한도.
 *  1,413개 제품을 정적으로 미리 그리면 4,515라우트 ≈ 1.04MB + 한글 targetUri → 배포 거절.
 *  같은 URL·같은 내용으로 첫 요청 때 서버리스에서 렌더해 보여 준다.)
 */
export const dynamicParams = true;

export function generateStaticParams() {
  return [];
}

function fmt(n: number | null): string {
  if (n === null) return '—';
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);
}

function productDescription(p: Product): string {
  const c = p.claims;
  const bits: string[] = [];
  bits.push(`AI 답변: ${p.quote ? `“${p.quote.text.slice(0, 70)}”` : '설명 문장 없음'}`);
  bits.push(`AI 답변에 없는 항목: ${p.missing.length ? p.missing.join('·') : '없음'}`);
  if (c.sugar !== null) bits.push(`AI 원문 당류 ${fmt(c.sugar)}g`);
  if (c.kcal !== null) bits.push(`열량 ${fmt(c.kcal)}kcal`);
  if (p.mfds.nutrition) bits.push(`식약처 공개 DB: ${nutritionSummaryText(p.mfds.nutrition)} (${p.mfds.nutrition.basis} 기준)`);
  bits.push('부모 확인 순서 5단(원재료명·감미료·알레르기·영양성분·원산지·회수·품질인증)으로 AI 답변과 식약처 공식 DB를 나란히 대조');
  return `${p.name} — ${bits.join(' · ')}. GenRank.com ${snapshot.meta.measuredWeek} 측정 응답 기준.`;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = getProduct(slug);
  if (!p) {
    return { title: '찾는 제품이 스냅샷에 없습니다', robots: { index: false } };
  }
  const title = `${p.name} 뒷면 스티커`;
  const desc = productDescription(p);
  const og = `/api/og?type=product&slug=${encodeURIComponent(p.slug)}`;
  return {
    title,
    description: desc,
    alternates: { canonical: productPath(p.slug) },
    openGraph: { title: `${title} · 뒷면 스티커`, description: desc, url: productPath(p.slug), images: [{ url: og, width: 1200, height: 630, alt: `${p.name} 뒷면 스티커` }] },
    twitter: { card: 'summary_large_image', title: `${title} · 뒷면 스티커`, description: desc, images: [og] },
  };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = getProduct(decodeSlugParam(slug));
  if (!p) notFound();
  const shelf = toShelfProduct(p);
  const mentionQuestions = [...new Set(p.mentions.map((m) => m.questionSlug))];
  const base = SITE_URL;
  const fact = factLineFor(p.group, snapshot.facts[p.group].stats);
  const db = dbNoteFrom(snapshot.mfds);
  const totals = {
    models: snapshot.meta.totals.models,
    questions: snapshot.meta.totals.questions,
    answers: snapshot.meta.totals.answers,
  };
  const ep = snapshot.mfds.endpoints;
  const safetyTotals: SafetyTotals = {
    recall: ep.I0490?.rowsFetched ?? 398,
    cert: ep.I0080?.rowsFetched ?? 540,
    blocked: ep.I2715?.rowsFetched ?? 5479,
  };

  const nut = p.mfds.nutrition;
  const ai = aiNutrients(p);
  const dbt = dbNutrients(p);
  const basis = dbBasis(p);
  const sweet = aiSweetenerLine(p);
  const dbtAdditive = dbAdditiveLine();
  const aiAllergen = aiAllergenLine();
  const dbtAllergen = dbAllergenLine();
  const aiOrigin = aiOriginLine(p);
  const dbtOrigin = dbOriginLine(p);
  const safety = safetySummary(p, safetyTotals);

  // v5.1 — 실제 질문(GenRank 원문 링크·측정일) + AI 답변에 없는 항목 요약 + 단위 기준 안내
  const quoteSlug = p.quote?.questionSlug ?? p.questions[0] ?? '';
  const quoteQuestion = snapshot.questions.find((q) => q.slug === quoteSlug) ?? null;
  const questionText = p.quote?.questionText ?? quoteQuestion?.text ?? (p.questionCount ? `질문 ${p.questionCount}개` : '질문 원문 없음');
  const genrankUrl = quoteQuestion?.genrankUrl ?? genrankQuestionUrl(quoteSlug);
  const missingText = missingEvidence(shelf).join(' · ') || '없음';
  const mentionedText = mentionedEvidence(shelf).join(' · ');
  const basisNote = nutritionBasisNote(shelf);
  const genrankDate = quoteQuestion?.weekStart ?? snapshot.meta.measuredWeek;

  const stepSources = PARENT_CHECK_SOURCES;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: '뒷면 스티커', item: `${base}/` },
      { '@type': 'ListItem', position: 2, name: '전체 제품', item: `${base}/p` },
      { '@type': 'ListItem', position: 3, name: p.name, item: `${base}${productPath(p.slug)}` },
    ],
  };

  return (
    <div className="v5-product" data-testid="v5-product">
      <header className="v5-pd-hero">
        <div className="v5-pd-inner">
          <p className="v5-crumb">
            <Link href="/">뒷면 스티커</Link> / <Link href="/p">전체 제품</Link> / {p.name}
          </p>
          <p className="v5-pd-kicker">
            {groupName(p.group)} · {kindLabel(p)} · AI {p.modelCount}곳 · 질문{' '}
            {p.questionCount}개
          </p>
          <h1 className="v5-pd-title">{p.name}</h1>
          <ProductLive
            productSlug={p.slug}
            productName={p.name}
            questionSlug={quoteSlug}
            questionText={questionText}
            genrankUrl={genrankUrl}
            quoteText={p.quote?.text ?? null}
            quoteModel={p.quote?.modelName ?? null}
            week={snapshot.meta.measuredWeek}
            genrankDate={genrankDate}
            missingText={missingText}
            mentionedText={mentionedText}
            questionCount={p.questionCount}
            modelCount={p.modelCount}
          />
          <div className="v5-pd-actions">
            <a href="#parent-order" className="v5-hero-link">식약처 자료 확인 ↓</a>
            <Link href={scanPath(p.slug)} className="v5-cta" data-testid="product-scan">이 제품 뒷면 찍기</Link>
            <SaveProduct slug={p.slug} name={p.name} week={snapshot.meta.measuredWeek} />
          </div>
          <ul className="v5-pd-tags">
            <li className={nut ? 'is-db-on' : 'is-db-off'} data-testid="product-db-badge">
              {nut ? '식약처 DB 확인됨' : '식약처 DB 미등록'}
            </li>
            <li>기준 자료 {genrankDate} · AI 언급 {p.mentionCount}회</li>
          </ul>
        </div>
      </header>

      <div className="v5-wrap">
        {quoteSlug ? (
          <LiveDiscovery
            questionSlug={quoteSlug}
            questionText={questionText}
            genrankUrl={genrankUrl}
            week={snapshot.meta.measuredWeek}
            initial={quoteQuestion ? buildDiscoveryInitial(quoteQuestion) : null}
            fallback={{
              answers: quoteQuestion?.stats.answers ?? snapshot.meta.totals.answers,
              kcal: quoteQuestion?.stats.kcalStated ?? 0,
              sugar: quoteQuestion?.stats.sugarStated ?? 0,
              sodium: quoteQuestion?.stats.sodiumStated ?? 0,
              sweetener: quoteQuestion?.stats.sweetenerSpecific ?? 0,
              origin: quoteQuestion?.stats.originStated ?? 0,
            }}
            pinProducts={[shelf]}
            productSlug={p.slug}
            compact
          />
        ) : null}

        {/* ============ 부모 확인 순서 5단 ============ */}
        <section id="parent-order" className="v5-pd-order" data-testid="parent-order" aria-labelledby="v5-order-title">
          <h2 className="v5-section-title" id="v5-order-title">
            부모 확인 순서 5단 — AI 답변과 식약처 공식 DB
          </h2>
          <p className="v5-section-sub">
            국내 학부모 조사에서 실제로 먼저 확인하는 순서 그대로입니다. ① 원재료명·주원료 → ② 식품첨가물·감미료 → ③ 알레르기 유발물질 19종 →
            ④ 영양성분 → ⑤ 원산지·회수 이력·어린이 품질인증. 데이터에 없는 항목은 지어내지 않고 그대로 밝힙니다.
          </p>

          <ol className="v5-order-list">
            {/* ① 원재료명 · 주원료 */}
            <li className="v5-order-card" data-step="1">
              <div className="v5-oc-head">
                <span className="v5-oc-no">1</span>
                <div>
                  <h3>{stepSources[0].label}</h3>
                  <p className="v5-oc-stat">
                    {stepSources[0].stat} · <span>{stepSources[0].source}</span>
                  </p>
                </div>
              </div>
              <div className="v5-oc-pair">
                <div className="is-miss">
                  <span>AI 답변 원문</span>
                  <b>답변에 없음</b>
                </div>
                <div className="is-miss">
                  <span>식약처 공개 DB</span>
                  <b>공개 필드 없음 — 라벨 원재료명에서 확인</b>
                </div>
              </div>
              <p className="v5-oc-note">
                AI 답변과 식약처 영양성분 DB에는 원재료명 필드가 없어요. <Link href="/scan">뒷면 라벨을 찍으면</Link> OCR로 읽은 원재료명 줄을
                이 자리에 그대로 보여 드립니다. 못 읽으면 ‘직접 입력 필요’로 둡니다.
              </p>
            </li>

            {/* ② 식품첨가물 · 감미료 */}
            <li className="v5-order-card" data-step="2">
              <div className="v5-oc-head">
                <span className="v5-oc-no">2</span>
                <div>
                  <h3>{stepSources[1].label}</h3>
                  <p className="v5-oc-stat">
                    {stepSources[1].stat} · <span>{stepSources[1].source}</span>
                  </p>
                </div>
              </div>
              <div className="v5-oc-pair">
                <div className={sweet.missing ? 'is-miss' : 'is-ok'}>
                  <span>AI 답변 원문</span>
                  <b>{sweet.text}</b>
                </div>
                <div className="is-miss">
                  <span>식약처 공개 DB</span>
                  <b>{dbtAdditive.text}</b>
                </div>
              </div>
              <p className="v5-oc-note">
                감미료와 식품첨가물은 원재료명 표시 정보라 공개 영양성분 필드에는 없어요(대조 불가). AI가 이름을 댔으면 그 이름을, 답변에 없으면
                ‘답변에 없음’으로 적습니다.
              </p>
            </li>

            {/* ③ 알레르기 유발물질 19종 · 혼입 주의 */}
            <li className="v5-order-card" data-step="3">
              <div className="v5-oc-head">
                <span className="v5-oc-no">3</span>
                <div>
                  <h3>{stepSources[2].label}</h3>
                  <p className="v5-oc-stat">
                    {stepSources[2].stat} · <span>{stepSources[2].source}</span>
                  </p>
                </div>
              </div>
              <div className="v5-oc-pair">
                <div className={aiAllergen.missing ? 'is-miss' : 'is-ok'}>
                  <span>AI 답변 원문</span>
                  <b>{aiAllergen.text}</b>
                </div>
                <div className="is-miss">
                  <span>식약처 공개 DB</span>
                  <b>{dbtAllergen.text}</b>
                </div>
              </div>
              <p className="v5-oc-note">
                알레르기 유발물질 19종(난류·우유·메밀·땅콩·대두·밀·고등어·게·새우·돼지고기·복숭아·토마토·아황산류·호두·닭고기·쇠고기·오징어·조개류·잣)과
                ‘같은 제조시설에서 제조’ 혼입 주의 문구는 포장 뒷면 표시에서 확인해야 합니다.
              </p>
            </li>

            {/* ④ 영양성분 */}
            <li className="v5-order-card v5-oc-card--nutrition" data-step="4">
              <div className="v5-oc-head">
                <span className="v5-oc-no">4</span>
                <div>
                  <h3>{stepSources[3].label}</h3>
                  <p className="v5-oc-stat">
                    {stepSources[3].stat} · <span>{stepSources[3].source}</span>
                  </p>
                </div>
              </div>
              <div className="v5-nut-grid" data-testid="nutrition-compare">
                {[
                  { k: '열량', unit: 'kcal', db: dbt.kcal, ai: ai.kcal, testid: 'kcal' },
                  { k: '당류', unit: 'g', db: dbt.sugar, ai: ai.sugar, testid: 'sugar' },
                  { k: '나트륨', unit: 'mg', db: dbt.sodium, ai: ai.sodium, testid: 'sodium' },
                ].map((row) => (
                  <div className="v5-nut-cell" key={row.k} data-testid={`nut-${row.testid}`}>
                    <span className="v5-nut-k">{row.k}</span>
                    <b className={`v5-nut-db${row.db?.includes('~') ? ' is-range' : ''}`} data-testid={`nut-db-${row.testid}`}>
                      {row.db ?? '—'}
                      <small>{row.db ? row.unit : ''}</small>
                    </b>
                    <span className="v5-nut-src">식약처 공식 DB{basis ? ` · ${basis} 기준` : ''}</span>
                    <span className={`v5-nut-ai${row.ai === null ? ' is-miss' : ''}`} data-testid={`nut-ai-${row.testid}`}>
                      AI 답변 원문: <b>{row.ai === null ? '답변에 없음' : `${row.ai}${row.unit}`}</b>
                    </span>
                  </div>
                ))}
              </div>
              {basisNote ? (
                <p className="v5-nut-basis" data-testid="nut-basis">
                  기준 안내 — {basisNote}
                </p>
              ) : null}
              <p className="v5-oc-note">
                {nut
                  ? `${nutritionBaseLine(nut)} · 같은 이름 공식 행이 여러 건이면 값이 달라 최솟값~최댓값으로 적습니다. 숫자는 환산하지 않고 그대로 옮겼습니다.`
                  : '식약처 공개 DB 공식 영양성분 행과 이름이 일치하지 않아 수치를 비워 두었습니다(지어내지 않음).'}
              </p>
            </li>

            {/* ⑤ 원산지 · 회수 이력 · 어린이 품질인증 */}
            <li className="v5-order-card" data-step="5">
              <div className="v5-oc-head">
                <span className="v5-oc-no">5</span>
                <div>
                  <h3>{stepSources[4].label}</h3>
                  <p className="v5-oc-stat">
                    {stepSources[4].stat} · <span>{stepSources[4].source}</span>
                  </p>
                </div>
              </div>
              <div className="v5-safety-grid" data-testid="safety-compare">
                <div className="v5-safety-cell">
                  <span>원산지 · AI 답변</span>
                  <b className={aiOrigin.missing ? 'is-miss' : 'is-ok'}>{aiOrigin.text}</b>
                </div>
                <div className="v5-safety-cell">
                  <span>원산지 · 식약처 DB</span>
                  <b className={dbtOrigin.missing ? 'is-miss' : 'is-ok'}>{dbtOrigin.text}</b>
                </div>
                <div className="v5-safety-cell">
                  <span>회수·판매중지 (I0490)</span>
                  <b className={safety.recall > 0 ? 'is-warn' : 'is-ok'}>{safety.recall > 0 ? `일치 ${safety.recall}건` : '일치 없음'}</b>
                  <em>{safety.recallTotal}건 전수 대조</em>
                </div>
                <div className="v5-safety-cell">
                  <span>해외직구 차단 (I2715)</span>
                  <b className={safety.blocked > 0 ? 'is-warn' : 'is-ok'}>{safety.blocked > 0 ? `일치 ${safety.blocked}건` : '일치 없음'}</b>
                  <em>{safety.blockedTotal.toLocaleString()}건 전수 대조</em>
                </div>
                <div className="v5-safety-cell">
                  <span>어린이 품질인증 (I0080)</span>
                  <b className={safety.cert > 0 ? 'is-ok' : 'is-miss'}>{safety.cert > 0 ? `일치 ${safety.cert}건` : '일치 없음'}</b>
                  <em>{safety.certTotal}건 전수 대조</em>
                </div>
              </div>
              {p.mfds.recall.length + p.mfds.blocked.length + p.mfds.cert.length > 0 ? (
                <ul className="v5-hit-list">
                  {p.mfds.recall.map((h, i) => (
                    <li key={`r-${i}`}>
                      <b>회수·판매중지</b> {recallHitLine(h)}
                    </li>
                  ))}
                  {p.mfds.blocked.map((h, i) => (
                    <li key={`b-${i}`}>
                      <b>해외직구 차단</b> {blockedHitLine(h)}
                    </li>
                  ))}
                  {p.mfds.cert.map((h, i) => (
                    <li key={`c-${i}`}>
                      <b>어린이 품질인증</b> {certHitLine(h)}
                    </li>
                  ))}
                </ul>
              ) : null}
              <p className="v5-oc-note">
                일치 없음은 398건·5,479건·540건 전체 목록에서 이름이 맞는 공식 행이 없었다는 뜻이며 안전을 보증하지 않습니다. {SAFETY_NOTICE}
              </p>
            </li>
          </ol>
          <div className="product-next">
            <b>포장의 제품명과 제조사까지 확인하셨나요?</b>
            <Link href={scanPath(p.slug)}>뒷면 찍기 →</Link>
            <SaveProduct slug={p.slug} name={p.name} />
          </div>
        </section>

        {/* ============ 렌즈로 대조해 보기 ============ */}
        <section className="v5-pd-lens" aria-labelledby="v5-lens-title">
          <h2 className="v5-section-title" id="v5-lens-title">
            렌즈로 대조해 보기 — AI 답변 vs 식약처 공식 DB
          </h2>
          <p className="v5-section-sub">
            렌즈를 끌어 제품 위를 움직이면 렌즈 안쪽에서만 포장이 벗겨지고 두 출처의 숫자가 드러납니다. 오른쪽 아래 버튼으로 투시를 끄거나 렌즈를
            처음 자리로 되돌릴 수 있어요.
          </p>
          <div className="v5-lens-stage">
            <XRayStage
              variant="detail"
              product={shelf}
              week={snapshot.meta.measuredWeek}
              fact={fact}
              totals={totals}
            />
          </div>
        </section>

        {/* ============ AI 답변 원문 ============ */}
        <section aria-labelledby="v5-mentions-title">
          <h2 className="v5-section-title" id="v5-mentions-title">
            이 제품을 말한 AI 답변 {p.mentions.length}개
          </h2>
          <p className="v5-section-sub">
            질문 {mentionQuestions.length}개 · AI {p.modelCount}곳 · 모든 인용은 GenRank.com 응답 원문 문장에서 뽑았습니다.
          </p>
          <div className="mention-list" data-testid="mentions">
            {p.mentions.map((m, i) => (
              <article className="mention" key={`${m.questionSlug}-${m.modelId}-${i}`}>
                <div className="mention-head">
                  <span className="m">{m.modelName}</span>
                  <span className="q">
                    <Link href={questionPath(m.questionSlug)}>{m.questionText}</Link>
                  </span>
                  <QuestionSource slug={m.questionSlug} label={m.questionText} />
                  {m.rank !== null ? <span className="chip">추천 {m.rank}위</span> : null}
                </div>
                {m.quote ? (
                  <blockquote>{m.quote}</blockquote>
                ) : (
                  <p className="v5-muted">GenRank.com 엔티티 주석만 있고, 이 제품을 설명한 문장은 찾지 못했습니다.</p>
                )}
                <div className="chips">
                  {m.evidence.kcal !== null ? <span className="chip chip--ochre">열량 {fmt(m.evidence.kcal)}kcal</span> : null}
                  {m.evidence.sugar !== null ? <span className="chip chip--red">당류 {fmt(m.evidence.sugar)}g</span> : null}
                  {m.evidence.sodium !== null ? <span className="chip">나트륨 {m.evidence.sodium}mg</span> : null}
                  {m.evidence.sweeteners.map((s) => (
                    <span className="chip chip--ochre" key={s}>
                      감미료 {s}
                    </span>
                  ))}
                  {m.evidence.sweeteners.length === 0 && m.evidence.genericSweetener ? (
                    <span className="chip">‘대체당·감미료’ 뭉뚱그림</span>
                  ) : null}
                  {m.evidence.origin ? <span className="chip chip--green">원산지 언급</span> : null}
                  {!m.evidence.origin &&
                  m.evidence.kcal === null &&
                  m.evidence.sugar === null &&
                  m.evidence.sweeteners.length === 0 &&
                  !m.evidence.genericSweetener ? (
                    <span className="chip">수치·원산지·감미료 언급 없음</span>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* ============ 질문 링크 ============ */}
        <section aria-labelledby="v5-qtitle">
          <h2 className="v5-section-title" id="v5-qtitle">
            이 제품이 나온 질문으로 가기
          </h2>
          <ul className="product-chips">
            {mentionQuestions.map((s) => {
              const q = snapshot.questions.find((x) => x.slug === s);
              return (
                <li key={s}>
                  <Link href={questionPath(s)}>{q?.text ?? s}</Link>
                </li>
              );
            })}
          </ul>
        </section>

        <div className="v5-pd-meta-box">
          <p className="safety-line">
            <b>꼭 읽어 주세요.</b> {SAFETY_NOTICE} {db.note}
          </p>
          <p className="safety-line">
            출처: GenRank.com ·{' '}
            <a href={genrankUrl} target="_blank" rel="noopener noreferrer" data-testid="product-genrank-foot">
              ‘{questionText}’ GenRank 원문 질문 보기 ↗
            </a>{' '}
            · 측정일 {genrankDate}
          </p>
        </div>
      </div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    </div>
  );
}
