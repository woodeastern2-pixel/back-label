import test from 'node:test';
import assert from 'node:assert/strict';
import { sugarCubes, GRAMS_PER_SUGAR_CUBE } from '../lib/sugar';
import { matchProductName, normalizeProductName, matchCoverage } from '../lib/match';
import { slugifyProductName, uniqueSlug, productPath, questionPath, decodeSlugParam, genrankQuestionUrl } from '../lib/slug';
import { buildIcs, icsEscape } from '../lib/ics';
import { measurementFreshness, addDays } from '../lib/freshness';
import { buildShareCardModel } from '../lib/shareCard';
import { snapshot } from '../lib/snapshot';
import { rangeText, nutritionOriginText, nutritionSummaryText, dbHitCount } from '../lib/publicDb';

test('각설탕 환산 — 1개 = 3g', () => {
  assert.equal(GRAMS_PER_SUGAR_CUBE, 3);
  const c21 = sugarCubes(21);
  assert.equal(c21?.displayCubes, 7);
  assert.equal(c21?.blocks, 7);
  assert.equal(c21?.label, '각설탕 7개 분량');
  const c45 = sugarCubes(4.5);
  assert.equal(c45?.displayCubes, 1.5);
  assert.equal(c45?.blocks, 2);
  assert.equal(c45?.label, '각설탕 1.5개 분량');
  const c18 = sugarCubes(1.8);
  assert.equal(c18?.displayCubes, 0.5);
  assert.equal(c18?.blocks, 1);
  const c0 = sugarCubes(0);
  assert.equal(c0?.blocks, 0);
  assert.equal(c0?.label, '각설탕 0개');
  assert.equal(sugarCubes(null), null);
  assert.equal(sugarCubes(undefined), null);
  assert.equal(sugarCubes(Number.NaN), null);
  // 아주 큰 값은 블록을 20개로 제한
  assert.equal(sugarCubes(120)?.blocks, 20);
});

test('이름 매칭 — 정규화·포함 관계, 짧은 브랜드는 거부', () => {
  assert.equal(normalizeProductName('비비고 - 우리아이 한입 백김치 (270g)'), '비비고우리아이한입백김치');
  assert.equal(matchProductName('요미요미 유기농쌀과자 초록 1단계', '요미요미 유기농 쌀과자 초록 1단계').matched, true);
  assert.equal(matchProductName('요미요미 유기농쌀과자 초록 2단계', '요미요미 유기농 쌀과자 초록 1단계').matched, false);
  assert.equal(matchProductName('메로나', '메로나').matched, true);
  assert.equal(matchProductName('빙그레', '메로나').matched, false);
  assert.equal(matchProductName('빙그레 딥앤로우 크런치초코', '딥앤로우').matched, false); // 4자 미만
  assert.equal(matchProductName('로아커 웨하스', '로아커 웨하스 헤이즐넛').matched, true);
  assert.equal(matchProductName('ab', 'abc').matched, false);
  const cov = matchCoverage(15, 502, 0);
  assert.equal(cov.ratePct, 0);
  assert.equal(matchCoverage(15, 502, 1).ratePct, 0.2);
});

test('제품 slug — 한글·기호 처리와 URL 인코딩 왕복', () => {
  assert.equal(slugifyProductName('켈로그'), '켈로그');
  assert.equal(slugifyProductName('비비고 - 우리아이 한입 백김치'), '비비고-우리아이-한입-백김치');
  assert.equal(slugifyProductName('Win2 해피무 초코·버터맛 쿠키'), 'win2-해피무-초코-버터맛-쿠키');
  assert.equal(slugifyProductName('  (Loacker)  로아커 '), 'loacker-로아커');
  assert.equal(slugifyProductName(''), 'product');
  const taken = new Set<string>();
  assert.equal(uniqueSlug('켈로그', taken), '켈로그');
  assert.equal(uniqueSlug('켈로그', taken), '켈로그-2');
  assert.equal(uniqueSlug('켈로그', taken), '켈로그-3');
  const p = productPath('비비고 - 우리아이 한입 백김치');
  assert.equal(p, '/p/' + encodeURIComponent('비비고 - 우리아이 한입 백김치'));
  assert.equal(decodeSlugParam(encodeURIComponent('켈로그')), '켈로그');
  assert.equal(decodeSlugParam('%E0%A4%A'), '%E0%A4%A'); // 깨진 인코딩도 던지지 않는다
  assert.equal(questionPath('food-breakfast-best-general'), '/q/food-breakfast-best-general');
  assert.equal(genrankQuestionUrl('food-breakfast-best-general'), 'https://www.genrank.com/ko-kr/q/food-breakfast-best-general');
  assert.equal(genrankQuestionUrl('아이 질문'), 'https://www.genrank.com/ko-kr/q/%EC%95%84%EC%9D%B4%20%EC%A7%88%EB%AC%B8');
});

