/** 사이트 절대 주소와 공통 문구. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://back-label.amplifyapp.com').replace(/\/$/, '');
export const SITE_NAME = '뒷면 스티커';
export const SITE_TAGLINE = 'AI 추천 간식, 뒷면 먼저 보세요';
export const SITE_DESCRIPTION =
  'AI 추천 간식, 뒷면 먼저 보세요. GenRank.com이 2026-12-20에 측정한 AI 6곳의 실제 답변 342개와 식약처 공식 데이터를 부모 확인 순서(원재료명·첨가물·감미료·알레르기·영양성분·원산지·회수·어린이 품질인증)대로 나란히 대조합니다. 아이 먹거리 AI 답변 54개 중 열량·원산지 0개, 감미료 이름 1개. 제품 1,413개 · 뒷면 라벨 촬영 판정. 출처: GenRank.com';
export const SITE_OTEL = 'GenRank.com 2026-12-20 측정 · 식품안전나라 OpenAPI 대조';

/** 면책 고지 — 뒷면 라벨·홈·사실 페이지에 같은 문장을 쓴다. */
export const SAFETY_NOTICE =
  '회수·부적합 ‘조회 결과 없음’은 안전 보증이 아닙니다. 특정 국가를 단정하지 않고 공식 표기·검사 이력만 보여 줍니다.';
