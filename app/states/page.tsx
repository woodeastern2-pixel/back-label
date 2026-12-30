import type { Metadata } from 'next';
import Link from 'next/link';
import { snapshot } from '@/lib/snapshot';
import { EVIDENCE } from '@/lib/evidence';
import { STATE_NOTE, STATES } from '@/lib/states';
import { SITE_URL } from '@/lib/site';

export const metadata: Metadata = {
  title: '상태 안내 7종 — 실제 화면 문구·캡처·재현법',
  description:
    '뒷면 스티커의 7가지 상태(정상·빈 검색·지연·API 실패 429·키 없음·카메라 권한 거부·손상 OCR 실패)의 실제 화면 문구, 이어서 할 수 있는 것, 개별 캡처와 재현 방법. 정상 홈 HTML에는 오류·로딩 문구가 없습니다.',
  alternates: { canonical: '/states' },
  openGraph: { url: '/states', title: '상태 안내 7종 · 뒷면 스티커' },
};

export const dynamic = 'force-static';

export default function StatesPage() {
  const q = snapshot.questions.find((x) => x.slug === 'food-frozen-best-general');
  return (
    <div className="wrap wrap--narrow v82-doc">
      <header className="page-head">
        <p className="kicker">
          출처: GenRank.com · <time>{snapshot.meta.measuredWeek}</time> 측정 · v{EVIDENCE.version.slice(1)}
        </p>
        <h1 className="page-title">상태 안내 7종</h1>
        <p className="page-lead">
          정상 홈 HTML에는 오류 문구나 로딩 스피너를 그리지 않습니다. 아래 문구는 실제로 빈 결과·지연·실패·카메라 거부·손상 파일을
          만났을 때만 화면에 나타나며, SSR 첫 HTML 값(식약처 값·GenRank 원문 인용·근거 문장)은 그대로 유지됩니다. 이 페이지는 JavaScript
          없이도 읽을 수 있는 서버 렌더 도움말입니다.
        </p>
        <p className="v82-note" data-testid="states-note">
          {STATE_NOTE} · 아래 캡처는 v8.2 로컬 빌드에서 재현한 화면입니다. v8.3에서는 홈의 배치가 달라졌습니다 · 라이브 {EVIDENCE.liveUrl}
        </p>
        <p className="v82-links">
          <Link href="/verify" data-testid="states-verify-link">
            출처 및 검증 /verify
          </Link>{' '}
          · <Link href="/facts">찾아낸 사실 /facts</Link> · <Link href="/">홈으로</Link>
          {q ? (
            <>
              {' '}
              ·{' '}
              <a href={q.genrankUrl} target="_blank" rel="noopener noreferrer">
                GenRank 원문 질문 {q.genrankUrl}
              </a>
            </>
          ) : null}
        </p>
      </header>

      <div className="v82-doc-table-wrap">
        <table className="v82-table" data-testid="states-table">
          <caption>7종 상태 한눈에 보기 — 문구는 화면 그대로</caption>
          <thead>
            <tr>
              <th scope="col">상태</th>
              <th scope="col">화면 문구 (그대로)</th>
              <th scope="col">이어서 할 수 있는 것</th>
            </tr>
          </thead>
          <tbody>
            {STATES.map((s) => (
              <tr key={s.key} data-state={s.key}>
                <th scope="row">{s.name}</th>
                <td>
                  {s.wording.map((w) => (
                    <span key={w} className="v82-quote-line">
                      “{w}”
                    </span>
                  ))}
                </td>
                <td>{s.next}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <figure className="v82-figure">
        <img
          src="/states/v8_2-states-390.png"
          width={1630}
          height={1856}
          alt="뒷면 스티커 v8.2 상태별 캡처 7종 합본 — 물리폰 미검증 · 390×844 viewport · 합성 라벨"
          loading="lazy"
        />
        <figcaption>7상태 합본 · {STATE_NOTE}</figcaption>
      </figure>

      <section className="v82-state-list" aria-label="상태별 문구·캡처·재현법">
        {STATES.map((s, i) => (
          <article key={s.key} className="v82-state-card" data-state={s.key} data-testid={`state-doc-${s.key}`}>
            <p className="st-code">
              안내 {String(i + 1).padStart(2, '0')} · {s.key}
            </p>
            <h2>{s.name}</h2>
            <div className="v82-state-grid">
              <div>
                <h3>화면 문구 (그대로)</h3>
                <ul className="v82-wording">
                  {s.wording.map((w) => (
                    <li key={w}>
                      <q>{w}</q>
                    </li>
                  ))}
                </ul>
                <h3>이어서 할 수 있는 것</h3>
                <p>{s.next}</p>
                <h3>재현 방법</h3>
                <ol>
                  {s.reproduce.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ol>
              </div>
              <figure>
                <img
                  src={s.capture}
                  width={390}
                  height={844}
                  alt={`${s.caption} — 390×844 viewport 캡처`}
                  loading="lazy"
                />
                <figcaption>{s.caption}</figcaption>
              </figure>
            </div>
          </article>
        ))}
      </section>

      <p className="v82-note">
        재현·복구 검사는 <code>npm run verify:v8.2</code>가 로컬 프로덕션 빌드에서 수행합니다. 캡처 원본:{' '}
        <a href={`${SITE_URL}/states/state-normal.png`}>{SITE_URL}/states/state-normal.png</a> 등 · 문서:{' '}
        <Link href="/verify">출처 및 검증</Link>
      </p>
    </div>
  );
}
