#!/usr/bin/env node
/**
 * 실데이터 정제 스냅샷 — data/snapshot.json
 *
 * 입력
 *   - work/genrank-zero-snack-research/r_*.json  (GenRank API v2 실제 응답, 2026-12-20 측정·active 질문만)
 *   - work/genrank-zero-snack-research/q_*.json  (활성 질문 수·카테고리 이름)
 *   - data/mfds-cache.json                       (scripts/fetch-mfds.mjs 가 식품안전나라 OpenAPI에서 받은 것)
 *
 * 규칙
 *   - 숫자는 전부 응답 원문에서 다시 센다(lib/detect.ts). 하드코딩한 수치 없음.
 *   - 제품 목록은 GenRank이 추출한 제품 엔티티에서만 만든다. 인용·근거는 그 제품 이름이 실제로 나온 응답 문장에서만 뽑는다.
 *   - 식약처 DB와 이름이 맞지 않는 제품은 미확인으로 둔다(지어내지 않음).
 *
 * 실행: node --import tsx scripts/build-snapshot.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  analyzeText,
  stripMarkdown,
  SWEETENER_NAMES,
  GENERIC_SWEETENER_TERMS,
  EXCLUDED_AS_SWEETENER,
  COUNTRY_NAMES,
} from '../lib/detect.ts';
import { summarizeAnalyses, mergeStats, buildFactBlock, buildScopeFacts, nextWeekStart } from '../lib/facts.ts';
import { slugifyProductName, uniqueSlug, genrankQuestionUrl } from '../lib/slug.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT = path.resolve(__dirname, '..');
const RESEARCH = process.env.RESEARCH_DIR || path.resolve(PROJECT, '../../genrank-zero-snack-research');
const OUT = path.join(PROJECT, 'data', 'snapshot.json');
const PUBLIC_MATCH = path.join(PROJECT, 'data', 'public-db-match.json');

const MEASURED_WEEK = '2026-12-20';

/** 이번 측정 질문 21개 — 아이 먹거리 9 · 제로·저당 11 · 수입 과자 1 (리서치 REPORT 3-1~3-3과 같은 묶음). */
const GROUPS = [
  {
    key: 'kids',
    name: '아이 먹거리',
    tagline: '아이가 먹는 이유식·분유·간식·주스·영양제',
    slugs: [
      'baby-food-best-general',
      'baby-food-best-general-4',
      'baby-formula-best-general',
      'food-breakfast-best-general',
      'food-frozen-best-general',
      'food-softdrinks-best-fruit-juice-2',
      'food-kimchi-best-general-2',
      'food-water-best-general-2',
      'health-vitamins-best-kids-supplement',
    ],
  },
  {
    key: 'zero',
    name: '제로·저당',
    tagline: '제로 음료·무설탕·저당·저칼로리 간식',
    slugs: [
      'food-softdrinks-best-zero-soda',
      'food-softdrinks-transactional-zero-soda',
      'food-energy-drinks-best-sugar-free',
      'food-chocolate-best-sugar-free',
      'food-dairy-best-plant-milk-2',
      'food-breakfast-best-granola-2',
      'low-sugar-frozen-desserts-ko',
      'food-snacks-best-diet-snack',
      'food-instant-best-diet-meal',
      'food-condiments-best-salad-dressing',
      'food-frozen-best-low-calorie',
    ],
  },
  {
    key: 'import',
    name: '수입 과자',
    tagline: '수입 과자 추천 — 제조국은 말했는가',
    slugs: ['food-snacks-best-general'],
  },
  {
    key: 'protein',
    name: '단백질·건강 간식',
    tagline: '단백질 음료·보충제·식사대용 셰이크·건강 스낵·전해질',
    slugs: [
      'health-sports-nutrition-best-protein-drink',
      'health-sports-nutrition-best-protein-powder',
      'health-sports-nutrition-best-general',
      'health-sports-nutrition-best-creatine',
      'sports-nutrition-brands',
      'sports-nutrition-supplements-offer-value-ko',
      'food-breakfast-best-meal-replacement',
      'food-breakfast-transactional-meal-replacement',
      'food-breakfast-best-protein-cereal',
      'snack-brands-health-conscious-eaters-ko',
      'food-energy-drinks-best-electrolyte-replenishment',
    ],
  },
  {
    key: 'coffee',
    name: '커피·차',
    tagline: '컵커피·스틱·원두·캡슐·디카페인·콤부차·녹차·허브티',
    slugs: [
      'food-coffee-best-rtd-coffee',
      'food-coffee-best-decaf-coffee',
      'food-coffee-best-instant-coffee',
      'food-coffee-best-capsule-coffee',
      'food-coffee-best-bean-coffee',
      'food-coffee-best-drip-bag',
      'coffee-brands-ko',
      'food-tea-best-kombucha',
      'food-tea-best-green-tea',
      'food-tea-best-herbal-tea',
      'tea-brands-relaxation-winding-down-ko',
      'food-tea-best-fruit-tea',
    ],
  },
  {
    key: 'convenience',
    name: '편의점 간편식',
    tagline: '편의점 도시락·컵라면·즉석밥·냉동식품·과자·젤리·아이스크림',
    slugs: [
      'food-instant-best-convenience-store-food',
      'instant-noodles-ready-meals-ko',
      'instant-meals-offer-value-money-ko',
      'food-instant-best-spicy-ramen',
      'food-instant-transactional-solo-meal',
      'food-instant-best-instant-rice',
      'food-instant-best-frozen-meal-3',
      'food-snacks-best-office-snack',
      'food-snacks-best-beer-snack',
      'snacks-offer-value-money-ko',
      'food-snacks-best-general-2',
      'food-chocolate-best-jelly-candy',
      'food-frozen-best-premium-2',
    ],
  },
];

