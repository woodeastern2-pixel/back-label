'use client';

import Link from 'next/link';
import type { ShelfProduct } from '@/lib/snapshot';
import { groupName, kindLabel, signatureNo, type FactLine } from '@/lib/aisle';
import { productPath, scanPath } from '@/lib/slug';
import { QuestionSource } from './QuestionSource';
import { nutritionBaseLine, nutritionOriginText, nutritionSummaryText } from '@/lib/publicDb';
import {
  aiAllergenLine,
  aiNutrientText,
  aiNutrients,
  aiOriginLine,
  aiSweetenerLine,
  dbAdditiveLine,
  dbAllergenLine,
  dbBasis,
  dbNutrients,
  dbOriginLine,
  nutritionBasisNote,
  safetySummary,
  type SafetyTotals,
} from '@/lib/parentCheck';

interface Props {
  product: ShelfProduct;
  fact: FactLine;
  week: string;
  dbNote: string;
  inBasket: boolean;
  onToggleBasket: () => void;
  onClose: () => void;
  safetyTotals?: SafetyTotals;
}

function CloseIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 8 8" aria-hidden="true">
      <path d="M1.2 1.2l5.6 5.6M6.8 1.2L1.2 6.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function BasketIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 6h18l-2 13H5L3 6z" />
      <path d="M8 6V4.5a4 4 0 0 1 8 0V6" />
    </svg>
  );
}

