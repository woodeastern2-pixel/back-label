/**
 * GenRank.com 실제 응답 원문에서 '무엇을 말했는지'를 세는 규칙.
 * 모든 집계(팩트·뒷면 대조·테스트)가 이 파일 하나만 사용한다.
 * 여기서 정한 규칙은 화면(/facts "어떻게 셌나")과 README에 그대로 적는다.
 */
import type { Analysis } from './types';

/** 특정 감미료(대체감미료·인공감미료) 이름 — 원문에 이 이름이 나와야 '말했다'로 센다. */
export const SWEETENER_NAMES = [
  '알룰로스',
  '에리스리톨',
  '스테비아',
  '아스파탐',
  '수크랄로스',
  '아세설팜',
  '사카린',
  '자일리톨',
  '말티톨',
  '나한과',
  '몽크후르츠',
  '몽크후르트',
  '글리코사이드',
  '타우마틴',
  '락티톨',
] as const;

/** 감미료를 이름 없이 뭉뚱그린 표현만 쓴 경우 */
export const GENERIC_SWEETENER_TERMS = ['감미료', '대체당', '인공당', '당알코올'] as const;

/**
 * 감미료로 세지 않는 것: 액상과당·결정과당 등은 '당(설탕) 원료' 이름이지 대체감미료가 아니다.
 * (리포트 원문의 "감미료 이름 16/66" 수치도 이 둘을 빼고 센 값이다.)
 */
export const EXCLUDED_AS_SWEETENER = ['액상과당', '결정과당', '포도당', '과당', '설탕', '원당'] as const;

/** 원문에 나온 국가 이름 — ‘원산지’ 낱말 없이 제조국을 말했는지 셀 때 쓴다. */
export const COUNTRY_NAMES = [
  '이탈리아',
  '프랑스',
  '네덜란드',
  '독일',
  '호주',
  '일본',
  '미국',
  '베트남',
  '말레이시아',
  '태국',
  '스페인',
  '벨기에',
  '폴란드',
  '튀르키예',
  '터키',
  '인도네시아',
  '필리핀',
  '싱가포르',
  '인도',
  '중국',
  '대만',
  '홍콩',
  '영국',
  '스위스',
  '오스트리아',
  '덴마크',
  '스웨덴',
  '캐나다',
  '멕시코',
  '체코',
  '헝가리',
  '그리스',
  '포르투갈',
  '뉴질랜드',
  '국내산',
  '국산',
] as const;

const COUNTRY_LOOKUP = [...COUNTRY_NAMES].sort((a, b) => b.length - a.length);

