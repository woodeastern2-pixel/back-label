import Link from 'next/link';
import { criterionDef, lowerSide, type CriterionKey, type DecisionPair, type DecisionSide, type Side } from '@/lib/decision';
import { productPath } from '@/lib/slug';

/** 제품의 위치는 고정한다. 두 뒷면을 확인했을 때만 한 장의 표식이 이동한다. */
export function StickerPair({ pair, criterion, flipped, toggle }: {
  pair: DecisionPair;
  criterion: CriterionKey;
  flipped: Record<Side, boolean>;
  toggle: (side: Side) => void;
}) {
  const { a, b } = pair.cells[criterion];
  const low = flipped.A && flipped.B ? lowerSide(pair, criterion) : null;
  const label = criterionDef(criterion).short;
  return (
    <div className="peel-pair" data-testid="sticker" data-flipped-a={+flipped.A} data-flipped-b={+flipped.B}>
      {[a, b].map((s) => {
        const side = s.side.toLowerCase();
        const open = flipped[s.side];
        return (
          <div className="peel-column" key={s.side}>
            <Link className="peel-product" href={productPath(s.slug)} prefetch={false}>
              <span className="peel-letter">{s.side}</span>
              <span data-testid={s.side === 'A' ? 'hero-card-name' : 'pin-b-name'}>{s.name}</span>
            </Link>
            <button type="button" id={`peel-toggle-${s.side}`} data-testid={`blank-${side}`} aria-expanded={open}
              aria-label={`${s.side} ${s.name} ${label} ${open ? '다시 가리기' : '빈칸 뒤집기'}`}
              aria-describedby={open ? `peel-value-${side}` : undefined}
              className="peel-blank" data-lower={low?.side === s.side ? '1' : '0'}
              onClick={() => toggle(s.side)}>
              {open ? <StickerValue key={criterion} value={s} /> : (
                <span className="peel-front">
                  <span>{label} · {s.aiValue ? 'AI 답변과 대조' : '뒷면 확인'}</span>
                  <b className="peel-slot">?</b>
                  <strong>빈칸 뒤집기 <span aria-hidden="true">↷</span></strong>
                </span>
              )}
            </button>
          </div>
        );
      })}
      {low && (
        <div className="peel-track" aria-hidden="true">
          <span data-testid={`lower-${low.side.toLowerCase()}`} data-side={low.side} className="peel-marker">
            <b>↓ {label} 낮음</b>
          </span>
        </div>
      )}
    </div>
  );
}

function StickerValue({ value: s }: { value: DecisionSide }) {
  const side = s.side.toLowerCase();
  const unit = s.dbValue?.match(/(kcal|g)$/)?.[0];
  return (
    <span className="peel-back" data-testid={`reveal-${side}`} data-state={s.cell.state} id={`peel-value-${side}`}>
      {s.aiValue && <small>AI 답변 값 {s.aiValue}{s.dbValue && ' · 기준량 확인'}</small>}
      {s.dbValue ? (
        <>
          <span className="peel-basis">{s.dbBasis ?? '기준량 미확인'}{s.dbBasis && ' 기준'}</span>
          <strong className="peel-value" data-testid={`value-${side}`}>{unit ? <>{s.dbValue.slice(0, -unit.length)}<span>{unit}</span></> : s.dbValue}</strong>
          <small data-testid={`meta-${side}`}>
            {s.dbExact ? '식약처 DB' : '제조사 확인'} · {s.dbRows}건{s.dbValue.includes('~') && ' 범위'}
          </small>
        </>
      ) : (
        <>
          <strong data-testid={`value-${side}`}>{s.cell.scan ? '포장에서 확인' : '공개 DB 미수록'}</strong>
          <small data-testid={`meta-${side}`}>{s.cell.badge} · {s.cell.value}</small>
        </>
      )}
    </span>
  );
}
