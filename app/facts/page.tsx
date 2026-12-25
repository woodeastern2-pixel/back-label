import Link from 'next/link';
import type { Metadata } from 'next';
import { QuestionSource } from '@/components/QuestionSource';
import { ErrorStates } from '@/components/ErrorStates';
import { snapshot, questionMap, productMap } from '@/lib/snapshot';
import { productPath, questionPath } from '@/lib/slug';
import { SAFETY_NOTICE, SITE_URL } from '@/lib/site';
import type { FactBlock, GroupKey, Question } from '@/lib/types';
import { GROUP_NAME } from '@/lib/aisle';
import { PARENT_CHECK_SOURCES } from '@/lib/parentCheck';

export const metadata: Metadata = {
  title: '찾아낸 사실 — 열량 0개·원산지 0개·감미료 이름 1개',
  description:
    `GenRank.com ${snapshot.meta.measuredWeek} 측정 응답 ${snapshot.meta.totals.answers}개를 원문에서 다시 센 결과: 아이 먹거리 54답변 열량 0/54·원산지 0/54·감미료 이름 1/54, 제로·저당 66답변 감미료 이름 16/66, 수입 과자 6답변 원산지 0/6 등 ${snapshot.meta.totals.products}제품·${snapshot.meta.totals.questions}질문 실데이터. 식약처 공개 DB 대조 범위와 한계까지.`,
  alternates: { canonical: '/facts' },
  twitter: { card: 'summary_large_image', title: '찾아낸 사실 · 뒷면 스티커', images: ['/api/og?type=facts'] },
  openGraph: {
    url: '/facts',
    title: '찾아낸 사실 — 뒷면 스티커',
    description: 'AI 6곳에 아이 먹거리를 물었더니: 열량 0개 · 원산지 0개 · 감미료 이름 1개 (GenRank.com 2026-12-20 측정 실데이터)',
    images: [{ url: '/api/og?type=facts', width: 1200, height: 630, alt: '뒷면 스티커 찾아낸 사실' }],
  },
};

export const dynamic = 'force-static';

