import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  normalizeOcrText,
  parseNutritionLabel,
  linesFromBlocks,
  draftFromParsed,
  fieldStates,
  missingFieldLabels,
  repairedFieldLabels,
  parseNumberDraft,
  splitDraftList,
  collapseHangulSpaces,
  repairMergedGramUnits,
  repairSodiumByPercent,
  SODIUM_DAILY_REF,
  OCR_SWEETENER_NAMES,
  type OcrLine,
} from '../lib/ocr';
import { namesMatch, searchSnapshot, lookupByName, rangeText, originText, type ScanIndex } from '../lib/scanLookup';

const CLEAN_OCR = `하루단백 초코 쉐이크
단백질 보충 음료 · 250 mL
영양정보
총 내용량 250 mL · 1회 제공량 250 mL
열량 125 kcal
나트륨 180 mg 9%
탄수화물 12 g 4%
당류 8 g 8%
지방 3.2 g 6%
단백질 20 g 36%
원재료명: 정제수, 분리유청단백질(미국산), 코코아분말,
식물성크림, 수크랄로스, 아스파탐(페닐알라닌 함유)
원산지: 미국산
주의사항: 우유, 대두 함유. 임산부 및 어린이는
과량 섭취를 피하세요.`;

test('OCR 파서 — 깔끔한 라벨 원문에서 열량·당류·나트륨·원산지·감미료·주의성분을 정확히 뽑는다', () => {
  const lines: OcrLine[] = [
    { text: '하루단백 초코 쉐이크', confidence: 96 },
    { text: '열량 125 kcal', confidence: 94 },
    { text: '나트륨 180 mg 9%', confidence: 91 },
    { text: '당류 8 g 8%', confidence: 93 },
    { text: '원산지: 미국산', confidence: 92 },
    { text: '식물성크림, 수크랄로스, 아스파탐(페닐알라닌 함유)', confidence: 88 },
  ];
  const p = parseNutritionLabel(CLEAN_OCR, lines, 91);
  assert.equal(p.productName, '하루단백 초코 쉐이크');
  assert.equal(p.kcal, 125);
  assert.equal(p.sugar, 8);
  assert.equal(p.sodium, 180);
  assert.equal(p.origin, '미국산');
  assert.deepEqual(p.sweeteners, ['아스파탐', '수크랄로스']);
  assert.deepEqual(p.allergens, ['우유', '대두']);
  assert.ok(p.serving?.includes('1회 제공량 250 mL'));
  assert.ok(p.cautions.some((c) => c.includes('우유, 대두')));
  assert.ok(p.cautions.some((c) => c.includes('페닐알라닌')));
  assert.equal(p.pageConfidence, 91);

  const byKey = Object.fromEntries(p.fields.map((f) => [f.key, f]));
  assert.equal(byKey.kcal.found, true);
  assert.equal(byKey.kcal.confidence, 94);
  assert.equal(byKey.sugar.confidence, 93);
  assert.equal(byKey.sodium.confidence, 91);
  assert.equal(byKey.origin.confidence, 92);
  assert.equal(byKey.origin.value, '미국산');
  assert.equal(byKey.sweeteners.found, true);
});

test('OCR 파서 — 못 읽은 칸은 지어내지 않는다 (null / 직접 입력 필요)', () => {
  const broken = `영양정보
나 트 륨 180 mg
열량 12S kca1
당 류
원재료명: 정제수, 설탕`;
  const p = parseNutritionLabel(broken, [], 41);
  // kcal 오인식(kca1→kcal)에서 숫자가 12S(문자 S)면 숫자로 읽지 않는다
  assert.equal(p.kcal, null);
  assert.equal(p.sugar, null);
  assert.equal(p.origin, null);
  assert.deepEqual(p.sweeteners, []);
  assert.equal(p.sodium, 180); // 띄어 쓴 '나 트 륨'과 mg은 복원
  const draft = draftFromParsed(p);
  assert.equal(draft.kcal, '');
  assert.equal(draft.sugar, '');
  const states = fieldStates(p, draft, {});
  assert.equal(states.find((s) => s.key === 'kcal')?.status, 'missing');
  assert.equal(states.find((s) => s.key === 'sugar')?.status, 'missing');
  assert.equal(states.find((s) => s.key === 'origin')?.status, 'missing');
  assert.equal(states.find((s) => s.key === 'sodium')?.status, 'ok');
  const miss = missingFieldLabels(states);
  assert.ok(miss.includes('열량'));
  assert.ok(miss.includes('당류'));
  assert.ok(miss.includes('원산지'));
  assert.ok(miss.includes('제품명'));
});

