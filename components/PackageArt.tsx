import type { PackageType } from '@/lib/types';
import { TYPE_LABEL } from '@/lib/aisle';
import { GeneratedPackSvg } from './PackArt';

/**
 * v4 제품 포장 일러스트 (제품 상세 뒤집기 카드 앞면 · 1,403개 공용 생성기).
 * 매대(PackArt)와 같은 카테고리별 실루엣·그라데이션·제품명 타이포그래피·카테고리 라벨을 쓴다.
 */
export interface PackageArtProps {
  type: PackageType;
  slug?: string;
  name?: string;
}

export function PackageArt({ type, slug, name }: PackageArtProps) {
  const key = slug ?? `pack-${type}`;
  const uid = `pa-${key.replace(/[^a-zA-Z0-9]/g, '').slice(0, 14) || type}`;
  return <GeneratedPackSvg slug={key} name={name ?? TYPE_LABEL[type] ?? '제품'} type={type} uid={uid} className="pkg-art-svg" />;
}
