import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { snapshot, toShelfProduct } from '../lib/snapshot';
import {
  aiAllergenLine,
  aiBasisHint,
  aiNutrientText,
  aiOriginLine,
  aiSweetenerLine,
  heroView,
  mentionedEvidence,
  missingEvidence,
  missingEvidenceText,
  nutritionBasisNote,
} from '../lib/parentCheck';
import { nutritionKcalText, nutritionSodiumText, nutritionSugarText } from '../lib/publicDb';
import { parseNutritionLabel, restoreHangulSpaces } from '../lib/ocr';

const shelfOf = (slug: string) => {
  const p = snapshot.products.find((x) => x.slug === slug);
  assert.ok(p, `${slug} not in snapshot`);
  return toShelfProduct(p!);
};
const productOf = (slug: string) => snapshot.products.find((x) => x.slug === slug)!;
const totals = { recall: 398, cert: 540, blocked: 5479 };
const urlOf = (slug: string) => {
  const p = productOf(slug);
  const q = snapshot.questions.find((x) => x.slug === (p.quote?.questionSlug ?? p.questions[0]));
  return q?.genrankUrl ?? null;
};

test('v5.1 대표 제품 4종 — 실제 아이/저당 질문에 나온 제품 + 식약처 공식 DB 완전일치', () => {
  const cases = [
    {
      slug: '빠삐코',
      question: '아이들 간식으로 좋은 아이스크림 추천해 줘',
      qSlug: 'food-frozen-best-general',
      kcal: '123~125',
      sugar: '17.69~20',
      sodium: '19',
      missing: ['열량', '당류', '나트륨', '감미료', '원산지'],
    },
    {
      slug: '구구콘',
      question: '아이들 간식으로 좋은 아이스크림 추천해 줘',
      qSlug: 'food-frozen-best-general',
      kcal: '188~191',
      sugar: '11.88~12.12',
      sodium: '31~36',
      missing: ['열량', '당류', '나트륨', '감미료', '원산지'],
    },
    {
      slug: '돼지바-저당',
      question: '저당 아이스크림 중 맛있는 제품은?',
      qSlug: 'low-sugar-frozen-desserts-ko',
      kcal: '214',
      sugar: '2.43',
      sodium: '100',
      missing: ['열량', '당류', '나트륨', '원산지'], // 감미료는 ‘말티톨’ 언급 → 빠진 항목에서 제외
    },
    {
      slug: '라라스윗-저당-멜론바',
      question: '아이들 간식으로 좋은 아이스크림 추천해 줘',
      qSlug: 'food-frozen-best-general',
      kcal: '143',
      sugar: '4.29',
      sodium: '79',
      missing: ['열량', '당류', '나트륨', '원산지'], // 감미료를 ‘당알코올’로 뭉뚱그림 → 빠진 항목에서 제외
    },
  ];

  for (const c of cases) {
    const p = productOf(c.slug);
    const shelf = shelfOf(c.slug);
    assert.equal(p.quote?.questionText, c.question, `${c.slug} question`);
    assert.equal(p.quote?.questionSlug, c.qSlug, `${c.slug} questionSlug`);
    const q = snapshot.questions.find((x) => x.slug === c.qSlug)!;
    assert.equal(q.genrankUrl, `https://www.genrank.com/ko-kr/q/${c.qSlug}`);
    assert.equal(q.weekStart, '2026-12-20');
    assert.equal(p.mfds.nutrition?.match, 'exact', `${c.slug} exact match`);
    assert.equal(p.mfds.nutrition?.basis, '100ml', `${c.slug} official basis`);
    assert.equal(nutritionKcalText(p.mfds.nutrition), `${c.kcal}kcal`);
    assert.equal(nutritionSugarText(p.mfds.nutrition), `${c.sugar}g`);
    assert.equal(nutritionSodiumText(p.mfds.nutrition), `${c.sodium}mg`);
    // AI는 세 수치를 하나도 말하지 않았다
    assert.equal(p.claims.kcal, null);
    assert.equal(p.claims.sugar, null);
    assert.equal(p.claims.sodium, null);
    assert.deepEqual(missingEvidence(shelf), c.missing, `${c.slug} missing`);
    const h = heroView(shelf, c.slug, totals, urlOf(c.slug));
    assert.equal(h.genrankUrl, q.genrankUrl);
    assert.equal(h.missingSummary, c.missing.join(' · '));
    assert.equal(h.db.kcal, c.kcal);
    assert.equal(h.db.sugar, c.sugar);
    assert.equal(h.db.sodium, c.sodium);
    assert.equal(h.basis, '100ml');
    assert.equal(h.aiOrigin.text, '답변에 없음');
    assert.equal(h.dbOrigin.text, '수입 아님 (국내 제조)');
    assert.equal(h.safety.recall + h.safety.blocked + h.safety.cert, 0);
  }
});

