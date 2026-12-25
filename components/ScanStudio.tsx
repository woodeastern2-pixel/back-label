'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  draftFromParsed,
  fieldStates,
  linesFromBlocks,
  missingFieldLabels,
  parseNumberDraft,
  parseNutritionLabel,
  repairedFieldLabels,
  splitDraftList,
  type OcrFieldKey,
  type ParsedLabel,
  type ScanDraft,
} from '@/lib/ocr';
import { lookupByName, rangeText, searchSnapshot, type ScanIndex } from '@/lib/scanLookup';
import { addBasketItem, readBasket, removeBasketItem, BASKET_EVENT } from '@/lib/basket';
import { productPath } from '@/lib/slug';
import { GROUP_NAME } from '@/lib/aisle';
import type { GroupKey } from '@/lib/types';

type TesseractModule = typeof import('tesseract.js');
type OcrWorker = Awaited<ReturnType<TesseractModule['createWorker']>>;

type Phase = 'idle' | 'ocr' | 'done' | 'error';

const EMPTY_DRAFT: ScanDraft = {
  productName: '',
  ingredients: '',
  kcal: '',
  sugar: '',
  sodium: '',
  origin: '',
  sweeteners: '',
  allergens: '',
};

function progressFromTesseract(status: string, p: number): { pct: number; msg: string } {
  const s = status.toLowerCase();
  const prog = Number.isFinite(p) ? Math.max(0, Math.min(1, p)) : 0;
  if (s.includes('recognizing text')) return { pct: 60 + Math.round(prog * 40), msg: '라벨 글자를 읽는 중…' };
  if (s.includes('loading tesseract core')) return { pct: 3 + Math.round(prog * 10), msg: '무료 OCR 엔진을 불러오는 중…' };
  if (s.includes('initializing tesseract')) return { pct: 13 + Math.round(prog * 4), msg: 'OCR 엔진을 준비하는 중…' };
  if (s.includes('loading language')) return { pct: 17 + Math.round(prog * 37), msg: '한국어·영어 인식 데이터를 불러오는 중…' };
  if (s.includes('initializing api')) return { pct: 54 + Math.round(prog * 6), msg: '인식기를 초기화하는 중…' };
  return { pct: Math.max(3, Math.min(60, Math.round(prog * 60))), msg: '라벨을 읽을 준비 중…' };
}

function confText(conf: number | null): string {
  return conf === null ? '인식됨' : `인식됨 · 신뢰도 ${conf}%`;
}

