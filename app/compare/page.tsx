import type { Metadata } from 'next';
import { V10CompareView } from '@/components/V10CompareView';
import '../v9.css';
import '../v10.css';

export const dynamic = 'force-static';

export const metadata: Metadata = {
  title: '두 제품 나란히 비교 · 내 아이 기준 — 뒷면 스티커',
  description:
    '홈·검색에서 [비교 담기]로 고른 두 제품을 같은 기준량(100ml 또는 100g)일 때만 당류·열량·나트륨 막대로 나란히 비교합니다. 기준이 다르면 환산하지 않고 ‘기준 다름’으로 표시하며, 내 아이 기준(당류 기준선·무·저당 관심·피할 재료 메모)은 이 브라우저에만 저장됩니다.',
  alternates: { canonical: '/compare' },
};

export default function ComparePage() {
  return <V10CompareView />;
}
