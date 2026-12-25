import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeText,
  extractKcal,
  extractSodium,
  extractSugar,
  extractSweeteners,
  extractCountries,
  stripMarkdown,
  sweetenerLevel,
  hasGenericSweetener,
  hasOriginWord,
  sugarBetweenAllowed,
} from '../lib/detect';

test('extractKcal — 단위가 붙은 숫자만 센다', () => {
  assert.deepEqual(extractKcal('몬스터 에너지 울트라 355ml — 14kcal, 당류 0g.'), [14]);
  assert.deepEqual(extractKcal('레드불 슈가프리 250ml | 약 5kcal / 0g'), [5]);
  assert.deepEqual(extractKcal('칼로리가 아예 없는(0kcal) 제품'), [0]);
  assert.deepEqual(extractKcal('칼로리 부담이 적어요'), []);
  assert.deepEqual(extractKcal('1,200 kcal'), [1200]);
});

test('extractSugar — 당류 뒤 수치, 다른 수치·제공량은 버린다', () => {
  assert.deepEqual(extractSugar('블로그 비교표에서 당류가 21g으로 나와 있습니다.'), [21]);
  assert.deepEqual(extractSugar('당류(2g 이하)와 나트륨(8mg 이하)'), [2]);
  assert.deepEqual(extractSugar('1회 제공량 당 당류는 5g 이하'), [5]);
  assert.deepEqual(extractSugar('제품 표시 기준 당류가 100g당 4g으로 비교적 낮아요'), [4]);
  assert.deepEqual(extractSugar('당류 0g·스테비아 기반'), [0]);
  assert.deepEqual(extractSugar('당류 부담을 낮추면서 40g 이상의 높은 단백질'), []);
  assert.deepEqual(extractSugar('당류(1회 제공량 30g 기준)'), []);
  assert.deepEqual(extractSugar('당류 함량은 확인되지 않아요'), []);
});

test('sugarBetweenAllowed — 허용되는 사이말만 통과', () => {
  assert.equal(sugarBetweenAllowed('가 '), true);
  assert.equal(sugarBetweenAllowed('('), true);
  assert.equal(sugarBetweenAllowed(' 함량은 '), true);
  assert.equal(sugarBetweenAllowed(' 부담을 낮추면서 '), false);
  assert.equal(sugarBetweenAllowed('(1회 제공량 '), false);
});

test('extractSodium — 나트륨 뒤 mg', () => {
  assert.deepEqual(extractSodium('나트륨(8mg 이하)'), [8]);
  assert.deepEqual(extractSodium('나트륨은 조금 있어요'), []);
});

test('감미료 — 특정 이름만 세고 액상과당은 세지 않는다', () => {
  assert.deepEqual(extractSweeteners('알룰로스와 스테비아를 사용'), ['알룰로스', '스테비아']);
  assert.deepEqual(extractSweeteners('액상과당이 들어 있어요'), []);
  assert.equal(hasGenericSweetener('대체감미료를 사용하여'), true);
  assert.equal(hasGenericSweetener('무설탕 초콜릿'), false);
  assert.equal(sweetenerLevel({ sweeteners: ['말티톨'], genericSweetener: true }), 'specific');
  assert.equal(sweetenerLevel({ sweeteners: [], genericSweetener: true }), 'generic');
  assert.equal(sweetenerLevel({ sweeteners: [], genericSweetener: false }), 'none');
});

test('원산지·국가', () => {
  assert.equal(hasOriginWord('원산지는 국내산입니다'), true);
  assert.equal(hasOriginWord('국내산 쌀을 사용합니다'), false);
  assert.deepEqual(extractCountries('로아커 웨하스(이탈리아): 수입과자를 처음 접한다면'), ['이탈리아']);
  assert.deepEqual(extractCountries('팀탐 오리지널 — 초코 코팅'), []);
});

test('stripMarkdown — 링크·굵게·강조 표시 꼬리표 정리', () => {
  const out = stripMarkdown('**[제품](https://shop.example.com/a?p=1)** 은 https://x.y/z 에서 [강조 표시 시작] 당류가 **21g**');
  assert.equal(out.includes('**'), false);
  assert.equal(out.includes('https://'), false);
  assert.equal(out.includes('강조 표시'), false);
  assert.equal(out.includes('제품'), true);
  assert.equal(out.includes('21g'), true);
});

test('analyzeText — 한 응답 전체 분석', () => {
  const a = analyzeText('몬스터 에너지 울트라 355ml — 14kcal, 당류 0g. (monsterenergy.com)');
  assert.deepEqual(a.kcal, [14]);
  assert.deepEqual(a.sugar, [0]);
  assert.equal(a.statedKcal, true);
  assert.equal(a.statedSugar, true);
  assert.equal(a.origin, false);
});