test('v5.1 AI 답변에 없는 정보 — 있는 항목은 빼고 없는 항목만 (돼지바 저당·멜론바)', () => {
  const dwaeji = shelfOf('돼지바-저당');
  assert.deepEqual(mentionedEvidence(dwaeji), ['감미료 말티톨']);
  assert.equal(missingEvidenceText(dwaeji).includes('감미료'), false);
  assert.equal(missingEvidenceText(dwaeji), '열량 · 당류 · 나트륨 · 원산지');

  const melon = shelfOf('라라스윗-저당-멜론바');
  assert.ok(mentionedEvidence(melon)[0].startsWith('감미료 ‘대체당·감미료’'));
  assert.equal(missingEvidenceText(melon).includes('감미료'), false);

  // 불닭 — AI가 열량 530만 말하고 당류·나트륨·감미료·원산지는 빠졌다
  const buldak = shelfOf('불닭볶음면');
  assert.deepEqual(missingEvidence(buldak), ['당류', '나트륨', '감미료', '원산지']);
  assert.deepEqual(mentionedEvidence(buldak), ['열량 530kcal']);
});

test('v5.1 단위 기준 — AI 1봉지 기준 vs 식약처 100g 기준을 나란히 (불닭볶음면)', () => {
  const buldak = shelfOf('불닭볶음면');
  assert.equal(aiBasisHint(buldak.quote?.text), '1봉지 기준');
  assert.equal(nutritionBasisNote(buldak), 'AI: 1봉지 기준 / 식약처: 100g 기준');
  assert.equal(aiNutrientText(buldak.claims.kcal !== null ? String(buldak.claims.kcal) : null, 'kcal'), '530kcal');
  assert.equal(aiNutrientText(null, 'g'), '답변에 없음');

  // AI가 숫자를 아예 안 말한 제품은 ‘답변에 없음’과 다른 안내
  const papico = shelfOf('빠삐코');
  assert.equal(nutritionBasisNote(papico), '식약처 DB 100ml 기준 · AI 답변에는 열량·당류·나트륨 수치가 없습니다');
  assert.equal(aiBasisHint(papico.quote?.text), null);

  // 인용문에 실제로 적힌 기준 표현만 읽는다 (지어내지 않음)
  assert.equal(aiBasisHint('몬스터 에너지 울트라 355ml — 14kcal, 당류 0g.'), '355ml 기준');
  assert.equal(aiBasisHint('100g당 28kcal 수준으로 소개'), '100g 기준');
  assert.equal(aiBasisHint('40g 기준 약 185kcal·단백질 15g'), '40g 기준');
  assert.equal(aiBasisHint(''), null);
  assert.equal(aiBasisHint(null), null);
});

test('v5.1 말하지 않음 0건 — 앱 코드·화면 문구는 자연스러운 ‘답변에 없음’으로 통일', () => {
  const root = process.cwd();
  const dirs = ['app', 'components', 'lib'];
  const hits: string[] = [];
  const walk = (dir: string) => {
    for (const ent of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const rel = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(rel);
      else if (/\.(tsx?|css)$/.test(ent.name)) {
        const txt = fs.readFileSync(path.join(root, rel), 'utf8');
        if (txt.includes('말하지 않음')) hits.push(rel);
      }
    }
  };
  for (const d of dirs) walk(d);
  assert.deepEqual(hits, [], `'말하지 않음' leftovers: ${hits.join(', ')}`);

  const blank = { kcal: null, sugar: null, sodium: null, sweeteners: [], genericSweetener: false, origin: false };
  assert.equal(aiSweetenerLine({ claims: blank }).text, '답변에 없음');
  assert.equal(aiAllergenLine().text, '답변에 없음');
  assert.equal(aiOriginLine({ claims: blank }).text, '답변에 없음');
  assert.equal(aiOriginLine({ claims: { ...blank, origin: true } }).text, '원산지 언급');
});

test('v5.1 OCR 띄어쓰기 복원 — ③ 주의·알레르기 근거 줄도 ① 원재료명과 같은 복원 유틸을 탄다', () => {
  assert.equal(
    restoreHangulSpaces('식물 성 크림, 수크 랄 로스, 아스 파탐 (페닐알라닌 함유)'),
    '식물성크림, 수크랄로스, 아스파탐 (페닐알라닌함유)',
  );
  const raw = `영양정보
열량 125 kcal
당류 8 g
원재료명: 정제수, 분리유청단백질(미국산), 코코아분말,
식물 성 크림, 수크 랄 로스, 아스 파탐(페닐알라닌 함유)
원산지: 미국산
주의사항: 우유, 대두 함유.
과량 섭취를 피하세요.`;
  const p = parseNutritionLabel(raw, [], 87);
  assert.ok(p.ingredients?.includes('식물성크림, 수크랄로스, 아스파탐'), p.ingredients ?? '');
  assert.ok(
    p.cautions.some((c) => c.includes('식물성크림, 수크랄로스, 아스파탐')),
    JSON.stringify(p.cautions),
  );
  for (const c of p.cautions) {
    assert.equal(/식물 성|수크 랄|아스 파/.test(c), false, c);
  }
});
