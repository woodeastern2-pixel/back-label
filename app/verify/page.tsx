import type { Metadata } from 'next';
import Link from 'next/link';
import { snapshot } from '@/lib/snapshot';
import { EVIDENCE, GENRANK_WEB, LOCAL_URL, RUN_COMMANDS, shortSha } from '@/lib/evidence';
import { STATES, STATE_NOTE } from '@/lib/states';
import { SITE_URL } from '@/lib/site';
import { V10_CATEGORY_DEFS } from '@/lib/v10-categories';

export const metadata: Metadata = {
  title: '출처 및 검증 — 버전·커밋·테스트·실행·상태·시연 영상',
  description:
    '뒷면 스티커 v10.0의 출처(GenRank.com·식약처 공개 DB), 원문 질문 URL, 날짜 3종 라벨(GenRank 판·방법론·식약처 DB 기준일), 실행 명령, 상태 안내 7종, 커밋 SHA, 테스트 수, 시연 영상을 한 화면에서 확인합니다.',
  alternates: { canonical: '/verify' },
  openGraph: { url: '/verify', title: '출처 및 검증 · 뒷면 스티커' },
};

export const dynamic = 'force-static';

const REPO = 'https://github.com/woodeastern2-pixel/back-label';

export default function VerifyPage() {
  const q = snapshot.questions.find((x) => x.slug === 'food-frozen-best-general');
  const questionUrl = q?.genrankUrl ?? EVIDENCE.genrankQuestionUrl;
  const t = snapshot.meta.totals;
  const livePending = !EVIDENCE.liveCommit || !EVIDENCE.liveDeploymentId;
  const categoryLinks = V10_CATEGORY_DEFS.map((d) => {
    const sq = snapshot.questions.find((x) => x.slug === d.slug);
    return { key: d.key, label: d.label, slug: d.slug, source: d.source, url: sq?.genrankUrl ?? `https://www.genrank.com/ko-kr/q/${d.slug}` };
  });
  return (
    <div className="wrap wrap--narrow v82-doc">
      <header className="page-head">
        <p className="kicker">출처: GenRank.com · 식약처 공개 DB · v{EVIDENCE.version.slice(1)}</p>
        <h1 className="page-title">출처 및 검증</h1>
        <p className="page-lead">
          앞면은 AI가 말한 것, 뒷면은 AI가 말하지 않은 것. 이 화면 하나로 서비스·원문·실행법·상태 7종·커밋·테스트 수·날짜 3종 라벨·캡처를
          모두 확인할 수 있습니다.
        </p>
        <p className="v82-note" data-testid="verify-version">
          {EVIDENCE.version} · 앱 커밋 {shortSha(EVIDENCE.appCommit)} · 문서 커밋 {shortSha(EVIDENCE.docsCommit)} · 이전 앱 커밋{' '}
          {EVIDENCE.previousAppCommit}
        </p>
      </header>

      <section className="v82-card" data-testid="verify-identity">
        <h2>1. 버전 · 커밋 · 라이브</h2>
        <table className="v82-kv">
          <tbody>
            <tr>
              <th scope="row">버전</th>
              <td>{EVIDENCE.title}</td>
            </tr>
            <tr>
              <th scope="row">앱 커밋 SHA</th>
              <td>
                <code data-testid="verify-app-commit">{EVIDENCE.appCommit}</code>
              </td>
            </tr>
            <tr>
              <th scope="row">문서 커밋 SHA</th>
              <td>
                <code data-testid="verify-docs-commit">{EVIDENCE.docsCommit}</code>
              </td>
            </tr>
            <tr>
              <th scope="row">라이브</th>
              <td>
                <a href={EVIDENCE.liveUrl} target="_blank" rel="noopener noreferrer">
                  {EVIDENCE.liveUrl}
                </a>
                {livePending ? null : (
                  <>
                    {' '}
                    · 배포 {EVIDENCE.liveDeploymentId} · 라이브 커밋 {EVIDENCE.liveCommit}
                  </>
                )}
                <br />
                <span data-testid="verify-live-status">{EVIDENCE.liveStatus}</span>
              </td>
            </tr>
            <tr>
              <th scope="row">저장소</th>
              <td>
                <a href={`${REPO}/tree/main`} target="_blank" rel="noopener noreferrer">
                  {REPO}
                </a>
                · <a href={`${REPO}/blob/main/docs/submission-v10.md`}>docs/submission-v10.md</a> ·{' '}
                <a href={`${REPO}/blob/main/README.md`}>README.md</a>
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className="v82-card" data-testid="verify-tests">
        <h2>2. 테스트 · 검증</h2>
        <ul>
          <li>
            단위 테스트 <b data-testid="verify-test-count">{`npm test ${EVIDENCE.testCount}/${EVIDENCE.testCount}`}</b> (v9.1 173개 +
            v10 동적 선정 엔진 · 카테고리 · 비교 · 내 아이 기준 · 정직성 회귀)
          </li>
          <li>
            <code>npm run typecheck</code> (tsc --noEmit) 통과 · <code>npm run build</code> 정적 {EVIDENCE.staticPages}페이지
            (홈 · /c 카테고리 6 · /compare · /p · /facts · /basket · /scan · /states · /verify · sitemap·robots 등)
          </li>
          <li>
            <code>npm run verify:v10</code> — 로컬 프로덕션 빌드에서 Playwright 실측: 320 · 390 · 1280 · 1440 가로 넘침 0 ·
            대비 AA(본문 4.5:1) · 터치 44px 이상 · JS-off 요약 · 콘솔 오류·외부 요청 0 · 캡처 docs/screenshots-v10/
          </li>
          <li>
            <Link href="/states" data-testid="verify-states-link">
              상태 안내 7종 (/states)
            </Link>
            · {STATES.length}종 · {STATE_NOTE}
          </li>
        </ul>
      </section>

      <section className="v82-card" data-testid="verify-run">
        <h2>3. 실행 · 정적 생성 (force-static)</h2>
        <pre className="v82-code">
          <code>{RUN_COMMANDS.join('\n')}</code>
        </pre>
        <p>
          <code>npm start</code> 뒤 <a href={LOCAL_URL}>{LOCAL_URL}</a>. <code>GENRANK_API_KEY</code>는 서버 환경변수 전용(선택)이며 키가
          없어도 모든 화면이 동작합니다. 홈·간식 카테고리·/compare 은 <code>dynamic = &apos;force-static&apos;</code>으로 빌드 시점에
          정적 생성됩니다 — 홈은 배포에 포함된 2026-12-27 판별 JSON(data/v9-editions/2026-12-27/), 간식 카테고리는
          data/snapshot.json(2026-12-20 판 스냅샷)으로 만들어요. 현재 실시간 API 재호출·자동 갱신은 하지 않습니다. 타입 검사{' '}
          <code>npm run typecheck</code>.
        </p>
      </section>

      <section className="v82-card" data-testid="verify-sources">
        <h2>4. 출처 · 날짜 3종 라벨 분리</h2>
        <ul>
          <li>
            <b>GenRank 판</b> — 아이스크림 질문: <b>2026-12-27</b> 판(API v2 실측 응답 6개 · 서버 측 4콜, capturedAt
            2026-12-29T00:41:00+09:00) / 간식 카테고리 질문: <b>2026-12-20</b> 판 스냅샷(질문 {t.questions}개 · 응답 {t.answers}개)
          </li>
          <li>
            <b>방법론</b> — 아이스크림 <b>7.3</b> · 간식 카테고리 스냅샷 <b>7.2</b>
          </li>
          <li>
            <b>식약처 DB 기준일</b> — <b>2026-12-23</b> (전국통합식품영양성분정보 · 이름 정확 일치(exact)일 때만 숫자 · 포장 1개 분량
            아님)
          </li>
          <li>
            GenRank.com: <a href={GENRANK_WEB} target="_blank" rel="noopener noreferrer">{GENRANK_WEB}</a> · 모델 {t.models}곳 · 제품
            엔티티 {t.products.toLocaleString()}개 · 공개 DB 350,238행 대조(정확 일치 253개)
          </li>
        </ul>
        <p className="v82-note">원문 질문 URL — 대표(아이스크림) 및 v10 간식 카테고리</p>
        <ul data-testid="verify-question-list">
          <li>
            아이스크림:{' '}
            <a href={questionUrl} target="_blank" rel="noopener noreferrer" data-testid="verify-question-url">
              {questionUrl}
            </a>
          </li>
          {categoryLinks.map((c) => (
            <li key={c.key}>
              {c.label}({c.source === 'edition' ? '2026-12-27 판' : '2026-12-20 판 스냅샷'}):{' '}
              <a href={c.url} target="_blank" rel="noopener noreferrer">
                {c.url}
              </a>
            </li>
          ))}
        </ul>
        <p>
          <Link href="/facts" data-testid="verify-facts-link">
            찾아낸 사실 /facts
          </Link>{' '}
          · <Link href="/p">전체 제품 1,413개</Link> · <Link href="/compare">두 제품 비교 /compare</Link>
        </p>
      </section>

      <section className="v82-card" data-testid="verify-demo">
        <h2>5. 시연 영상 · 캡처</h2>
        <ul>
          <li>
            시연 영상 ({EVIDENCE.demoVersion} · {EVIDENCE.demoSeconds}초 세로 1080×1920 — 이전 버전 기록):{' '}
            <a href={EVIDENCE.demoVideoUrl} target="_blank" rel="noopener noreferrer" data-testid="verify-demo-link">
              {EVIDENCE.demoVideoUrl}
            </a>
          </li>
          <li>
            v10 캡처: <a href={`${REPO}/tree/main/docs/screenshots-v10`}>docs/screenshots-v10/</a> · 상태별 캡처:{' '}
            <Link href="/states">/states</Link>
          </li>
          <li>390×844 · 1280×800 · 320×568 · 1440×900 viewport 캡처 · 물리폰 카메라 OCR은 미검증(viewport 기준)</li>
        </ul>
      </section>

      <p className="v82-links">
        <Link href="/">홈으로</Link> · <Link href="/facts">/facts</Link> · <Link href="/states">/states</Link> ·{' '}
        <a href={SITE_URL}>라이브 {SITE_URL}</a>
      </p>
    </div>
  );
}
