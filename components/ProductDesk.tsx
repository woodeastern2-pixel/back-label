'use client';

import type { ShelfProduct } from '@/lib/snapshot';
import { Desk } from './Desk';

/** 제품 단독 페이지용 — 같은 카드·뒤집기·저장 버튼을 제품 하나로 보여 준다. */
export function ProductDesk({
  product,
  week,
  nextWeek,
  mfdsShort,
}: {
  product: ShelfProduct;
  week: string;
  nextWeek: string;
  mfdsShort: string;
}) {
  return (
    <Desk
      products={[product]}
      index={0}
      onIndexChange={() => {}}
      week={week}
      nextWeek={nextWeek}
      mfdsShort={mfdsShort}
      mode="single"
    />
  );
}
