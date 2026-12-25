/** 「뒷면 스티커」 스냅샷·화면 공용 타입. 금액·수치·인용은 모두 data/snapshot.json 에서 온다. */

export type GroupKey = 'kids' | 'zero' | 'import' | 'protein' | 'coffee' | 'convenience';

export type PackageType =
  | 'can'
  | 'bottle'
  | 'cereal'
  | 'snack'
  | 'chocolate'
  | 'icecream'
  | 'ramen'
  | 'pouch'
  | 'dairy'
  | 'formula'
  | 'jar'
  | 'box';

export interface Citation {
  url: string;
  domain?: string;
  title?: string;
}

export interface AnswerEntity {
  slug: string;
  name: string;
  rank?: number | null;
}

/** 한 AI 답변 원문에서 규칙으로 추출한 사실 (숫자 하드코딩 없음 — 매번 원문에서 다시 센다). */
export interface Analysis {
  /** 원문에서 읽은 열량 숫자(kcal) */
  kcal: number[];
  /** 원문에서 읽은 당류 숫자(g) */
  sugar: number[];
  /** 원문에서 읽은 나트륨 숫자(mg) */
  sodium: number[];
  /** 원문에 이름이 나온 특정 감미료 (알룰로스·에리스리톨 등) */
  sweeteners: string[];
  /** '감미료'·'대체당'·'당알코올' 같은 뭉뚱그린 표현만 있는지 */
  genericSweetener: boolean;
  /** ‘원산지’라는 낱말이 나왔는지 */
  origin: boolean;
  /** 원문에 나온 국가 이름 (제조국·원산지 언급 셈용) */
  countries: string[];
  statedKcal: boolean;
  statedSugar: boolean;
  statedSodium: boolean;
}

export interface Answer {
  modelId: string;
  modelName: string;
  provider: string;
  measuredAt: string;
  /** GenRank.com 원본 response_text 그대로 */
  text: string;
  citations: Citation[];
  entities: AnswerEntity[];
  analysis: Analysis;
}

export interface QuestionStats {
  answers: number;
  kcalStated: number;
  sugarStated: number;
  sodiumStated: number;
  originStated: number;
  countryStated: number;
  sweetenerSpecific: number;
  sweetenerGenericOnly: number;
  sweetenerNone: number;
  sweetenerNonePct: number;
}

export interface Question {
  slug: string;
  text: string;
  group: GroupKey;
  categoryKey: string | null;
  categoryName: string;
  genrankUrl: string;
  weekStart: string;
  answers: Answer[];
  stats: QuestionStats;
  productSlugs: string[];
}

export interface MentionEvidence {
  kcal: number | null;
  sugar: number | null;
  sodium: number | null;
  sweeteners: string[];
  genericSweetener: boolean;
  origin: boolean;
}

export interface ProductMention {
  questionSlug: string;
  questionText: string;
  modelId: string;
  modelName: string;
  rank: number | null;
  /** 제품 이름이 나온 문장·줄 (정제) — 문장을 못 찾으면 null(엔티티 주석만 있는 경우) */
  quote: string | null;
  evidence: MentionEvidence;
}

export interface MfdsHit {
  name: string;
  detail: string;
  date: string | null;
  extra?: string | null;
}

/** 공개 공식 DB 수치의 최솟값·최댓값 — 같은 이름의 공식 행이 1건이면 min=max. */
export interface NumRange {
  min: number;
  max: number;
}

/** 「전국통합식품영양성분정보(가공식품) 표준데이터」에서 이름이 일치한 공식 행 묶음. */
export interface PublicNutrition {
  /** exact = 정규화 이름 완전일치 · contains = 이름 포함 + 제조사/수입사/유통사 확인 */
  match: 'exact' | 'contains';
  /** 공식 DB 원문 식품명 (예: 하리보 골드베렌(650g)) */
  dbName: string;
  /** 이름이 일치한 공식 행 수 */
  rows: number;
  /** 영양성분함량기준량 (예: 100g) */
  basis: string | null;
  kcal: NumRange | null;
  sugar: NumRange | null;
  sodium: NumRange | null;
  /** 같은 이름 여러 행의 값이 달라 범위로 표시해야 하는지 */
  valuesConflict: boolean;
  /** 제조사·수입사·유통사 (공식 표기) */
  company: string[];
  /** 원산지국명 (수입식품만. 국내 제품은 null) */
  origin: string | null;
  origins: string[];
  /** 수입여부 (IMPT_YN: Y=true · N=false · 섞이면 null) */
  imported: boolean | null;
  category: string | null;
  reportNos: string[];
  foodCodes: string[];
  sourceDate: string | null;
  source: string;
}

