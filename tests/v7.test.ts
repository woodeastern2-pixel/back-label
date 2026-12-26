import test from 'node:test';
import assert from 'node:assert/strict';
import { snapshot, toShelfProduct } from '../lib/snapshot';
import {
  PIN_ITEMS,
  PIN_STATE_LABEL,
  PIN_STATE_ORDER,
  pickPartner,
  pinCell,
  pinShareText,
  pinShareUrl,
  safetyPin,
} from '../lib/safetyPin';
import {
  contrastQuotes,
  diffFromBaseline,
  discoveryFromBaseline,
  discoveryFromRows,
  discoveryHeadline,
  evidenceSnippets,
  missingItemLabels,
  shortModel,
} from '../lib/liveDiscovery';
import { findMentionQuote } from '../lib/liveQuote';

const shelf = snapshot.products.map(toShelfProduct);
const bySlug = (slug: string) => {
  const p = shelf.find((x) => x.slug === slug);
  assert.ok(p, `${slug} not in snapshot`);
  return p!;
};
const questionProducts: Record<string, string[]> = Object.fromEntries(snapshot.questions.map((q) => [q.slug, q.productSlugs]));
const cells = (slug: string) => Object.fromEntries(safetyPin(bySlug(slug)).cells.map((c) => [c.key, c]));

test('v7 안전핀 4상태 배지 — 네 가지 문구와 순서가 고정이다', () => {
  assert.deepEqual(PIN_STATE_ORDER, ['ai-stated', 'ai-omitted', 'db-verified', 'scan-needed']);
  assert.deepEqual(PIN_STATE_LABEL, {
    'ai-stated': 'AI 말함',
    'ai-omitted': 'AI 빠뜨림',
    'db-verified': '식약처 확인됨',
    'scan-needed': '직접 촬영 필요',
  });
  assert.deepEqual(
    PIN_ITEMS.map((i) => i.key),
    ['sugar', 'kcal', 'sodium', 'sweetener', 'allergen', 'origin', 'cert'],
  );
  // 모든 셀의 배지는 네 상태 문구 중 하나만 쓴다
  for (const p of shelf.slice(0, 60)) {
    for (const c of safetyPin(p).cells) assert.ok(PIN_STATE_ORDER.includes(c.state));
  }
});

test('v7 빠삐코 — 당류·열량·나트륨·원산지는 식약처 확인됨, 감미료·알레르기·품질인증은 직접 촬영 필요 (7칸 = 확인 4 + 촬영 3)', () => {
  const c = cells('빠삐코');
  assert.equal(c.sugar.state, 'db-verified');
  assert.equal(c.sugar.value, '17.69~20g');
  assert.equal(c.sugar.badge, '식약처 확인됨');
  assert.equal(c.kcal.value, '123~125kcal');
  assert.equal(c.sodium.value, '19mg');
  assert.equal(c.origin.state, 'db-verified');
  assert.equal(c.origin.value, '수입 아님(국내 제조)');
  assert.equal(c.sweetener.state, 'scan-needed');
  assert.equal(c.sweetener.value, 'AI 답변에 없음');
  assert.equal(c.allergen.state, 'scan-needed');
  assert.equal(c.cert.state, 'scan-needed');
  // 촬영이 필요한 칸은 모두 /scan 으로 이어지는 scan=true
  for (const k of ['sweetener', 'allergen', 'cert'] as const) assert.equal(c[k].scan, true);
  for (const k of ['sugar', 'kcal', 'sodium', 'origin'] as const) assert.equal(c[k].scan, false);
  const pin = safetyPin(bySlug('빠삐코'));
  assert.equal(pin.confirmed + pin.scanNeeded, PIN_ITEMS.length);
  assert.equal(pin.confirmed, 4);
  assert.equal(pin.scanNeeded, 3);
  assert.equal(pin.aiStated, 0);
  assert.equal(pin.aiOmitted, 0);
});

test('v7 돼지바 저당 — 감미료 말티톨만 AI 말함, 나머지는 식약처 확인됨 · 직접 촬영 필요', () => {
  const c = cells('돼지바-저당');
  assert.equal(c.sweetener.state, 'ai-stated');
  assert.equal(c.sweetener.value, '말티톨');
  assert.equal(c.sweetener.badge, 'AI 말함');
  assert.equal(c.sugar.value, '2.43g');
  assert.equal(c.kcal.value, '214kcal');
  assert.equal(c.sodium.value, '100mg');
  const pin = safetyPin(bySlug('돼지바-저당'));
  assert.equal(pin.aiStated, 1);
  assert.equal(pin.confirmed, 5);
  assert.equal(pin.scanNeeded, 2);
});

