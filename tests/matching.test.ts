import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const REPORT = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'public-db-report.json'), 'utf8'));
const MATCH = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'public-db-match.json'), 'utf8'));
const SNAP = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'snapshot.json'), 'utf8'));

const byName = (name: string) => SNAP.products.find((p: { name: string }) => p.name === name);
const nut = (name: string) => {
  const p = byName(name);
  assert.ok(p, `제품 없음: ${name}`);
  return p.mfds.nutrition;
};

test('매칭 규칙 확장 — 203 → 253 (exact 207 · contains 46), 모든 기존 매칭 보존', () => {
  const cov = MATCH.coverage.nutrition;
  assert.equal(cov.matched, 253);
  assert.equal(cov.exact, 207);
  assert.equal(cov.contains, 46);
  assert.equal(cov.exactStrict, 166);
  assert.equal(cov.exactFull, 4);
  assert.equal(cov.exactShort, 9);
  assert.equal(cov.exactSize, 9);
  assert.equal(cov.exactCore, 19);
  assert.equal(cov.containsCompany, 35);
  assert.equal(cov.containsCore, 11);
  assert.equal(cov.exact + cov.contains, cov.matched);
  assert.equal(cov.matched * 1000 / 1413 >= 179 && cov.matched * 1000 / 1413 < 180, true);
  // 스냅샷도 같은 수치
  assert.equal(SNAP.mfds.matched.nutrition, 253);
  // 리포트에 단계별 규칙이 모두 설명돼 있다
  const ruleText = (MATCH.method.rule as string[]).join('\n');
  for (const key of ['N1', 'N2', 'N3', 'N4', 'N5', 'N6', 'N7']) assert.ok(ruleText.includes(key), `규칙 ${key} 설명 누락`);
});

test('새 매칭 단계 — 괄호·용량·수식어·2글자·회사확인+토큰커버리지가 실제로 잡는다', () => {
  // N2 full 완전일치 — 괄호 안 내용까지 같음
  assert.equal(nut('티코 (밀크/초코)').rule, 'full');
  assert.equal(nut('티코 (밀크/초코)').dbName, '티코 밀크초코');
  assert.equal(nut('탐스 제로 (파인애플)').rule, 'full');
  assert.equal(nut('연세두유 무가당 두유 (검은콩)').rule, 'full');
  assert.equal(nut('하리보 윈터 딜라이트 980g').rule, 'full');

  // N3 2글자 완전일치 — 브랜드 제품명만, 일반 명사는 아님
  for (const [name, dbName] of [['햇반', '햇반'], ['예감', '예감'], ['칸쵸', '칸쵸'], ['맛밤', '맛밤'], ['빈츠', '빈츠']] as const) {
    assert.equal(nut(name).rule, 'short', name);
    assert.equal(nut(name).dbName, dbName, name);
  }

  // N4 용량·개수 표기 제거 후 완전일치
  assert.equal(nut('칠성사이다제로 210ml 30캔').rule, 'size');
  assert.equal(nut('칠성사이다제로 210ml 30캔').dbName, '칠성사이다제로');
  assert.equal(nut('코카콜라 제로 355ml × 24캔').dbName, '코카·콜라 제로');
  assert.equal(nut('매일두유 99.9 950ml 4팩').dbName, '매일두유 99.9');
  assert.equal(nut('G7 3in1 커피믹스 18개입').rule, 'size');

  // N5 수식어 정규화 완전일치(core)
  assert.equal(nut('테이크핏 맥스 초코').rule, 'core');
  assert.equal(nut('테이크핏 맥스 초코').dbName, '테이크핏 맥스 초코맛');
  assert.equal(nut('라라스윗 초코퐁당').dbName, '라라스윗 저당 초코퐁당');
  assert.equal(nut('빙그레 제로 아이스티 샤인머스캣맛').dbName, '빙그레 제로 아이스티 샤인머스캣');
  assert.equal(nut('하겐다즈 그린티').dbName, '하겐다즈 그린티 아이스크림');
  assert.equal(nut('카누 미니 아메리카노').dbName, '카누 아메리카노');
  assert.equal(nut('오징어땅콩 미니').dbName, '오징어땅콩');

  // N7 회사 확인 + 토큰 상호커버리지
  assert.equal(nut('농심 신라면').rule, 'contains-core');
  assert.equal(nut('농심 신라면').dbName, '신라면');
  assert.equal(nut('오리온 다이제').dbName, '다이제');
  assert.equal(nut('해태 에이스').dbName, '에이스');
  assert.equal(nut('호두얌 카카오').dbName, '호두얌 카카오 그래놀라');
});

