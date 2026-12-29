/** 사이트 절대 주소와 공통 문구. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://back-label.amplify.app').replace(/\/$/, '');
export const SITE_NAME = '뒷면 스티커';
export const SITE_TAGLINE = 'AI 추천 간식, 뒷면 먼저 보세요';
export const SITE_DESCRIPTION =
  'AI 추천 간식, 뒷면 먼저 보세요. GenRank.com API v2 2026-12-27 판(아이스크림 질문 · 방법론 7.3)과 간식 카테고리 스냅샷(방법론 7.2)의 AI 6곳 실제 답변을 식약처 공개 DB(기준일 2026-12-23)와 대조합니다. 이름 정확 일치만 숫자로 표시하고 맛 묶음은 포장 확인으로 둡니다. 제품 1,413개 · 뒷면 라벨 촬영 판정 · 두 제품 비교 · 내 아이 기준. 출처: GenRank.com';
export const SITE_OTEL = 'GenRank.com 측정 · 식품안전나라 OpenAPI 대조';

/** 면책 고지 — 뒷면 라벨·홈·사실 페이지에 같은 문장을 쓴다. */
export const SAFETY_NOTICE =
  '회수·부적합 ‘조회 결과 없음’은 안전 보증이 아닙니다. 특정 국가를 단정하지 않고 공식 표기·검사 이력만 보여 줍니다.';