test('v7 라라스윗 멜론바 — 감미료를 ‘대체당’으로만 뭉뚱그림 → 직접 촬영 필요(이름은 라벨에서)', () => {
  const c = cells('라라스윗-저당-멜론바');
  assert.equal(c.sweetener.state, 'scan-needed');
  assert.match(c.sweetener.value, /대체당/);
  assert.equal(c.sugar.value, '4.29g');
  assert.equal(c.kcal.value, '143kcal');
});

test('v7 불닭볶음면 — AI가 말한 열량 530kcal만 AI 말함, 당류·나트륨·원산지는 식약처 확인됨', () => {
  const c = cells('불닭볶음면');
  assert.equal(c.kcal.state, 'ai-stated');
  assert.equal(c.kcal.value, '530kcal');
  assert.equal(c.sugar.state, 'db-verified');
  assert.equal(c.sugar.value, '5g');
  assert.equal(c.sodium.value, '914mg');
  assert.equal(c.origin.state, 'db-verified');
  assert.equal(c.sweetener.state, 'scan-needed');
  const pin = safetyPin(bySlug('불닭볶음면'));
  assert.equal(pin.aiStated, 1);
  assert.equal(pin.confirmed, 4);
  assert.equal(pin.scanNeeded, 3);
});

test('v7 미매칭 제품(죠스바 제로) — AI 빠뜨림 4칸 + 직접 촬영 필요 3칸, 지어낸 숫자 0', () => {
  const c = cells('죠스바-제로');
  assert.equal(c.sugar.state, 'ai-omitted');
  assert.equal(c.sugar.value, '공개 DB에도 없음');
  assert.equal(c.kcal.state, 'ai-omitted');
  assert.equal(c.sodium.state, 'ai-omitted');
  assert.equal(c.origin.state, 'ai-omitted');
  for (const k of ['sugar', 'kcal', 'sodium', 'origin'] as const) assert.equal(c[k].scan, true);
  assert.equal(c.sweetener.state, 'scan-needed');
  const pin = safetyPin(bySlug('죠스바-제로'));
  assert.equal(pin.aiOmitted, 4);
  assert.equal(pin.confirmed, 0);
  assert.equal(pin.scanNeeded, 7);
  // 셀 값에 숫자가 섞여 나오지 않는다
  for (const cell of safetyPin(bySlug('죠스바-제로')).cells) assert.doesNotMatch(cell.value, /\d/);
});

test('v7 A vs B 짝짓기 — 빠삐코↔라라스윗 멜론바는 약속된 짝, 나머지는 같은 질문의 DB 확인 제품', () => {
  assert.equal(pickPartner(shelf, bySlug('빠삐코'), questionProducts)?.slug, '라라스윗-저당-멜론바');
  assert.equal(pickPartner(shelf, bySlug('라라스윗-저당-멜론바'), questionProducts)?.slug, '빠삐코');
  // 구구콘의 인용 질문(아이스크림) 안에서 — 돼지바 저당
  assert.equal(pickPartner(shelf, bySlug('구구콘'), questionProducts)?.slug, '돼지바-저당');
  // 돼지바 저당의 인용 질문(저당 아이스크림 중 맛있는 제품은?) 안에서 — 첫 DB 확인 제품
  const dj = pickPartner(shelf, bySlug('돼지바-저당'), questionProducts);
  assert.ok(dj && dj.slug !== '돼지바-저당');
  assert.ok(questionProducts[bySlug('돼지바-저당').quote!.questionSlug].includes(dj!.slug));
  assert.ok(dj!.mfds.nutrition, 'B는 식약처 DB 확인 제품을 먼저 고른다');
  // 검색으로 고른 제품 — 같은 질문 안의 첫 식약처 DB 확인 제품
  const jos = pickPartner(shelf, bySlug('죠스바-제로'), questionProducts);
  assert.equal(jos?.slug, '돼지바-저당');
  assert.ok(jos?.mfds.nutrition);
  const bul = pickPartner(shelf, bySlug('불닭볶음면'), questionProducts);
  assert.equal(bul?.slug, '농심-신라면');
  // A와 B는 절대 같은 제품이 아니다
  for (const p of shelf.slice(0, 200)) {
    const partner = pickPartner(shelf, p, questionProducts);
    if (partner) assert.notEqual(partner.slug, p.slug);
  }
  // 짝이 되는 두 제품은 같은 질문(A의 인용 질문)에 함께 나온 제품이다
  for (const slug of ['빠삐코', '구구콘', '돼지바-저당', '라라스윗-저당-멜론바']) {
    const a = bySlug(slug);
    const b = pickPartner(shelf, a, questionProducts)!;
    const q = a.quote?.questionSlug ?? a.questions[0];
    assert.ok(questionProducts[q].includes(b.slug), `${slug} → ${b.slug} 같은 질문`);
  }
});

