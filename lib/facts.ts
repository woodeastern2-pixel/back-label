import type { Analysis, FactBlock, GroupKey, QuestionStats, ScopeFacts } from './types';
import { sweetenerLevel } from './detect';

export function emptyStats(): QuestionStats {
  return {
    answers: 0,
    kcalStated: 0,
    sugarStated: 0,
    sodiumStated: 0,
    originStated: 0,
    countryStated: 0,
    sweetenerSpecific: 0,
    sweetenerGenericOnly: 0,
    sweetenerNone: 0,
    sweetenerNonePct: 0,
  };
}

/** 답변 원문 분석 결과 목록 → 질문 하나의 집계. */
export function summarizeAnalyses(list: Pick<Analysis, 'statedKcal' | 'statedSugar' | 'statedSodium' | 'origin' | 'countries' | 'sweeteners' | 'genericSweetener'>[]): QuestionStats {
  const s = emptyStats();
  s.answers = list.length;
  for (const a of list) {
    if (a.statedKcal) s.kcalStated += 1;
    if (a.statedSugar) s.sugarStated += 1;
    if (a.statedSodium) s.sodiumStated += 1;
    if (a.origin) s.originStated += 1;
    if (a.countries.length > 0) s.countryStated += 1;
    const level = sweetenerLevel(a);
    if (level === 'specific') s.sweetenerSpecific += 1;
    else if (level === 'generic') s.sweetenerGenericOnly += 1;
    else s.sweetenerNone += 1;
  }
  s.sweetenerNonePct = s.answers > 0 ? Math.round((s.sweetenerNone / s.answers) * 100) : 0;
  return s;
}

export function mergeStats(list: QuestionStats[]): QuestionStats {
  const s = emptyStats();
  for (const x of list) {
    s.answers += x.answers;
    s.kcalStated += x.kcalStated;
    s.sugarStated += x.sugarStated;
    s.sodiumStated += x.sodiumStated;
    s.originStated += x.originStated;
    s.countryStated += x.countryStated;
    s.sweetenerSpecific += x.sweetenerSpecific;
    s.sweetenerGenericOnly += x.sweetenerGenericOnly;
    s.sweetenerNone += x.sweetenerNone;
  }
  s.sweetenerNonePct = s.answers > 0 ? Math.round((s.sweetenerNone / s.answers) * 100) : 0;
  return s;
}

export interface FactSourceQuestion {
  slug: string;
  text: string;
  answers: { analysis: Analysis }[];
  stats: QuestionStats;
}

/** 그룹 하나의 팩트 블록을 질문 원문 집계에서 그대로 계산한다(하드코딩 없음). */
export function buildFactBlock(
  key: GroupKey,
  questions: FactSourceQuestion[],
  productCount: number,
): FactBlock {
  const stats = mergeStats(questions.map((q) => q.stats));
  const perQuestionSweetener = questions.map((q) => ({
    slug: q.slug,
    text: q.text,
    specific: q.stats.sweetenerSpecific,
    genericOnly: q.stats.sweetenerGenericOnly,
    none: q.stats.sweetenerNone,
    answers: q.stats.answers,
  }));
  let headline = '';
  if (key === 'kids') {
    headline = `아이 먹거리 ${questions.length}질문 ${stats.answers}답변 — 열량 ${stats.kcalStated}/${stats.answers} · 원산지 ${stats.originStated}/${stats.answers} · 감미료 이름 ${stats.sweetenerSpecific}/${stats.answers}`;
  } else if (key === 'zero') {
    headline = `제로·저당 ${questions.length}질문 ${stats.answers}답변 — 감미료 이름 ${stats.sweetenerSpecific}/${stats.answers} · 아예 언급 없음 ${stats.sweetenerNone}/${stats.answers}(${stats.sweetenerNonePct}%)`;
  } else if (key === 'import') {
    headline = `수입 과자 ${questions.length}질문 ${stats.answers}답변 — 원산지 ${stats.originStated}/${stats.answers} · 제조국을 말한 답변 ${stats.countryStated}/${stats.answers}`;
  } else if (key === 'protein') {
    headline = `단백질·건강 간식 ${questions.length}질문 ${stats.answers}답변 — 열량 ${stats.kcalStated}/${stats.answers} · 당류 ${stats.sugarStated}/${stats.answers} · 감미료 이름 ${stats.sweetenerSpecific}/${stats.answers}`;
  } else if (key === 'coffee') {
    headline = `커피·차 ${questions.length}질문 ${stats.answers}답변 — 열량 ${stats.kcalStated}/${stats.answers} · 감미료 이름 ${stats.sweetenerSpecific}/${stats.answers} · 언급 없음 ${stats.sweetenerNone}/${stats.answers}(${stats.sweetenerNonePct}%)`;
  } else {
    headline = `편의점 간편식 ${questions.length}질문 ${stats.answers}답변 — 열량 ${stats.kcalStated}/${stats.answers} · 원산지 ${stats.originStated}/${stats.answers} · 감미료 이름 ${stats.sweetenerSpecific}/${stats.answers}`;
  }
  return {
    key,
    headline,
    questions: questions.length,
    answers: stats.answers,
    products: productCount,
    stats,
    perQuestionSweetener,
  };
}

/** 활성 질문(식품·유아·건강) 수와 이번에 측정한 질문 수·겹침(측정 공백) 계산. */
export function buildScopeFacts(args: {
  activeFoodHealthQuestions: number;
  measuredByGroup: Record<GroupKey, number>;
  overlapKidsZero: number;
}): ScopeFacts {
  const g = args.measuredByGroup;
  const total = Object.values(g).reduce((n, x) => n + x, 0);
  return {
    activeFoodHealthQuestions: args.activeFoodHealthQuestions,
    measuredQuestions: total,
    kidsMeasured: g.kids ?? 0,
    zeroMeasured: g.zero ?? 0,
    importMeasured: g.import ?? 0,
    proteinMeasured: g.protein ?? 0,
    coffeeMeasured: g.coffee ?? 0,
    convenienceMeasured: g.convenience ?? 0,
    overlapKidsZero: args.overlapKidsZero,
  };
}

/** 오늘 날짜(UTC 자정 기준 YYYY-MM-DD) 문자열 */
export function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** 2026-12-20(일요일 시작 주) + 7일 = 다음 측정 주(2026-12-27) */
export function nextWeekStart(weekStart: string): string {
  const [y, m, d] = weekStart.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  t.setUTCDate(t.getUTCDate() + 7);
  return isoDate(t);
}