test('OCR 파서 — 단위 없는 숫자·다른 수치는 당류로 세지 않는다', () => {
  const p = parseNutritionLabel('탄수화물 12 g\n당류 8%', []);
  assert.equal(p.sugar, null);
  const p2 = parseNutritionLabel('당류 0 g\n열량 1,250 kcal', []);
  assert.equal(p2.sugar, 0);
  assert.equal(p2.kcal, 1250);
});

test('OCR 파서 — 편집(draft)이 바뀌면 필드 상태가 edited로 바뀐다', () => {
  const p = parseNutritionLabel(CLEAN_OCR, [], 90);
  const draft = { ...draftFromParsed(p), sugar: '10' };
  const states = fieldStates(p, draft, { sugar: true });
  const sugar = states.find((s) => s.key === 'sugar')!;
  assert.equal(sugar.value, '10');
  assert.equal(sugar.status, 'edited');
  assert.equal(parseNumberDraft('10'), 10);
  assert.equal(parseNumberDraft('abc'), null);
  assert.equal(parseNumberDraft(''), null);
  assert.deepEqual(splitDraftList('수크랄로스, 아스파탐'), ['수크랄로스', '아스파탐']);
  assert.ok(OCR_SWEETENER_NAMES.includes('수크랄로스'));
  assert.ok(OCR_SWEETENER_NAMES.includes('에리스리톨'));
});

test('OCR 파서 — g→8 오인식은 라벨의 % 기준치와 맞을 때만 보정하고 확인 필요로 표시', () => {
  const p = parseNutritionLabel('당류 88 8%\n탄수화물 128 4%\n단백질 208 36%\n지방 3.28 6%', [], 80);
  assert.equal(p.sugar, 8);
  assert.equal(p.fields.find((f) => f.key === 'sugar')?.repaired, true);
  const draft = draftFromParsed(p);
  const states = fieldStates(p, draft, {});
  assert.equal(states.find((s) => s.key === 'sugar')?.status, 'repaired');
  assert.deepEqual(repairedFieldLabels(states), ['당류']);
  // %와 안 맞으면 보정하지 않는다 (지어내지 않음)
  const bad = parseNutritionLabel('당류 888 8%', [], 70);
  assert.equal(bad.sugar, null);
  assert.equal(fieldStates(bad, draftFromParsed(bad), {}).find((s) => s.key === 'sugar')?.status, 'missing');
  // 사용자가 고치면 edited 로 바뀐다
  const st2 = fieldStates(p, { ...draft, sugar: '9' }, { sugar: true });
  assert.equal(st2.find((s) => s.key === 'sugar')?.status, 'edited');
  // 보정 규칙 단위 확인
  assert.ok(repairMergedGramUnits('당류 88 8%').text.includes('당류 8 g 8%'));
  assert.equal(repairMergedGramUnits('당류 888 8%').repairedKeys.length, 0);
  assert.equal(collapseHangulSpaces('하 루 단백 초코 쉐이크'), '하루 단백 초코 쉐이크');
});

test('OCR 파서 — 신뢰도 낮은 잡음 글자는 제품명으로 채우지 않는다', () => {
  const p = parseNutritionLabel('Ch eee ie a 수', [{ text: 'Ch eee ie a 수', confidence: 14 }], 16);
  assert.equal(p.productName, null);
  assert.equal(p.fields.find((f) => f.key === 'productName')?.found, false);
  const draft = draftFromParsed(p);
  assert.equal(draft.productName, '');
  assert.equal(fieldStates(p, draft, {}).find((s) => s.key === 'productName')?.status, 'missing');
});

test('OCR 파서 — normalizeOcrText와 linesFromBlocks', () => {
  assert.ok(normalizeOcrText('당 류 8 g\n나 트 륨 180 mg\n열 량 125 kca1').includes('당류 8 g'));
  assert.ok(normalizeOcrText('당 류 8 g').includes('나트륨') === false);
  assert.ok(normalizeOcrText('kca1').includes('kcal'));
  const blocks = [
    {
      paragraphs: [
        {
          lines: [
            { text: '열량 125 kcal', confidence: 92.4 },
            { text: '당류 8 g', confidence: 88.1 },
          ],
        },
      ],
    },
  ];
  const lines = linesFromBlocks(blocks);
  assert.equal(lines.length, 2);
  assert.equal(lines[0].confidence, 92.4);
  assert.equal(linesFromBlocks(null).length, 0);
});

test('즉시 교차 조회 — 이름 매칭 규칙(완전·포함·토큰)과 과매칭 방지', () => {
  assert.equal(namesMatch('프로틴 피스타치오 초코', '프로틴 피스타치오 초코'), true);
  assert.equal(namesMatch('하루야채유기농포도비트', '하루야채유기농포도비트'), true);
  assert.equal(namesMatch('신라면', '신라면 더 레드'), true);
  assert.equal(namesMatch('신라면', '짜파게티'), false);
  assert.equal(namesMatch('우유', '우유'), true);
  assert.equal(namesMatch('a', 'ab'), false);
  assert.equal(namesMatch('', '아무거나'), false);
});