test('v7 원클릭 공유 — 링크(?a=&b=)와 요약 텍스트에 값·출처가 그대로 실린다', () => {
  const url = pinShareUrl('https://back-label.amplify.app/', '빠삐코', '라라스윗-저당-멜론바');
  assert.ok(url.startsWith('https://back-label.amplify.app/?a='));
  assert.ok(url.includes('b='));
  assert.ok(decodeURIComponent(url).includes('빠삐코'));
  const a = safetyPin(bySlug('빠삐코'));
  const b = safetyPin(bySlug('라라스윗-저당-멜론바'));
  const text = pinShareText({
    question: '아이들 간식으로 좋은 아이스크림 추천해 줘',
    week: '2026-12-20',
    genrankUrl: 'https://www.genrank.com/ko-kr/q/food-frozen-best-general',
    a,
    b,
    url,
  });
  assert.match(text, /\[뒷면 스티커\]/);
  assert.match(text, /Q\. 아이들 간식으로 좋은 아이스크림 추천해 줘 \(GenRank\.com 2026-12-20 측정\)/);
  assert.match(text, /A\. 빠삐코 — .*당류 17\.69~20g \[식약처 확인됨\]/);
  assert.match(text, /B\. 라라스윗 저당 멜론바 — /);
  assert.match(text, /GenRank 원문 질문: https:\/\/www\.genrank\.com\/ko-kr\/q\/food-frozen-best-general/);
  assert.match(text, /출처: GenRank\.com · 식약처 공개 DB/);
  assert.ok(text.includes(url));
  // B가 없어도 요약이 깨지지 않는다
  assert.doesNotMatch(pinShareText({ question: 'q', week: '2026-12-20', genrankUrl: 'https://www.genrank.com/ko-kr/q/x', a, b: null, url }), /^B\./m);
});

const liveRows = [
  { model: 'Claude Haiku 5.5', stated: [], excerpt: '아이 간식으로는 저당 제품 중에서도 익숙한 맛이고, 당알코올이 적은 제품을 고르는 편이 무난합니다.' },
  { model: 'Gemini 3.5 Flash-Lite', stated: ['당류'], excerpt: '당류 5g으로 낮춘 제품입니다.', snippets: { sugar: '당류 5g으로 낮춘 제품입니다.' } },
  { model: 'GPT-6 Luna', stated: [], excerpt: '가장 추천: 집에서 만든 과일 요거트 아이스바.' },
  {
    model: 'Google AI Overviews',
    stated: ['감미료 이름'],
    excerpt: '저당·유기농 제품이 가장 무난합니다.',
    snippets: { sweetener: '알룰로스를 쓴 제로 아이스크림입니다.' },
  },
  { model: 'Naver AI Tab', stated: [], excerpt: '스틱형 상하목장 얼려먹는 아이스크림을 추천해요.' },
  { model: 'Naver AI Briefing', stated: [], excerpt: '과일 함량이 높고 무첨가 원칙을 지킨 제품이 추천됩니다.' },
];

