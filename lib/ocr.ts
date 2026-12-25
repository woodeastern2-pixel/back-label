/**
 * /scan — 모바일 뒷면 라벨 OCR 결과 파서 (순수 함수, 브라우저·Node 공용).
 *
 * 원칙
 *  - 읽지 못한 칸은 지어내지 않는다 → null / [] 이면 화면에서 '직접 입력 필요'.
 *  - 숫자는 라벨 원문 표기 그대로만 옮긴다(단위가 붙은 값만).
 *  - 인식 신뢰도(0~100)는 tesseract.js 줄별 confidence를 그대로 쓴다.
 */
import { SWEETENER_NAMES, extractKcal, extractSodium, extractSugar } from './detect';

export const OCR_SWEETENER_NAMES = [...SWEETENER_NAMES] as string[];

/** 알레르기 유발물질 표시 이름 — 라벨의 '함유'·주의 문구에서 토큰 단위로만 센다. */
export const ALLERGEN_NAMES = [
  '우유',
  '대두',
  '밀',
  '달걀',
  '알류',
  '땅콩',
  '호두',
  '잣',
  '고등어',
  '게',
  '새우',
  '돼지고기',
  '복숭아',
  '토마토',
  '아황산류',
  '닭고기',
  '쇠고기',
  '오징어',
  '조개류',
  '메밀',
  '아몬드',
] as const;

export interface OcrLine {
  text: string;
  confidence: number;
}

export type OcrFieldKey = 'productName' | 'ingredients' | 'kcal' | 'sugar' | 'sodium' | 'origin' | 'sweeteners' | 'allergens';

export interface OcrField {
  key: OcrFieldKey;
  label: string;
  /** 표시용 문자열 (없으면 '') */
  value: string;
  /** OCR 원문에서 찾았는지 — false면 '직접 입력 필요' */
  found: boolean;
  /** 줄별 인식 신뢰도(0~100), 없으면 null */
  confidence: number | null;
  /** Tesseract의 g→8 오인식을 라벨 % 기준치와 맞을 때만 보정한 칸 — '확인 필요' */
  repaired?: boolean;
  unit?: string;
}

export interface ParsedLabel {
  text: string;
  productName: string | null;
  /** 원재료명 줄 — 라벨에서 읽은 그대로(없으면 null, 지어내지 않음) */
  ingredients: string | null;
  kcal: number | null;
  sugar: number | null;
  sodium: number | null;
  origin: string | null;
  sweeteners: string[];
  allergens: string[];
  cautions: string[];
  serving: string | null;
  fields: OcrField[];
  pageConfidence: number | null;
}

/** OCR 흔한 공백·오인식 보정 — 새로운 값을 만들지 않고 표기만 정리한다. */
export function normalizeOcrText(raw: string): string {
  let t = String(raw ?? '').normalize('NFKC');
  t = t.replace(/\r/g, '');
  // 글자 사이에 낀 공백 (OCR이 '당 류', '나 트 륨'처럼 띄우는 경우)
  const squish = (word: string) => word.split('').join('\\s*');
  t = t.replace(new RegExp(squish('당류'), 'g'), '당류');
  t = t.replace(new RegExp(squish('나트륨'), 'g'), '나트륨');
  t = t.replace(new RegExp(squish('열량'), 'g'), '열량');
  t = t.replace(new RegExp(squish('원산지'), 'g'), '원산지');
  t = t.replace(new RegExp(squish('탄수화물'), 'g'), '탄수화물');
  t = t.replace(new RegExp(squish('단백질'), 'g'), '단백질');
  t = t.replace(new RegExp(squish('영양정보'), 'g'), '영양정보');
  t = t.replace(new RegExp(squish('원재료명'), 'g'), '원재료명');
  // kcal OCR 오인식 (kca1·keal → kcal)
  t = t.replace(/kca[l1I|]/gi, 'kcal');
  t = t.replace(/\bkeal\b/gi, 'kcal');
  // '나트륨' 글자 오인식 (률→롬) · 감미료 이름 오인식 (팜→팍)
  t = t.replace(/나\s*트\s*롬/g, '나트륨');
  t = t.replace(/아\s*세\s*설\s*팍/g, '아세설팜');
  // kcal 글자가 숫자로 오인식된 경우 — 열량 줄에서만 보정한다 (예: '열량 21013!' → '열량 210 kcal', '열량 1501<3[' → '열량 150 kcal')
  t = t.split('\n').map((line) => {
    if (!/열량|에너지|칼로리|calories/i.test(line)) return line;
    return line.replace(/(\d)\s*13!/g, '$1 kcal').replace(/(\d)\s*1<3[\[\]1I|]?/g, '$1 kcal');
  }).join('\n');
  // 전각·비슷한 기호 정리
  t = t.replace(/[：]/g, ':').replace(/[（]/g, '(').replace(/[）]/g, ')');
  t = t.replace(/[ \t]+/g, ' ');
  return t;
}

