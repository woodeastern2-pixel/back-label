import type { SugarCubeInfo } from '@/lib/sugar';

/** 각설탕 SVG — 미니멀 3D 큐브(윗면 흰색 · 왼쪽 연회색 · 오른쪽 짙은 회색). 각설탕 1개 = 3g. */
export function SugarCubes({ info }: { info: SugarCubeInfo }) {
  if (info.grams <= 0) return null;
  return (
    <span className="cubes" data-cubes={info.blocks} aria-label={info.label}>
      {Array.from({ length: info.blocks }).map((_, i) => (
        <svg key={i} className="cube" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M12 2.6 20.4 7.4 12 12.2 3.6 7.4Z" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="0.9" strokeLinejoin="round" />
          <path d="M3.6 7.4 12 12.2V21.4L3.6 16.6Z" fill="#E2E8F0" stroke="#CBD5E1" strokeWidth="0.9" strokeLinejoin="round" />
          <path d="M20.4 7.4 12 12.2V21.4L20.4 16.6Z" fill="#CBD5E1" stroke="#CBD5E1" strokeWidth="0.9" strokeLinejoin="round" />
        </svg>
      ))}
      {info.cubes > info.blocks ? <span className="cubes-more">외 {Math.round((info.cubes - info.blocks) * 10) / 10}개</span> : null}
    </span>
  );
}
