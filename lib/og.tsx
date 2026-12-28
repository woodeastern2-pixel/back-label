import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ImageResponse } from 'next/og';
import { snapshot, productMap, questionMap } from './snapshot';
import { nutritionKcalText, nutritionOriginText, nutritionSugarText } from './publicDb';
import { buildV9HomeLens } from './v9-home';
import type { V9Lens } from './v9-answer-lens';
import type { Product, Question } from './types';

/** 동적 og:image (1200×630) v2 모던 클린 — KS X 1001 + 스냅샷 글자를 담은 Noto Sans KR 서브셋(assets/fonts/NotoSansKR-og.ttf). */
const BG = '#F5F6F8';
const CARD = '#FFFFFF';
const INK = '#111827';
const INK2 = '#374151';
const MUTED = '#6B7280';
const FAINT = '#9CA3AF';
const LINE = '#E5E7EB';
const LINE_SOFT = '#ECEEF2';
const ROSE = '#E11D48';
const ROSE_BG = '#FFF1F2';
const ROSE_INK = '#BE123C';
const EMERALD_BG = '#ECFDF5';
const EMERALD_INK = '#047857';
const SLATE = '#475569';
const SLATE_BG = '#F1F5F9';
const SURFACE2 = '#F8FAFC';
const FAMILY = 'Noto Sans KR OG';

let fontPromise: Promise<ArrayBuffer | null> | null = null;
async function loadFont(): Promise<ArrayBuffer | null> {
  if (!fontPromise) {
    fontPromise = readFile(path.join(process.cwd(), 'assets', 'fonts', 'NotoSansKR-og.ttf'))
      .then((buf) => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer)
      .catch(() => null);
  }
  return fontPromise;
}

