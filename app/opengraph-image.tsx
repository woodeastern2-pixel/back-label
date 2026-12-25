import { renderOg } from '@/lib/og';

export const alt = '뒷면 스티커 — AI 추천 간식, 뒷면 먼저 보세요';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

/** 홈 og:image — 1200×630 한글 서브셋 폰트(assets/fonts/NotoSansKR-og.ttf) */
export default async function OpenGraphImage() {
  return renderOg('home', null);
}