test('v7 발견 집계 — 실시간 응답 6개에서 항목별 말한 모델 수/분모를 다시 센다', () => {
  const d = discoveryFromRows(liveRows);
  assert.equal(d.total, 6);
  const byKey = Object.fromEntries(d.items.map((i) => [i.key, i]));
  assert.equal(byKey.sugar.statedCount, 1);
  assert.equal(byKey.sugar.omittedCount, 5);
  assert.equal(byKey.sugar.total, 6);
  assert.equal(byKey.kcal.statedCount, 0);
  assert.equal(byKey.sodium.statedCount, 0);
  assert.equal(byKey.sweetener.statedCount, 1);
  assert.equal(byKey.origin.statedCount, 0);
  assert.deepEqual(d.allMissing.map((i) => i.key), ['kcal', 'sodium', 'origin']);
  assert.equal(d.split?.key, 'sugar');
  assert.equal(d.matrix.length, 6);
  assert.deepEqual(d.matrix[0].missing, ['kcal', 'sugar', 'sodium', 'sweetener', 'origin']);
  assert.deepEqual(d.matrix[1].missing, ['kcal', 'sodium', 'sweetener', 'origin']);
  assert.ok(d.matrix[3].stated.includes('감미료 이름'));
  const head = discoveryHeadline(d);
  assert.match(head, /AI 6곳 중/);
  assert.match(head, /0\/6/);
  assert.match(head, /1\/6/);
  // 분모가 바뀌면 숫자도 바뀐다 (하드코딩 아님)
  const d3 = discoveryFromRows(liveRows.slice(0, 3));
  assert.equal(d3.total, 3);
  assert.equal(d3.items.find((i) => i.key === 'sugar')?.statedCount, 1);
  assert.equal(d3.items.find((i) => i.key === 'sugar')?.omittedCount, 2);
});

test('v7 모델 이름 줄임표 · 빠진 항목 라벨 · 기준 주 폴백', () => {
  assert.equal(shortModel('Claude Haiku 5.5'), 'Claude');
  assert.equal(shortModel('Gemini 3.5 Flash-Lite'), 'Gemini');
  assert.equal(shortModel('GPT-6 Luna'), 'GPT');
  assert.equal(shortModel('Google AI Overviews'), '구글AI');
  assert.equal(shortModel('Naver AI Tab'), 'AI탭');
  assert.equal(shortModel('Naver AI Briefing'), '브리핑');
  assert.deepEqual(missingItemLabels(['당류', '감미료 이름']), ['열량', '나트륨', '원산지']);
  assert.deepEqual(missingItemLabels(['열량', '당류', '나트륨', '감미료 이름', '원산지']), []);
  const fb = discoveryFromBaseline({ answers: 6, kcal: 0, sugar: 0, sodium: 0, sweetener: 1, origin: 0 });
  assert.equal(fb.total, 6);
  assert.equal(fb.items.find((i) => i.key === 'sweetener')?.statedCount, 1);
  assert.equal(fb.matrix.length, 0);
});

test('v7 원문 근거 문장 — 규칙(analyzeText)으로 찾은 문장을 그대로 인용한다', () => {
  const raw = [
    '아이 간식 추천입니다.',
    '빠삐코는 100ml당 123kcal이고 당류는 17g입니다.',
    '알룰로스를 사용해 단맛을 냈습니다.',
    '원산지는 국내산입니다.',
  ].join('\n');
  const s = evidenceSnippets(raw);
  assert.equal(s.kcal, '빠삐코는 100ml당 123kcal이고 당류는 17g입니다.');
  assert.equal(s.sugar, '빠삐코는 100ml당 123kcal이고 당류는 17g입니다.');
  assert.equal(s.sweetener, '알룰로스를 사용해 단맛을 냈습니다.');
  assert.equal(s.origin, '원산지는 국내산입니다.');
  assert.equal(s.sodium, undefined);
  // 없는 항목은 만들어 내지 않는다
  assert.deepEqual(evidenceSnippets('그냥 맛있습니다.'), {});
});

test('v7 엇갈린 원문 — 말한 모델의 근거 문장과 빠뜨린 모델의 원문 인용', () => {
  const d = discoveryFromRows(liveRows);
  const c = contrastQuotes(liveRows, d.split);
  assert.equal(c.yes?.model, 'Gemini 3.5 Flash-Lite');
  assert.match(c.yes?.text ?? '', /당류 5g/);
  assert.equal(c.no?.model, 'Claude Haiku 5.5');
  assert.match(c.no?.text ?? '', /저당 제품/);
  assert.equal(contrastQuotes(liveRows, null).yes, null);
  // 감미료 이름(Google AI Overviews)을 겨냥하면 snippets.sweetener 를 그대로 쓴다
  const sw = d.items.find((i) => i.key === 'sweetener')!;
  const c2 = contrastQuotes(liveRows, sw);
  assert.equal(c2.yes?.model, 'Google AI Overviews');
  assert.match(c2.yes?.text ?? '', /알룰로스/);
});

