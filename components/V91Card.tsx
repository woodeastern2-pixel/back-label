'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { addBasketItem, BASKET_EVENT, readBasket } from '@/lib/basket';
import type { V91CardData } from '@/lib/v91-types';

interface Props {
  card: V91CardData;
  week: string;
}

function rankText(rank: number | null): string {
  return rank ? `답변에서 ${rank}번째로 소개` : '답변에 등장';
}

/**
 * v9.1 제품 카드 — 질문 아래 첫 블록.
 * 접힌 상태: 제품명 · 「6곳 중 N곳」 점 6개 · 식약처 당류·열량 큰 숫자.
 * 누르면: AI 원문 발췌(문장 중간 잘림 없음) · 말한 모델 · 인용 도메인(중복 제거) · 영양정보 · 내 목록 담기.
 * 영양 수치는 식약처 공개 DB 이름 정확 일치(exact)일 때만. 맛 묶음 등은 "맛별 상이 · 포장 확인".
 */
export function V91Card({ card, week }: Props) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const [failed, setFailed] = useState(false);
  const bodyId = `v91-card-body-${card.slug}`;

  useEffect(() => {
    const read = () => {
      try {
        setSaved(readBasket().some((it) => it.slug === card.slug));
        setFailed(false);
      } catch {
        setFailed(true);
      }
    };
    read();
    window.addEventListener('storage', read);
    window.addEventListener(BASKET_EVENT, read);
    return () => {
      window.removeEventListener('storage', read);
      window.removeEventListener(BASKET_EVENT, read);
    };
  }, [card.slug]);

  function save() {
    try {
      addBasketItem({ slug: card.slug, name: card.name, addedAt: new Date().toISOString(), savedWeek: week });
      setSaved(true);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }

  return (
    <article
      className={`v91-card${open ? ' is-open' : ''}`}
      data-testid={`v91-card-${card.slug}`}
      data-open={open ? '1' : '0'}
      data-exact={card.db.exact ? '1' : '0'}
      data-mentions={card.mentionCount}
      data-models={card.totalModels}
    >
      <button
        type="button"
        className="v91-card-head"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => setOpen((v) => !v)}
        data-testid={`v91-card-toggle-${card.slug}`}
      >
        <span className="v91-card-top">
          <span className="v91-card-name">{card.name}</span>
          <span className="v91-card-count" data-testid={`v91-count-${card.slug}`}>
            {`${card.totalModels}곳 중 ${card.mentionCount}곳`}
          </span>
        </span>
        <span className="v91-card-meta">
          <span className="v91-dots" aria-hidden="true">
            {card.dots.map((d) => (
              <i key={d.modelId} className={d.mentioned ? 'is-on' : ''} />
            ))}
          </span>
          <span className="v91-card-view" aria-hidden="true">
            {open ? '접기' : 'AI 답변 보기'}
            <span className="v91-chev">▾</span>
          </span>
        </span>
        <span className="v91-card-nums" data-testid={`v91-nums-${card.slug}`}>
          {card.db.exact ? (
            <>
              <span className="v91-num">
                <small>당류</small>
                <b>
                  {card.db.sugar}
                  <i> g</i>
                </b>
              </span>
              <span className="v91-num">
                <small>열량</small>
                <b>
                  {card.db.kcal}
                  <i> kcal</i>
                </b>
              </span>
              <span className="v91-basis">{card.db.basis ?? ''} 기준</span>
            </>
          ) : (
            <span className="v91-num-none">
              당류 · 열량 <b>{card.db.notExactNote ?? '포장 확인'}</b>
            </span>
          )}
        </span>
      </button>

      <div className="v91-card-body" id={bodyId} data-testid={`v91-card-body-${card.slug}`} hidden={!open}>
        <p className="v91-body-k">AI가 이 제품을 말한 답변</p>
        <ul className="v91-mentions">
          {card.mentions.map((m) => (
            <li key={m.modelId} className="v91-mention" data-testid={`v91-mention-${m.modelId}`}>
              <p className="v91-m-head">
                <b>{m.modelName}</b>
                <span>{rankText(m.mentionRank)}</span>
              </p>
              <blockquote className="v91-quote" data-testid={`v91-quote-${m.modelId}`}>
                {`“${m.excerpt}”`}
              </blockquote>
              <p className="v91-cites" data-testid={`v91-cites-${m.modelId}`}>
                {m.citationCount
                  ? `이 답변의 인용 ${m.citationCount}건 — ${m.citationDomains.join(' · ')}`
                  : '이 답변의 인용 없음'}
              </p>
            </li>
          ))}
        </ul>
        <p className="v91-note">
          등장 순번은 답변 안 순서일 뿐 추천 1순위(선호)가 아니에요. 인용은 질문 전체 답변에 붙은 인용이에요.
        </p>

        <div className="v91-db" data-testid={`v91-db-${card.slug}`}>
          {card.db.exact ? (
            <>
              <p className="v91-db-head">
                {`식약처 공개 DB · ${card.db.basis ?? ''} 기준 · 기준일 ${card.db.date}`}
              </p>
              <dl className="v91-db-grid">
                <div>
                  <dt>당류</dt>
                  <dd>
                    {card.db.sugar}
                    <small> g</small>
                  </dd>
                </div>
                <div>
                  <dt>열량</dt>
                  <dd>
                    {card.db.kcal}
                    <small> kcal</small>
                  </dd>
                </div>
                <div>
                  <dt>나트륨</dt>
                  <dd>
                    {card.db.sodium}
                    <small> mg</small>
                  </dd>
                </div>
              </dl>
              <p className="v91-db-note">
                {card.db.conflict
                  ? `같은 이름의 공식 행 ${card.db.rows}건의 값이 달라 범위로 적었어요. 포장의 영양정보도 함께 확인해 주세요.`
                  : `공식 행 ${card.db.rows}건의 값이 같아 하나의 숫자로 적었어요.`}
              </p>
            </>
          ) : (
            <>
              <p className="v91-db-head">식약처 공개 DB · 이름 정확 일치 없음</p>
              <p className="v91-db-none" data-testid={`v91-db-none-${card.slug}`}>
                당류 · 열량 <b>맛별 상이 · 포장 확인</b>
              </p>
              <p className="v91-db-note">
                밀크·초코 두 맛을 묶은 이름이라 한 숫자로 합치지 않았어요. 제품 포장의 맛별 영양정보를 확인해 주세요.
              </p>
            </>
          )}
        </div>

        <div className="v91-card-actions">
          {saved ? (
            <Link href="/basket" className="v91-saved" data-testid={`v91-saved-${card.slug}`}>
              담김 · 내 목록 보기 →
            </Link>
          ) : (
            <button type="button" className="v91-save" onClick={save} data-testid={`v91-save-${card.slug}`}>
              내 목록에 담기
            </button>
          )}
          <Link href={card.productHref} className="v91-detail" data-testid={`v91-detail-${card.slug}`}>
            제품 자세히 보기 →
          </Link>
        </div>
        {failed ? (
          <p role="alert" className="v91-alert">
            내 목록을 사용할 수 없어요. 브라우저의 저장 권한을 확인해 주세요.
          </p>
        ) : null}
      </div>
    </article>
  );
}
