import type { Metadata } from 'next';
import Link from 'next/link';
import { snapshot } from '@/lib/snapshot';
import { EVIDENCE, GENRANK_WEB, LOCAL_URL, RUN_COMMANDS, shortSha } from '@/lib/evidence';
import { STATES, STATE_NOTE } from '@/lib/states';
import { SITE_URL } from '@/lib/site';

export const metadata: Metadata = {
  title: '출처 및 검증 — 버전·커밋·테스트·실행·상태·시연 영상',
  description:
    '뒷면 스티커 v8.3의 출처(GenRank.com·식약처 공개 DB), 원문 질문 URL, 실행 명령, 상태 안내 7종, 커밋 SHA, 테스트 수, 시연 영상을 한 화면에서 확인합니다.',
  alternates: { canonical: '/verify' },
  openGraph: { url: '/verify', title: '출처 및 검증 · 뒷면 스티커' },
};

export const dynamic = 'force-static';

const REPO = 'https://github.com/woodeastern2-pixel/back-label';

export default function VerifyPage() {
  const q = snapshot.questions.find((x) => x.slug === 'food-frozen-best-general');
  const questionUrl = q?.genrankUrl ?? EVIDENCE.genrankQuestionUrl;
  const t = snapshot.meta.totals;
  return (
    <div className="wrap wrap--narrow v82-doc">
      <header className="page-head">
        <p className="kicker">
          출처: GenRank.com · 식약처 공개 DB · v{EVIDENCE.version.slice(1)} · {snapshot.meta.measuredWeek} 측정
        </p>
        <h1 className="page-title">출처 및 검증</h1>
        <p className="page-lead">
          앞면은 AI가 말한 것, 뒷면은 AI가 말하지 않은 것. 이 화면 하나로 서비스·원문·실행법·상태 7종·커밋·테스트 수·시연 영상을 모두
          확인할 수 있습니다.
        </p>
        <p className="v82-note" data-testid="verify-version">
          {EVIDENCE.version} · 앱 커밋 {shortSha(EVIDENCE.appCommit)} · 문서 커밋 {shortSha(EVIDENCE.docsCommit)} · 이전 앱 커밋{' '}
          {shortSha(EVIDENCE.previousAppCommit)}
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
                </a>{' '}
                · 이전 배포 {EVIDENCE.liveDeploymentId} · 당시 앱 커밋 {EVIDENCE.liveCommit}
                <br />
                <span data-testid="verify-live-status">{EVIDENCE.liveStatus}</span>
              </td>
            </tr>
            <tr>
              <th scope="row">저장소</th>
              <td>
                <a href={`${REPO}/tree/main`} target="_blank" rel="noopener noreferrer">
                  {REPO}
                </a>{' '}
                · <a href={`${REPO}/blob/main/docs/submission-v8_3.md`}>docs/submission-v8_3.md</a> ·{' '}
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
            단위 테스트 <b data-testid="verify-test-count">{`npm test ${EVIDENCE.testCount}/${EVIDENCE.testCount}`}</b> (기존 133개와 추가 17개)
          </li>
          <li>
            <code>npm run typecheck</code> (tsc --noEmit) 통과 · <code>npm run build</code> 정적 {EVIDENCE.staticPages}페이지
          </li>
          <li>
            <code>npm run verify:v8.3</code> — 7경로 × 6크기(320·360·390·430·1280·1440) = 42뷰포트 가로 넘침 0 · 첫 HTML 로딩 문구 0건 · 키 노출 0건 · 미등록 slug 404 · /p 1,413개 제품 링크 · 253개 exact · OCR
          </li>
          <li>
            상태 7종 실제 재현: 빈 검색 · 7초 지연(다시 조회 복구) · 요청 중단(API 실패) · 429 · 키 없음 서버 · 카메라 없음 · 손상 파일 OCR
          </li>
          <li>
            <Link href="/states" data-testid="verify-states-link">
              상태 안내 7종 (/states)
            </Link>{' '}
            · {STATES.length}종 · {STATE_NOTE}
          </li>
        </ul>
      </section>

      <section className="v82-card" data-testid="verify-run">
        <h2>3. 실행 (Node.js {EVIDENCE.node} · npm {EVIDENCE.npm}, engines &gt;=20.9.0)</h2>
        <pre className="v82-code">
          <code>{RUN_COMMANDS.join('\n')}</code>
        </pre>
        <p>
          <code>npm start</code> 뒤 <a href={LOCAL_URL}>{LOCAL_URL}</a>. <code>GENRANK_API_KEY</code>는 서버 환경변수 전용(선택)이며 키가
          없어도 <code>data/snapshot.json</code> 기준 주({EVIDENCE.baselineWeek}) 자료로 뒤집기와 저장을 사용할 수 있습니다. 주간 조회에는 서버 키가 필요합니다. 타입 검사{' '}
          <code>npm run typecheck</code>.
        </p>
      </section>

      <section className="v82-card" data-testid="verify-sources">
        <h2>4. 출처 · 원문 · 날짜 3분리</h2>
        <ul>
          <li>
            GenRank.com 원문 질문(대표):{' '}
            <a href={questionUrl} target="_blank" rel="noopener noreferrer" data-testid="verify-question-url">
              {questionUrl}
            </a>
          </li>
          <li>
            GenRank.com: <a href={GENRANK_WEB} target="_blank" rel="noopener noreferrer">{GENRANK_WEB}</a> · 측정 응답 {t.answers}개(질문{' '}
            {t.questions}개 · 모델 {t.models}곳 · 제품 엔티티 {t.products.toLocaleString()}개)
          </li>
          <li>비교 기준 주 {EVIDENCE.baselineWeek} (GenRank.com 측정 스냅샷) · 식약처 DB 기준일 {EVIDENCE.dbSourceDate} · 시연 시 API 측정 주 {EVIDENCE.apiWeek}</li>
          <li>
            <Link href="/facts" data-testid="verify-facts-link">
              찾아낸 사실 /facts
            </Link>{' '}
            · 공개 DB 350,238행 대조(정확 일치 253개) · <Link href="/p">전체 제품 1,413개</Link>
          </li>
        </ul>
      </section>

      <section className="v82-card" data-testid="verify-demo">
        <h2>5. 기준을 바꾸고 선택을 저장하는 과정</h2>
        <video controls playsInline preload="none" width="300" style={{maxWidth:'100%', maxHeight:'62vh'}}
          src={EVIDENCE.demoVideoUrl} aria-label="뒷면 스티커 당류와 열량 기준 전환 시연">
          <track kind="captions" srcLang="ko" label="한국어" src={EVIDENCE.demoCaptionUrl} />
        </video>
        <ul>
          <li>
            시연 영상 ({EVIDENCE.demoVersion} · {EVIDENCE.demoSeconds}초 · {EVIDENCE.demoResolution ?? '1080×1920'} · {EVIDENCE.demoAudio ?? '한국어 자막'}){' '}
            <a href={EVIDENCE.demoVideoUrl} target="_blank" rel="noopener noreferrer" data-testid="verify-demo-link">
              {EVIDENCE.demoVideoUrl}
            </a>
            {EVIDENCE.demoYouTubeUrl ? (
              <>
                {' '}·{' '}
                <a href={EVIDENCE.demoYouTubeUrl} target="_blank" rel="noopener noreferrer" data-testid="verify-youtube-link">
                  YouTube 공개 영상 ↗
                </a>
              </>
            ) : null}
          </li>
          <li>
            로컬 프로덕션 화면에서 대표 질문의 공개 API 응답을 연결해 녹화했습니다.
            <a href={EVIDENCE.previousDemoUrl}>이전 시연 ({EVIDENCE.previousDemoVersion})</a>
          </li>
          <li>
            이전 v8.2 캡처 <a href={`${REPO}/tree/main/docs/screenshots-v8_2`}>docs/screenshots-v8_2/</a> · 상태별 캡처:{' '}
            <Link href="/states">/states</Link>
          </li>
          <li>390×844 viewport 캡처 · 물리폰 카메라 OCR은 미검증(viewport 기준)</li>
        </ul>
      </section>

      <p className="v82-links">
        <Link href="/">홈으로</Link> · <Link href="/facts">/facts</Link> · <Link href="/states">/states</Link> ·{' '}
        <a href={SITE_URL}>라이브 {SITE_URL}</a>
      </p>
    </div>
  );
}