test('즉시 교차 조회 — scan-index.json(스냅샷 1413 + I0490 398 + I0080 540 + I2715 5479) 실데이터', () => {
  const idxPath = path.resolve(process.cwd(), 'public', 'scan-index.json');
  assert.ok(fs.existsSync(idxPath), 'public/scan-index.json 이 있어야 한다 (node scripts/build-scan-index.mjs)');
  const idx = JSON.parse(fs.readFileSync(idxPath, 'utf8')) as ScanIndex;
  assert.equal(idx.counts.products, 1413);
  assert.equal(idx.counts.recall, 398);
  assert.equal(idx.counts.cert, 540);
  assert.equal(idx.counts.blocked, 5479);
  assert.equal(idx.counts.nutritionRows, 343821);

  // 스냅샷 유사 제품
  const shakes = searchSnapshot(idx.products, '뉴욕쉐이크 초코', 6);
  assert.ok(shakes.length >= 1);
  assert.ok(shakes.some((p) => p.name.includes('뉴욕쉐이크')));
  assert.equal(searchSnapshot(idx.products, '없는제품xyz', 6).length, 0);
  assert.equal(searchSnapshot(idx.products, '', 6).length, 0);

  // I0490 회수·판매중지 — 실데이터 일치
  const recall = lookupByName(idx.recall, '프로틴 피스타치오 초코');
  assert.equal(recall.length, 1);
  assert.ok(recall[0].reason.length > 0);
  // 일치 없는 이름은 지어내지 않는다
  assert.equal(lookupByName(idx.recall, '신라면').length, 0);

  // I0080 어린이 품질인증 — 실데이터 일치
  const cert = lookupByName(idx.cert, '하루야채유기농포도비트');
  assert.ok(cert.length >= 1);
  assert.equal(cert[0].name, '하루야채유기농포도비트');

  // I2715 해외직구 차단 — 실데이터 일치 (같은 브랜드의 다른 표기 행도 함께 잡힌다)
  const blocked = lookupByName(idx.blocked, '라라크러쉬 곤약젤리 포도');
  assert.ok(blocked.length >= 1);
  assert.equal(blocked[0].name, '라라크러쉬 곤약젤리 포도');
  assert.equal(blocked[0].country, '일본');

  // 공개 DB 요약 헬퍼
  const p = shakes[0];
  if (p.db) {
    assert.ok(rangeText(p.db.kcal) !== null || p.db.kcal === null);
    assert.ok(originText(p.db) !== null);
  }
  // 스냅샷 1413개 모두 slug·name·group 보유
  for (const x of idx.products.slice(0, 50)) {
    assert.ok(x.slug && x.name && x.group);
  }
  // 스냅샷 대표 제품은 스캔 이름으로 찾힌다
  const haribo = searchSnapshot(idx.products, '하리보 골드베렌', 6);
  assert.ok(haribo.some((h) => h.slug === '하리보-골드베렌'));
});

test('OCR 파서 — 실전 스트레스에서 나온 오인식 보정: 나트롬·아세설팍·kcal 숫자 오인식·g→용', () => {
  // 글자 오인식 정규화
  assert.ok(normalizeOcrText('나 트 롬 210 mg 11%').includes('나트륨 210 mg 11%'));
  assert.ok(normalizeOcrText('아 세 설 팍 칼륨').includes('아세설팜'));
  assert.ok(normalizeOcrText('열량 21013!').includes('열량 210 kcal'));
  assert.ok(normalizeOcrText('열량 1501<3[').includes('열량 150 kcal'));
  // 다른 줄의 숫자는 건드리지 않는다
  assert.equal(normalizeOcrText('유통기한 13!').includes('kcal'), false);

  // g → 용 (라벨 % 와 맞을 때만 보정)
  const r1 = repairMergedGramUnits('당류 3 용 3%');
  assert.ok(r1.text.includes('당류 3 g 3%'));
  assert.deepEqual(r1.repairedKeys, ['sugar']);
  const r2 = repairMergedGramUnits('당류 7 용 7%6');
  assert.ok(r2.text.includes('당류 7 g 7%'));
  // % 와 안 맞으면 보정하지 않는다
  const r3 = repairMergedGramUnits('당류 3 용 90%');
  assert.equal(r3.repairedKeys.length, 0);
  assert.ok(r3.text.includes('당류 3 용 90%'));
});