function cut(s: string, max: number): string {
  const t = String(s ?? '');
  return t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`;
}

function fmt(n: number | null): string {
  if (n === null) return '—';
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);
}

function Logo() {
  return (
    <div
      style={{
        display: 'flex',
        position: 'relative',
        width: 54,
        height: 54,
        backgroundColor: INK,
        borderRadius: 15,
      }}
    >
      <div style={{ display: 'flex', position: 'absolute', left: 12, top: 11, width: 19, height: 32, backgroundColor: '#ffffff', borderRadius: 6 }} />
      <div style={{ display: 'flex', position: 'absolute', left: 24, top: 11, width: 20, height: 32, backgroundColor: ROSE, borderRadius: 6 }} />
      <div style={{ display: 'flex', position: 'absolute', left: 29, top: 20, width: 10, height: 3, backgroundColor: '#ffffff', borderRadius: 2 }} />
      <div style={{ display: 'flex', position: 'absolute', left: 29, top: 27, width: 10, height: 3, backgroundColor: '#ffffff', borderRadius: 2 }} />
    </div>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: BG,
        color: INK,
        padding: '32px 52px 28px',
        fontFamily: FAMILY,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <Logo />
          <div style={{ display: 'flex', fontSize: 42, fontWeight: 900, letterSpacing: -1.4 }}>뒷면 스티커</div>
        </div>
        <div style={{ display: 'flex', fontSize: 21, color: MUTED, fontWeight: 500 }}>출처: GenRank.com · {snapshot.meta.measuredWeek} 측정</div>
      </div>
      <div style={{ display: 'flex', height: 1, backgroundColor: LINE, marginTop: 14 }} />
      <div style={{ display: 'flex', flex: 1, flexDirection: 'column', paddingTop: 18, minHeight: 0 }}>{children}</div>
    </div>
  );
}

function Pill({ text, bg, color, size = 19, padX = 14, padY = 7 }: { text: string; bg: string; color: string; size?: number; padX?: number; padY?: number }) {
  return (
    <div
      style={{
        display: 'flex',
        alignSelf: 'flex-start',
        backgroundColor: bg,
        color,
        fontSize: size,
        fontWeight: 700,
        padding: `${padY}px ${padX}px`,
        borderRadius: 999,
      }}
    >
      {text}
    </div>
  );
}

function MarkPill({ text, kind }: { text: string; kind: 'said' | 'miss' | 'slate' | 'hit' }) {
  const style =
    kind === 'said'
      ? { bg: EMERALD_BG, color: EMERALD_INK }
      : kind === 'miss'
        ? { bg: ROSE_BG, color: ROSE_INK }
        : kind === 'hit'
          ? { bg: EMERALD_INK, color: '#ffffff' }
          : { bg: SLATE_BG, color: SLATE };
  return (
    <div style={{ display: 'flex', fontSize: 15, fontWeight: 700, padding: '3px 9px', borderRadius: 999, backgroundColor: style.bg, color: style.color }}>
      {text}
    </div>
  );
}

function ProductOg({ product }: { product: Product }) {
  const c = product.claims;
  const rows: { label: string; ai: string; mark: string; kind: 'said' | 'miss'; db: string | null }[] = [
    { label: '열량', ai: c.kcal !== null ? `${fmt(c.kcal)}kcal` : '답변에 없음', mark: c.kcal !== null ? '기재됨' : '누락', kind: c.kcal !== null ? 'said' : 'miss', db: nutritionKcalText(product.mfds.nutrition) },
    { label: '당류', ai: c.sugar !== null ? `${fmt(c.sugar)}g` : '답변에 없음', mark: c.sugar !== null ? '기재됨' : '누락', kind: c.sugar !== null ? 'said' : 'miss', db: nutritionSugarText(product.mfds.nutrition) },
    { label: '원산지', ai: c.origin ? '원산지 언급' : '답변에 없음', mark: c.origin ? '기재됨' : '누락', kind: c.origin ? 'said' : 'miss', db: nutritionOriginText(product.mfds.nutrition) },
    {
      label: '감미료',
      ai: c.sweeteners.length ? c.sweeteners.join('·') : c.genericSweetener ? '대체당 뭉뚱그림' : '답변에 없음',
      mark: c.sweeteners.length ? '기재됨' : c.genericSweetener ? '이름 없음' : '누락',
      kind: c.sweeteners.length ? 'said' : 'miss',
      db: null,
    },
  ];
  const badge =
    product.missing.length > 0 ? `누락 ${product.missing.length} · ${product.missing.join(' · ')}` : '누락 없음 · 세 칸 모두 기재';
  return (
    <Frame>
      <div style={{ display: 'flex', flex: 1, gap: 30, minHeight: 0 }}>
        {/* 앞면 */}
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
          <Pill text="앞면 · AI가 말한 것" bg={ROSE_BG} color={ROSE_INK} size={19} />
          <div style={{ display: 'flex', fontSize: 54, fontWeight: 900, lineHeight: 1.14, letterSpacing: -1.6, marginTop: 12 }}>
            {cut(product.name, 32)}
          </div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              backgroundColor: CARD,
              border: `1.5px solid ${LINE}`,
              borderLeft: `4px solid ${INK}`,
              borderRadius: 20,
              padding: '15px 20px',
              marginTop: 14,
              boxShadow: '0 18px 50px -12px rgba(15, 23, 42, 0.08)',
            }}
          >
            <div style={{ display: 'flex', fontSize: 25, fontWeight: 700, lineHeight: 1.45, color: INK2 }}>
              {product.quote ? `“${cut(product.quote.text, 86)}”` : 'AI 추천 목록에 이름이 올랐습니다.'}
            </div>
            <div style={{ display: 'flex', fontSize: 18, color: FAINT, marginTop: 8 }}>
              {product.quote ? `— ${product.quote.modelName} · ${cut(product.quote.questionText, 24)}` : `GenRank.com ${snapshot.meta.measuredWeek} 측정`}
            </div>
          </div>
          <div style={{ display: 'flex', marginTop: 14 }}>
            <Pill text={badge} bg={ROSE_BG} color={ROSE_INK} size={21} padX={16} padY={8} />
          </div>
          <div style={{ display: 'flex', fontSize: 18, color: FAINT, marginTop: 'auto' }}>
            출처: GenRank.com · 회수·부적합 조회 결과 없음은 안전 보증이 아님
          </div>
        </div>

        {/* 뒷면 — 영양정보 · 공개 DB 대조 */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            width: 430,
            backgroundColor: CARD,
            border: `1px solid ${LINE}`,
            borderRadius: 24,
            padding: '16px 20px 14px',
            boxShadow: '0 18px 50px -12px rgba(15, 23, 42, 0.10)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', borderBottom: `2px solid ${INK}`, paddingBottom: 6 }}>
            <div style={{ display: 'flex', fontSize: 21, fontWeight: 900, letterSpacing: -0.4 }}>영양정보 · 공개 DB 대조</div>
            <div style={{ display: 'flex', fontSize: 15, color: FAINT }}>{snapshot.meta.measuredWeek}</div>
          </div>
          <div style={{ display: 'flex', fontSize: 23, fontWeight: 900, marginTop: 8, lineHeight: 1.2, letterSpacing: -0.5 }}>{cut(product.name, 22)}</div>
          <div style={{ display: 'flex', fontSize: 15, color: FAINT, marginBottom: 4 }}>AI 답변 원문 ↔ 식약처 공개 DB</div>
          {rows.map((r) => (
            <div
              key={r.label}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                borderTop: `1px solid ${LINE_SOFT}`,
                padding: '7px 0',
                gap: 6,
              }}
            >
              <div style={{ display: 'flex', width: 62, fontSize: 18, fontWeight: 900, flexShrink: 0 }}>{r.label}</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1, fontSize: 18, fontWeight: 700, color: r.kind === 'said' ? INK : FAINT }}>
                <div style={{ display: 'flex', flexShrink: 0 }}>{r.ai}</div>
                <MarkPill text={r.mark} kind={r.kind} />
              </div>
              <div style={{ display: 'flex', flexShrink: 0, alignItems: 'center', gap: 5 }}>
                {r.db ? (
                  <>
                    <div style={{ display: 'flex', fontSize: 17, fontWeight: 800 }}>{r.db}</div>
                    <MarkPill text="DB 일치" kind="hit" />
                  </>
                ) : (
                  <MarkPill text="이름 일치 없음" kind="slate" />
                )}
              </div>
            </div>
          ))}
          {c.sugar !== null ? (
            <div style={{ display: 'flex', flexDirection: 'column', borderTop: `1px solid ${LINE_SOFT}`, paddingTop: 8, marginTop: 2 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, fontSize: 20, fontWeight: 900 }}>
                <div style={{ display: 'flex' }}>AI 답변 당류 {fmt(c.sugar)}g</div>
                <div style={{ display: 'flex', color: ROSE_INK }}>
                  식약처 DB {nutritionSugarText(product.mfds.nutrition) ?? '이름 일치 없음'}
                </div>
                <div style={{ display: 'flex', marginLeft: 'auto', fontSize: 14, fontWeight: 500, color: FAINT }}>
                  {nutritionKcalText(product.mfds.nutrition) ? `열량 ${nutritionKcalText(product.mfds.nutrition)}` : '열량 정보 없음'}
                </div>
              </div>
            </div>
          ) : null}
          <div style={{ display: 'flex', fontSize: 14, color: FAINT, marginTop: 'auto', borderTop: `1px solid ${LINE_SOFT}`, paddingTop: 6 }}>
            GenRank 원문 질문 · 뒷면 스티커 웹앱
          </div>
        </div>
      </div>
    </Frame>
  );
}

function QuestionOg({ q }: { q: Question }) {
  const s = q.stats;
  const groupLabel = q.group === 'kids' ? '아이 먹거리' : q.group === 'zero' ? '제로·저당' : '수입 과자';
  const cells = [
    { n: String(s.answers), l: '답변' },
    { n: String(s.kcalStated), l: '열량 kcal' },
    { n: String(s.sugarStated), l: '당류 g' },
    { n: String(s.originStated), l: '원산지' },
    { n: String(s.sweetenerSpecific), l: '감미료 이름' },
    { n: String(s.sweetenerNone), l: '언급 없음' },
  ];
  return (
    <Frame>
      <Pill text={`질문 원문 대조 · ${groupLabel}`} bg={ROSE_BG} color={ROSE_INK} size={19} />
      <div style={{ display: 'flex', fontSize: 46, fontWeight: 900, lineHeight: 1.24, letterSpacing: -1.4, marginTop: 12 }}>
        “{cut(q.text, 44)}”
      </div>
      <div style={{ display: 'flex', fontSize: 21, color: MUTED, marginTop: 10 }}>
        AI 6곳의 응답 원문 {s.answers}개에서 규칙으로 다시 센 값 — 이 질문의 뒷면
      </div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          backgroundColor: CARD,
          border: `1px solid ${LINE}`,
          borderRadius: 22,
          padding: '16px 24px',
          marginTop: 'auto',
          marginBottom: 14,
          gap: 4,
          boxShadow: '0 18px 50px -12px rgba(15, 23, 42, 0.08)',
        }}
      >
        {cells.map((c, i) => (
          <div
            key={c.l}
            style={{
              display: 'flex',
              flexDirection: 'column',
              flex: 1,
              borderLeft: i === 0 ? 'none' : `1px solid ${LINE_SOFT}`,
              paddingLeft: i === 0 ? 0 : 16,
            }}
          >
            <div style={{ display: 'flex', fontSize: 40, fontWeight: 900, letterSpacing: -1, color: INK }}>{c.n}</div>
            <div style={{ display: 'flex', fontSize: 15, color: MUTED, fontWeight: 600 }}>{c.l}</div>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', fontSize: 18, color: FAINT }}>출처: GenRank.com · genrank.com/ko-kr/q/{q.slug}</div>
    </Frame>
  );
}

function FactsOg() {
  const { kids, zero, import: imp } = snapshot.facts;
  const cells = [
    { n: `${kids.stats.kcalStated}/${kids.answers}`, l: '아이 먹거리 열량(kcal) 수치' },
    { n: `${kids.stats.originStated}/${kids.answers}`, l: '아이 먹거리 ‘원산지’ 언급' },
    { n: `${kids.stats.sweetenerSpecific}/${kids.answers}`, l: '아이 먹거리 감미료 이름' },
    { n: `${zero.stats.sweetenerSpecific}/${zero.answers}`, l: '제로·저당 감미료 이름' },
  ];
  return (
    <Frame>
      <Pill text="찾아낸 사실 · 근거 페이지" bg={ROSE_BG} color={ROSE_INK} size={19} />
      <div style={{ display: 'flex', fontSize: 47, fontWeight: 900, lineHeight: 1.22, letterSpacing: -1.4, marginTop: 12 }}>
        AI가 추천한 {snapshot.meta.totals.products}개 제품 —
      </div>
      <div style={{ display: 'flex', fontSize: 47, fontWeight: 900, lineHeight: 1.22, letterSpacing: -1.4, color: INK }}>
        아이 먹거리 {kids.answers}답변에 열량 {kids.stats.kcalStated} · 원산지 {kids.stats.originStated}
      </div>
      <div style={{ display: 'flex', fontSize: 47, fontWeight: 900, lineHeight: 1.22, letterSpacing: -1.4, color: ROSE_INK }}>
        감미료 이름은 {kids.stats.sweetenerSpecific}개뿐
      </div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          backgroundColor: CARD,
          border: `1px solid ${LINE}`,
          borderRadius: 22,
          padding: '16px 24px',
          marginTop: 'auto',
          marginBottom: 14,
          boxShadow: '0 18px 50px -12px rgba(15, 23, 42, 0.08)',
        }}
      >
        {cells.map((c, i) => (
          <div
            key={c.l}
            style={{
              display: 'flex',
              flexDirection: 'column',
              flex: 1,
              borderLeft: i === 0 ? 'none' : `1px solid ${LINE_SOFT}`,
              paddingLeft: i === 0 ? 0 : 18,
            }}
          >
            <div style={{ display: 'flex', fontSize: 42, fontWeight: 900, letterSpacing: -1, color: INK }}>{c.n}</div>
            <div style={{ display: 'flex', fontSize: 15, color: MUTED, fontWeight: 600 }}>{c.l}</div>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', fontSize: 18, color: FAINT }}>
        GenRank.com {snapshot.meta.measuredWeek} 측정 · 질문 {snapshot.meta.totals.questions} · 답변 {snapshot.meta.totals.answers} · 수입 과자 원산지 {imp.stats.originStated}/{imp.answers}
      </div>
    </Frame>
  );
}

function SectionOg({ type }: { type: string }) {
  const [title, subtitle, note] = type === 'scan'
    ? ['간식 뒷면 찍기', '원재료와 알레르기 표시를 확인하세요', '사진은 기기 안에서만 읽습니다']
    : type === 'basket'
      ? ['우리 집 장바구니', '지난번에 담은 간식을 다시 확인하세요', '이 브라우저에만 저장됩니다']
      : ['간식 이름으로 찾기', 'AI가 추천한 제품과 식약처 공개 자료', `제품 ${snapshot.meta.totals.products.toLocaleString('ko-KR')}개 · 영양성분 일치 ${snapshot.mfds.matched.nutrition}개`];
  return <Frame>
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'center', gap: 24 }}>
      <Pill text={note} bg={EMERALD_BG} color={EMERALD_INK} size={24} />
      <div style={{ display: 'flex', fontSize: 84, fontWeight: 900, letterSpacing: -3 }}>{title}</div>
      <div style={{ display: 'flex', fontSize: 38, color: INK2 }}>{subtitle}</div>
    </div>
  </Frame>;
}

function HomeOg() {
  const { kids, zero } = snapshot.facts;
  return (
    <Frame>
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'center', gap: 14 }}>
        <div style={{ display: 'flex', fontSize: 94, fontWeight: 900, letterSpacing: -4, lineHeight: 1 }}>뒷면 스티커</div>
        <div style={{ display: 'flex', fontSize: 36, fontWeight: 700, color: MUTED }}>AI 추천 간식, 뒷면 먼저 보세요</div>
        <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
          <Pill text="누락 3 · 열량 · 원산지 · 감미료" bg={ROSE_BG} color={ROSE_INK} size={24} padX={18} padY={9} />
          <div style={{ display: 'flex', backgroundColor: CARD, border: `1px solid ${LINE}`, color: INK, fontSize: 24, fontWeight: 700, padding: '9px 18px', borderRadius: 999 }}>
            아이 {kids.answers}답변 · 제로·저당 {zero.answers}답변
          </div>
        </div>
      </div>
      <div style={{ display: 'flex', fontSize: 19, color: FAINT }}>
        GenRank.com {snapshot.meta.measuredWeek} 측정 응답 {snapshot.meta.totals.answers}개 · 제품 엔티티 {snapshot.meta.totals.products}개 · 식품안전나라 OpenAPI 대조
      </div>
    </Frame>
  );
}

function V9Og({ lens, modelId }: { lens: V9Lens; modelId: string | null }) {
  const PAPER = '#F5F1E8';
  const PAPER_HI = '#FBF8F1';
  const INK = '#171713';
  const SOFT = '#4A463D';
  const STAMP = '#A52C20';
  const model = lens.models.find((m) => m.modelId === modelId) ?? lens.models[0];
  const mentionLine = !model
    ? ''
    : model.status !== 'ok'
      ? '응답 실패'
      : model.mentioned
        ? `이 답변에서 언급 · ${model.mentionRank ?? '?'}번째 등장`
        : '이 답변에서 언급 없음';
  const dbSugar = lens.dbFields.find((f) => f.key === 'sugar');
  const dbKcal = lens.dbFields.find((f) => f.key === 'kcal');
  const dbSodium = lens.dbFields.find((f) => f.key === 'sodium');
  const dbLine = [dbKcal, dbSugar, dbSodium]
    .filter((f) => f && f.value)
    .map((f) => `${f!.label} ${f!.value}${f!.unit ? ` ${f!.unit}` : ''}`)
    .join(' · ');
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: PAPER,
        color: INK,
        padding: '28px 44px 22px',
        fontFamily: FAMILY,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ display: 'flex', width: 42, height: 42, backgroundColor: INK, borderRadius: 8 }} />
          <div style={{ display: 'flex', fontSize: 30, fontWeight: 900, letterSpacing: -1 }}>뒷면 스티커</div>
          <div style={{ display: 'flex', fontSize: 20, fontWeight: 700, color: STAMP, marginLeft: 6 }}>AI 추천에도 뒷면이 있다</div>
        </div>
        <div style={{ display: 'flex', fontSize: 18, fontWeight: 700, color: SOFT }}>
          출처: GenRank.com · {lens.week} 판 · 방법론 {lens.methodology}
        </div>
      </div>
      <div style={{ display: 'flex', height: 2, backgroundColor: INK, marginTop: 10 }} />

      <div style={{ display: 'flex', flex: 1, gap: 26, paddingTop: 14, minHeight: 0 }}>
        {/* 앞면 — 거대 숫자 */}
        <div style={{ display: 'flex', flexDirection: 'column', width: 520, flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', fontSize: 17, fontWeight: 800, color: SOFT }}>앞면 · {lens.rank?.categoryName ?? '아이스크림'} 노출 순위</div>
            <div style={{ display: 'flex', fontSize: 17, fontWeight: 800, color: SOFT }}>2026-12-27 · 7.3</div>
          </div>
          <div style={{ display: 'flex', fontSize: 46, fontWeight: 900, letterSpacing: -1.4, marginTop: 4 }}>{lens.product.name}</div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 2 }}>
            <div style={{ display: 'flex', fontSize: 168, fontWeight: 900, lineHeight: 1, letterSpacing: -7 }}>{lens.rank?.rank ?? '—'}위</div>
            <div style={{ display: 'flex', fontSize: 40, fontWeight: 700, color: SOFT }}>/ {lens.rank?.total ?? '—'}</div>
          </div>
          <div style={{ display: 'flex', fontSize: 23, fontWeight: 800, color: STAMP, marginTop: 6 }}>
            GenRank 아이스크림 노출 순위 · 영양/품질 순위 아님
          </div>
          <div style={{ display: 'flex', fontSize: 20, fontWeight: 700, color: SOFT, marginTop: 6 }}>
            {lens.week} 측정 · 방법론 {lens.methodology}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', marginTop: 10, borderTop: `1px solid ${SOFT}`, paddingTop: 8 }}>
            <div style={{ display: 'flex', fontSize: 28, fontWeight: 900, letterSpacing: -0.6 }}>3회 측정 추이 {lens.rank?.trendArrow ?? '—'}</div>
            <div style={{ display: 'flex', fontSize: 16, fontWeight: 600, color: SOFT, marginTop: 2, lineHeight: 1.35 }}>
              분모 555→528→556 · 방법론 7.1→7.2→7.3 — 단순 개선으로 해석하지 않습니다
            </div>
          </div>
        </div>

        {/* 뒷면 — 모델·질문·인용·식약처 DB */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            flex: 1,
            minWidth: 0,
            backgroundColor: PAPER_HI,
            border: `2px solid ${INK}`,
            borderRadius: 4,
            padding: '12px 18px 12px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', borderBottom: `2px solid ${INK}`, paddingBottom: 4 }}>
            <div style={{ display: 'flex', fontSize: 20, fontWeight: 900 }}>뒷면 · 같은 질문 AI {lens.models.length}곳</div>
            <div style={{ display: 'flex', fontSize: 15, fontWeight: 700, color: SOFT }}>노출 순위 ≠ 품질 순위</div>
          </div>
          <div style={{ display: 'flex', fontSize: 19, fontWeight: 800, marginTop: 7, lineHeight: 1.3 }}>Q. {cut(lens.question.text, 30)}</div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 8 }}>
            <div style={{ display: 'flex', fontSize: 21, fontWeight: 900 }}>{cut(model?.name ?? '', 24)}</div>
            <div style={{ display: 'flex', fontSize: 16, fontWeight: 700, color: STAMP }}>{mentionLine}</div>
          </div>
          <div style={{ display: 'flex', fontSize: 17, fontWeight: 600, lineHeight: 1.4, marginTop: 4, borderLeft: `4px solid ${STAMP}`, paddingLeft: 8 }}>
            “{cut(model?.excerpt ?? '', 92)}”
          </div>
          <div style={{ display: 'flex', fontSize: 13, fontWeight: 600, color: SOFT, marginTop: 3 }}>
            질문 전체 답변 인용 · 특정 제품의 근거로 귀속하지 않음
          </div>
          <div style={{ display: 'flex', fontSize: 15, fontWeight: 700, marginTop: 8 }}>
            후보(등장 순번): {(model?.candidates ?? []).slice(0, 3).map((c) => `${c.rank ?? '?'}. ${c.name}`).join(' · ') || '없음'}
          </div>
          <div style={{ display: 'flex', fontSize: 14, fontWeight: 700, color: SOFT, marginTop: 3 }}>
            이 답변의 인용 {model?.citationCount ?? 0}건 · 등장 순번은 선호 순위가 아님
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', marginTop: 'auto', borderTop: `1px solid ${SOFT}`, paddingTop: 6 }}>
            <div style={{ display: 'flex', fontSize: 15, fontWeight: 800 }}>식약처 공개 DB 기준일 {lens.product.dbDate} · {lens.product.dbBasis} 기준</div>
            <div style={{ display: 'flex', fontSize: 19, fontWeight: 900, marginTop: 2 }}>{dbLine || 'DB 값 없음'}</div>
            <div style={{ display: 'flex', fontSize: 14, fontWeight: 700, color: STAMP, marginTop: 2 }}>
              AI 답변에서 확인되지 않은 값 → 포장 확인 · 미언급 ≠ 위험
            </div>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', borderTop: `2px solid ${INK}`, marginTop: 10, paddingTop: 6 }}>
        <div style={{ display: 'flex', fontSize: 15, fontWeight: 700, color: SOFT }}>{lens.question.url}</div>
        <div style={{ display: 'flex', fontSize: 15, fontWeight: 800 }}>출처: GenRank.com · 뒷면 스티커</div>
      </div>
    </div>
  );
}

export async function renderOg(type: string, slug: string | null, opts?: { modelId?: string }): Promise<ImageResponse> {
  const font = await loadFont();
  let node: React.ReactNode;
  if (type === 'v9' || type === 'v9-sticker') {
    const lens = buildV9HomeLens();
    node = lens ? <V9Og lens={lens} modelId={opts?.modelId ?? null} /> : <HomeOg />;
  } else if (type === 'product' && slug) {
    const p = productMap.get(slug);
    node = p ? <ProductOg product={p} /> : <HomeOg />;
  } else if (type === 'question' && slug) {
    const q = questionMap.get(slug);
    node = q ? <QuestionOg q={q} /> : <HomeOg />;
  } else if (['scan', 'catalog', 'basket'].includes(type)) {
    node = <SectionOg type={type} />;
  } else if (type === 'facts') {
    node = <FactsOg />;
  } else {
    node = <HomeOg />;
  }
  return new ImageResponse(node as React.ReactElement, {
    width: 1200,
    height: 630,
    fonts: font ? [{ name: FAMILY, data: font, weight: 400 as const, style: 'normal' as const }] : [],
  });
}