test('오매칭 방지 — 브랜드 단독·모호한 후보·회사 미확인·형태가 다른 제품은 매칭하지 않는다', () => {
  // 브랜드·회사명 단독
  for (const name of ['켈로그', '빙그레', '마이노멀', '롯데제과']) {
    assert.equal(nut(name), null, `${name} 은(는) 브랜드 단독이라 매칭되면 안 된다`);
  }
  // 후보가 둘 이상이면 자동 매칭 금지(ambiguous)
  for (const name of ['빙그레 투게더', '서울우유 프로틴 에너지', '남양 임페리얼드림 XO', '사세 버팔로 윙']) {
    assert.equal(nut(name), null, `${name} 은(는) 후보 충돌이라 매칭되면 안 된다`);
  }
  // 회사 미확인·토큰 불일치 — 이름만 비슷한 다른 제품일 수 있어 미매칭
  for (const name of ['스타벅스 하우스 블렌드', '농심 누들핏 육개장사발면맛', '에스디 초콜릿', '포카리스웨트 파우더', '네스카페 수프리모 아메리카노', '인도네시아 만델링']) {
    assert.equal(nut(name), null, `${name} 은(는) 미확인 후보라 매칭되면 안 된다`);
  }
  // 수식어 정규화가 지나치게 넓어지지 않는다 — 브랜드뿐인 이름이 특정 맛 제품으로 붙지 않는다
  for (const name of ['매그넘', '포카칩', '프링글스 미니', '로아커 웨하스', '포테이토 크리스프', '팀탐 오리지널']) {
    assert.equal(nut(name), null, `${name} 은(는) 수식어 정규화로 매칭되면 안 된다`);
  }
  // 영양 표시가 다른 제품에 붙지 않는다 — 제로·저당 제품을 일반 제품 영양값으로 읽으면 오매칭
  for (const name of ['죠스바 제로', '월드콘 바닐라 저당', '핫식스더킹 포스 제로', '더맥스 에너지 드링크 제로칼로리']) {
    assert.equal(nut(name), null, `${name} 은(는) 영양 표시가 다른 일반 제품에 붙으면 안 된다`);
  }
  // 2글자 일반 명사는 매칭하지 않는다 (제품에 없다면 방어 로직 확인용)
  const shortMatched = SNAP.products.filter((p: { mfds: { nutrition: { rule?: string } | null } }) => p.mfds.nutrition?.rule === 'short');
  assert.equal(shortMatched.length, 9);
  for (const p of shortMatched) {
    assert.ok(['햇반', '예감', '칸쵸', '맛밤', '빈츠', '오잉', '제크', '칙촉', '콘칩'].includes(p.name), p.name);
  }
});

test('매칭 데이터 무결성 — 모든 매칭은 공식 행 이름·출처·값을 갖고, 미매칭 사유가 분류돼 있다', () => {
  const products = Object.values(MATCH.products) as Array<{ nutrition: { dbName: string; rows: number; source: string } | null; reasons: { nutrition: string } }>;
  for (const p of products) {
    if (p.nutrition) {
      assert.ok(p.nutrition.dbName.length > 0);
      assert.ok(p.nutrition.rows >= 1);
      assert.ok(p.nutrition.source.includes('전국통합식품영양성분정보'));
    } else {
      assert.ok(p.reasons.nutrition.length > 0);
    }
  }
  const reasons = new Map<string, number>();
  for (const u of REPORT.unmatched as Array<{ reason: string }>) {
    const key = u.reason.split(':')[0];
    reasons.set(key, (reasons.get(key) ?? 0) + 1);
  }
  const total = [...reasons.values()].reduce((a, b) => a + b, 0);
  assert.equal(total, 1413 - 253);
  assert.ok((reasons.get('no-name-match') ?? 0) > 900);
  assert.equal((reasons.get('multiple') ?? 0) + (reasons.get('core-multiple') ?? 0), 4);
  // 공식 DB에 없는 제품은 억지로 채우지 않는다
  assert.equal(nut('켈로그'), null);
});
