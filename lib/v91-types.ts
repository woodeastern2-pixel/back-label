/**
 * v10 「AI 6곳, 어떤 ○○을/를 말했을까?」 — 첫 화면 모델 타입(서버 → 클라이언트 공용, 순수 타입만).
 * 숫자는 전부 GenRank API v2 판별 JSON(data/v9-editions …)과 data/snapshot.json 식약처 공개 DB에서만 온다.
 */
import type { CitationNews } from './v9-answer-lens';

export interface V91Dot {
  modelId: string;
  modelName: string;
  mentioned: boolean;
  /** ok = 정상 응답 · failed = 응답 실패 · missing = 응답 누락(둘 다 '언급 안 함'이 아님) */
  status: 'ok' | 'failed' | 'missing';
}

export interface V91Mention {
  modelId: string;
  modelName: string;
  provider: string;
  /** 답변 안 등장 순번(선호 순위 아님) */
  mentionRank: number | null;
  /** 응답 원문에서 뽑은 완전한 문장/항목 발췌 — 문장 중간에서 자르지 않는다. 못 찾으면 빈 문자열(화면은 '관련 원문 발췌 없음') */
  excerpt: string;
  /** 이 답변의 인용 도메인(중복 제거, 등장 순서) */
  citationDomains: string[];
  /** 이 답변의 인용 건수(질문 전체 답변의 인용) */
  citationCount: number;
}

export interface V91DbInfo {
  /** 식약처 공개 DB 이름 정확 일치(exact) 여부 — false면 영양 수치를 지어내지 않는다 */
  exact: boolean;
  dbName: string | null;
  basis: string | null;
  date: string;
  sugar: string | null;
  kcal: string | null;
  sodium: string | null;
  rows: number;
  conflict: boolean;
  /** exact=false일 때만 쓰는 정직한 안내 문구(맛 묶음: '맛별 상이 · 포장 확인' / 그 밖: '포장 확인') */
  notExactNote: string | null;
}

export interface V91CardData {
  slug: string;
  name: string;
  entitySlug: string;
  /** 6곳 중 N곳 */
  mentionCount: number;
  totalModels: number;
  /** 모델 순서대로 말했는지(점 N개 — 로스터 수만큼) */
  dots: V91Dot[];
  mentions: V91Mention[];
  db: V91DbInfo;
  /** v10 — 카탈로그에 있는 제품이면 /p/{slug}. 없으면 null(지어낸 링크 금지) */
  productHref: string | null;
  scanHref: string;
  /** v10 — 두 맛 등 묶음 이름이라 이름 정확 일치가 없음 */
  grouped: boolean;
  /** v10 — exact=false일 때의 정직한 안내(묶음: '두 맛을 묶어 말했어요. 포장에서 맛을 확인해 주세요') */
  groupedNote: string | null;
  /** v10 — 「맛별 검색」 버튼이 검색창에 넣는 이름(괄호 제거) */
  searchQuery: string;
  /** v10 — 카탈로그에 있는 제품인지 */
  inCatalog: boolean;
}

/** v10 — 「나머지 N개 모두 보기」 전체 목록의 한 줄(판별 JSON 실측 엔티티) */
export interface V91EntityRow {
  slug: string;
  name: string;
  mentionCount: number;
  /** 판별 응답에서 처음 나온 순서(0부터) */
  order: number;
  dbExact: boolean;
  dbBasis: string | null;
  grouped: boolean;
  /** 위 카드 3개로 먼저 보여 주는지 */
  selected: boolean;
  productHref: string | null;
  modelNames: string[];
}

export interface V91RankExample {
  productName: string;
  rank: number;
  total: number;
  categoryName: string;
}

export interface V91HomeModel {
  /** v10 — 카테고리 키(icecream · snack …) */
  categoryKey: string;
  /** v10 — 첫 화면 제목(예: AI 6곳, 어떤 아이스크림을 말했을까?) */
  title: string;
  /** v10 — edition = 2026-12-27 판별 JSON 실측 · snapshot = 2026-12-20 스냅샷(간식 카테고리) */
  sourceKind: 'edition' | 'snapshot';
  week: string;
  methodology: string;
  capturedAt: string;
  question: { slug: string; text: string; url: string };
  totalModels: number;
  /** 정상 응답 수(로스터 N곳 중) */
  okModels: number;
  cards: V91CardData[];
  news: CitationNews;
  /** ⓘ 안에만 조용히 적는 GenRank 노출 순위 예시(영양·품질 순위 아님) — 아이스크림 판에만 */
  rankExample: V91RankExample | null;
  dbDate: string;
  catalog: { products: number; questions: number; answers: number; dbMatched: number };
  /** v10 — 이 질문에서 AI가 말한 제품 엔티티 수(판별 응답 role=answer 슬러그 중복 제거) */
  totalEntities: number;
  /** v10 — 엔티티 언급 총 횟수(중복 포함) */
  totalEntityMentions: number;
  /** v10 — 선정 기준 1줄(예: '이름 일치 2 · 최다 언급 묶음 1') */
  selectionBasis: string;
  /** v10 — 전체 엔티티 목록(먼저 보여 줄 3개 포함) */
  entities: V91EntityRow[];
}