test('ICS — 주간 리마인더 형식 (CRLF·KST·RRULE·이스케이프)', () => {
  const ics = buildIcs({
    names: ['켈로그', '포스트 그래놀라, 저당'],
    url: 'https://back-label.amplifyapp.com/p/%EC%BC%88%EB%A1%9C%EA%B7%B8',
    nextDate: '2026-12-27',
    generatedAt: new Date('2026-12-24T08:00:00Z'),
    titleSuffix: '켈로그',
  });
  assert.ok(ics.includes('\r\n'));
  assert.equal(ics.replace(/\r\n/g, '').includes('\n'), false);
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'));
  assert.ok(ics.trimEnd().endsWith('END:VCALENDAR'));
  assert.ok(ics.includes('DTSTART;TZID=Asia/Seoul:20261227T090000'));
  assert.ok(ics.includes('DTEND;TZID=Asia/Seoul:20261227T093000'));
  assert.ok(ics.includes('RRULE:FREQ=WEEKLY;BYDAY=SU'));
  assert.ok(ics.includes('DTSTAMP:20261224T080000Z'));
  assert.ok(ics.includes('UID:back-label-20261227@back-label.local'));
  assert.ok(ics.includes('BEGIN:VALARM'));
  assert.ok(ics.includes('TRIGGER:-PT30M'));
  assert.ok(ics.includes('SUMMARY:뒷면 스티커 — GenRank 새 측정 확인 (켈로그)'));
  assert.ok(ics.includes('포스트 그래놀라\\, 저당'));
  assert.equal(icsEscape('a,b;c\\d\ne'), 'a\\,b\\;c\\\\d\\ne');
  // 접기: 모든 줄이 75옥텟(바이트) 이하
  const enc = new TextEncoder();
  for (const line of ics.split('\r\n')) assert.ok(enc.encode(line).length <= 75, line);
});

test('측정 주 갱신 판정 — 최신 주 vs 지난 자료', () => {
  assert.equal(addDays('2026-12-20', 7), '2026-12-27');
  const now = measurementFreshness('2026-12-20', '2026-12-24');
  assert.equal(now.status, 'current');
  assert.equal(now.nextWeek, '2026-12-27');
  assert.ok(now.message.includes('최신 측정 주 2026-12-20'));
  const stale = measurementFreshness('2026-12-20', '2026-12-28');
  assert.equal(stale.status, 'stale');
  assert.ok(stale.message.includes('지난 자료(2026-12-20)'));
  assert.equal(measurementFreshness('2026-12-20', '2026-12-27').status, 'stale');
});

test('공유 PNG 모델 — 앞면 vs 뒷면 3줄 대조 + 각설탕', () => {
  const ketolog = snapshot.products.find((p) => p.name === '켈로그')!;
  const m = buildShareCardModel(ketolog, snapshot.meta.measuredWeek);
  assert.equal(m.productName, '켈로그');
  assert.equal(m.rows.length, 3);
  assert.deepEqual(m.rows.map((r) => r.label), ['열량', '당류', '원산지']);
  const sugarRow = m.rows[1];
  assert.equal(sugarRow.ai, '21g');
  assert.equal(sugarRow.aiMark, '기재됨');
  assert.equal(sugarRow.db, '미확인');
  assert.equal(sugarRow.dbMark, '미확인');
  assert.equal(m.rows[0].ai, '답변에 없음');
  assert.equal(m.rows[0].aiMark, '누락');
  assert.equal(m.rows[2].aiMark, '누락');
  assert.ok(m.sugarLine?.includes('각설탕 7개 분량'));
  assert.equal(m.sugar?.blocks, 7);
  assert.equal(m.badge, 'AI가 뺀 칸: 열량 · 원산지 · 감미료');
  assert.ok(m.notice.includes('안전 보증이 아닙니다'));
  assert.equal(m.measuredWeek, '2026-12-20');

  const monster = snapshot.products.find((p) => p.name === '몬스터 에너지 울트라')!;
  const mm = buildShareCardModel(monster, snapshot.meta.measuredWeek);
  assert.equal(mm.rows[0].ai, '14kcal');
  assert.equal(mm.rows[0].aiMark, '기재됨');
  assert.equal(mm.rows[1].ai, '0g');
  // 공개 DB 이름이 일치하면 공식 수치와 ‘확인’ 표시
  assert.equal(mm.rows[0].db, '4kcal');
  assert.equal(mm.rows[0].dbMark, '확인');
  assert.equal(mm.rows[1].db, '0g');
  assert.equal(mm.rows[1].dbMark, '확인');
  assert.ok(mm.mfdsLine.includes('영양성분'));
  assert.equal(mm.badge, 'AI가 뺀 칸: 원산지 · 감미료');
  assert.ok(mm.sugarLine?.includes('각설탕 0개'));

  // 범위·원산지·요약 헬퍼
  assert.equal(rangeText({ min: 333, max: 333 }, 'kcal'), '333kcal');
  assert.equal(rangeText({ min: 136, max: 370 }, 'kcal'), '136~370kcal');
  assert.equal(rangeText(null, 'g'), null);
  const haribo = snapshot.products.find((p) => p.name === '하리보 골드베렌')!;
  assert.equal(nutritionOriginText(haribo.mfds.nutrition), '튀르키예·독일');
  assert.equal(nutritionOriginText(monster.mfds.nutrition), '수입 아님(N)');
  assert.equal(nutritionSummaryText(monster.mfds.nutrition), '열량 4kcal · 당류 0g · 나트륨 77mg');
  assert.ok(dbHitCount(monster.mfds) >= 1);
  assert.equal(dbHitCount(ketolog.mfds), 0);
});