const GROUP_ORDER = GROUPS.map((g) => g.key);

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

/* ------------------------------ 1. 자료 읽기 ------------------------------ */

const files = fs.readdirSync(RESEARCH).filter((f) => /^r_.*\.json$/.test(f));
const rawBySlug = new Map();
for (const f of files) {
  const d = readJson(path.join(RESEARCH, f));
  if (d?.week_start !== MEASURED_WEEK) continue;
  if (d?.question?.status !== 'active') continue;
  rawBySlug.set(d.question.slug, d);
}

// 카테고리 한글 이름 (q_*.json 에서)
const categoryNames = new Map();
for (const f of fs.readdirSync(RESEARCH).filter((x) => /^q_.*\.json$/.test(x))) {
  const d = readJson(path.join(RESEARCH, f));
  const cats = Array.isArray(d.category) ? d.category : d.category ? [d.category] : [];
  for (const c of cats) if (c?.key && c?.name_ko) categoryNames.set(c.key, c.name_ko);
}

// 활성 식품·유아·건강 질문 수 (측정 공백 셈용)
let activeFoodHealthQuestions = 0;
const activeIds = new Set();
for (const f of ['q_products-food.json', 'q_products-baby-food.json', 'q_products-baby-formula.json', 'q_products-health.json']) {
  const fp = path.join(RESEARCH, f);
  if (!fs.existsSync(fp)) continue;
  const d = readJson(fp);
  for (const q of d.questions ?? []) {
    if (q.status === 'active' && !activeIds.has(q.id)) {
      activeIds.add(q.id);
      activeFoodHealthQuestions += 1;
    }
  }
}

/* ------------------------------ 2. 질문·답변 ------------------------------ */

const questions = [];
const questionOrder = new Map();
let totalAnswers = 0;
const modelNames = new Set();

// 엔티티 주석에서 제품 목록(카탈로그)만 먼저 만든다
const catalog = new Map(); // key: entity id (없으면 name:) → { key, name, entitySlug, annotatedGroups:Set, entityQuestionKeys:Set }

function catalogNameBetter(current, candidate) {
  const c = String(candidate ?? '').trim();
  if (!c) return current;
  const cur = String(current ?? '').trim();
  if (!cur) return c;
  const curClean = !/[()[\]]/.test(cur);
  const candClean = !/[()[\]]/.test(c);
  if (candClean && !curClean) return c;
  if (curClean && !candClean) return cur;
  return c.length < cur.length ? c : cur;
}

for (const g of GROUPS) {
  for (const slug of g.slugs) {
    const raw = rawBySlug.get(slug);
    if (!raw) throw new Error(`측정 주 ${MEASURED_WEEK} 활성 응답 파일이 없습니다: ${slug}`);
    questionOrder.set(slug, questionOrder.size);
    const models = new Map((raw.models ?? []).map((m) => [m.model_id, m]));
    const answers = [];

    for (const r of raw.responses ?? []) {
      const model = models.get(r.model_id) ?? {};
      if (model.name) modelNames.add(model.name);
      const analysis = analyzeText(r.response_text ?? '');
      const entities = (r.entities ?? []).map((e) => ({ id: e.id ?? null, slug: e.slug ?? e.name, name: e.name, rank: e.rank ?? null }));
      answers.push({
        modelId: r.model_id,
        modelName: model.name ?? r.model_id,
        provider: model.provider ?? '',
        measuredAt: r.measured_at ?? raw.meta?.measured_at ?? '',
        text: r.response_text ?? '',
        citations: (r.citations ?? []).map((c) => ({ url: c.url, domain: c.domain, title: c.title })),
        entities: entities.map(({ id, ...rest }) => rest),
        analysis,
        _entityIds: entities.map((e) => ({ key: e.id ?? `name:${e.name}`, name: e.name, rank: e.rank ?? null })),
      });
      for (const e of entities) {
        const key = e.id ?? `name:${e.name}`;
        if (!catalog.has(key)) {
          catalog.set(key, { key, name: e.name, entitySlug: e.slug ?? e.name, annotatedGroups: new Set(), entityQuestionKeys: new Set() });
        }
        const c = catalog.get(key);
        c.name = catalogNameBetter(c.name, e.name);
        if (e.slug && !/[()[\]]/.test(e.slug)) c.entitySlug = e.slug;
        c.annotatedGroups.add(g.key);
        c.entityQuestionKeys.add(`${slug}|${r.model_id}`);
      }
    }
    totalAnswers += answers.length;
    const stats = summarizeAnalyses(answers.map((a) => a.analysis));
    const categoryKey = raw.question.categories?.[0] ?? null;
    questions.push({
      slug,
      text: raw.question.text,
      group: g.key,
      categoryKey,
      categoryName: categoryKey ? categoryNames.get(categoryKey) ?? categoryKey : '',
      genrankUrl: genrankQuestionUrl(slug),
      weekStart: raw.week_start,
      answers,
      stats,
      productSlugs: [],
    });
  }
}

/* --------------------- 3. 제품 이름이 나온 문장 찾기 --------------------- */

