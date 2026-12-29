/**
 * v9.1 「AI 6곳, 어떤 아이스크림을 말했을까?」 — 첫 화면 모델 타입(서버 → 클라이언트 공용, 순수 타입만).
 * 숫자는 전부 GenRank API v2 2026-12-27 판 응답과 data/snapshot.json 식약처 공개 DB에서만 온다.
 */
import type { CitationNews } from './v9-answer-lens';

export interface V91Dot {
  modelId: string;
  modelName: string;
  mentioned: boolean;
  status: 'ok' | 'failed' | 'missing';
}

export interface V91Mention {
  modelId: string;
  modelName: string;
  provider: string;
  /** 답변 안 등장 순번(선호 순위 아님) */
  mentionRank: number | null;
  /** 응답 원문에서 뽑은 완전한 문장/항목 발췌 — 문장 중간에서 자르지 않는다 */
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
  /** exact=false일 때만 쓰는 정직한 안내 문구(예: 맛별 상이 · 포장 확인) */
  notExactNote: string | null;
}

export interface V91CardData {
  slug: string;
  name: string;
  entitySlug: string;
  /** 6곳 중 N곳 */
  mentionCount: number;
  totalModels: number;
  /** 모델 순서대로 말했는지(점 6개) */
  dots: V91Dot[];
  mentions: V91Mention[];
  db: V91DbInfo;
  productHref: string;
  scanHref: string;
}

export interface V91RankExample {
  productName: string;
  rank: number;
  total: number;
  categoryName: string;
}

export interface V91HomeModel {
  week: string;
  methodology: string;
  capturedAt: string;
  question: { slug: string; text: string; url: string };
  totalModels: number;
  /** 정상 응답 수(로스터 6곳 중) */
  okModels: number;
  cards: V91CardData[];
  news: CitationNews;
  /** ⓘ 안에만 조용히 적는 GenRank 노출 순위 예시(영양·품질 순위 아님) */
  rankExample: V91RankExample | null;
  dbDate: string;
  catalog: { products: number; questions: number; answers: number; dbMatched: number };
}