test('OCR 파서 — 나트륨 % 열 검산: 붙어 두 번 읽힌 숫자만 보정하고 확인 필요로 표시', () => {
  assert.equal(SODIUM_DAILY_REF, 2000);
  const ok = repairSodiumByPercent('나트륨 120 mg 6%');
  assert.equal(ok.repaired, false);
  assert.equal(ok.text, '나트륨 120 mg 6%');
  // 1220mg 은 61% 인데 라벨은 6% → 같은 숫자가 붙어 두 번 읽힌 것으로 보고 120 으로 보정(확인 필요)
  const fixed = repairSodiumByPercent('나트륨 1220 mg 6%');
  assert.equal(fixed.repaired, true);
  assert.equal(fixed.text, '나트륨 120 mg 6%');
  // 고칠 수 없으면 그대로 둔다 (지어내지 않음)
  const keep = repairSodiumByPercent('나트륨 1220 mg 50%');
  assert.equal(keep.repaired, false);
  assert.equal(keep.text, '나트륨 1220 mg 50%');

  const p = parseNutritionLabel('나트륨 1220 mg 6%\n열량 210 kcal', [], 80);
  assert.equal(p.sodium, 120);
  assert.equal(p.fields.find((f) => f.key === 'sodium')?.repaired, true);
  const states = fieldStates(p, draftFromParsed(p), {});
  assert.equal(states.find((s) => s.key === 'sodium')?.status, 'repaired');
});

test('OCR 파서 — 영문+한글 혼재 라벨: Sodium / Sugars 영문 표기도 읽는다', () => {
  const p = parseNutritionLabel('LIER 110 mg 6% / Sodium 110 mg\n당류 4 g 4% / Sugars 4 g', [], 88);
  assert.equal(p.sodium, 110);
  assert.equal(p.sugar, 4);
  // 영문만 있어도 읽는다
  const p2 = parseNutritionLabel('Calories 190 kcal\nSodium 95 mg\nSugars 6 g', [], 80);
  assert.equal(p2.kcal, 190);
  assert.equal(p2.sodium, 95);
  assert.equal(p2.sugar, 6);
  // 단위 없는 숫자는 여전히 세지 않는다
  const p3 = parseNutritionLabel('Sodium free\nSugars 0', [], 80);
  assert.equal(p3.sodium, null);
  assert.equal(p3.sugar, null);
});

test('OCR 파서 — 제품명 후보 규칙: 영양표 줄·원재료 나열 조각은 제품명이 아니다', () => {
  // 제품명 자체에 '비타민'이 들어가도 숫자·단위가 없는 제목 줄이면 제품명으로 채택
  const p = parseNutritionLabel('비타민 워터 제로\n\nAHS - 500 mL\n\n영 양 정보\n\n열량 kcal\n\n나트륨 30 mg 2%\n\n당류 1819%', [], 85);
  assert.equal(p.productName, '비타민 워터 제로');
  // 원재료 나열 조각(쉼표 포함)은 제품명으로 쓰지 않는다
  const p2 = parseNutritionLabel('개\n|\n귀리, 아몬드, 스 테 비아,\nEo', [], 40);
  assert.equal(p2.productName, null);
  // 영양표 줄(숫자+단위)은 제품명 후보에서 뺀다
  const p3 = parseNutritionLabel('영양정보\n나트륨 180 mg 9%\n하루단백 초코 쉐이크', [], 85);
  assert.equal(p3.productName, '하루단백 초코 쉐이크');
});

test('OCR 파서 — 원산지 값의 OCR 잡음 문자를 걷어 낸다', () => {
  const p = parseNutritionLabel('원산지: 미국산 _ ㅡ\n열량 320 kcal', [], 70);
  assert.equal(p.origin, '미국산');
  const p2 = parseNutritionLabel('원산지: 베 트 남 산\n', [], 70);
  assert.equal(p2.origin?.replace(/\s+/g, ''), '베트남산');
});

test('OCR 스트레스 실측 결과 — 지어낸 값 0 · 빈 배경/비식품은 전부 비움', () => {
  const p = path.resolve(process.cwd(), 'docs', 'screenshots-ocr-stress', 'results.json');
  if (!fs.existsSync(p)) return; // 스트레스 실측 파일이 없으면 건너뜀
  const r = JSON.parse(fs.readFileSync(p, 'utf8'));
  assert.equal(r.summary.images, 12);
  assert.equal(r.summary.fabricatedValues, 0);
  for (const im of r.images) {
    if (im.slug === 'blank' || im.slug === 'nonfood') {
      assert.equal(im.parsed.productName, null, im.slug);
      assert.equal(im.parsed.kcal, null, im.slug);
      assert.equal(im.parsed.sugar, null, im.slug);
      assert.equal(im.parsed.sodium, null, im.slug);
      assert.equal(im.parsed.origin, null, im.slug);
      assert.deepEqual(im.parsed.sweeteners, [], im.slug);
      assert.deepEqual(im.parsed.allergens, [], im.slug);
    }
  }
});