/** 마크다운 장식·링크 URL·강조 표시 꼬리표를 걷어 낸 '사람이 읽는 글'로 만든다. */
export function stripMarkdown(input: string): string {
  let t = String(input ?? '');
  // 마크다운 링크 [글](url) → 글
  t = t.replace(/\[([^\]]*)\]\((?:https?:\/\/|\/)[^)]*\)/g, '$1');
  // 꺾쇠 자동링크 <https://...>
  t = t.replace(/<(?:https?:\/\/)[^>]*>/g, ' ');
  // 맨 URL
  t = t.replace(/https?:\/\/\S+/g, ' ');
  // GenRank 강조 표시 꼬리표
  t = t.replace(/\[강조 표시 (?:시작|끝)\]/g, ' ');
  // 굵게·기사도·인라인 코드
  t = t.replace(/\*\*|__|~~|`/g, '');
  // 줄머리 제목 #, 목록 기호는 남겨도 되지만 숫자 추출에 방해되지 않게 공백만 정리
  t = t.replace(/\r/g, '');
  t = t.replace(/[ \t]+/g, ' ');
  return t;
}

function stripBasis(t: string): string {
  // "100g당 4g", "30g당" 같은 '기준량' 표현을 먼저 떼어 낸다 → 뒤의 '당류 … 4g'만 남는다.
  return t.replace(/\d+(?:\.\d+)?\s*g\s*당/g, ' ');
}

function toNumber(raw: string): number {
  return Number(raw.replace(/,/g, ''));
}

const SERVING_HINT = /(제공량|섭취량|1회분?|한\s*개|개당|팩당|포당|용량|기준량|중량|함량|기준)\s*$/;

/**
 * ‘당류’와 숫자 사이에 올 수 있는 말 — 조사·괄호·‘함량’ 정도만 허용한다.
 * 이렇게 좁혀야 "당류 부담을 낮추면서 40g 이상의 단백질"처럼 다른 수치를 잘못 집지 않는다.
 */
const SUGAR_BETWEEN_OK = /^(?:[\s()\[\]:,~≈약\-–—]|가|은|는|이|의|도|함량|수치|함유량|총|정도|기준|수준|함유|내외|가량)*$/;

export function sugarBetweenAllowed(between: string): boolean {
  return SUGAR_BETWEEN_OK.test(between) && !SERVING_HINT.test(between);
}

/** 열량 숫자: "14kcal", "1,200 kcal", "약 5kcal" — 숫자 뒤에 kcal/킬로칼로리 단위가 붙은 것만 센다. */
export function extractKcal(text: string): number[] {
  const out: number[] = [];
  const re = /(\d[\d,]*(?:\.\d+)?)\s*(?:kcal|킬로칼로리)/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const n = toNumber(m[1]);
    if (Number.isFinite(n)) out.push(n);
  }
  return out;
}

/** 당류 숫자: "당류가 21g", "당류 0g", "당류(2g 이하)", "당류 1.5g" — 당류 뒤 16자 안의 g 수치. */
export function extractSugar(text: string): number[] {
  const t = stripBasis(text);
  const out: number[] = [];
  const re = /당류([^0-9\n]{0,16}?)(\d+(?:\.\d+)?)\s*g(?![a-zA-Z%])/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) {
    const between = m[1] ?? '';
    // "당류(1회 제공량 30g 기준)"처럼 제공량·중량을 잘못 집거나, "당류 부담을 낮추면서 40g" 같은 다른 수치를 버린다.
    if (!sugarBetweenAllowed(between)) continue;
    const n = toNumber(m[2]);
    if (Number.isFinite(n)) out.push(n);
  }
  return out;
}

/** 나트륨 숫자: "나트륨 8mg", "나트륨(8mg 이하)" */
export function extractSodium(text: string): number[] {
  const out: number[] = [];
  const re = /나트륨([^0-9\n]{0,16}?)(\d[\d,]*(?:\.\d+)?)\s*mg/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const between = m[1] ?? '';
    if (SERVING_HINT.test(between)) continue;
    const n = toNumber(m[2]);
    if (Number.isFinite(n)) out.push(n);
  }
  return out;
}

export function extractSweeteners(text: string): string[] {
  const found: string[] = [];
  for (const name of SWEETENER_NAMES) {
    if (text.includes(name)) found.push(name);
  }
  return found;
}

export function hasGenericSweetener(text: string): boolean {
  return GENERIC_SWEETENER_TERMS.some((term) => text.includes(term));
}

export function hasOriginWord(text: string): boolean {
  return text.includes('원산지');
}

export function extractCountries(text: string): string[] {
  const found: string[] = [];
  for (const name of COUNTRY_LOOKUP) {
    if (text.includes(name) && !found.includes(name)) found.push(name);
  }
  return found;
}

/** 한 응답 원문 전체를 규칙으로 분석한다. */
export function analyzeText(original: string): Analysis {
  const text = stripMarkdown(original);
  const kcal = extractKcal(text);
  const sugar = extractSugar(text);
  const sodium = extractSodium(text);
  const sweeteners = extractSweeteners(text);
  const genericSweetener = hasGenericSweetener(text);
  const origin = hasOriginWord(text);
  const countries = extractCountries(text);
  return {
    kcal,
    sugar,
    sodium,
    sweeteners,
    genericSweetener,
    origin,
    countries,
    statedKcal: kcal.length > 0,
    statedSugar: sugar.length > 0,
    statedSodium: sodium.length > 0,
  };
}

/** 특정 감미료 이름인지(원문에 실제 이름이 있는지)만 따로 볼 때. */
export function sweetenerLevel(a: Pick<Analysis, 'sweeteners' | 'genericSweetener'>): 'specific' | 'generic' | 'none' {
  if (a.sweeteners.length > 0) return 'specific';
  if (a.genericSweetener) return 'generic';
  return 'none';
}