/** tesseract.js blocks 에서 줄 텍스트+신뢰도를 뽑는다. blocks가 없으면 빈 배열. */
export function linesFromBlocks(blocks: unknown): OcrLine[] {
  const out: OcrLine[] = [];
  const list = Array.isArray(blocks) ? blocks : [];
  for (const b of list) {
    const paragraphs = (b as { paragraphs?: unknown[] })?.paragraphs ?? [];
    for (const p of paragraphs) {
      const lines = (p as { lines?: unknown[] })?.lines ?? [];
      for (const l of lines) {
        const text = String((l as { text?: string })?.text ?? '').trim();
        const confidence = Number((l as { confidence?: number })?.confidence ?? NaN);
        if (text) out.push({ text, confidence: Number.isFinite(confidence) ? confidence : 0 });
      }
    }
  }
  return out;
}

function lineConf(lines: OcrLine[], needle: string): number | null {
  const n = needle.replace(/\s+/g, '').toLowerCase();
  const hit = lines.find((l) => l.text.replace(/\s+/g, '').toLowerCase().includes(n));
  if (!hit) return null;
  return Math.max(0, Math.min(100, Math.round(hit.confidence)));
}

function bestConfidence(lines: OcrLine[], keyword: string, fullText: string, value?: string | null): number | null {
  const c = lineConf(lines, keyword);
  if (c !== null) return c;
  // 키워드가 줄에 안 잡혔으면(예: ‘Zak 125 kcal’) 숫자가 담긴 줄의 신뢰도를 쓴다
  if (value) {
    const v = lineConf(lines, value);
    if (v !== null) return v;
  }
  if (!fullText) return null;
  return null;
}