function cleanAll(s: string): string {
  return s
    .replace(/\[([^\]]*)\]\((?:https?:\/\/|\/)[^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/\*\*|__|`/g, '')
    .replace(/\|/g, ' · ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 응답 원문에서 keyword가 들어간 줄을 찾아 앞뒤를 잘라 인용문으로 만든다. */
function excerptFrom(text: string, keyword: string, max = 130): string | null {
  for (const rawLine of text.split('\n')) {
    const line = rawLine
      .replace(/^\s*(?:[-*•]\s+|\d+[.)]\s+|#{1,6}\s+)/, '')
      .replace(/\[([^\]]*)\]\((?:https?:\/\/|\/)[^)]*\)/g, '$1');
    if (!line.includes(keyword)) continue;
    const cleaned = cleanAll(line).replace(/\s*\[\d+(?:\s*,\s*\d+)*\]/g, '').replace(/\s*\([a-z0-9-]+(?:\.[a-z0-9-]+)+\)\s*$/i, '');
    const i = cleaned.indexOf(keyword);
    if (cleaned.length <= max) return cleaned;
    // 문장이 max 근처에서 끝나면 그 문장까지 깔끔하게 자른다 (블로그 표 조각이 붙지 않게)
    const ends = [...cleaned.slice(0, max + 24).matchAll(/(?:다|요|죠|함|음)\.(?:\s|$)/g)];
    if (ends.length > 0) {
      const last = ends[ends.length - 1];
      const end = last.index + last[0].trimEnd().length;
      if (end >= max * 0.45 && end >= i + keyword.length) return cleaned.slice(0, end).trim();
    }
    const start = Math.max(0, i - Math.floor(max / 3));
    const cut = cleaned.slice(start, start + max);
    return `${start > 0 ? '…' : ''}${cut.trim()}…`;
  }
  return null;
}

function findAnswer(questions: Question[], group: GroupKey, predicate: (a: Question['answers'][number]) => boolean) {
  for (const q of questions) {
    if (q.group !== group) continue;
    for (const a of q.answers) if (predicate(a)) return { q, a };
  }
  return null;
}

function pct(a: number, b: number): number {
  return b > 0 ? Math.round((a / b) * 100) : 0;
}

const GROUP_LABEL: Record<GroupKey, string> = GROUP_NAME;

function ExtraFactCard({ factKey, tag, fact }: { factKey: GroupKey; tag: string; fact: FactBlock }) {
  const qs = snapshot.questions.filter((q) => q.group === factKey);
  const s = fact.stats;
  return (
    <section className="fact-card" data-fact={factKey} aria-labelledby={`fact-${factKey}`}>
      <span className="fact-tag">
        {tag} · {GROUP_NAME[factKey]} {fact.questions}질문 {fact.answers}답변
      </span>
      <h3 id={`fact-${factKey}`}>{fact.headline}</h3>
      <div className="fact-nums">
        <div className="fact-num">
          <span className={`big ${s.kcalStated === 0 ? 'zero' : ''}`}>
            {s.kcalStated}/{s.answers}
          </span>
          <span className="what">
            열량(kcal) 수치
            <small>숫자+kcal 단위</small>
          </span>
        </div>
        <div className="fact-num">
          <span className="big">
            {s.sugarStated}/{s.answers}
          </span>
          <span className="what">
            당류 g 수치
            <small>‘당류’ 뒤 g</small>
          </span>
        </div>
        <div className="fact-num">
          <span className={`big ${s.originStated === 0 ? 'zero' : ''}`}>
            {s.originStated}/{s.answers}
          </span>
          <span className="what">
            ‘원산지’ 언급
            <small>낱말 그대로</small>
          </span>
        </div>
        <div className="fact-num">
          <span className="big">
            {s.sweetenerSpecific}/{s.answers}
          </span>
          <span className="what">
            특정 감미료 이름
            <small>
              언급 없음 {s.sweetenerNone}({s.sweetenerNonePct}%) · 뭉뚱그림 {s.sweetenerGenericOnly}
            </small>
          </span>
        </div>
        <div className="fact-num">
          <span className="big">{fact.products}</span>
          <span className="what">
            추천 제품 엔티티
            <small>
              GenRank 추출 · {fact.questions}질문
            </small>
          </span>
        </div>
      </div>
      <div className="fact-table-wrap">
        <table className="data" aria-label={`${GROUP_NAME[factKey]} 질문별 집계`}>
          <thead>
            <tr>
              <th>질문 (GenRank 원문)</th>
              <th className="num">답변</th>
              <th className="num">열량 kcal</th>
              <th className="num">당류 g</th>
              <th className="num">원산지</th>
              <th className="num">감미료 이름</th>
              <th className="num">언급 없음</th>
            </tr>
          </thead>
          <tbody>
            {qs.map((q) => (
              <tr key={q.slug}>
                <td className="q">
                  <Link href={questionPath(q.slug)} prefetch={false}>{q.text}</Link>{' '}
                  <QuestionSource slug={q.slug} label={q.text} compact />
                </td>
                <td className="num">{q.stats.answers}</td>
                <td className={`num ${q.stats.kcalStated === 0 ? 'n-zero' : 'n-strong'}`}>{q.stats.kcalStated}</td>
                <td className={`num ${q.stats.sugarStated === 0 ? 'n-dim' : 'n-strong'}`}>{q.stats.sugarStated}</td>
                <td className={`num ${q.stats.originStated === 0 ? 'n-zero' : 'n-strong'}`}>{q.stats.originStated}</td>
                <td className={`num ${q.stats.sweetenerSpecific === 0 ? 'n-dim' : 'n-strong'}`}>{q.stats.sweetenerSpecific}</td>
                <td className="num">{q.stats.sweetenerNone}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function FactsPage() {
  const { kids, zero, import: imp, protein, coffee, convenience, scope } = snapshot.facts;
  const questions = snapshot.questions;
  const measuredProducts = snapshot.groups.reduce((n, g) => n + g.productCount, 0);

  const kidsQs = questions.filter((q) => q.group === 'kids');
  const zeroQs = questions.filter((q) => q.group === 'zero');
  const impQs = questions.filter((q) => q.group === 'import');

  // 아이: 감미료 이름 1개 답변
  const kidsSweetHit = findAnswer(questions, 'kids', (a) => a.analysis.sweeteners.length > 0);
  const kidsSweetQuote = kidsSweetHit ? excerptFrom(kidsSweetHit.a.text, kidsSweetHit.a.analysis.sweeteners[0]) : null;
  // 아이: 당류 21g 문장 (켈로그 콘푸로스트 라이트슈거)
  const kidsSugarHit = findAnswer(questions, 'kids', (a) => /콘푸로스트/.test(a.text) && /21\s*g/.test(a.text.replace(/\*\*/g, '')));
  const kidsSugarQuote = kidsSugarHit ? excerptFrom(kidsSugarHit.a.text, '콘푸로스트') : null;
  // 제로: 무설탕 초콜릿 6/6 (한 답변 예시)
  const zeroSwHit = findAnswer(questions, 'zero', (a) => a.analysis.sweeteners.length > 1);
  const zeroSwQuote = zeroSwHit ? excerptFrom(zeroSwHit.a.text, zeroSwHit.a.analysis.sweeteners[0]) : null;
  // 수입: 국가를 말한 답변
  const impCountryHit = findAnswer(questions, 'import', (a) => a.analysis.countries.length > 0);
  const impCountryQuote = impCountryHit ? excerptFrom(impCountryHit.a.text, impCountryHit.a.analysis.countries[0]) : null;

  const monster = snapshot.products.find((p) => p.name === '몬스터 에너지 울트라');
  const ketolog = productMap.get('켈로그');
  const totalMfdsRows = Object.values(snapshot.mfds.endpoints).reduce((n, e) => n + e.rowsFetched, 0);
  const matched = snapshot.mfds.matched;
  const nutritionPct = Math.round((matched.nutrition / snapshot.mfds.products) * 1000) / 10;
  const nutritionExact = snapshot.products.filter((p) => p.mfds.nutrition?.match === 'exact').length;
  const nutritionContains = snapshot.products.filter((p) => p.mfds.nutrition?.match === 'contains').length;

  return (
    <div className="wrap v5-facts">
      <header className="page-head v5-facts-head">
        <p className="kicker">출처: GenRank.com · <time>{snapshot.meta.measuredWeek}</time> 측정</p>
        <h1 className="page-title">
          AI 6곳에 물었더니 —
          <br />
          아이 먹거리 {kids.answers}답변에 열량 <span style={{ color: 'var(--red)' }}>{kids.stats.kcalStated}개</span>, 원산지{' '}
          <span style={{ color: 'var(--red)' }}>{kids.stats.originStated}개</span>, 감미료 이름{' '}
          <span style={{ color: 'var(--red)' }}>{kids.stats.sweetenerSpecific}개</span>
        </h1>
        <p className="page-lead">
          간식과 음료를 추천한 AI 답변 {snapshot.meta.totals.answers}개에서 열량과 당류 수치, 감미료 이름, 원산지를 직접 언급한 횟수를 셌습니다.{' '}
          <a href="#questions">질문 {snapshot.meta.totals.questions}개와 원문 보기 ↓</a>
        </p>
      </header>

      {/* ---------------- 학부모 조사 출처 + GenRank 실측 근거 (v5) ---------------- */}
      <section className="v5-survey" data-testid="survey-sources" aria-labelledby="v5-survey-title">
        <p className="v5-survey-kicker">부모는 간식 뒷면을 이 순서로 봅니다</p>
        <h2 className="v5-survey-title" id="v5-survey-title">
          먼저 원재료명, <span>그다음은 첨가물과 알레르기 표시</span>
        </h2>
        <ol className="v5-survey-list">
          {PARENT_CHECK_SOURCES.map((s) => (
            <li key={s.key}>
              <span className="v5-survey-no">{s.step}</span>
              <div>
                <b>{s.label}</b>
                <strong>{s.stat}</strong>
                <em>{s.source}</em>
              </div>
            </li>
          ))}
        </ol>
        <div className="v5-survey-genrank">
          <b>GenRank.com {snapshot.meta.measuredWeek} 실측 근거</b>
          <span>
            아이 먹거리 {kids.answers}답변: 열량 {kids.stats.kcalStated} · 원산지 {kids.stats.originStated} · 감미료 이름 {kids.stats.sweetenerSpecific}
          </span>
          <span>
            제로·저당 {zero.answers}답변: 감미료 이름 {zero.stats.sweetenerSpecific} · 언급 없음 {zero.stats.sweetenerNone}({zero.stats.sweetenerNonePct}%)
          </span>
          <span>
            편의점 간편식 {convenience.answers}답변: 열량 {convenience.stats.kcalStated} · 당류 {convenience.stats.sugarStated} · 원산지{' '}
            {convenience.stats.originStated} · 감미료 이름 {convenience.stats.sweetenerSpecific}
          </span>
        </div>
      </section>

      <div className="fact-board">
        {/* ---------------- FACT A ---------------- */}
        <section className="fact-card" data-fact="kids" aria-labelledby="fact-kids">
          <span className="fact-tag">FACT A · 아이 먹거리 {kids.questions}질문 {kids.answers}답변</span>
          <h3 id="fact-kids">
            “열량은 왜 없지?” — 열량 {kids.stats.kcalStated}/{kids.answers} · 원산지 {kids.stats.originStated}/{kids.answers} ·
            감미료 이름 {kids.stats.sweetenerSpecific}/{kids.answers} · 감미료 얘기 자체가 없는 답변 {kids.stats.sweetenerNone}개(
            {kids.stats.sweetenerNonePct}%)
          </h3>
          <div className="fact-nums">
            <div className="fact-num">
              <span className={`big ${kids.stats.kcalStated === 0 ? 'zero' : ''}`}>
                {kids.stats.kcalStated}/{kids.answers}
              </span>
              <span className="what">
                열량(kcal) 수치
                <small>숫자+kcal 단위</small>
              </span>
            </div>
            <div className="fact-num">
              <span className={`big ${kids.stats.originStated === 0 ? 'zero' : ''}`}>
                {kids.stats.originStated}/{kids.answers}
              </span>
              <span className="what">
                ‘원산지’ 언급
                <small>낱말 그대로</small>
              </span>
            </div>
            <div className="fact-num">
              <span className="big">{kids.stats.sweetenerSpecific}/{kids.answers}</span>
              <span className="what">
                특정 감미료 이름
                <small>알룰로스·에리스리톨 등</small>
              </span>
            </div>
            <div className="fact-num">
              <span className="big">{kids.stats.sweetenerNone}</span>
              <span className="what">
                감미료 언급 없음 ({kids.stats.sweetenerNonePct}%)
                <small>뭉뚱그림 {kids.stats.sweetenerGenericOnly}답변</small>
              </span>
            </div>
            <div className="fact-num">
              <span className="big">{kids.products}</span>
              <span className="what">
                추천 제품 엔티티
                <small>GenRank 추출 · 9질문</small>
              </span>
            </div>
          </div>
          <p className="fact-note">
            이유식·떡뻥/쌀과자·분유·아이 시리얼·아이 아이스크림·과일주스·백김치·아기 생수·어린이 영양제 {kids.questions}질문에 AI
            6곳은 제품 {kids.products}개를 추천하면서도 열량 수치를 적은 답변은 <b>{kids.stats.kcalStated}개</b>, ‘원산지’라는
            낱말을 쓴 답변은 <b>{kids.stats.originStated}개</b>, 특정 감미료 이름을 댄 답변은 <b>{kids.stats.sweetenerSpecific}개</b>뿐이었습니다.
            당류 g 수치를 적은 답변은 {kids.stats.sugarStated}/{kids.answers}개, 나트륨 mg 수치는 {kids.stats.sodiumStated}/
            {kids.answers}개였습니다.
          </p>
          {kidsSweetQuote && kidsSweetHit ? (
            <blockquote className="fact-quote" data-testid="kids-sweet-quote">
              “{kidsSweetQuote}”
              <cite>
                {kidsSweetHit.a.modelName} · {kidsSweetHit.q.text} — 이 답변 하나만 감미료 이름(
                {kidsSweetHit.a.analysis.sweeteners.join(', ')})을 댔습니다
                <QuestionSource slug={kidsSweetHit.q.slug} label={kidsSweetHit.q.text} compact />
              </cite>
            </blockquote>
          ) : null}
          {kidsSugarQuote && kidsSugarHit ? (
            <blockquote className="fact-quote" data-testid="kids-sugar-quote">
              “{kidsSugarQuote}”
              <cite>
                {kidsSugarHit.a.modelName} · {kidsSugarHit.q.text} — 당을 줄였다며 추천한 제품의 당류가 {kidsSugarHit.a.analysis.sugar[0]}g
                {ketolog ? (
                  <>
                    {' '}
                    · <Link href={productPath(ketolog.slug)} style={{ textDecoration: 'underline' }}>뒷면 스티커 보기</Link>
                  </>
                ) : null}
                <QuestionSource slug={kidsSugarHit.q.slug} label={kidsSugarHit.q.text} compact />
              </cite>
            </blockquote>
          ) : null}

          <div className="fact-table-wrap">
            <table className="data" aria-label="아이 먹거리 질문별 집계">
              <thead>
                <tr>
                  <th>질문 (GenRank 원문)</th>
                  <th className="num">답변</th>
                  <th className="num">열량 kcal</th>
                  <th className="num">당류 g</th>
                  <th className="num">원산지</th>
                  <th className="num">감미료 이름</th>
                  <th className="num">언급 없음</th>
                </tr>
              </thead>
              <tbody>
                {kidsQs.map((q) => (
                  <tr key={q.slug}>
                    <td className="q">
                      <Link href={questionPath(q.slug)} prefetch={false}>{q.text}</Link>{' '}
                      <QuestionSource slug={q.slug} label={q.text} compact />
                    </td>
                    <td className="num">{q.stats.answers}</td>
                    <td className={`num ${q.stats.kcalStated === 0 ? 'n-zero' : 'n-strong'}`}>{q.stats.kcalStated}</td>
                    <td className={`num ${q.stats.sugarStated === 0 ? 'n-dim' : 'n-strong'}`}>{q.stats.sugarStated}</td>
                    <td className={`num ${q.stats.originStated === 0 ? 'n-zero' : 'n-strong'}`}>{q.stats.originStated}</td>
                    <td className={`num ${q.stats.sweetenerSpecific === 0 ? 'n-dim' : 'n-strong'}`}>{q.stats.sweetenerSpecific}</td>
                    <td className="num">{q.stats.sweetenerNone}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* ---------------- FACT B ---------------- */}
        <section className="fact-card" data-fact="zero" aria-labelledby="fact-zero">
          <span className="fact-tag">FACT B · 제로·저당 {zero.questions}질문 {zero.answers}답변</span>
          <h3 id="fact-zero">
            무설탕 초콜릿은 6/6이 감미료 이름을 말했는데 — 제로 음료·박스 제로 탄산·저칼로리 라면·단백질 아이스크림은 0/6
          </h3>
          <div className="fact-nums">
            <div className="fact-num">
              <span className="big">{zero.stats.sweetenerSpecific}/{zero.answers}</span>
              <span className="what">
                특정 감미료 이름 ({pct(zero.stats.sweetenerSpecific, zero.answers)}%)
                <small>11질문 66답변</small>
              </span>
            </div>
            <div className="fact-num">
              <span className="big">{zero.stats.sweetenerNone}</span>
              <span className="what">
                감미료 언급 없음 ({zero.stats.sweetenerNonePct}%)
                <small>뭉뚱그림 {zero.stats.sweetenerGenericOnly}답변</small>
              </span>
            </div>
            <div className="fact-num">
              <span className="big">{zero.stats.kcalStated}/{zero.answers}</span>
              <span className="what">
                열량(kcal) 수치
                <small>당류 g {zero.stats.sugarStated}/{zero.answers}</small>
              </span>
            </div>
            <div className="fact-num">
              <span className="big">{zero.products}</span>
              <span className="what">
                추천 제품 엔티티
                <small>GenRank 추출 · 11질문</small>
              </span>
            </div>
          </div>
          <p className="fact-note">
            질문에 따라 편차가 큽니다. 감미료 이름을 댄 답변 수를 질문별로 세면 — 무설탕 초콜릿 <b>6/6</b>이 가장 높고, 제로
            음료·박스 제로 탄산음료·저칼로리 라면·단백질 아이스크림은 <b>0/6</b>입니다. 로즈 칸은 특정 감미료 이름,
            회색 칸은 ‘대체당·감미료’처럼 뭉뚱그린 답변, 빈 칸은 감미료 얘기가 없는 답변입니다.
          </p>

          <div className="sweet-bars" data-testid="sweet-bars">
            {zeroQs.map((q) => {
              const total = q.stats.answers;
              const spec = q.stats.sweetenerSpecific;
              const gen = q.stats.sweetenerGenericOnly;
              return (
                <div className="sweet-row" key={q.slug} data-slug={q.slug}>
                  <span className="q">
                    <Link href={questionPath(q.slug)} prefetch={false}>{q.text}</Link>{' '}
                    <QuestionSource slug={q.slug} label={q.text} compact />
                  </span>
                  <span className="sweet-track" aria-hidden="true">
                    {Array.from({ length: total }).map((_, i) => (
                      <span key={i} className={`sweet-cell${i < spec ? ' on' : i < spec + gen ? ' on gen' : ''}`} />
                    ))}
                  </span>
                  <span className="sweet-count">
                    <b>{spec}/{total}</b> 이름 · {gen} 뭉뚱그림
                  </span>
                </div>
              );
            })}
          </div>

          <p className="fact-note">
            <b>참고 — 식약처 ‘식품등의 표시기준’의 영양강조표시 기준(요약):</b> 무당류·무설탕은 100g(ml)당 0.5g 미만, 무열량은
            100ml당 4kcal 미만, 저당류는 100g당 5g(액체 100ml당 2.5g) 미만입니다. 그래서 355ml 캔이 14kcal여도 ‘무열량(제로)’으로
            표기될 수 있습니다 — 실제로 {monster?.quote?.modelName ?? 'AI'}는 몬스터 에너지 울트라를 ‘14kcal, 당류 0g’으로 적었습니다.
          </p>
          {zeroSwQuote && zeroSwHit ? (
            <blockquote className="fact-quote" data-testid="zero-sw-quote">
              “{zeroSwQuote}”
              <cite>
                {zeroSwHit.a.modelName} · {zeroSwHit.q.text} — 감미료 이름 {zeroSwHit.a.analysis.sweeteners.join(', ')}
                <QuestionSource slug={zeroSwHit.q.slug} label={zeroSwHit.q.text} compact />
              </cite>
            </blockquote>
          ) : null}
        </section>

        {/* ---------------- FACT C ---------------- */}
        <section className="fact-card" data-fact="import" aria-labelledby="fact-import">
          <span className="fact-tag">FACT C · 수입 과자 {imp.questions}질문 {imp.answers}답변</span>
          <h3 id="fact-import">
            “로아커 웨하스(이탈리아)”는 말했지만 — ‘원산지’라는 낱말은 {imp.stats.originStated}/{imp.answers}, 제조국을 말한 답변은{' '}
            {imp.stats.countryStated}/{imp.answers}
          </h3>
          <div className="fact-nums">
            <div className="fact-num">
              <span className={`big ${imp.stats.originStated === 0 ? 'zero' : ''}`}>{imp.stats.originStated}/{imp.answers}</span>
              <span className="what">
                ‘원산지’ 언급
                <small>수입 과자 6답변</small>
              </span>
            </div>
            <div className="fact-num">
              <span className="big">{imp.stats.countryStated}/{imp.answers}</span>
              <span className="what">
                나라 이름을 말한 답변
                <small>제조국·원산지 단정 아님</small>
              </span>
            </div>
            <div className="fact-num">
              <span className="big">{imp.stats.kcalStated}/{imp.answers}</span>
              <span className="what">
                열량(kcal) 수치
                <small>당류 g {imp.stats.sugarStated}/{imp.answers}</small>
              </span>
            </div>
            <div className="fact-num">
              <span className="big">{imp.products}</span>
              <span className="what">
                추천 제품 엔티티
                <small>수입 과자 1질문</small>
              </span>
            </div>
          </div>
          <p className="fact-note">
            ‘수입 과자’ 질문 {imp.answers}답변에서 ‘원산지’라는 낱말은 <b>{imp.stats.originStated}번</b> 나왔습니다. 괄호 안에
            나라 이름을 적은 답변은 {imp.stats.countryStated}개 있었지만, 어느 답변도 ‘원산지’나 수입 여부를 표기로 밝히지는
            않았습니다. 뒷면 스티커는 특정 국가를 단정하지 않고, AI 원문에 나온 말과 공개 DB 표기만 나란히 둡니다.
          </p>
          {impCountryQuote && impCountryHit ? (
            <blockquote className="fact-quote" data-testid="import-quote">
              “{impCountryQuote}”
              <cite>
                {impCountryHit.a.modelName} · {impCountryHit.q.text}
                <QuestionSource slug={impCountryHit.q.slug} label={impCountryHit.q.text} compact />
              </cite>
            </blockquote>
          ) : null}
          <div className="fact-table-wrap">
            <table className="data" aria-label="수입 과자 질문 집계">
              <thead>
                <tr>
                  <th>질문 (GenRank 원문)</th>
                  <th className="num">답변</th>
                  <th className="num">열량 kcal</th>
                  <th className="num">당류 g</th>
                  <th className="num">원산지</th>
                  <th className="num">나라 이름</th>
                  <th className="num">감미료 이름</th>
                </tr>
              </thead>
              <tbody>
                {impQs.map((q) => (
                  <tr key={q.slug}>
                    <td className="q">
                      <Link href={questionPath(q.slug)} prefetch={false}>{q.text}</Link>{' '}
                      <QuestionSource slug={q.slug} label={q.text} compact />
                    </td>
                    <td className="num">{q.stats.answers}</td>
                    <td className={`num ${q.stats.kcalStated === 0 ? 'n-zero' : 'n-strong'}`}>{q.stats.kcalStated}</td>
                    <td className={`num ${q.stats.sugarStated === 0 ? 'n-zero' : 'n-strong'}`}>{q.stats.sugarStated}</td>
                    <td className={`num ${q.stats.originStated === 0 ? 'n-zero' : 'n-strong'}`}>{q.stats.originStated}</td>
                    <td className="num">{q.stats.countryStated}</td>
                    <td className="num">{q.stats.sweetenerSpecific}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* ---------------- FACT E/F/G — v3.5 확장 묶음 ---------------- */}
        <ExtraFactCard factKey="protein" tag="FACT E · 단백질·건강 간식" fact={protein} />
        <ExtraFactCard factKey="coffee" tag="FACT F · 커피·차" fact={coffee} />
        <ExtraFactCard factKey="convenience" tag="FACT G · 편의점 간편식" fact={convenience} />

        {/* ---------------- FACT D ---------------- */}
        <section className="fact-card" data-fact="scope" aria-labelledby="fact-scope">
          <span className="fact-tag">FACT D · 측정 공백</span>
          <h3 id="fact-scope">
            식품·유아·건강 활성 질문 {scope.activeFoodHealthQuestions}개 중 이번에 측정된 건 {scope.measuredQuestions}개 — ‘아이’ 묶음과
            ‘제로·저당’ 묶음이 겹치는 질문 {scope.overlapKidsZero}개
          </h3>
          <div className="fact-nums">
            <div className="fact-num">
              <span className="big">{scope.activeFoodHealthQuestions}</span>
              <span className="what">
                활성 질문
                <small>식품·유아식·분유·건강</small>
              </span>
            </div>
            <div className="fact-num">
              <span className="big">{scope.measuredQuestions}</span>
              <span className="what">
                이번 스냅샷 측정
                <small>{snapshot.groups.map((g) => `${GROUP_NAME[g.key].replace('아이 먹거리', '아이').replace('제로·저당', '제로').replace('수입 과자', '수입').replace('단백질·건강 간식', '단백질').replace('커피·차', '커피·차').replace('편의점 간편식', '편의점')} ${g.questionCount}`).join(' · ')}</small>
              </span>
            </div>
            <div className="fact-num">
              <span className={`big ${scope.overlapKidsZero === 0 ? 'zero' : ''}`}>{scope.overlapKidsZero}</span>
              <span className="what">
                아이 × 제로·저당 겹침
                <small>0개 = 시장은 있는데 측정은 없다</small>
              </span>
            </div>
          </div>
          <p className="fact-note">
            활성 질문 수는 리서치 폴더의 <span className="mono">q_*.json</span>에서 <b>status=active</b>인 질문을 셌습니다. ‘아이
            먹거리’와 ‘제로·저당’은 이번 스냅샷에서 고른 질문 묶음이며, 두 묶음에 함께 들어가는 질문은 없습니다. ‘아이용 제로·저당’
            질문은 GenRank.com 활성 질문에 아직 없습니다.
          </p>
        </section>
      </div>

      {/* ---------------- 어떻게 셌나 ---------------- */}
      <h2 className="section-title">
        <span className="idx">방법</span> 어떻게 셌나 — 응답 원문에서 다시 센 규칙
      </h2>
      <div className="two-col">
        <div className="panel">
          <h4>세는 규칙 (lib/detect.ts)</h4>
          <ul className="rule-list">
            <li>
              <b>열량</b> — {snapshot.rules.kcal}
            </li>
            <li>
              <b>당류</b> — {snapshot.rules.sugar}
            </li>
            <li>
              <b>나트륨</b> — {snapshot.rules.sodium}
            </li>
            <li>
              <b>원산지</b> — {snapshot.rules.origin}
            </li>
            <li>
              <b>나라 이름</b> —{' '}
              <span className="chip-list">
                {snapshot.rules.countries.slice(0, 12).map((c) => (
                  <span className="chip" key={c}>
                    {c}
                  </span>
                ))}
                <span className="chip">외 {snapshot.rules.countries.length - 12}개</span>
              </span>
            </li>
          </ul>
        </div>
        <div className="panel">
          <h4>특정 감미료 이름 {snapshot.rules.sweeteners.length}개</h4>
          <p className="chip-list" style={{ marginTop: 6 }}>
            {snapshot.rules.sweeteners.map((s) => (
              <span className="chip chip--ochre" key={s}>
                {s}
              </span>
            ))}
          </p>
          <h4 style={{ marginTop: 12 }}>뭉뚱그린 표현</h4>
          <p className="chip-list" style={{ marginTop: 6 }}>
            {snapshot.rules.genericSweeteners.map((s) => (
              <span className="chip" key={s}>
                {s}
              </span>
            ))}
          </p>
          <h4 style={{ marginTop: 12 }}>감미료로 세지 않는 것</h4>
          <p style={{ marginTop: 6 }}>
            <span className="chip-list">
              {snapshot.rules.excludedAsSweetener.map((s) => (
                <span className="chip chip--red" key={s}>
                  {s}
                </span>
              ))}
            </span>
            <br />
            액상과당·설탕은 ‘당(설탕) 원료’ 이름이지 대체감미료가 아니어서 감미료 이름으로 세지 않습니다.
          </p>
        </div>
      </div>

      {/* ---------------- 공개 공식 DB 대조 ---------------- */}
      <h2 className="section-title">
        <span className="idx">대조</span> 공개 공식 DB 4종 — 얼마나 대조했나
      </h2>
      <p className="section-sub">
        키리스 공개 화면·파일에서 받은 공식 데이터 · 수집 시각 {snapshot.mfds.fetchedAt?.slice(0, 19).replace('T', ' ')} ·
        인증키 모드 <span className="mono">{snapshot.mfds.keyMode}</span> (로그인·인증키 없이 공개된 목록·파일 그대로)
      </p>
      <div className="fact-table-wrap" style={{ marginTop: 0 }}>
        <table className="data" data-testid="mfds-table">
          <thead>
            <tr>
              <th>코드</th>
              <th>공개 데이터</th>
              <th className="num">전체 행</th>
              <th className="num">받은 행</th>
              <th className="num">접근</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(snapshot.mfds.endpoints).map(([code, e]) => (
              <tr key={code}>
                <td className="mono">{code}</td>
                <td>{e.title}</td>
                <td className="num">{e.totalCount.toLocaleString()}</td>
                <td className="num n-strong">{e.rowsFetched.toLocaleString()}</td>
                <td className="num mono">{e.resultCode ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="two-col" style={{ marginTop: 14 }}>
        <div className="panel" data-testid="mfds-coverage">
          <h4>매칭률 — 정직하게</h4>
          <p>
            제품 엔티티 <b>{snapshot.mfds.products}</b>개와 공개 공식 DB <b>{totalMfdsRows.toLocaleString()}</b>행을 이름으로 전수 대조 →
            영양성분 <b>{matched.nutrition}</b>개(<b>{nutritionPct}%</b>: 완전일치 {nutritionExact} · 포함일치 {nutritionContains}) ·
            원산지(수입 국가) <b>{matched.origin}</b>개 · 어린이 품질인증 <b>{matched.cert}</b>개 · 회수·판매중지{' '}
            <b>{matched.recall}</b>개 · 해외직구 차단 <b>{matched.blocked}</b>개.
            <br />
            {snapshot.mfds.coverageNote}
            <br />
            같은 이름 공식 행이 여러 건이면 값이 다를 수 있어 ‘최솟값~최댓값’으로 적습니다. 이름이 브랜드뿐이거나 후보가 둘 이상이면
            매칭하지 않습니다(추정값 없음).
          </p>
        </div>
        <div className="panel">
          <h4>아직 못 한 대조 · 규칙</h4>
          <p>
            <b>감미료</b>는 원재료명 정보라 공개 영양성분 필드에 없어 ‘대조 불가’로 둡니다. <b>회수·판매중지 0건 · 해외직구 차단 0건</b>은
            398건·5,479건 전수 목록에서 이름이 일치하는 공식 행이 없었다는 뜻이며 안전을 보증하지 않습니다.
            <br />
            매칭 규칙: 완전일치(정규화 이름 같음) → 포함일치(이름 포함관계 + 제조사·수입사·유통사에 브랜드 토큰 일치). 어느 쪽도 아니면
            미확인. 출처 파일과 기간·기준일은 <span className="mono">data/public-db-report.json</span> 에 남겼습니다.
          </p>
        </div>
      </div>

      {/* ---------------- 한계·면책 ---------------- */}
      <h2 className="section-title">
        <span className="idx">한계</span> 한계와 면책 — 이 화면이 하지 않는 말
      </h2>
      <div className="fact-card">
        <ul className="rule-list">
          <li>
            <b>조회 결과 없음 ≠ 안전.</b> {SAFETY_NOTICE}
          </li>
          <li>
            <b>이름 일치 없음 ≠ 위험·불량.</b> 공개 공식 DB 4종과 이름을 전수 대조해 일치하는 공식 행이 없으면 수치를 비워 ‘미확인’으로 둔 것입니다.
          </li>
          <li>
            <b>국가 판정 없음.</b> 원산지를 단정하지 않습니다. AI 원문에 나온 나라 이름과 공개 표기만 셉니다.
          </li>
          <li>
            <b>추천 순위 아님.</b> GenRank.com 응답은 품질·판매 순위가 아닙니다. 각 질문에서 측정 원문을 확인하실 수 있습니다.
          </li>
          <li>
            <b>문장 단위 추출.</b> 제품의 수치·감미료는 그 제품 이름이 나온 문장(과 바로 다음 줄)에서만 뽑았습니다. 다른 제품의
            수치를 옮기지 않았고, 문장을 찾지 못한 제품은 인용 없이 ‘답변에 없음’으로 표시됩니다.
          </li>
          <li>
            <b>이름 매칭의 한계.</b> AI 제품명과 공개 DB 제품명은 표기가 달라(용량·괄호·브랜드명) 엄격한 포함 관계만 일치로 보았습니다.
          </li>
        </ul>
      </div>

      {/* ---------------- 다섯 가지 안내 화면 ---------------- */}
      <h2 className="section-title">
        <span className="idx">안내</span> 다섯 가지 안내 화면 — 막혔을 때 이렇게 말합니다
      </h2>
      <p>이 페이지는 {snapshot.meta.measuredWeek} 기준 집계입니다. 아래에서 질문을 선택하면 해당 질문의 새 측정 결과와 기준 주 답변을 확인할 수 있습니다.</p>
      <div style={{ height: 12 }} />
      <ErrorStates latestWeek={snapshot.meta.measuredWeek} />

      {/* ---------------- 질문 21개 ---------------- */}
      <h2 className="section-title">
        <span className="idx">질문</span> 이번 측정 {snapshot.meta.totals.questions}개 질문 — 원문·대조 보기
      </h2>
      <ul className="q-index" id="questions">
        {questions.map((q) => (
          <li key={q.slug}>
            <span className="g">{GROUP_LABEL[q.group]}</span>
            <span>
              <Link href={questionPath(q.slug)} prefetch={false}>{q.text}</Link>{' '}
              <QuestionSource slug={q.slug} label={q.text} compact />
            </span>
          </li>
        ))}
      </ul>

      <p className="safety-line" style={{ marginTop: 26 }}>
        전체 제품 {snapshot.meta.totals.products}개 뒷면 스티커는 <Link href="/p" style={{ fontWeight: 700, textDecoration: 'underline' }}>/p</Link>
        에서 · 사이트 주소 {SITE_URL.replace(/^https?:\/\//, '')} · 데이터·규칙은{' '}
        <span className="mono">scripts/build-snapshot.mjs</span> · <span className="mono">lib/detect.ts</span>
      </p>
    </div>
  );
}
