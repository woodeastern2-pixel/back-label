import raw from '@/data/snapshot.json';
import type { Group, GroupKey, Product, Question, Snapshot } from './types';
import { decodeSlugParam } from './slug';

export const snapshot = raw as unknown as Snapshot;

export const productMap: Map<string, Product> = new Map(snapshot.products.map((p) => [p.slug, p]));
export const questionMap: Map<string, Question> = new Map(snapshot.questions.map((q) => [q.slug, q]));
export const groupMap: Map<GroupKey, Group> = new Map(snapshot.groups.map((g) => [g.key, g]));

export function getProduct(slugParam: string): Product | null {
  return productMap.get(decodeSlugParam(slugParam)) ?? null;
}

export function getQuestion(slugParam: string): Question | null {
  return questionMap.get(decodeSlugParam(slugParam)) ?? null;
}

export function getGroup(key: GroupKey): Group {
  const g = groupMap.get(key);
  if (!g) throw new Error(`unknown group ${key}`);
  return g;
}

export function featuredProducts(): Product[] {
  return snapshot.featured.map((s) => productMap.get(s)).filter((p): p is Product => Boolean(p));
}

/** 홈 카드로 넘기는 가벼운 제품 정보 (원문 126답변은 넘기지 않는다) */
export type ShelfProduct = Pick<
  Product,
  | 'slug'
  | 'name'
  | 'group'
  | 'groups'
  | 'type'
  | 'quote'
  | 'claims'
  | 'missing'
  | 'mentionCount'
  | 'modelCount'
  | 'questionCount'
  | 'questions'
  | 'mfds'
  | 'featuredRank'
> & {
  /**
   * v8 — 같은 질문의 GenRank 원문 인용을 꺼내기 위한 압축 목록.
   * 식약처 DB 확인 제품(비교 상대로 뽑히는 쪽)만 내려보낸다 — 424문장 약 32KB.
   */
  mentions?: { questionSlug: string; quote: string; modelName: string }[];
};

export function toShelfProduct(p: Product): ShelfProduct {
  return {
    slug: p.slug,
    name: p.name,
    group: p.group,
    groups: p.groups,
    type: p.type,
    quote: p.quote,
    claims: p.claims,
    missing: p.missing,
    mentionCount: p.mentionCount,
    modelCount: p.modelCount,
    questionCount: p.questionCount,
    questions: p.questions,
    mfds: p.mfds,
    featuredRank: p.featuredRank,
    ...(p.mfds.nutrition
      ? { mentions: p.mentions.filter((m) => m.quote).map((m) => ({ questionSlug: m.questionSlug, quote: m.quote as string, modelName: m.modelName })) }
      : {}),
  };
}

/** 공개 공식 DB 조회 요약 한 줄 (화면 표시용) */
export function mfdsBrief(): string {
  const m = snapshot.mfds;
  const rows = Object.values(m.endpoints).reduce((n, e) => n + e.rowsFetched, 0);
  const comma = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const hit = m.matched.recall + m.matched.cert + m.matched.blocked + m.matched.nutrition;
  if (m.keyMode === 'sample') {
    return `식약처 샘플 키 ${rows}행 조회 · 일치 ${hit}/${m.products} · 전수 대조 전`;
  }
  return `공개 DB ${comma(rows)}행 전수 대조·영양 ${m.matched.nutrition}·원산지 ${m.matched.origin}·인증 ${m.matched.cert}·회수 ${m.matched.recall}·차단 ${m.matched.blocked}`;
}