function findOriginLine(text: string): string | null {
  const lines = text.split('\n');
  for (const raw of lines) {
    const line = raw.trim();
    if (!line.includes('원산지')) continue;
    const m = line.match(/원산지\s*[:]?\s*(.+)$/);
    let value = (m ? m[1] : line.replace('원산지', '')).trim();
    value = value.replace(/^[:·\-–—\s]+/, '').split(/[|/,(]/)[0].trim();
    // OCR 잡음 문자(밑줄·기호·조각 글자)를 걷어 낸다: '미국산 _ ㅡ' → '미국산'
    value = value.replace(/[^가-힣a-zA-Z0-9·\s]/g, '').replace(/\s+/g, ' ').trim();
    if (value.length >= 1 && value.length <= 24) return value;
  }
  return null;
}

/** 원재료명 줄 — '원재료명'이 있는 줄부터, 다음 항목(원산지·주의·유통·소비기한 등)이 나오기 전까지 이어지는 줄을 그대로 모은다. */
function findIngredientsLine(text: string): string | null {
  const lines = text.split('\n').map((l) => l.trim());
  const start = lines.findIndex((l) => /원재료명|원재료\s*[:：]/.test(l));
  if (start < 0) return null;
  const stop = /^(원산지|주의|유통|소비기한|내용량|총\s*내용량|제조원|판매원|포장재질|보관|반품|고객)/;
  const picked: string[] = [];
  for (let i = start; i < Math.min(lines.length, start + 4); i += 1) {
    const line = collapseHangulSpaces(lines[i]);
    if (!line) continue;
    if (i > start && stop.test(line)) break;
    const cleaned = line.replace(/^원재료명\s*[:：]?\s*/, '').trim();
    if (cleaned.length > 0) picked.push(cleaned);
  }
  // OCR이 한글 글자 사이에 넣은 공백을 붙인다 ('정 제 수' → '정제수'). 쉼표·괄호 등 구분은 그대로 둔다.
  const joined = restoreHangulSpaces(picked.join(' '));
  if (joined.length < 2) return null;
  return joined.slice(0, 220);
}

/**
 * OCR이 한글 음절 사이에 넣은 공백을 복원한다 ('식물 성 크림, 수크 랄 로스, 아스 파탐' → '식물성크림, 수크랄로스, 아스파탐').
 * ① 원재료명 줄과 ③ 주의·알레르기 근거 줄이 같은 복원 유틸을 탄다. 쉼표·마침표·괄호·영숫자 경계는 그대로 둔다.
 */
export function restoreHangulSpaces(s: string): string {
  return String(s ?? '')
    .replace(/([가-힣])\s+(?=[가-힣])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function findAllergens(normalized: string): string[] {
  const found: string[] = [];
  // '주의사항·함유·원재료명' 맥락이 있거나, 토큰이 알레르기 이름과 정확히 같을 때만 센다.
  const tokens = normalized.split(/[^0-9A-Za-z가-힣]+/).filter(Boolean);
  for (const token of tokens) {
    for (const a of ALLERGEN_NAMES) {
      if (found.includes(a)) continue;
      if (token === a || token.startsWith(`${a}(`) || token === `${a}류`) found.push(a);
    }
  }
  return found;
}

function findCautions(normalized: string): string[] {
  const out: string[] = [];
  for (const raw of normalized.split('\n')) {
    const line = restoreHangulSpaces(raw);
    if (!line) continue;
    if (/주의|경고|과량|피하|페닐알라닌|섭취하지|보관/.test(line) && line.length >= 4) {
      if (!out.includes(line)) out.push(line.slice(0, 120));
    }
  }
  return out.slice(0, 6);
}

function findServing(normalized: string): string | null {
  const m = normalized.match(/1회\s*제공량[^.\n]{0,40}/);
  return m ? m[0].replace(/\s+/g, ' ').trim() : null;
}

/**
 * 라벨의 ‘1일 영양성분 기준치’ (식약처 표시기준): 나트륨 2,000mg · 탄수화물 324g · 당류 100g ·
 * 지방 54g · 포화지방 15g · 콜레스테롤 300mg · 단백질 55g · 식이섬유 25g.
 * Tesseract가 숫자 뒤 소문자 g를 8로 읽는 경우(e.g. ‘당류 88 8%’ = ‘당류 8 g 8%’)에
 * 라벨 자체의 % 열과 앞뒤가 맞을 때만 ‘8 → g’로 보정하고 ‘확인 필요’로 표시한다.
 * 맞지 않으면(예: ‘당류 888 8%’) 고치지 않고 비워 둔 다.
 */
export const NUTRIENT_DAILY_REF: Record<string, number> = {
  탄수화물: 324,
  당류: 100,
  지방: 54,
  포화지방: 15,
  단백질: 55,
  식이섬유: 25,
};

const REPAIR_LINE = /^(\s*(당류|탄수화물|지방|포화지방|단백질|식이섬유)\s+)(\d+(?:\.\d+)?)(8)(\s+\d+\s*%)/;
// g 글자가 '용'으로 읽힌 경우(예: '당류 3 용 3%' → '당류 3 g 3%') — 라벨의 % 열과 맞을 때만 보정
const REPAIR_LINE_KOREAN_G = /^(\s*(당류|탄수화물|지방|포화지방|단백질|식이섬유)\s+)(\d+(?:\.\d+)?)\s*(용)\s+(\d+)\s*%/;

/** 나트륨 1일 영양성분 기준치 2,000mg (식약처 표시기준) */
export const SODIUM_DAILY_REF = 2000;

/**
 * 나트륨 줄의 % 열 검산 — 라벨 자체의 % 와 값이 안 맞으면(예: '나트륨 1220 mg 6%' — 1220mg은 61%)
 * 한 글자 삭제로 % 와 맞는 값이 딱 하나 있을 때만 보정하고(예: 120mg = 6%) '확인 필요'로 표시한다.
 * 고칠 수 없으면 원문 값을 그대로 둔다(지어내지 않음).
 */
export function repairSodiumByPercent(text: string): { text: string; repaired: boolean } {
  let repaired = false;
  const lines = text.split('\n').map((line) => {
    const m = line.match(/나트륨\s*([\d,]+(?:\.\d+)?)\s*mg\s*(\d+)\s*%/);
    if (!m) return line;
    const raw = m[1].replace(/,/g, '');
    const pct = Number(m[2]);
    const ok = (v: number) => Math.abs(Math.round((v / SODIUM_DAILY_REF) * 100) - pct) <= 2;
    const v = Number(raw);
    if (Number.isFinite(v) && ok(v)) return line;
    // 같은 숫자가 붙어 두 번 읽힌 경우만 후보로 본다(예: '1220' → '120'). 지워도 되는 자리가 여럿이면 보정하지 않는다.
    const cands = new Set<string>();
    for (let i = 1; i < raw.length; i += 1) {
      if (raw[i] !== raw[i - 1]) continue;
      const c = raw.slice(0, i) + raw.slice(i + 1);
      if (c && Number.isFinite(Number(c)) && ok(Number(c))) cands.add(c);
    }
    if (cands.size === 1) {
      repaired = true;
      return line.replace(m[1], [...cands][0]);
    }
    return line;
  });
  return { text: lines.join('\n'), repaired };
}

export function repairMergedGramUnits(text: string): { text: string; repairedKeys: Array<'sugar' | 'protein'> } {
  const repairedKeys: Array<'sugar' | 'protein'> = [];
  const lines = text.split('\n').map((line) => {
    const m = line.match(REPAIR_LINE);
    if (m) {
      const nutrient = m[2];
      const candidate = Number(m[3]);
      const pct = Number(m[5].replace(/[^0-9]/g, ''));
      const ref = NUTRIENT_DAILY_REF[nutrient];
      if (!Number.isFinite(candidate) || !ref || !Number.isFinite(pct)) return line;
      const expected = Math.round((candidate / ref) * 100);
      if (Math.abs(expected - pct) > 2) return line; // %와 안 맞으면 보정하지 않는다
      if (nutrient === '당류') repairedKeys.push('sugar');
      if (nutrient === '단백질') repairedKeys.push('protein');
      return `${m[1]}${m[3]} g${m[5]}`;
    }
    const m2 = line.match(REPAIR_LINE_KOREAN_G);
    if (m2) {
      const nutrient = m2[2];
      const candidate = Number(m2[3]);
      const pct = Number(m2[5]);
      const ref = NUTRIENT_DAILY_REF[nutrient];
      if (!Number.isFinite(candidate) || !ref || !Number.isFinite(pct)) return line;
      const expected = Math.round((candidate / ref) * 100);
      if (Math.abs(expected - pct) > 2) return line;
      if (nutrient === '당류') repairedKeys.push('sugar');
      if (nutrient === '단백질') repairedKeys.push('protein');
      return `${m2[1]}${m2[3]} g ${m2[5]}%${line.slice(m2[0].length)}`;
    }
    return line;
  });
  return { text: lines.join('\n'), repairedKeys };
}

/** ‘하 루 단백’처럼 한 글자씩 띄어 읽힌 제품명의 한글 음절 사이 공백을 정리 */
export function collapseHangulSpaces(s: string): string {
  const parts = String(s ?? "").trim().split(/\s+/);
  const isSingleH = (t: string) => /^[가-힣]$/.test(t);
  const out: string[] = [];
  let i = 0;
  while (i < parts.length) {
    const cur = parts[i];
    const next = parts[i + 1];
    if (next !== undefined && isSingleH(cur) && isSingleH(next)) {
      out.push(cur + next);
      i += 2;
      continue;
    }
    out.push(cur);
    i += 1;
  }
  return out.join(' ');
}

function findProductName(text: string, lines: OcrLine[]): { name: string | null; confidence: number | null } {
  // 제품명 후보에서 뺄 ‘영양표·원재료·주의 문구’ 줄 — 단, '비타민 워터'처럼 제품명 자체에 들어간
  // 단어는 숫자·단위가 붙은 영양표 줄일 때만 막는다.
  const badTitle = /영양\s*정보|영양\s*성분|원재료|원산지|주의|유통|소비기한|내용량|제공량|기준치|비율|총\s*내용량/;
  const nutrientLine = /\d\s*(?:kcal|keal|mg|g(?![a-zA-Z])|%|㎎|㎉)/i;
  const unitWord = /(?:kcal|keal|mg|%|㎎|㎉)/i;
  const candidates = text
    .split('\n')
    .map((s) => collapseHangulSpaces(s.trim()))
    .filter(
      (s) =>
        s.replace(/\s+/g, '').length >= 3 &&
        s.length <= 40 &&
        /[가-힣]{2}/.test(s) &&
        !badTitle.test(s) &&
        !nutrientLine.test(s) &&
        !unitWord.test(s) &&
        !/[,，]/.test(s), // 원재료 나열 조각(예: '귀리, 아몬드, 스테비아,')은 제품명이 아니다
    );
  if (candidates.length === 0) return { name: null, confidence: null };
  // 첫 줄 우선. 첫 줄이 부제(음료·250 mL 등) 같으면 다음 후보
  const pick = candidates.find((c) => !/^[0-9A-Za-z\s·.,()-]+$/.test(c) && !/·|mL|ml|g\b/.test(c)) ?? candidates[0];
  const conf = lineConf(lines, pick.slice(0, 8));
  // 신뢰도가 너무 낮은 글자는 제품명으로 채우지 않는다 (빈 사진·잡음 → 직접 입력 필요)
  if (conf !== null && conf < 50) return { name: null, confidence: conf };
  return { name: pick, confidence: conf };
}

function includesSpaced(text: string, word: string): boolean {
  const re = new RegExp(word.split('').join('\\s*'));
  return re.test(text);
}

/** OCR 원문(과 줄별 신뢰도)을 라벨 필드로 파싱한다. 못 읽은 값은 null로 둔다. */
export function parseNutritionLabel(rawText: string, lines: OcrLine[] = [], pageConfidence: number | null = null): ParsedLabel {
  const normalized = normalizeOcrText(rawText);
  const repaired = repairMergedGramUnits(normalized);
  const sodiumRepair = repairSodiumByPercent(repaired.text);
  const text = sodiumRepair.text;

  // 1) 열량 — kcal 단위가 붙은 수치만. '열량/에너지' 줄에 있는 값을 우선.
  const kcalLines = text.split('\n').filter((l) => /열량|에너지|칼로리/i.test(l));
  const kcalFromLine = kcalLines.flatMap((l) => extractKcal(l));
  const kcalAll = extractKcal(text);
  const kcal = kcalFromLine.length > 0 ? kcalFromLine[0] : kcalAll.length > 0 ? kcalAll[0] : null;

  // 2) 당류 — '당류' 뒤 가까운 g 수치 (detect.ts 규칙 재사용). 영문 라벨은 'Sugars 4 g'.
  const sugarLines = text.split('\n').filter((l) => l.includes('당류'));
  const sugarFromLine = sugarLines.flatMap((l) => extractSugar(l));
  const sugarAll = extractSugar(text);
  const sugarEn = [...text.matchAll(/sugars?([^0-9\n]{0,16}?)(\d+(?:\.\d+)?)\s*g(?![a-zA-Z%])/gi)].map((m) => Number(m[2].replace(/,/g, ''))).filter(Number.isFinite);
  const sugar = sugarFromLine.length > 0 ? sugarFromLine[0] : sugarAll.length > 0 ? sugarAll[0] : sugarEn.length > 0 ? sugarEn[0] : null;

  // 3) 나트륨 — '나트륨' 뒤 mg 수치. 영문 라벨은 'Sodium 110 mg'.
  const sodiumLines = text.split('\n').filter((l) => l.includes('나트륨'));
  const sodiumFromLine = sodiumLines.flatMap((l) => extractSodium(l));
  const sodiumAll = extractSodium(text);
  const sodiumEn = [...text.matchAll(/sodium([^0-9\n]{0,16}?)(\d[\d,]*(?:\.\d+)?)\s*mg/gi)].map((m) => Number(m[2].replace(/,/g, ''))).filter(Number.isFinite);
  const sodium = sodiumFromLine.length > 0 ? sodiumFromLine[0] : sodiumAll.length > 0 ? sodiumAll[0] : sodiumEn.length > 0 ? sodiumEn[0] : null;

  // 4) 원산지 — '원산지' 줄의 값만
  const origin = findOriginLine(text);

  // 5) 감미료 — 알려진 이름이 원문(띄어쓰기 허용)에 있을 때만
  const sweeteners: string[] = [];
  for (const name of OCR_SWEETENER_NAMES) {
    if (includesSpaced(text, name) && !sweeteners.includes(name)) sweeteners.push(name);
  }

  // 6) 알레르기·주의
  const allergens = findAllergens(text);
  const cautions = findCautions(text);
  const serving = findServing(text);
  const pn = findProductName(text, lines);
  const ingredients = findIngredientsLine(text);

  const fields: OcrField[] = [
    {
      key: 'productName',
      label: '제품명',
      value: pn.name ?? '',
      found: !!pn.name,
      confidence: pn.confidence ?? null,
    },
    {
      key: 'ingredients',
      label: '원재료명',
      value: ingredients ?? '',
      found: !!ingredients,
      confidence: ingredients ? bestConfidence(lines, '원재료명', text) : null,
    },
    {
      key: 'kcal',
      label: '열량',
      value: kcal !== null ? String(kcal) : '',
      found: kcal !== null,
      confidence: kcal !== null ? bestConfidence(lines, '열량', text, String(kcal)) : null,
      unit: 'kcal',
    },
    {
      key: 'sugar',
      label: '당류',
      value: sugar !== null ? String(sugar) : '',
      found: sugar !== null,
      confidence: sugar !== null ? bestConfidence(lines, '당류', text, String(sugar)) : null,
      repaired: repaired.repairedKeys.includes('sugar'),
      unit: 'g',
    },
    {
      key: 'sodium',
      label: '나트륨',
      value: sodium !== null ? String(sodium) : '',
      found: sodium !== null,
      confidence: sodium !== null ? bestConfidence(lines, '나트륨', text, String(sodium)) : null,
      repaired: sodiumRepair.repaired,
      unit: 'mg',
    },
    {
      key: 'origin',
      label: '원산지',
      value: origin ?? '',
      found: !!origin,
      confidence: origin ? bestConfidence(lines, '원산지', text) : null,
    },
    {
      key: 'sweeteners',
      label: '감미료',
      value: sweeteners.join(', '),
      found: sweeteners.length > 0,
      confidence: sweeteners.length > 0 ? bestConfidence(lines, sweeteners[0], text) : null,
    },
    {
      key: 'allergens',
      label: '주의 성분',
      value: allergens.join(', '),
      found: allergens.length > 0,
      confidence: allergens.length > 0 ? bestConfidence(lines, allergens[0], text) : null,
    },
  ];

  return {
    text,
    productName: pn.name,
    ingredients,
    kcal,
    sugar,
    sodium,
    origin,
    sweeteners,
    allergens,
    cautions,
    serving,
    fields,
    pageConfidence,
  };
}

export interface ScanDraft {
  productName: string;
  ingredients: string;
  kcal: string;
  sugar: string;
  sodium: string;
  origin: string;
  sweeteners: string;
  allergens: string;
}

export function draftFromParsed(p: ParsedLabel): ScanDraft {
  return {
    productName: p.productName ?? '',
    ingredients: p.ingredients ?? '',
    kcal: p.kcal !== null ? String(p.kcal) : '',
    sugar: p.sugar !== null ? String(p.sugar) : '',
    sodium: p.sodium !== null ? String(p.sodium) : '',
    origin: p.origin ?? '',
    sweeteners: p.sweeteners.join(', '),
    allergens: p.allergens.join(', '),
  };
}

/** 편집 입력값 → 숫자 (빈 값·숫자 아님은 null — 지어내지 않는다) */
export function parseNumberDraft(v: string): number | null {
  const s = String(v ?? '').replace(/,/g, '').trim();
  if (!s) return null;
  if (!/^\d+(?:\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function splitDraftList(v: string): string[] {
  return String(v ?? '')
    .split(/[,·/\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export interface ScanFieldState {
  key: OcrFieldKey;
  label: string;
  value: string;
  /** 'ok' = OCR 인식 · 'repaired' = OCR 보정(확인 필요) · 'edited' = 직접 수정/입력 · 'missing' = 직접 입력 필요 */
  status: 'ok' | 'repaired' | 'edited' | 'missing';
  confidence: number | null;
  unit?: string;
}

export function fieldStates(parsed: ParsedLabel, draft: ScanDraft, edited: Partial<Record<OcrFieldKey, boolean>>): ScanFieldState[] {
  return parsed.fields.map((f) => {
    const value = draft[f.key as keyof ScanDraft] ?? '';
    const isMissing = value.trim().length === 0;
    const status: ScanFieldState['status'] = isMissing
      ? 'missing'
      : edited[f.key]
        ? 'edited'
        : f.found
          ? f.repaired
            ? 'repaired'
            : 'ok'
          : 'edited';
    return { key: f.key, label: f.label, value, status, confidence: f.confidence, unit: f.unit };
  });
}

/** 스캔 결과에서 비어 있는 항목 이름 (직접 입력 필요 안내용) */
export function missingFieldLabels(states: ScanFieldState[]): string[] {
  return states.filter((s) => s.status === 'missing').map((s) => s.label);
}

/** OCR 보정으로 채워진 항목 이름 (사용자 확인 필요) */
export function repairedFieldLabels(states: ScanFieldState[]): string[] {
  return states.filter((s) => s.status === 'repaired').map((s) => s.label);
}
