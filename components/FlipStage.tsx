'use client';

import { useRef } from 'react';
import type { ShelfProduct } from '@/lib/snapshot';
import type { GroupKey } from '@/lib/types';
import { GROUP_NAME } from '@/lib/aisle';
import { PackageArt } from './PackageArt';
import { LabelBack } from './LabelBack';

interface Props {
  product: ShelfProduct;
  flipped: boolean;
  onToggle: () => void;
  week: string;
  mfdsShort: string;
}

const GROUP_LABEL: Record<GroupKey, string> = GROUP_NAME;

/** 앞면 ⇄ 뒷면 3D 카드. 탭·스와이프(포인터 좌우 드래그)로 뒤집는다. */
export function FlipStage({ product, flipped, onToggle, week, mfdsShort }: Props) {
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const quote = product.quote;
  const badge =
    product.missing.length > 0
      ? `누락 ${product.missing.length} · ${product.missing.join(' · ')}`
      : '누락 없음 · 세 칸 모두 기재';

  return (
    <div
      className={`stage${flipped ? ' is-flipped' : ''}`}
      data-testid="stage"
      data-slug={product.slug}
      data-flipped={flipped ? 'true' : 'false'}
      role="group"
      aria-label={`${product.name} 앞면과 뒷면`}
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
      }}
      onPointerUp={(e) => {
        const s = start.current;
        start.current = null;
        if (!s || s.id !== e.pointerId) return;
        const dx = e.clientX - s.x;
        const dy = e.clientY - s.y;
        if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.15) onToggle();
      }}
      onPointerCancel={() => {
        start.current = null;
      }}
    >
      <div className="flipper">
        {/* 앞면 — AI가 말한 앞면 */}
        <div className="face face--front" data-face="front" aria-hidden={flipped}>
          <div className="pkg-front">
            <div className="pkg-top">
              <span className="pkg-tag">{GROUP_LABEL[product.group] ?? '제품'}</span>
              <span className="pkg-badge" data-testid="front-badge">
                {badge}
              </span>
            </div>
            <div className="pkg-art" aria-hidden="true">
              <PackageArt type={product.type} slug={product.slug} name={product.name} />
            </div>
            <div className="pkg-info">
              <h2 className="pkg-name">{product.name}</h2>
              <figure className="pkg-quote">
                <blockquote className="pkg-quote-text" data-testid="front-quote">
                  {quote
                    ? quote.text
                    : 'AI 답변의 추천 목록에 이름이 올랐지만, 이 제품을 설명한 문장은 찾지 못했습니다.'}
                </blockquote>
                <figcaption className="pkg-by">
                  {quote ? `${quote.modelName} · ${quote.questionText}` : `GenRank.com ${week} 측정 응답`}
                </figcaption>
              </figure>
              <div className="pkg-foot">
                <span>
                  AI <b>{product.modelCount}</b>곳 언급 · 질문 <b>{product.questionCount}</b>개
                </span>
                <span>GenRank.com {week}</span>
              </div>
            </div>
          </div>
        </div>

        {/* 뒷면 — 영양정보 · 공개 DB 대조 */}
        <div className="face face--back" data-face="back" aria-hidden={!flipped}>
          <LabelBack product={product} week={week} mfdsShort={mfdsShort} />
        </div>
      </div>
    </div>
  );
}