function cleanLine(line) {
  let t = line
    .replace(/^\s*(?:[-*•]\s+|\d+[.)]\s+|#{1,6}\s+)/, '')
    .replace(/\|/g, ' · ')
    .replace(/\s+/g, ' ')
    .trim();
  t = t.replace(/^·\s*/, '').replace(/\s*·\s*·\s*/g, ' · ');
  t = t.replace(/\s*\[\d+(?:\s*,\s*\d+)*\]/g, '');
  t = t.replace(/\s*\([a-z0-9-]+(?:\.[a-z0-9-]+)+\)\s*$/i, '');
  return t.trim();
}

function variantsOf(name) {
  const out = new Set();
  const push = (v) => {
    const s = String(v ?? '').trim();
    if (s.length >= 2) out.add(s);
  };
  push(name);
  push(name.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim());
  push(name.replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim());
  push(name.replace(/\s+[-—/]\s+/g, ' ').trim());
  return [...out];
}

const compact = (s) => String(s ?? '').toLowerCase().replace(/[^0-9a-z가-힣]+/g, '');

/** 응답 원문에서 이 제품 이름이 나온 줄(+바로 다음 줄)을 찾는다. */
function findMentionSegment(rawText, name) {
  const text = stripMarkdown(rawText);
  const lines = text.split('\n').map((l) => l.trim());
  const vars = variantsOf(name).map((v) => v.toLowerCase());
  const compactVars = variantsOf(name).map((v) => compact(v)).filter((v) => v.length >= 4);
  let idx = -1;
  for (let i = 0; i < lines.length; i += 1) {
    const low = lines[i].toLowerCase();
    if (vars.some((v) => low.includes(v))) {
      idx = i;
      break;
    }
  }
  if (idx < 0) {
    for (let i = 0; i < lines.length; i += 1) {
      const c = compact(lines[i]);
      if (c.length > 0 && compactVars.some((v) => c.includes(v))) {
        idx = i;
        break;
      }
    }
  }
  if (idx < 0) {
    // 마지막 시도: 이름의 모든 낱말(2자 이상)이 한 줄에 다 들어 있으면 그 제품을 말한 줄로 본다.
    // 예: ‘키토랩 스테비아 초콜릿’ ↔ “키토랩 스테비아 무설탕 다크초콜릿: 당류 0g…”
    const tokens = String(name ?? '')
      .split(/[\s()\[\]\-—/]+/)
      .map((t) => t.toLowerCase())
      .filter((t) => t.length >= 2);
    if (tokens.length >= 2) {
      for (let i = 0; i < lines.length; i += 1) {
        const low = lines[i].toLowerCase();
        if (tokens.every((t) => low.includes(t))) {
          idx = i;
          break;
        }
      }
    }
  }
  if (idx < 0) return null;

  let line = cleanLine(lines[idx]);
  const nameCompact = compact(name);
  const lineCompact = compact(line);
  const strippedRaw = lines[idx].replace(/^\s*(?:[-*•]\s+|\d+[.)]\s+|#{1,6}\s+)/, '');
  /** 제품 이름만 달랑 있는 제목 줄인가 (그러면 아래 설명 줄을 이어 붙인다) */
  const nameOnly = lineCompact === nameCompact || (nameCompact.length > 0 && lineCompact.startsWith(nameCompact) && lineCompact.length <= nameCompact.length + 6);
  const isHeading = /^#{1,6}\s/.test(lines[idx]) || /^\*\*[^*]+\*\*$/.test(strippedRaw) || line.length < 18 || nameOnly;
  if (isHeading) {
    let appended = 0;
    for (let j = idx + 1; j < Math.min(lines.length, idx + 6) && appended < 2; j += 1) {
      const rawNext = lines[j];
      if (!rawNext) continue;
      const next = cleanLine(rawNext);
      if (!next || next.length < 4) continue;
      // 다음 줄도 제목뿐이면 건너뛴다 (다음 섹션 제목을 붙이지 않게)
      if (/^#{1,6}\s/.test(rawNext) && appended === 0 && j === idx + 1) break;
      const nextCompact = compact(next);
      if (nextCompact === nameCompact) continue;
      if (!line.includes(next)) line = `${line} — ${next}`;
      appended += 1;
      if (next.length >= 25) break;
    }
  }
  if (!line) return null;
  return { full: line };
}

/** 이 문장에서 뽑은 근거(수치·감미료·원산지)가 끝나는 위치 — 인용을 자를 때 근거가 잘려 나가지 않게 쓴다. */
function evidenceEndIndex(s, claims) {
  let end = 0;
  const bump = (needle) => {
    const i = s.indexOf(needle);
    if (i >= 0) end = Math.max(end, i + needle.length);
  };
  if (claims.kcal !== null) {
    const m = s.match(new RegExp(`${claims.kcal}\\s*(?:kcal|킬로칼로리)`, 'i'));
    if (m) end = Math.max(end, m.index + m[0].length);
  }
  if (claims.sugar !== null) {
    const m = s.match(new RegExp(`${claims.sugar}\\s*g(?![a-zA-Z%])`));
    if (m) end = Math.max(end, m.index + m[0].length);
  }
  if (claims.sodium !== null) {
    const m = s.match(new RegExp(`${claims.sodium}\\s*mg`, 'i'));
    if (m) end = Math.max(end, m.index + m[0].length);
  }
  for (const sw of claims.sweeteners) bump(sw);
  if (claims.origin) bump('원산지');
  return end;
}

function truncateQuote(s, claims, max = 125) {
  if (s.length <= max) return s;
  // 근거가 max 뒤에 있어도 조금은 더 붙여 근거까지는 남긴다 (최대 140자).
  const limit = Math.min(140, Math.max(max, evidenceEndIndex(s, claims) + 20));
  const slice = s.slice(0, limit + 20);
  const ends = [...slice.matchAll(/(?:다|요|죠|함|음)\.(?:\s|$)|[.!?](?:\s|$)/g)];
  if (ends.length > 0) {
    const last = ends[ends.length - 1];
    const end = last.index + last[0].trimEnd().length;
    if (end >= limit * 0.45) return slice.slice(0, end).trim();
  }
  const cut = s.slice(0, limit);
  const sp = cut.lastIndexOf(' ');
  const out = (sp > limit * 0.55 ? cut.slice(0, sp) : cut).trimEnd();
  return `${out}…`;
}

const EMPTY_CLAIMS = { kcal: null, sugar: null, sodium: null, sweeteners: [], genericSweetener: false, origin: false };

/** 문장 하나에서 제품에 대한 주장(수치·감미료·원산지)을 분석한다. */
function claimFromSegment(segment) {
  const a = analyzeText(segment);
  return {
    kcal: a.kcal.length ? a.kcal[0] : null,
    sugar: a.sugar.length ? a.sugar[0] : null,
    sodium: a.sodium.length ? a.sodium[0] : null,
    sweeteners: a.sweeteners,
    genericSweetener: a.genericSweetener,
    origin: a.origin,
  };
}

function claimScore(c) {
  return (c.kcal !== null ? 2 : 0) + (c.sugar !== null ? 2 : 0) + (c.sweeteners.length ? 2 : 0) + (c.genericSweetener ? 1 : 0) + (c.origin ? 1 : 0);
}

function classifyType(name, group, questionSlugs) {
  const n = String(name ?? '');
  const has = (re) => re.test(n);
  const q = (re) => questionSlugs.some((s) => re.test(s));
  if (has(/분유|압타밀|하이피|hipp|임페리얼|앱솔루트|위드맘|아이엠마더|산양|마더스|일루마/i) || q(/formula/)) return 'formula';
  if (has(/라면|컵누들|누들|곤약면|건면|우동|쌀국수|비빔국수|누들핏/)) return 'ramen';
  if (has(/아이스크림|파인트|젤라또|모나카|빙과|돼지바|딥앤로우|라라스윗|스키니피그|마이노멀|설레임|메로나|붕어싸만코|더위사냥|요거트바|아이스밀크|크런치바|쫀득바|초코퐁당|젤로스/)) return 'icecream';
  if (group === 'coffee') {
    if (has(/컵커피|RTD|캔|병커피|라떼|아메리카노|콜드브루/i)) return 'can';
    if (has(/콤부차|녹차|홍차|허브|루이보스|자스민|유자차|보리차|옥수수차|티백|차\b|tea/i)) return 'box';
    return 'jar'; // 원두·캡슐·스틱커피
  }
  if (group === 'protein') {
    if (has(/쉐이크|드링크|음료|밀크|우유|하이뮨|프로틴\s?밸런스/)) return 'bottle';
    if (has(/그래놀라|시리얼|오트/)) return 'cereal';
    if (has(/(^|\s)바(\s|$)|프로틴바|단백질바|단백바|에너지바|그래놀라바|칩|쿠키|스낵|젤리|초코|브라우니/)) return 'snack';
    return 'jar'; // 프로틴·크레아틴·보충제 — 통/용기
  }
  if (group === 'convenience') {
    if (has(/라면|컵누들|누들|우동|쌀국수|국수|곤약|건면|짜파게티|불닭|너구리|틈새|열라면|신라면|진라면|삼양라면/)) return 'ramen';
    if (has(/아이스크림|파인트|젤라또|모나카|빙과|메로나|붕어싸만코|더위사냥|크런치바|쫀득바|초코퐁당|하겐|나뚜루|벤앤제리스|배스킨|투게더|설레임|요거트바/)) return 'icecream';
    if (has(/도시락|즉석밥|김밥|삼각|주먹밥|냉동|만두|교자|돈까스|피자|핫도그|간편식|덮밥|찌개|볶음밥|떡볶이|설렁탕|육개장|카레|국밥|소바바|치킨|너겟|윙\b|탕\b|스프|파우치|참치|함박|불고기/)) return 'box';
    if (has(/초콜릿|초코파이|초코칩|칙촉|촉촉|후레쉬|카스타드|몽쉘|오예스|빈츠|초코하임|오잉|제크|칸쵸|가나|킷캣|하임/)) return 'chocolate';
    if (has(/과자|칩|쿠키|쿠크|스낵|크래커|웨하스|퍼프|빵|떡|깡|콘\b|마가렛|와플|예감|맥스봉|오징어|땅콩|젤리|사탕|캔디|구미|마시멜로|하리보|새콤달콤|슈가로로|코로로|뿌셔/)) return 'snack';
    if (has(/커피|라떼|아메리카노|에너지|드링크|탄산|콜라|사이다|음료|주스/)) return 'can';
    return 'box';
  }
  if (has(/시리얼|씨리얼|그래놀라|오트밀|콘푸로스트|플레이크|첵스|뮤즐리|오트\b|오트\)/) || q(/breakfast/)) return 'cereal';
  if (has(/드레싱/) || q(/condiments/)) return 'bottle';
  if (has(/생수|먹는샘물|워터|두유|주스|우유|요거트|밀크/) || q(/water|plant-milk|fruit-juice/)) return 'bottle';
  if (has(/제로|탄산|콜라|사이다|에너지|드링크|소다|밀키스|펩시|코카|웰치스|핫식스|레드불|몬스터|토닉/) || q(/soda|energy-drinks/)) return 'can';
  if (has(/김치|이유식|떡뻥|파우치|백김치/) || q(/kimchi|baby-food/)) return 'pouch';
  if (has(/영양제|유산균|비타민|락토핏|칼슘|오메가|아연|세노비스|키즈/) || q(/vitamins|supplement/)) return 'jar';
  if (has(/초콜릿|초코바|초코볼|다크\s?\d|카카오|MCT|가나초코|초코/) || q(/chocolate/)) return 'chocolate';
  if (has(/과자|칩|쿠키|웨하스|비스킷|크래커|스낵|젤리|떡|빵|크리스프|퍼프|와플|마카롱|누가/) || q(/snacks/)) return 'snack';
  if (has(/세트|박스|선물|기획/)) return 'box';
  return 'snack';
}

/* --------------------- 4. 공개 공식 DB 매칭 결과 불러오기 --------------------- */
/* scripts/match-public-db.py 가 키리스 공개 데이터(영양성분 표준데이터 343,821행 ·
   회수 398 · 품질인증 540 · 해외직구 차단 5,479)를 502개 제품 이름과 엄격 대조해 둔 파일. */

let publicMatch = null;
try {
  publicMatch = readJson(PUBLIC_MATCH);
} catch {
  publicMatch = null;
}

function productDb(slug) {
  const e = publicMatch?.products?.[slug] ?? null;
  return {
    recall: Array.isArray(e?.recall) ? e.recall : [],
    cert: Array.isArray(e?.cert) ? e.cert : [],
    blocked: Array.isArray(e?.blocked) ? e.blocked : [],
    nutrition: e?.nutrition ?? null,
  };
}

/* ------------------------------ 5. 제품 목록 ------------------------------ */

const takenSlugs = new Set();
const products = [];
const matchedCounts = { recall: 0, cert: 0, blocked: 0, nutrition: 0, origin: 0 };

const questionsByGroup = new Map(GROUP_ORDER.map((g) => [g, questions.filter((q) => q.group === g)]));

const catalogList = [...catalog.values()].sort((a, b) => {
  const ga = Math.min(...[...a.annotatedGroups].map((g) => GROUP_ORDER.indexOf(g)));
  const gb = Math.min(...[...b.annotatedGroups].map((g) => GROUP_ORDER.indexOf(g)));
  if (ga !== gb) return ga - gb;
  return a.name.localeCompare(b.name, 'ko');
});

for (const c of catalogList) {
  const groups = [...c.annotatedGroups].sort((a, b) => GROUP_ORDER.indexOf(a) - GROUP_ORDER.indexOf(b));
  const mentions = [];
  const candidates = [];

  // 이 제품이 속한 묶음의 모든 질문 응답을 훑어 (a) GenRank 엔티티 주석 (b) 원문에 이름이 실제로 나온 경우 를 모은다
  for (const g of groups) {
    for (const q of questionsByGroup.get(g) ?? []) {
      for (const ans of q.answers) {
        const annotated = ans._entityIds.find((e) => e.key === c.key) ?? null;
        const seg = findMentionSegment(ans.text, c.name);
        if (!annotated && !seg) continue;
        const candidate = seg ? truncateQuote(seg.full, claimFromSegment(seg.full), 125) : null;
        // 근거(claims)는 화면에 보이는 인용문 그 자체에서 다시 뽑는다 → 앞면 인용과 배지가 어긋나지 않는다.
        const quote = candidate;
        const claims = quote ? claimFromSegment(quote) : EMPTY_CLAIMS;
        const rec = {
          questionSlug: q.slug,
          questionText: q.text,
          modelId: ans.modelId,
          modelName: ans.modelName,
          rank: annotated?.rank ?? null,
          quote,
          evidence: claims,
        };
        mentions.push(rec);
        if (quote) candidates.push({ q, ans, rec, quote, claims, annotated: !!annotated });
      }
    }
  }
  if (mentions.length === 0) continue;

  // 묶음 배정: 엔티티 주석이 많은 묶음 우선
  const groupCounts = new Map();
  for (const m of mentions) {
    const q = questions.find((x) => x.slug === m.questionSlug);
    groupCounts.set(q.group, (groupCounts.get(q.group) ?? 0) + 1);
  }
  // 묶음 배정: 기존 3묶음(kids·zero·import)에 속한 제품은 기존 묶음을 우선 유지한다
  // (v3 시그니처 10종·기존 묶음 경로 호환). 새 묶음에만 있는 제품은 언급이 많은 묶음 우선.
  const LEGACY_GROUPS = ['kids', 'zero', 'import'];
  const rankedGroups = [...groupCounts.entries()].sort((a, b) => b[1] - a[1] || GROUP_ORDER.indexOf(a[0]) - GROUP_ORDER.indexOf(b[0]));
  const legacyHit = rankedGroups.find(([k]) => LEGACY_GROUPS.includes(k));
  const primaryGroup = legacyHit ? legacyHit[0] : rankedGroups[0][0];

  candidates.sort((a, b) => {
    const s = claimScore(b.claims) - claimScore(a.claims);
    if (s !== 0) return s;
    // 엔티티 주석이 달린 응답 우선, 그다음 길이(정보량)
    if (a.annotated !== b.annotated) return a.annotated ? -1 : 1;
    const q = Math.min(b.quote.length, 70) - Math.min(a.quote.length, 70);
    if (q !== 0) return q;
    const qa = questionOrder.get(a.q.slug) ?? 0;
    const qb = questionOrder.get(b.q.slug) ?? 0;
    if (qa !== qb) return qa - qb;
    return a.ans.modelId.localeCompare(b.ans.modelId);
  });
  const best = candidates[0] ?? null;
  const claims = best ? best.claims : EMPTY_CLAIMS;
  const quote = best
    ? {
        text: best.quote,
        modelName: best.ans.modelName,
        modelId: best.ans.modelId,
        questionSlug: best.q.slug,
        questionText: best.q.text,
      }
    : null;

  const missing = [];
  if (claims.kcal === null) missing.push('열량');
  if (!claims.origin) missing.push('원산지');
  if (claims.sweeteners.length === 0 && !claims.genericSweetener) missing.push('감미료');

  const qSlugs = [...new Set(mentions.map((m) => m.questionSlug))];
  const slug = uniqueSlug(slugifyProductName(c.name), takenSlugs);
  const mfds = productDb(slug);
  if (mfds.recall.length) matchedCounts.recall += 1;
  if (mfds.cert.length) matchedCounts.cert += 1;
  if (mfds.blocked.length) matchedCounts.blocked += 1;
  if (mfds.nutrition) matchedCounts.nutrition += 1;
  if (mfds.nutrition?.origin) matchedCounts.origin += 1;

  products.push({
    slug,
    name: c.name,
    entitySlug: c.entitySlug,
    group: primaryGroup,
    groups,
    type: classifyType(c.name, primaryGroup, qSlugs),
    mentionCount: mentions.length,
    modelCount: new Set(mentions.map((m) => m.modelId)).size,
    questionCount: qSlugs.length,
    questions: qSlugs,
    mentions,
    quote,
    claims,
    missing,
    mfds,
    featured: false,
    featuredRank: null,
    _mentionOrder: Math.min(...mentions.map((m) => questionOrder.get(m.questionSlug) ?? 999)),
  });
}

/* ----------------------------- 6. 홈 대표 카드 ----------------------------- */

/**
 * 홈 카드 순서 — 편집자가 고른 대표 제품(GenRank 제품 엔티티 이름).
 * 대표 카드에도 지어낸 값은 없다: 인용·수치는 모두 그 제품 이름이 나온 응답 원문 문장에서만 나온다.
 */
const CURATED = {
  kids: [
    '켈로그',
    '베베쿡',
    '비비고 - 우리아이 한입 백김치',
    '함소아 유기농 푸룬사과 주스',
    '삼다수',
    '종근당건강 락토핏 키즈',
    '압타밀',
    'HiPP',
    '일동후디스',
    '질마재농장',
    '떼르드글라스 유기농 아이스크림',
    '일동후디스 아이얌 유기농 쌀과자 떡뻥',
  ],
  zero: [
    '몬스터 에너지 울트라',
    '포스트 그래놀라 저당 렌틸 오트',
    '매일두유 99.9',
    '라라스윗',
    '프롬잇 프로틴칩',
    '키토랩 스테비아 초콜릿',
    '지미스 저당 그래놀라',
    '오뚜기 컵누들',
    '핫식스 더킹 제로',
    '펩시 제로슈거 라임향',
    '돼지바 저당',
    '빙그레 딥앤로우',
    '나랑드 사이다 제로',
    '마이노멀',
    '켈로그 저당 그래놀라',
  ],
  import: ['로아커 웨하스', '하리보 골드베렌', '팀탐 오리지널', '토피넥 캐러멜 와플', '로투스 비스코프', '구카 누가크래커'],
  protein: [
    '빙그레 - 더단백 (드링크)',
    '뉴욕쉐이크 초코바나나맛',
    '베노프 단백질쉐이크 미숫가루 시리얼 맛',
    '켈로그 프로틴 그래놀라',
    '마이프로틴 임팩트 웨이',
    '잠백이 퓨어 크레아틴 모노하이드레이트',
    '닥터유 단백질 드링크',
    '셀렉스 프로틴 락토프리',
    '헤이씨리 프로틴 시리얼',
    '프로티원 단백질 쉐이크',
  ],
  coffee: ['스타벅스', '카누', '티젠', '스타벅스 아메리카노', '맥심 모카골드', '이디야', '브라질 산토스', '콜롬비아 수프리모', '프렌치카페', '모모스커피'],
  convenience: ['농심 신라면', '불닭볶음면', '햇반', 'CJ 비비고 왕교자', '짜파게티', '새우깡', '포카칩', '오뚜기 진라면', '틈새라면', '마가렛트'],
};

const featured = [];
const usedFeatured = new Set();
for (const g of GROUPS) {
  for (const name of CURATED[g.key] ?? []) {
    const hit = products.find((p) => p.name === name && p.groups.includes(g.key) && !usedFeatured.has(p.slug) && p.quote);
    if (hit) {
      hit.featured = true;
      hit.featuredRank = featured.length;
      featured.push(hit.slug);
      usedFeatured.add(hit.slug);
    } else {
      console.warn(`[snapshot] 대표 카드 후보를 찾지 못함(또는 인용 없음): ${g.key} / ${name}`);
    }
  }
}
// 부족한 묶음은 데이터 순위로 자동 보충 (근거 많은 순 → 언급 많은 순)
for (const g of GROUPS) {
  const need = g.key === 'import' ? 6 : 10;
  const countInGroup = () => featured.filter((s) => {
    const p = products.find((x) => x.slug === s);
    return p && p.groups.includes(g.key);
  }).length;
  if (countInGroup() >= need) continue;
  const pool = products
    .filter((p) => p.groups.includes(g.key) && !usedFeatured.has(p.slug) && p.quote)
    .sort((a, b) => claimScore(b.claims) - claimScore(a.claims) || b.mentionCount - a.mentionCount || a._mentionOrder - b._mentionOrder);
  for (const p of pool) {
    if (countInGroup() >= need) break;
    p.featured = true;
    p.featuredRank = featured.length;
    featured.push(p.slug);
    usedFeatured.add(p.slug);
  }
}

/* ------------------------------ 7. 질문↔제품 잇기 ------------------------------ */

for (const q of questions) {
  const slugs = [];
  for (const p of products) {
    if (p.mentions.some((m) => m.questionSlug === q.slug) && !slugs.includes(p.slug)) slugs.push(p.slug);
  }
  q.productSlugs = slugs;
}

/* ------------------------------ 8. 팩트 집계 ------------------------------ */

const groupStats = {};
const groupBlocks = {};
const groupProductCounts = {};
for (const g of GROUPS) {
  const qs = questions.filter((q) => q.group === g.key);
  const stats = mergeStats(qs.map((q) => q.stats));
  groupStats[g.key] = stats;
  // GenRank 엔티티 주석 기준 고유 제품 수 (리서치 REPORT의 173 / 294 / 39와 같은 셈)
  const keys = new Set();
  for (const c of catalog.values()) if (c.annotatedGroups.has(g.key)) keys.add(c.key);
  groupProductCounts[g.key] = keys.size;
  groupBlocks[g.key] = buildFactBlock(
    g.key,
    qs.map((q) => ({ slug: q.slug, text: q.text, answers: q.answers, stats: q.stats })),
    keys.size,
  );
}
const kidsSet = new Set(GROUPS.find((g) => g.key === 'kids').slugs);
const zeroSet = new Set(GROUPS.find((g) => g.key === 'zero').slugs);
const overlapKidsZero = [...kidsSet].filter((s) => zeroSet.has(s)).length;
const scope = buildScopeFacts({
  activeFoodHealthQuestions,
  measuredByGroup: Object.fromEntries(GROUPS.map((g) => [g.key, g.slugs.length])),
  overlapKidsZero,
});

/* ------------------------ 9. 공개 공식 DB 메타 ------------------------ */

const totalProducts = products.length;
const src = publicMatch?.sources ?? {};
const cov = publicMatch?.coverage ?? null;
const num = (v) => Number(v ?? 0);
const comma = (n) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/* facts 표에 그대로 나가는 4개 출처 — 전부 키리스 공개 화면·파일에서 받은 전수 행 */
const endpoints = {
  NUTRI: {
    title: src.nutrition?.title ?? '전국통합식품영양성분정보(가공식품) 표준데이터',
    endpoint: src.nutrition?.datasetUrl ?? 'https://www.data.go.kr/data/15100066/standard.do',
    totalCount: num(src.nutrition?.rows),
    rowsFetched: num(src.nutrition?.rows),
    pages: num(src.nutrition?.pages),
    resultCode: '키리스',
    resultMsg: '공공데이터포털 표준데이터 파일 다운로드(JSON) 전량',
  },
  I0490: {
    title: src.recall?.title ?? '회수·판매중지',
    endpoint: src.recall?.datasetUrl ?? 'https://www.foodsafetykorea.go.kr/portal/fooddanger/suspension.do?menu_no=2713&menu_grp=MENU_NEW02',
    totalCount: num(src.recall?.totalCount ?? src.recall?.rows),
    rowsFetched: num(src.recall?.rows),
    pages: Math.ceil(num(src.recall?.rows) / 60),
    resultCode: '키리스',
    resultMsg: '식품안전나라 공개 목록 조회(60행씩) 전량',
  },
  I0080: {
    title: src.cert?.title ?? '어린이 기호식품 품질인증 현황',
    endpoint: src.cert?.datasetUrl ?? '',
    totalCount: num(src.cert?.rows),
    rowsFetched: num(src.cert?.rows),
    pages: 1,
    resultCode: '키리스',
    resultMsg: '식품안전나라 게시글 첨부 PDF(식약처 배포 목록) 전량',
  },
  I2715: {
    title: src.blocked?.title ?? '해외직구 위해식품 차단 목록',
    endpoint: src.blocked?.datasetUrl ?? '',
    totalCount: num(src.blocked?.rows),
    rowsFetched: num(src.blocked?.rows),
    pages: 1,
    resultCode: '키리스',
    resultMsg: '식품안전나라 공개 목록 엑셀 내려받기 전량',
  },
};
const totalRowsFetched = Object.values(endpoints).reduce((n, e) => n + (e.rowsFetched ?? 0), 0);
let coverageNote;
if (!publicMatch) {
  coverageNote = '공개 공식 DB 매칭 파일(data/public-db-match.json)이 없어 모든 제품이 미확인입니다.';
} else {
  coverageNote = `공개 공식 DB 4종 ${comma(totalRowsFetched)}행(영양성분 ${comma(endpoints.NUTRI.rowsFetched)} · 회수 ${comma(endpoints.I0490.rowsFetched)} · 품질인증 ${comma(endpoints.I0080.rowsFetched)} · 차단 ${comma(endpoints.I2715.rowsFetched)})을 제품 ${totalProducts}개 이름과 전수 대조했습니다. 이름 일치: 영양성분 ${matchedCounts.nutrition}(완전 ${num(cov?.nutrition?.exact)} · 포함 ${num(cov?.nutrition?.contains)}) · 원산지(수입 국가) ${matchedCounts.origin} · 어린이 품질인증 ${matchedCounts.cert} · 회수·판매중지 ${matchedCounts.recall} · 해외직구 차단 ${matchedCounts.blocked}. 이름이 맞지 않은 칸은 미확인으로 두며, 조회 결과 없음은 안전 보증이 아닙니다.`;
}

const publicSources = Object.entries(src).map(([key, s]) => ({
  key,
  code: s.code ?? (key === 'nutrition' ? 'NUTRI' : key === 'recall' ? 'I0490' : key === 'cert' ? 'I0080' : 'I2715'),
  title: s.title ?? '',
  publisher: s.publisher ?? '',
  datasetUrl: s.datasetUrl ?? '',
  rows: num(s.rows),
  files: Array.isArray(s.files) ? s.files : s.file ? [s.file] : [],
  basisDate: s.basisDate ?? s.modified ?? null,
  note: s.note ?? null,
}));

const mfdsMeta = {
  status: publicMatch ? 'ok' : 'missing',
  fetchedAt: publicMatch?.generatedAt ?? null,
  keyMode: publicMatch ? 'keyless' : 'missing',
  apiBase: '공개 화면·파일 다운로드 (인증키 없음)',
  endpoints,
  matched: matchedCounts,
  products: totalProducts,
  coverageNote,
  sources: publicSources,
  matchRule: publicMatch?.method?.rule ?? [],
};

/* --------------------------- 10. 정리·저장 --------------------------- */

const cleanQuestions = questions.map((q) => ({
  ...q,
  answers: q.answers.map(({ _entityIds, ...a }) => a),
}));
const cleanProducts = products.map(({ _mentionOrder, ...p }) => p);

const snapshot = {
  meta: {
    version: '1.0.0',
    builtAt: new Date().toISOString(),
    measuredWeek: MEASURED_WEEK,
    nextExpectedWeek: nextWeekStart(MEASURED_WEEK),
    sourceName: 'GenRank.com API v2',
    methodology: '방법론 7.2 · language=ko · 주간 측정',
    apiVersion: 'v2',
    language: 'ko',
    totals: {
      questions: questions.length,
      answers: totalAnswers,
      products: totalProducts,
      models: modelNames.size,
    },
    notes: [
      '모든 수치는 이 파일을 만들 때 GenRank.com 실제 응답 원문에서 규칙(lib/detect.ts)으로 다시 셌다.',
      '제품 목록은 GenRank.com이 추출한 제품 엔티티이며, 인용·근거는 그 제품 이름이 실제로 나온 응답 문장에서만 뽑았다.',
      '공개 공식 DB(식약처 영양성분 표준데이터·회수·품질인증·해외직구 차단)와 이름이 일치하지 않은 제품은 미확인으로 둔다. 조회 결과 없음은 안전 보증이 아니다.',
      '공개 공식 DB 값은 data/public-db-report.json 의 규칙(완전일치 → 포함일치+회사확인)으로만 매칭했고, 같은 이름 여러 행의 값이 다르면 범위로 적는다. 추정·보간·생성값은 없다.',
      'AI 답변 인용은 GenRank.com 응답 원문 일부이며, 각 질문의 GenRank.com 원문 링크를 함께 표시한다.',
    ],
  },
  groupOrder: GROUP_ORDER,
  groups: GROUPS.map((g) => ({
    key: g.key,
    name: g.name,
    tagline: g.tagline,
    questionCount: g.slugs.length,
    answerCount: groupStats[g.key].answers,
    productCount: groupProductCounts[g.key],
    stats: groupStats[g.key],
  })),
  questions: cleanQuestions,
  products: cleanProducts,
  featured,
  facts: {
    ...groupBlocks,
    scope,
  },
  mfds: mfdsMeta,
  rules: {
    kcal: '숫자 뒤에 kcal·킬로칼로리 단위가 붙은 것만 셈 (예: "14kcal")',
    sugar: '‘당류’ 뒤 16자 안의 g 수치 (제공량·중량 표현과 다른 수치·다른 용량은 제외, "100g당" 기준량은 떼어 냄)',
    sodium: '‘나트륨’ 뒤 16자 안의 mg 수치',
    sweeteners: [...SWEETENER_NAMES],
    genericSweeteners: [...GENERIC_SWEETENER_TERMS],
    origin: '원문에 ‘원산지’라는 낱말이 나왔는지',
    countries: [...COUNTRY_NAMES],
    excludedAsSweetener: [...EXCLUDED_AS_SWEETENER],
  },
};

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(snapshot));
const kb = (fs.statSync(OUT).size / 1024).toFixed(0);

console.log(`[snapshot] 질문 ${questions.length} · 답변 ${totalAnswers} · 제품 ${totalProducts} · 대표 카드 ${featured.length}`);
for (const g of GROUPS) {
  const s = groupStats[g.key];
  console.log(
    `[snapshot] ${g.name}: ${g.slugs.length}질문/${s.answers}답변 · 제품 ${groupProductCounts[g.key]} · kcal ${s.kcalStated} · 당류 ${s.sugarStated} · 원산지 ${s.originStated} · 감미료 이름 ${s.sweetenerSpecific} · 뭉뚱그림 ${s.sweetenerGenericOnly} · 없음 ${s.sweetenerNone}(${s.sweetenerNonePct}%)`,
  );
}
console.log(`[snapshot] 공개 공식 DB 일치: 영양 ${matchedCounts.nutrition} · 원산지 ${matchedCounts.origin} · 품질인증 ${matchedCounts.cert} · 회수 ${matchedCounts.recall} · 차단 ${matchedCounts.blocked} / 제품 ${totalProducts} (${mfdsMeta.keyMode})`);
console.log(`[snapshot] 대표 카드: ${featured.map((s) => products.find((p) => p.slug === s)?.name).join(' | ')}`);
console.log(`[snapshot] 저장 ${path.relative(PROJECT, OUT)} (${kb}KB)`);