/** 큰 사진은 최대 1800px로 줄여 브라우저 메모리·시간을 아낀다 (기기 안에서만). */
async function prepareImage(file: File): Promise<Blob> {
  try {
    if (typeof createImageBitmap !== 'function') return file;
    const bmp = await createImageBitmap(file);
    const max = Math.max(bmp.width, bmp.height);
    if (max <= 1800) {
      bmp.close?.();
      return file;
    }
    const scale = 1800 / max;
    const w = Math.round(bmp.width * scale);
    const h = Math.round(bmp.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
    return blob ?? file;
  } catch {
    return file;
  }
}

export function ScanStudio() {
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState({ pct: 0, msg: '' });
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fileLabel, setFileLabel] = useState<string | null>(null);
  const [rawText, setRawText] = useState('');
  const [parsed, setParsed] = useState<ParsedLabel | null>(null);
  const [draft, setDraft] = useState<ScanDraft>(EMPTY_DRAFT);
  const [edited, setEdited] = useState<Partial<Record<OcrFieldKey, boolean>>>({});
  const [error, setError] = useState<string | null>(null);

  const [index, setIndex] = useState<ScanIndex | null>(null);
  const [indexError, setIndexError] = useState<string | null>(null);
  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupTouched, setLookupTouched] = useState(false);

  const [basketSlugs, setBasketSlugs] = useState<string[]>([]);

  const verdictRef = useRef<HTMLDivElement | null>(null);
  const previewRef = useRef<string | null>(null);
  const workerRef = useRef<OcrWorker | null>(null);
  const workerPromiseRef = useRef<Promise<OcrWorker> | null>(null);
  const runIdRef = useRef(0);

  /* ---------- 정적 인덱스(같은 출처) 불러오기 ---------- */
  const loadIndex = useCallback(() => {
    setIndexError(null);
    fetch('/scan-index.json')
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d: ScanIndex) => setIndex(d))
      .catch(() => setIndexError('교차 조회 인덱스를 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요.'));
  }, []);

  useEffect(() => {
    loadIndex();
  }, [loadIndex]);

  /* ---------- 판정 카드가 나오면 그 카드부터 보여 준다 (폼이 아니라 판정 먼저) ---------- */
  useEffect(() => {
    if (phase !== 'done') return;
    const id = requestAnimationFrame(() => {
      verdictRef.current?.scrollIntoView({ block: 'start' });
    });
    return () => cancelAnimationFrame(id);
  }, [phase]);

  /* ---------- 장바구니 상태 ---------- */
  useEffect(() => {
    const sync = () => {
      try {
        setBasketSlugs(readBasket().map((x) => x.slug));
      } catch {
        setBasketSlugs([]);
      }
    };
    sync();
    window.addEventListener(BASKET_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(BASKET_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  /* ---------- 워커 정리 ---------- */
  useEffect(
    () => () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
      const w = workerRef.current;
      workerRef.current = null;
      if (w) w.terminate().catch(() => {});
    },
    [],
  );

  const getWorker = useCallback(async (): Promise<OcrWorker> => {
    if (workerRef.current) return workerRef.current;
    if (!workerPromiseRef.current) {
      workerPromiseRef.current = (async () => {
        const T = await import('tesseract.js');
        const w = await T.createWorker(['eng', 'kor'], T.OEM.LSTM_ONLY, {
          workerPath: '/tesseract/worker.min.js',
          corePath: '/tesseract-core',
          langPath: '/tessdata',
          logger: (m: { status?: string; progress?: number }) => {
            setProgress(progressFromTesseract(String(m?.status ?? ''), Number(m?.progress ?? 0)));
          },
        });
        workerRef.current = w;
        return w;
      })();
      workerPromiseRef.current.catch(() => {
        workerPromiseRef.current = null;
      });
    }
    return workerPromiseRef.current;
  }, []);

  const runOcr = useCallback(
    async (file: File) => {
      const runId = runIdRef.current + 1;
      runIdRef.current = runId;
      setPhase('ocr');
      setError(null);
      setParsed(null);
      setEdited({});
      setRawText('');
      setLookupTouched(false);
      setLookupQuery('');
      setFileLabel(file.name);
      setProgress({ pct: 2, msg: '사진을 준비하는 중…' });

      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
      const url = URL.createObjectURL(file);
      previewRef.current = url;
      setPreviewUrl(url);

      try {
        const img = await prepareImage(file);
        const worker = await getWorker();
        if (runIdRef.current !== runId) return;
        const res = await worker.recognize(img as unknown as Parameters<OcrWorker['recognize']>[0], {}, { text: true, blocks: true });
        if (runIdRef.current !== runId) return;
        const text = String(res.data.text ?? '');
        const lines = linesFromBlocks(res.data.blocks);
        const pageConfidence = typeof res.data.confidence === 'number' && Number.isFinite(res.data.confidence) ? Math.round(res.data.confidence) : null;
        const next = parseNutritionLabel(text, lines, pageConfidence);
        setRawText(text);
        setParsed(next);
        setDraft(draftFromParsed(next));
        setProgress({ pct: 100, msg: '인식 완료' });
        setPhase('done');
      } catch (e) {
        if (runIdRef.current !== runId) return;
        setError(e instanceof Error ? e.message : '사진을 읽지 못했습니다.');
        setPhase('error');
      }
    },
    [getWorker],
  );

  const runSample = useCallback(
    async (name: 'label-clean.png' | 'label-hard.png') => {
      try {
        const res = await fetch(`/scan-samples/${name}`);
        if (!res.ok) throw new Error(`샘플을 불러오지 못했습니다 (HTTP ${res.status})`);
        const blob = await res.blob();
        const file = new File([blob], name, { type: blob.type || 'image/png' });
        await runOcr(file);
      } catch (e) {
        setError(e instanceof Error ? e.message : '샘플을 불러오지 못했습니다.');
        setPhase('error');
      }
    },
    [runOcr],
  );

  const onPickFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) void runOcr(f);
  };

  const resetScan = () => {
    runIdRef.current += 1;
    setPhase('idle');
    setParsed(null);
    setDraft(EMPTY_DRAFT);
    setEdited({});
    setRawText('');
    setError(null);
    setProgress({ pct: 0, msg: '' });
    setFileLabel(null);
    setLookupQuery('');
    setLookupTouched(false);
    if (previewRef.current) {
      URL.revokeObjectURL(previewRef.current);
      previewRef.current = null;
    }
    setPreviewUrl(null);
  };

  /* ---------- 편집된 입력값 → 결과 계산 (고치면 즉시 다시 계산) ---------- */
  const kcal = parseNumberDraft(draft.kcal);
  const sugar = parseNumberDraft(draft.sugar);
  const sodium = parseNumberDraft(draft.sodium);
  const origin = draft.origin.trim();
  const ingredientsText = draft.ingredients.replace(/\s+/g, ' ').trim();
  const sweeteners = useMemo(() => splitDraftList(draft.sweeteners), [draft.sweeteners]);
  const allergens = useMemo(() => splitDraftList(draft.allergens), [draft.allergens]);

  const states = useMemo(() => (parsed ? fieldStates(parsed, draft, edited) : []), [parsed, draft, edited]);
  const missing = useMemo(() => missingFieldLabels(states), [states]);
  const repaired = useMemo(() => repairedFieldLabels(states), [states]);

  // 제품명을 고치면 검색어도 따라간다 (검색어를 직접 만지기 전까지)
  useEffect(() => {
    if (!lookupTouched) setLookupQuery(draft.productName);
  }, [draft.productName, lookupTouched]);

  const snapHits = useMemo(() => (index && lookupQuery.trim() ? searchSnapshot(index.products, lookupQuery, 6) : []), [index, lookupQuery]);
  const recallHits = useMemo(() => (index ? lookupByName(index.recall, lookupQuery) : []), [index, lookupQuery]);
  const certHits = useMemo(() => (index ? lookupByName(index.cert, lookupQuery) : []), [index, lookupQuery]);
  const blockedHits = useMemo(() => (index ? lookupByName(index.blocked, lookupQuery) : []), [index, lookupQuery]);

  const setField = (key: OcrFieldKey, value: string) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setEdited((e) => ({ ...e, [key]: true }));
  };

  const toggleBasket = (slug: string, name: string) => {
    try {
      if (basketSlugs.includes(slug)) removeBasketItem(slug);
      else addBasketItem({ slug, name, addedAt: new Date().toISOString() });
      setBasketSlugs(readBasket().map((x) => x.slug));
    } catch {
      /* 저장 공간 권한이 막힌 경우 */
    }
  };

  const hasResult = phase === 'done' && parsed;
  const lowConfidence = parsed?.pageConfidence !== null && parsed?.pageConfidence !== undefined && parsed.pageConfidence < 70;
  const queryReady = lookupQuery.trim().length > 0;

  /* ---------- 한눈에 보는 판정 요약 문장 ---------- */
  const verdictHeadline = useMemo(() => {
    if (sweeteners.length > 0 || allergens.length > 0) {
      const bits: string[] = [];
      if (sweeteners.length > 0) bits.push(`감미료 ${sweeteners.length}종`);
      if (allergens.length > 0) bits.push(`주의 성분 ${allergens.length}종`);
      return `${bits.join(' · ')}을 찾았어요`;
    }
    if (kcal !== null || sugar !== null || sodium !== null) return '영양 숫자는 읽었어요 — 감미료·알레르기 표시는 못 찾았어요';
    return '라벨에서 읽은 값이 없어요 — 직접 입력이 필요해요';
  }, [sweeteners.length, allergens.length, kcal, sugar, sodium]);

  return (
    <div className="wrap scan-page v5-scan" data-testid="scan-page">
      <header className="v5-scan-head">
        <p className="v5-crumb">
          <Link href="/">뒷면 스티커</Link> / 뒷면 찍기
        </p>
        <p className="v5-scan-kicker">뒷면 라벨 촬영 · 브라우저 안에서만 분석</p>
        <h1 className="v5-scan-title">
          간식 뒷면을 찍으면 —
          <br />
          판정부터 먼저 보여드려요.
        </h1>
        <p className="v5-scan-lead">
          부모가 먼저 보는 순서 그대로 <b>① 원재료명 → ② 식품첨가물·감미료 → ③ 알레르기 유발물질 19종 → ④ 영양성분(열량·당류·나트륨) → ⑤ 원산지·회수·어린이
          품질인증</b>을 카드 하나에 정리합니다. 사진은 기기 안에서만 읽고(서버 업로드 0건), 못 읽은 칸은 지어내지 않고 ‘직접 입력 필요’로 둡니다.
        </p>
        <p className="scan-privacy" data-testid="scan-privacy">
          <b>사진은 기기 안에서만 분석되며 서버로 전송되지 않습니다.</b> OCR 인식 결과는 실제 포장 뒷면과 다를 수 있으니 직접 확인해 주세요.
        </p>
        <ul className="scan-badges" data-testid="scan-badges">
          <li>서버 업로드 0건</li>
          <li>외부 API 0개 · 비용 0원</li>
          <li>한국어+영어 무료 OCR · 브라우저 안에서 실행</li>
          <li>못 읽은 칸은 ‘직접 입력 필요’</li>
        </ul>
      </header>

      <section className="scan-input" aria-label="사진 촬영·업로드">
        <div className="scan-input-btns">
          <label className="sc-btn sc-btn--primary" data-testid="scan-camera-label">
            카메라로 촬영 · 사진 선택
            <input type="file" accept="image/*" capture="environment" onChange={onPickFile} data-testid="scan-camera-input" className="sc-file-input" />
          </label>
          <label className="sc-btn" data-testid="scan-file-label">
            PC에서 파일 선택
            <input type="file" accept="image/*" onChange={onPickFile} data-testid="scan-file-input" className="sc-file-input" />
          </label>
          <button type="button" className="sc-btn sc-btn--sample" onClick={() => void runSample('label-clean.png')} disabled={phase === 'ocr'} data-testid="scan-sample-clean">
            샘플 라벨로 바로 체험
          </button>
          <button type="button" className="sc-btn sc-btn--sample" onClick={() => void runSample('label-hard.png')} disabled={phase === 'ocr'} data-testid="scan-sample-hard">
            기울어진·노이즈 라벨 체험
          </button>
          {phase !== 'idle' ? (
            <button type="button" className="sc-btn sc-btn--ghost" onClick={resetScan} data-testid="scan-reset">
              처음부터
            </button>
          ) : null}
        </div>
        {fileLabel && phase !== 'done' ? (
          <p className="scan-file-label" data-testid="scan-file-label-text">
            선택한 사진: <span className="mono">{fileLabel}</span>
          </p>
        ) : !fileLabel ? (
          <p className="scan-file-label">모바일에서는 <b>카메라로 촬영</b>을 누르면 뒷면 카메라가 바로 열립니다.</p>
        ) : null}
      </section>

      {phase === 'ocr' ? (
        <section className="sc-progress" data-testid="scan-progress" aria-live="polite">
          <div className="sc-progress-head">
            <span>{progress.msg}</span>
            <b>{progress.pct}%</b>
          </div>
          <div className="sc-progress-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.pct}>
            <i style={{ width: `${Math.max(3, progress.pct)}%` }} />
          </div>
          <p className="sc-progress-note">사진은 이 브라우저 안에서만 읽습니다 — 서버로 보내지 않습니다.</p>
        </section>
      ) : null}

      {phase === 'error' ? (
        <section className="sc-error" data-testid="scan-error" role="alert">
          <b>사진을 읽지 못했습니다.</b>
          <p>{error ?? '알 수 없는 오류입니다.'} — 다른 사진으로 다시 시도해 주세요.</p>
          <button type="button" className="sc-btn" onClick={resetScan}>
            다시 시도
          </button>
        </section>
      ) : null}

      {hasResult && parsed ? (
        <section className="scan-result v5-scan-result" data-testid="scan-result">
          {/* ---------- 1) 한눈에 보는 판정 카드 (FIRST!) ---------- */}
          <div className="v5-verdict" data-testid="scan-verdict" ref={verdictRef}>
            <div className="v5-verdict-head">
              <p className="v5-verdict-kicker">
                한눈에 보는 판정
                {fileLabel ? (
                  <span className="sc-file-meta" data-testid="scan-file-label-text">
                    촬영 파일 <b className="mono">{fileLabel}</b>
                  </span>
                ) : null}
              </p>
              <h2 className="v5-verdict-title" data-testid="scan-verdict-title">
                {verdictHeadline}
              </h2>
              <p className="v5-verdict-sub">
                {draft.productName.trim() ? `‘${draft.productName.trim()}’ · ` : ''}
                {parsed.pageConfidence !== null ? `인식 신뢰도 ${parsed.pageConfidence}% · ` : ''}
                {missing.length ? `직접 입력 필요 ${missing.length}칸 (${missing.join(' · ')})` : '모든 칸 인식됨'}
                {parsed.serving ? ` · ${parsed.serving}` : ''}
              </p>
              {repaired.length || lowConfidence ? (
                <div className="v5-verdict-chips">
                  {repaired.length ? (
                    <span className="chip chip--ochre" data-testid="scan-repaired-chip">
                      OCR 보정 확인 필요: {repaired.join(' · ')}
                    </span>
                  ) : null}
                  {lowConfidence ? (
                    <span className="chip chip--red" data-testid="scan-lowconf-warning">
                      신뢰도가 낮아요 — 값을 직접 확인·수정해 주세요
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>

            {/* 열량 · 당류 · 나트륨 큰 숫자 3칸 + 원산지 */}
            <div className="v5-verdict-nums" data-testid="scan-verdict-nums">
              <div className="v5-vnum">
                <span>열량</span>
                <b data-testid="scan-kcal-value">
                  {kcal !== null ? kcal : '—'}
                  <small>{kcal !== null ? 'kcal' : ''}</small>
                </b>
              </div>
              <div className="v5-vnum">
                <span>당류</span>
                <b data-testid="scan-sugar-value">
                  {sugar !== null ? sugar : '—'}
                  <small>{sugar !== null ? 'g' : ''}</small>
                </b>
              </div>
              <div className="v5-vnum">
                <span>나트륨</span>
                <b data-testid="scan-sodium-value">
                  {sodium !== null ? sodium : '—'}
                  <small>{sodium !== null ? 'mg' : ''}</small>
                </b>
              </div>
              <div className="v5-vnum v5-vnum--text">
                <span>원산지</span>
                <b data-testid="scan-origin-value">{origin || '미인식'}</b>
              </div>
            </div>

            <ol className="v5-verdict-rows">
              <li data-step="1">
                <span className="v5-vr-no">1</span>
                <div>
                  <h3>원재료명</h3>
                  {ingredientsText ? (
                    <p className="v5-vr-main" data-testid="scan-ingredients">
                      {ingredientsText}
                    </p>
                  ) : (
                    <p className="v5-vr-miss" data-testid="scan-ingredients-empty">
                      직접 입력 필요 — 라벨에서 원재료명 줄을 못 읽었어요. 아래 ‘인식 결과 고치기’에서 채울 수 있어요.
                    </p>
                  )}
                </div>
              </li>
              <li data-step="2">
                <span className="v5-vr-no">2</span>
                <div>
                  <h3>식품첨가물 · 감미료{sweeteners.length > 0 ? ` ${sweeteners.length}종` : ''}</h3>
                  {sweeteners.length > 0 ? (
                    <p className="chip-list" data-testid="scan-sweeteners">
                      {sweeteners.map((s) => (
                        <span className="chip chip--ochre" key={s}>
                          {s}
                        </span>
                      ))}
                    </p>
                  ) : (
                    <p className="v5-vr-miss" data-testid="scan-sweeteners-empty">
                      감미료 이름이 발견되지 않았어요 — ‘없다’는 뜻은 아니니 원재료명을 직접 확인해 주세요.
                    </p>
                  )}
                </div>
              </li>
              <li data-step="3">
                <span className="v5-vr-no">3</span>
                <div>
                  <h3>알레르기 유발물질 19종 · 주의 성분{allergens.length > 0 ? ` ${allergens.length}종` : ''}</h3>
                  {allergens.length > 0 ? (
                    <p className="chip-list" data-testid="scan-allergens">
                      {allergens.map((a) => (
                        <span className="chip chip--red" key={a}>
                          {a}
                        </span>
                      ))}
                    </p>
                  ) : (
                    <p className="v5-vr-miss" data-testid="scan-allergens-empty">
                      알레르기 유발물질 표시가 인식되지 않았어요.
                    </p>
                  )}
                  {parsed.cautions.length > 0 ? (
                    <ul className="sc-cautions" data-testid="scan-cautions">
                      {parsed.cautions.map((c) => (
                        <li key={c}>{c}</li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </li>
              <li data-step="5">
                <span className="v5-vr-no">5</span>
                <div>
                  <h3>
                    식약처 공개 DB 대조{queryReady ? ` · ‘${lookupQuery.trim()}’` : ''}
                  </h3>
                  <div className="v5-vr-db">
                    <div data-testid="scan-verdict-recall">
                      <span>회수·판매중지 I0490</span>
                      <b className={recallHits.length > 0 ? 'is-warn' : 'is-ok'}>
                        {!index ? '조회 중…' : !queryReady ? '제품명 필요' : recallHits.length > 0 ? `일치 ${recallHits.length}건` : '일치 없음'}
                      </b>
                      <em>{index ? `${index.counts.recall}건 전수 대조` : ''}</em>
                    </div>
                    <div data-testid="scan-verdict-blocked">
                      <span>해외직구 차단 I2715</span>
                      <b className={blockedHits.length > 0 ? 'is-warn' : 'is-ok'}>
                        {!index ? '조회 중…' : !queryReady ? '제품명 필요' : blockedHits.length > 0 ? `일치 ${blockedHits.length}건` : '일치 없음'}
                      </b>
                      <em>{index ? `${index.counts.blocked.toLocaleString()}건 전수 대조` : ''}</em>
                    </div>
                    <div data-testid="scan-verdict-cert">
                      <span>어린이 품질인증 I0080</span>
                      <b className={certHits.length > 0 ? 'is-ok' : 'is-miss'}>
                        {!index ? '조회 중…' : !queryReady ? '제품명 필요' : certHits.length > 0 ? `일치 ${certHits.length}건` : '일치 없음'}
                      </b>
                      <em>{index ? `${index.counts.cert}건 전수 대조` : ''}</em>
                    </div>
                  </div>
                  {!queryReady ? (
                    <p className="v5-vr-miss">제품명을 인식하지 못했어요 — 아래 ‘인식 결과 고치기’에서 제품명을 채우면 공개 DB 대조가 바로 다시 계산됩니다.</p>
                  ) : null}
                  {recallHits.slice(0, 2).map((r, i) => (
                    <p className="v5-vr-hit" key={`vr-${i}`}>
                      <b>{r.name}</b> {r.company} — {r.reason}
                    </p>
                  ))}
                  {blockedHits.slice(0, 2).map((b, i) => (
                    <p className="v5-vr-hit" key={`vb-${i}`}>
                      <b>{b.name}</b> {b.company} — {b.country} {b.date}
                    </p>
                  ))}
                  {certHits.slice(0, 2).map((c, i) => (
                    <p className="v5-vr-hit" key={`vc-${i}`}>
                      <b>{c.name}</b> {c.company} — {c.type}
                    </p>
                  ))}
                  <p className="v5-vr-note">조회 결과 없음은 안전 보증이 아닙니다. 감미료는 공개 영양성분 필드에 없어 대조 불가입니다.</p>
                </div>
              </li>
            </ol>

            <div className="v5-verdict-foot">
              <button type="button" className="v5-cta v5-cta--small" onClick={resetScan} data-testid="scan-again">
                다른 라벨 찍기
              </button>
              <p>값이 틀렸으면 아래 ‘인식 결과 고치기’를 펼쳐 고치세요. 고치는 즉시 이 판정 카드가 다시 계산됩니다.</p>
            </div>
          </div>

          {/* ---------- 2) 인식 결과 고치기 (접힌 수동 수정 폼 · 1클릭으로 열림) ---------- */}
          <details className="sc-card v5-edit-details" data-testid="scan-edit-details">
            <summary data-testid="scan-edit-toggle">
              <span className="v5-edit-title">인식 결과 고치기</span>
              <span className="v5-edit-sub">8칸 · 틀린 칸만 1초 만에 고치면 판정·DB 대조가 즉시 다시 계산됩니다</span>
            </summary>
            <div className="scan-fields" data-testid="scan-fields">
              {states.map((s) => (
                <label className={`sc-field is-${s.status}`} key={s.key} data-field={s.key} data-status={s.status}>
                  <span className="sc-field-top">
                    <b>{s.label}</b>
                    <em data-testid={`field-status-${s.key}`}>
                      {s.status === 'ok'
                        ? confText(s.confidence)
                        : s.status === 'repaired'
                          ? 'OCR 보정 · 확인 필요'
                          : s.status === 'edited'
                            ? '직접 입력·수정'
                            : '직접 입력 필요'}
                    </em>
                  </span>
                  <span className="sc-field-input">
                    <input
                      type="text"
                      inputMode={['kcal', 'sugar', 'sodium'].includes(s.key) ? 'decimal' : 'text'}
                      value={s.value}
                      placeholder={s.status === 'missing' ? '직접 입력 필요' : ''}
                      onChange={(e) => setField(s.key, e.target.value)}
                      data-testid={`field-${s.key}`}
                      aria-label={`${s.label} 값`}
                      autoComplete="off"
                    />
                    {s.unit ? <small>{s.unit}</small> : null}
                  </span>
                </label>
              ))}
            </div>
            <details className="scan-raw" data-testid="scan-raw-details">
              <summary>OCR이 읽은 원문 보기</summary>
              <pre data-testid="scan-raw-text">{rawText}</pre>
            </details>
          </details>

          {/* ---------- 3) 스냅샷 + 식약처 공개 DB 즉시 교차 조회 ---------- */}
          <div className="sc-card" data-testid="scan-lookup">
            <div className="sc-card-head">
              <h2>스냅샷 {index?.counts.products ?? 1413}제품 · 식약처 공개 DB 즉시 교차 조회</h2>
              <p>
                스캔한 제품명·키워드로 우리 스냅샷과 식약처 공개 목록(회수·판매중지 {index?.counts.recall ?? 398}건 · 어린이 품질인증{' '}
                {index?.counts.cert ?? 540}건 · 해외직구 차단 {index?.counts.blocked ?? 5479}건)을 이름으로 대조합니다.
              </p>
            </div>
            <label className="sc-lookup-query">
              <span>검색어 (제품명·키워드)</span>
              <input
                type="search"
                value={lookupQuery}
                onChange={(e) => {
                  setLookupTouched(true);
                  setLookupQuery(e.target.value);
                }}
                placeholder="예: 뉴욕쉐이크 초코, 하루야채유기농포도비트"
                data-testid="scan-lookup-query"
                autoComplete="off"
              />
            </label>

            {indexError ? (
              <div className="sc-error" role="alert" data-testid="scan-index-error">
                <b>{indexError}</b>
                <button type="button" className="sc-btn" onClick={loadIndex}>
                  다시 시도
                </button>
              </div>
            ) : null}

            {!index && !indexError ? (
              <p className="sc-muted" data-testid="scan-index-loading">
                교차 조회 인덱스를 불러오는 중…
              </p>
            ) : null}

            {index ? (
              <>
                <h3 className="sc-lookup-h">
                  우리 스냅샷 유사 제품 <small>GenRank {index.measuredWeek} 측정 · {index.counts.products}제품</small>
                </h3>
                {lookupQuery.trim().length === 0 ? (
                  <p className="sc-muted" data-testid="scan-snapshot-empty-query">
                    제품명을 인식하지 못했으면 위 검색어 칸에 제품 이름이나 키워드를 직접 입력해 주세요.
                  </p>
                ) : snapHits.length === 0 ? (
                  <p className="sc-muted" data-testid="scan-snapshot-none">
                    ‘{lookupQuery}’와 이름이 맞는 제품이 스냅샷에 없습니다 — 키워드를 바꿔 보세요.
                  </p>
                ) : (
                  <ul className="sc-snaps" data-testid="scan-snapshot-results">
                    {snapHits.map((p) => {
                      const inBasket = basketSlugs.includes(p.slug);
                      return (
                        <li key={p.slug} data-slug={p.slug}>
                          <div className="sc-snap-head">
                            <Link href={productPath(p.slug)} className="sc-snap-name">
                              {p.name}
                            </Link>
                            <span className="chip">{GROUP_NAME[p.group as GroupKey] ?? p.group}</span>
                          </div>
                          <div className="sc-snap-meta">
                            <span>
                              AI 답변: 열량 {p.kcal !== null ? `${p.kcal} kcal` : '미기재'} · 당류 {p.sugar !== null ? `${p.sugar} g` : '미기재'}
                              {p.sweeteners.length ? ` · 감미료 ${p.sweeteners.join('·')}` : ''}
                            </span>
                            <span data-testid={`scan-snap-db-${p.slug}`}>
                              식약처 공개 DB:{' '}
                              {p.db
                                ? `열량 ${rangeText(p.db.kcal) ?? '—'} · 당류 ${rangeText(p.db.sugar) ?? '—'} · 나트륨 ${rangeText(p.db.sodium) ?? '—'} · 원산지 ${
                                    p.db.origins?.length ? p.db.origins.slice(0, 2).join('·') : p.db.origin ?? (p.db.imported === false ? '수입 아님' : '—')
                                  } (${p.db.basis ?? '—'} 기준)`
                                : '이름 일치 없음 · 공식 영양성분 행에서 미확인'}
                            </span>
                          </div>
                          <div className="sc-snap-actions">
                            <button
                              type="button"
                              className={`sc-btn${inBasket ? ' is-on' : ''}`}
                              aria-pressed={inBasket}
                              onClick={() => toggleBasket(p.slug, p.name)}
                              data-testid={`scan-basket-${p.slug}`}
                            >
                              {inBasket ? '장바구니에 담김' : '장바구니 담기'}
                            </button>
                            <Link href={productPath(p.slug)} className="sc-link">
                              뒷면 자세히 보기 →
                            </Link>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}

                <h3 className="sc-lookup-h">
                  식약처 공개 DB 이름 대조 <small>‘{lookupQuery.trim() || '검색어 없음'}’</small>
                </h3>
                <div className="sc-db-grid">
                  <div className="sc-db-box" data-testid="scan-recall">
                    <div className="sc-db-head">
                      <b>I0490 · 회수·판매중지</b>
                      <span>
                        {index.counts.recall}건 중 {recallHits.length}건 일치
                      </span>
                    </div>
                    {recallHits.length === 0 ? (
                      <p className="sc-muted" data-testid="scan-recall-none">
                        이름이 일치하는 회수·판매중지 행이 없습니다. <b>조회 결과 없음은 안전 보증이 아닙니다.</b>
                      </p>
                    ) : (
                      <ul data-testid="scan-recall-hits">
                        {recallHits.slice(0, 5).map((r, i) => (
                          <li key={`${r.name}-${i}`}>
                            <b>{r.name}</b> <span>{r.company}</span>
                            <small>
                              {r.reason}
                              {r.grade ? ` · ${r.grade}` : ''}
                              {r.date ? ` · ${r.date}` : ''}
                            </small>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="sc-db-box" data-testid="scan-cert">
                    <div className="sc-db-head">
                      <b>I0080 · 어린이 기호식품 품질인증</b>
                      <span>
                        {index.counts.cert}건 중 {certHits.length}건 일치
                      </span>
                    </div>
                    {certHits.length === 0 ? (
                      <p className="sc-muted" data-testid="scan-cert-none">
                        이름이 일치하는 품질인증 행이 없습니다.
                      </p>
                    ) : (
                      <ul data-testid="scan-cert-hits">
                        {certHits.slice(0, 5).map((c, i) => (
                          <li key={`${c.name}-${i}`}>
                            <b>{c.name}</b> <span>{c.company}</span>
                            <small>
                              {c.type}
                              {c.volume ? ` · ${c.volume}` : ''}
                            </small>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="sc-db-box" data-testid="scan-blocked">
                    <div className="sc-db-head">
                      <b>I2715 · 해외직구 위해식품 차단</b>
                      <span>
                        {index.counts.blocked}건 중 {blockedHits.length}건 일치
                      </span>
                    </div>
                    {blockedHits.length === 0 ? (
                      <p className="sc-muted" data-testid="scan-blocked-none">
                        이름이 일치하는 차단 행이 없습니다.
                      </p>
                    ) : (
                      <ul data-testid="scan-blocked-hits">
                        {blockedHits.slice(0, 5).map((b, i) => (
                          <li key={`${b.name}-${i}`}>
                            <b>{b.name}</b> <span>{b.company}</span>
                            <small>
                              {b.country}
                              {b.date ? ` · ${b.date}` : ''}
                              {b.ingredientKo ? ` · ${b.ingredientKo}` : ''}
                            </small>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
                <p className="sc-muted sc-db-note">
                  공개 DB 이름 대조는 라벨에서 읽은 제품명과 공식 목록의 제품명을 정규화해 완전일치·포함·토큰 일치로만 봅니다. 조회 결과 없음은 안전 보증이
                  아니며, 감미료는 공개 영양성분 필드에 없어 대조 불가입니다.
                </p>
              </>
            ) : null}
          </div>

          <p className="safety-line" data-testid="scan-notice">
            <b>정직 고지.</b> 사진은 기기 안에서만 분석되며 서버로 전송되지 않습니다. OCR 인식 결과는 실제 포장 뒷면과 다를 수 있으니 직접 확인해 주세요. 비어 있는
            칸은 지어내지 않고 ‘직접 입력 필요’로 둡니다.
          </p>
        </section>
      ) : null}

      {phase === 'idle' ? (
        <section className="sc-guide" data-testid="scan-guide">
          <h2>이렇게 동작합니다 — 서버 업로드 0건</h2>
          <ol className="sc-steps">
            <li>
              <b>촬영·업로드</b> — 사진은 브라우저 메모리 안에서만 열립니다. 어디로도 보내지 않습니다.
            </li>
            <li>
              <b>브라우저 OCR</b> — 무료 오픈소스 OCR(한국어+영어)을 이 사이트의 <span className="mono">/tessdata</span>에서 불러와 글자를 읽습니다.
            </li>
            <li>
              <b>정직한 추출</b> — ‘열량 125 kcal’처럼 단위가 붙은 값만 옮깁니다. 못 읽은 칸은 비워 두고 ‘직접 입력 필요’로 안내합니다.
            </li>
            <li>
              <b>판정 먼저</b> — 감미료·알레르기·영양 숫자·원산지와 식약처 공개 DB 대조를 카드 하나로 먼저 보여 줍니다.
            </li>
            <li>
              <b>1초 수정</b> — 잘못 읽은 값을 고치면 판정과 공개 DB 대조가 즉시 다시 계산됩니다.
            </li>
          </ol>
        </section>
      ) : null}
    </div>
  );
}