export interface PublicSourceMeta {
  key: string;
  code: string;
  title: string;
  publisher: string;
  datasetUrl: string;
  rows: number;
  files: string[];
  basisDate?: string | null;
  note?: string | null;
}

export interface Product {
  slug: string;
  name: string;
  entitySlug: string;
  group: GroupKey;
  groups: GroupKey[];
  type: PackageType;
  mentionCount: number;
  modelCount: number;
  questionCount: number;
  questions: string[];
  mentions: ProductMention[];
  /** 앞면에 보여 줄 AI 인용 (실제 응답 원문 문장) */
  quote: {
    text: string;
    modelName: string;
    modelId: string;
    questionSlug: string;
    questionText: string;
  } | null;
  /** 앞면 인용 문장에서 확인된 값 — '앞면(앞면에 적힌 AI 말)'과 '뒷면 대조'의 기준 */
  claims: MentionEvidence;
  /** AI 답변에 없는 항목 (열량·원산지·감미료 중) */
  missing: string[];
  mfds: {
    recall: MfdsHit[];
    cert: MfdsHit[];
    blocked: MfdsHit[];
    /** 공개 공식 DB(전국통합식품영양성분정보) 이름 일치 결과 — 없으면 null */
    nutrition: PublicNutrition | null;
  };
  featured: boolean;
  featuredRank: number | null;
}

export interface MfdsEndpointMeta {
  title: string;
  endpoint: string;
  totalCount: number;
  rowsFetched: number;
  pages: number;
  resultCode: string | null;
  resultMsg: string | null;
}

export interface MfdsMeta {
  status: 'ok' | 'missing' | 'error';
  fetchedAt: string | null;
  keyMode: 'keyless' | 'sample' | 'registered' | 'missing';
  apiBase: string;
  endpoints: Record<string, MfdsEndpointMeta>;
  matched: { recall: number; cert: number; blocked: number; nutrition: number; origin: number };
  products: number;
  coverageNote: string;
  sources?: PublicSourceMeta[];
  matchRule?: string[];
}

export interface Group {
  key: GroupKey;
  name: string;
  tagline: string;
  questionCount: number;
  answerCount: number;
  productCount: number;
  stats: QuestionStats;
}

export interface FactBlock {
  key: GroupKey;
  headline: string;
  questions: number;
  answers: number;
  products: number;
  stats: QuestionStats;
  /** 질문별 감미료 이름 언급 수 (0~6) */
  perQuestionSweetener: { slug: string; text: string; specific: number; genericOnly: number; none: number; answers: number }[];
}

export interface ScopeFacts {
  activeFoodHealthQuestions: number;
  measuredQuestions: number;
  kidsMeasured: number;
  zeroMeasured: number;
  importMeasured: number;
  proteinMeasured: number;
  coffeeMeasured: number;
  convenienceMeasured: number;
  overlapKidsZero: number;
}

export interface Snapshot {
  meta: {
    version: string;
    builtAt: string;
    measuredWeek: string;
    nextExpectedWeek: string;
    sourceName: string;
    methodology: string;
    apiVersion: string;
    language: string;
    totals: { questions: number; answers: number; products: number; models: number };
    notes: string[];
  };
  groupOrder: GroupKey[];
  groups: Group[];
  questions: Question[];
  products: Product[];
  featured: string[];
  facts: Record<GroupKey, FactBlock> & {
    scope: ScopeFacts;
  };
  mfds: MfdsMeta;
  rules: {
    kcal: string;
    sugar: string;
    sodium: string;
    sweeteners: string[];
    genericSweeteners: string[];
    origin: string;
    countries: string[];
    excludedAsSweetener: string[];
  };
}