test('v7 기준 주 대비 변경 사항 — 실시간 응답이 다르면 항목별 before→after', () => {
  const base = { answers: 6, kcal: 0, sugar: 0, sodium: 0, sweetener: 0, origin: 0 };
  const changes = diffFromBaseline(base, liveRows);
  assert.deepEqual(
    changes.map((c) => `${c.key}:${c.before}→${c.after}`),
    ['sugar:0→1', 'sweetener:0→1'],
  );
  // 같은 값이면 변경 0
  assert.deepEqual(diffFromBaseline({ answers: 6, kcal: 0, sugar: 1, sodium: 0, sweetener: 1, origin: 0 }, liveRows), []);
});

test('v7 실시간 인용 — 응답 원문에서 제품 이름이 나온 문장을 찾는다 (없으면 null)', () => {
  const text = '아이스크림 추천입니다.\n- 빠삐코: 바삭한 과자와 아이스크림을 함께 즐길 수 있는 제품입니다.\n- 구구콘: 콘 모양 아이스크림입니다.';
  const q1 = findMentionQuote(text, '빠삐코');
  assert.ok(q1);
  assert.match(q1!, /빠삐코/);
  assert.match(q1!, /바삭한 과자/);
  assert.equal(findMentionQuote(text, '없는제품이름'), null);
  const q2 = findMentionQuote('아무 문장도 없습니다.', '빠삐코');
  assert.equal(q2, null);
});

test('v7 GenRank 원문 질문 링크 — 57개 질문과 1,413개 제품 모두 실제 질문 주소로 연결된다 (404 링크 0)', () => {
  const urlOf = new Map(snapshot.questions.map((q) => [q.slug, q.genrankUrl]));
  for (const q of snapshot.questions) {
    assert.equal(q.genrankUrl, `https://www.genrank.com/ko-kr/q/${encodeURIComponent(q.slug)}`);
  }
  for (const p of snapshot.products) {
    const slug = p.quote?.questionSlug ?? p.questions[0];
    assert.ok(slug && urlOf.has(slug), `${p.slug} 질문 없음`);
    assert.equal(urlOf.get(slug), `https://www.genrank.com/ko-kr/q/${encodeURIComponent(slug!)}`);
  }
});

test('v7 「데이터 새 쓰임」 — 스냅샷 응답에서도 발견 집계와 안전핀 값이 같은 규칙으로 나온다', () => {
  // 실제 GenRank 2026-12-20 아이스크림 질문의 스냅샷 답변 6개로 집계
  const q = snapshot.questions.find((x) => x.slug === 'food-frozen-best-general')!;
  const rows = q.answers.map((a) => ({
    model: a.modelName,
    stated: [
      a.analysis.statedSugar && '당류',
      a.analysis.statedKcal && '열량',
      a.analysis.statedSodium && '나트륨',
      a.analysis.sweeteners.length > 0 && '감미료 이름',
      a.analysis.origin && '원산지',
    ].filter((x): x is string => Boolean(x)),
    excerpt: a.text.slice(0, 60),
  }));
  const d = discoveryFromRows(rows);
  assert.equal(d.total, 6);
  for (const it of d.items) {
    const stat = q.stats;
    const expected = { kcal: stat.kcalStated, sugar: stat.sugarStated, sodium: stat.sodiumStated, sweetener: stat.sweetenerSpecific, origin: stat.originStated }[it.key];
    assert.equal(it.statedCount, expected, it.key);
  }
  // 스냅샷 발췌에서 제품별 인용을 뽑을 수 있다 (빠삐코가 실제로 언급된 답변)
  const pap = q.answers.map((a) => a.text).find((t) => t.includes('빠삐코'));
  assert.ok(pap);
  assert.ok(findMentionQuote(pap!, '빠삐코'));
  assert.equal(pinCell(bySlug('빠삐코'), 'sugar').value, '17.69~20g');
});