/** 홈 포커스의 플로팅 명세 패널 — 부모 확인 순서 5단으로 AI 답변 원문과 식약처 공식 DB를 대조한다. */
export function SpecPanel({ product, fact, week, dbNote, inBasket, onToggleBasket, onClose, safetyTotals }: Props) {
  const c = product.claims;
  const q = product.quote;
  const qSlug = q?.questionSlug ?? product.questions[0] ?? '';
  const no = signatureNo(product.slug) ?? (product.featuredRank !== null ? String(product.featuredRank + 1).padStart(2, '0') : '—');
  const nut = product.mfds.nutrition;
  const ai = aiNutrients(product);
  const db = dbNutrients(product);
  const basis = dbBasis(product);
  const sweet = aiSweetenerLine(product);
  const allergen = aiAllergenLine();
  const origin = aiOriginLine(product);
  const dbOrigin = dbOriginLine(product);
  const dab = dbAdditiveLine();
  const dal = dbAllergenLine();
  const safety = safetySummary(product, safetyTotals ?? { recall: 398, cert: 540, blocked: 5479 });
  const basisNote = nutritionBasisNote(product);
  const showBasisNote = product.claims.kcal !== null || product.claims.sugar !== null || product.claims.sodium !== null;

  return (
    <aside className="as-panel v5-panel" id="spec-panel" role="dialog" aria-label={`${product.name} 뒷면 명세`} data-testid="spec-panel" data-slug={product.slug}>
      <div className="pa-top">
        <span className="pa-code">
          뒷면 명세 <b>{no}</b>
        </span>
        <button type="button" className="pa-close" onClick={onClose} data-testid="panel-close" aria-label="명세 패널 닫기">
          닫기 <CloseIcon />
        </button>
      </div>

      <div className="pa-kicker">
        {groupName(product.group)} · {kindLabel(product)}
        {nut ? (
          <span className="pa-db-badge" data-testid="panel-db-badge">
            식약처 DB 확인됨
          </span>
        ) : (
          <span className="pa-db-badge is-off" data-testid="panel-db-badge">
            식약처 DB 미등록
          </span>
        )}
      </div>
      <h2 className="pa-title">{product.name}</h2>
      <div className="spec-source spec-source--v7">
        <QuestionSource slug={qSlug} label={product.name} />
        <span>{week} 측정 · 출처: GenRank.com</span>
      </div>
      <div className="pa-quote">
        {q ? `“${q.text}”` : 'AI 답변의 추천 목록에 이름이 올랐지만, 이 제품을 설명한 문장은 찾지 못했습니다.'}
      </div>
      <div className="pa-model">
        {q ? `— ${q.modelName} · Q. ${q.questionText}` : `— GenRank.com ${week} 측정 응답 · 질문 ${product.questionCount}개 · AI ${product.modelCount}곳`}
      </div>

      <ol className="v5-panel-steps">
        <li data-step="1">
          <div className="v5-ps-head">
            <span className="v5-ps-no">1</span>
            <b>원재료명 · 주원료</b>
          </div>
          <div className="v5-ps-pair">
            <div className="is-miss">
              <span>AI 답변</span>
              <b>답변에 없음</b>
            </div>
            <div className="is-miss">
              <span>식약처 공개 DB</span>
              <b>공개 필드 없음 — 라벨 원재료명에서 확인</b>
            </div>
          </div>
        </li>
        <li data-step="2">
          <div className="v5-ps-head">
            <span className="v5-ps-no">2</span>
            <b>식품첨가물 · 감미료</b>
          </div>
          <div className="v5-ps-pair">
            <div className={sweet.missing ? 'is-miss' : 'is-ok'}>
              <span>AI 답변</span>
              <b>{sweet.text}</b>
            </div>
            <div className="is-miss">
              <span>식약처 공개 DB</span>
              <b>{dab.text}</b>
            </div>
          </div>
        </li>
        <li data-step="3">
          <div className="v5-ps-head">
            <span className="v5-ps-no">3</span>
            <b>알레르기 유발물질 19종 · 혼입 주의</b>
          </div>
          <div className="v5-ps-pair">
            <div className={allergen.missing ? 'is-miss' : 'is-ok'}>
              <span>AI 답변</span>
              <b>{allergen.text}</b>
            </div>
            <div className="is-miss">
              <span>식약처 공개 DB</span>
              <b>{dal.text}</b>
            </div>
          </div>
        </li>
        <li data-step="4" className="v5-ps-nutrition">
          <div className="v5-ps-head">
            <span className="v5-ps-no">4</span>
            <b>영양성분</b>
            {basis ? <em>식약처 {basis} 기준</em> : null}
          </div>
          <div className="v5-ps-nums" data-testid="panel-compare">
            <div>
              <span>열량</span>
              <b>{db.kcal ? db.kcal : '—'}<small>{db.kcal ? 'kcal' : ''}</small></b>
              <em>AI {aiNutrientText(ai.kcal, 'kcal')}</em>
            </div>
            <div>
              <span>당류</span>
              <b>{db.sugar ? db.sugar : '—'}<small>{db.sugar ? 'g' : ''}</small></b>
              <em>AI {aiNutrientText(ai.sugar, 'g')}</em>
            </div>
            <div>
              <span>나트륨</span>
              <b>{db.sodium ? db.sodium : '—'}<small>{db.sodium ? 'mg' : ''}</small></b>
              <em>AI {aiNutrientText(ai.sodium, 'mg')}</em>
            </div>
          </div>
          {showBasisNote && basisNote ? <p className="v5-ps-basisnote">기준 안내 — {basisNote}</p> : null}
        </li>
        <li data-step="5" data-testid="panel-db">
          <div className="v5-ps-head">
            <span className="v5-ps-no">5</span>
            <b>원산지 · 회수 이력 · 어린이 품질인증</b>
          </div>
          <div className="v5-ps-pair">
            <div className={dbOrigin.missing ? 'is-miss' : 'is-ok'}>
              <span>원산지 · 식약처 DB</span>
              <b>{dbOrigin.text}</b>
            </div>
            <div className={safety.recall + safety.blocked > 0 ? 'is-warn' : 'is-ok'}>
              <span>회수 · 직구차단</span>
              <b>일치 {safety.recall + safety.blocked}건</b>
            </div>
          </div>
          <p className="v5-ps-foot">
            AI 원문 원산지: <b>{origin.text}</b> · 어린이 품질인증 {safety.cert > 0 ? `일치 ${safety.cert}건` : '일치 없음'} · 회수{' '}
            {safety.recallTotal}건 · 직구차단 {safety.blockedTotal.toLocaleString()}건 전수 대조
          </p>
        </li>
      </ol>

      {nut ? (
        <div className="pa-db" data-testid="panel-db-nut">
          <div className="pa-db-head">
            <span>식약처 공개 DB · 영양성분</span>
            <span className="pa-db-hit">{nut.match === 'exact' ? '이름 완전일치' : '이름 포함일치'}</span>
          </div>
          <div className="pa-db-name">{nutritionBaseLine(nut)}</div>
          <div className="pa-db-note">
            {nutritionSummaryText(nut)} · 원산지 {nutritionOriginText(nut) ?? '표기 없음'} · 출처 식약처 전국통합식품영양성분정보
          </div>
        </div>
      ) : (
        <div className="pa-db" data-testid="panel-db-nut">
          <div className="pa-db-head">
            <span>식약처 공개 DB · 영양성분</span>
            <span className="pa-db-miss">이름 일치 없음</span>
          </div>
          <div className="pa-db-note">공식 영양성분 행 전수 대조 — 이 이름과 일치하는 행이 없어 수치를 비워 둡니다(지어내지 않음).</div>
        </div>
      )}

      <div className="pa-fact">
        <b>{fact.head}</b>
        <span>{fact.line}</span>
      </div>

      <div className="pa-actions">
        <button
          type="button"
          className={`pa-basket${inBasket ? ' is-on' : ''}`}
          aria-pressed={inBasket}
          onClick={onToggleBasket}
          data-testid="panel-basket-btn"
        >
          <BasketIcon /> {inBasket ? '장바구니에 담김' : '장바구니에 담기'}
        </button>
        <Link className="pa-page" href={productPath(product.slug)}>
          상세 보기 →
        </Link>
      </div>

      <div className="pa-foot">
        <Link href={scanPath(product.slug)}>이 제품 뒷면 찍고 식약처 자료와 비교하기 →</Link>
      </div>
      <div className="pa-note">{dbNote}</div>
    </aside>
  );
}
