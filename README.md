# 뒷면 스티커 — v10.0 「AI 6곳, 어떤 아이스크림을 말했을까?」

**AI 6곳, 어떤 아이스크림을 말했을까?** GenRank.com API v2의 2026-12-27 판(방법론 7.3) 판별 JSON이 첫 화면을 직접 만듭니다. 아이들 간식 아이스크림 질문(https://www.genrank.com/ko-kr/q/food-frozen-best-general)의 AI 6곳 답변에 이름이 나온 제품 엔티티 **24개(25회 언급)**를 판별 JSON에서 다시 세어, **「이 질문에서 AI가 말한 24개 중 3개를 먼저 보여 드려요」(이름 일치 2 · 최다 언급 묶음 1)**와 **「나머지 21개 모두 보기」**로 24개 전체 목록을 보여 줍니다. 먼저 보여 줄 3개 — **라라스윗 저당 멜론바**(6곳 중 1곳 · Claude Haiku 5.5만) · **구구콘**(6곳 중 1곳 · Naver AI Tab만) · **상하목장 얼려먹는 아이스크림 (밀크 / 초코)**(6곳 중 2곳 · Google AI Overviews·Naver AI Tab) — 는 점 6개(모델명 라벨·aria-label, 응답 실패·누락 구분)와 식약처 공개 DB 당류·열량(**100ml당 · 포장 1개 분량 아님**)으로 보여 주고, 맛을 묶은 상하목장은 중립색 배지 「두 맛 묶음 · 확인 필요」 + 「두 맛을 묶어 말했어요. 포장에서 맛을 확인해 주세요」 + **뒷면 찍기 / 맛별 검색** 버튼만 둡니다(숫자 합산 0). 카드를 누르면 「AI 답변 원문이에요. 당알코올·건강 관련 주장은 확인하지 않았어요.」 경고 바로 아래 완전한 문장 발췌(없으면 「관련 원문 발췌 없음」) · 인용 도메인(중복 제거) · 영양표 · **내 목록 담기** · **비교 담기**가 펼쳐집니다. 상단 **간식 카테고리 칩**(아이스크림·과자·젤리·과일주스·떡뻥·쌀과자·저당 아이스크림)은 데이터가 실제로 있는 GenRank 질문으로 바뀌며(과자 등은 2026-12-20 판 스냅샷 · 방법론 7.2), 질문마다 엔티티 수·상위 후보·식약처 정확 일치·나머지 전체가 다시 계산됩니다. 「비교 담기」(최대 2개) → `/compare`에서 같은 기준량(100ml/100g)일 때만 당류·열량·나트륨 막대 비교(기준이 다르면 「기준 다름」으로 환산하지 않음), **「내 아이 기준」**(localStorage: 당류 기준선·무·저당 관심·피할 재료 메모)은 카드·비교 화면 하이라이트만 하고 원재료·알레르기는 「포장 확인」으로 둡니다. 출처: GenRank.com · 식약처 DB 기준일 2026-12-23.

## 바로 실행 (Node.js 24.24.0 · npm 11.21.3, engines >=20.9.0)

```sh
npm ci
npm test
npm run build
npm start
# → http://localhost:3000
```

`GENRANK_API_KEY`는 서버 환경변수 전용(선택)입니다. 홈·간식 카테고리(`/c/{key}`)·`/compare`는 `dynamic = 'force-static'`으로 빌드 시 배포 포함 **2026-12-27 판별 JSON**(`data/v9-editions/2026-12-27/`)과 `data/snapshot.json`(식약처 공개 DB · 간식 카테고리 2026-12-20 스냅샷)으로 정적 생성됩니다 — **실시간 API 재호출·자동 갱신은 하지 않습니다.** 빈 clone 실행 로그: [`docs/run-log-v10.txt`](docs/run-log-v10.txt). 타입 검사 `npm run typecheck` · v10 검증 `npm run verify:v10`.

## GenRank API v2 호출 계약 (최상단 표)

서버는 아래 `GET https://www.genrank.com/api/v2/...`만 호출합니다. 키(`Authorization: Bearer <GENRANK_API_KEY>`)는 서버 런타임 전용이며 브라우저로 나가지 않습니다. `language=ko` 고정, `week`를 생략하면 GenRank가 가장 최근에 측정을 끝낸 주를 돌려줍니다.

| 화면 · 내부 route | 호출하는 GenRank API v2 (GET) | 캐시 키(판별) | 실패 · 한도 폴백 |
| --- | --- | --- | --- |
| ⓘ 노출 순위 예시(빠삐코 96위/556) · `app/api/genrank/entity/[slug]` | `GET https://www.genrank.com/api/v2/entities/{id}/overview?language=ko` | `v9-edition-1\|ko\|national\|entity-overview\|/entities/{id}/overview\|language=ko\|2026-12-27\|7.3\|roster-independent` | 무키·429·503·stale·schema 오류 → 날짜 찍힌 2026-12-27 판 → 없으면 `matched:false`(비슷한 이름 자동 연결 없음) |
| 첫 화면 카드 3개(언급·모델·원문·인용) · `app/api/genrank/[slug]` | `GET https://www.genrank.com/api/v2/questions/{slug}/results?language=ko` | `v9-edition-1\|ko\|national\|question-results\|/questions/{slug}/results\|language=ko\|2026-12-27\|7.3\|c37012c9` | 무키·429·503·stale·schema 오류·이전 주 → 마지막 정상 API 판 → 12-20 스냅샷(`data/snapshot.json`) |
| 질문별 4주 history | `GET https://www.genrank.com/api/v2/questions/{slug}/history?language=ko&entity={id}&weeks=4` | `...\|question-history\|/questions/{slug}/history\|entity={id}&language=ko&weeks=4\|...` | 같은 폴백(없는 정보는 미확인) |
| 제품별 history | `GET https://www.genrank.com/api/v2/entities/{id}/history?language=ko&weeks=4` | `...\|entity-history\|/entities/{id}/history\|language=ko&weeks=4\|...` | 같은 폴백 |
| 제품 ID 확인 | `GET https://www.genrank.com/api/v2/entities/search?q={name}&language=ko` | `...\|entity-search\|/entities/search\|language=ko&q={name}\|...` | `exact`·확인된 alias 완전일치만 확정. sound·semantic·부분 `name`은 자동 연결 금지 |
| 완료판 감지 · 배치 갱신 | `GET https://www.genrank.com/api/v2/runs?language=ko` | `...\|runs\|/runs\|language=ko\|...` | 00시 발행을 단정하지 않고 실제 `completed` 판만 인정 |
| (P1) 카테고리 인용 분석 | `GET https://www.genrank.com/api/v2/categories/{key}/citations?language=ko&week=YYYY-MM-DD` | `...\|-\|/categories/{key}/citations\|language=ko&week=...\|...` | 별도 distinct answer 분석 — v9.1 하단 뉴스는 `/results` citations로 직접 계산 |

```http
GET https://www.genrank.com/api/v2/questions/food-frozen-best-general/results?language=ko
Authorization: Bearer <서버 환경변수 GENRANK_API_KEY>
Accept: application/json
```

- **판별 캐시 키**: `schema\|language\|scope\|kind\|path\|params\|week\|methodology\|rosterHash` (구분자 `|`, `v9-edition-1|ko|national|…`). 응답의 `models[].model_id`를 정렬해 만든 `rosterHash`가 6모델 판(`c37012c9`)과 8모델 판을 다른 판으로 갈라 놓습니다. `cells_4w`는 파서에만 보존하고 의미 검증 전에는 화면·브라우저 응답에 내보내지 않습니다.
- **쿼터 안전 가드**: GenRank 발급 한도 10/분·100/일·1,000/월 안쪽의 앱 상한 **8/분 · 80/일 · 800/월**(`DEFAULT_QUOTA`). 서버가 `x-ratelimit-remaining-*` 헤더를 주면 그쪽을 우선합니다. **방문자 요청은 캐시 우선**(배포 포함 판이 현재 주면 업스트림 0회), 같은 키 동시 요청은 singleflight로 업스트림 1회, 강제 갱신은 `refresh()`(배치·주간)만. 12-27 판 구축에 쓴 실측 호출은 4콜뿐입니다.
- **실패·한도 폴백**: `429`·`503` `Retry-After` 동안 전체 일시 정지 · `X-GenRank-Stale` 응답 거부 · `ETag`/`If-None-Match` **304**면 저장된 판 유지 · 잘못된 `schema`/이전 주는 거부 → **사유를 붙여 날짜 찍힌 마지막 API 판**(`data/v9-editions/2026-12-27/`, `capturedAt 2026-12-29T00:41:00+09:00`) → 없으면 **12-20 스냅샷**. 검증을 통과한 판만 저장소를 원자적으로 교체합니다.
- **내부 route**: `GET /api/genrank/{slug}`(기존 응답에 `modelId`·`status`·`citations`·`candidates`·`entityRanks`·`methodology`·`roster`·`failed` 추가, 원문 전체 `text`·`cells4w`는 미전송) · `GET /api/genrank/entity/{slug}`(아이스크림 노출 순위·추이) · `GET /api/og?type=v9`(v9.1 공유 PNG 1200×630 — 질문 한 줄·제품 3개·점 6개·핵심 숫자, 옛 `&model=` 파라미터도 정상 응답). 등록하지 않은 질문·제품은 외부 호출 없이 404입니다.

## 증빙 표 (v10.0 — 1클릭 진입)

| 증빙 | 값 · 링크 |
| --- | --- |
| 첫 화면 | 질문 한 줄 `AI 6곳, 어떤 아이스크림을 말했을까?` · `AI가 말한 횟수예요. 건강 순위는 아니에요.` · `ⓘ 자세히`(부모용 3줄 요약 → 출처·판·방법론·한계·뉴스) · 간식 카테고리 칩 6개 |
| 카드 구획 | `이 질문에서 AI가 말한 24개 중 3개를 먼저 보여 드려요` · `이름 일치 2 · 최다 언급 묶음 1 · GenRank 판 2026-12-27 · 방법론 7.3` · `나머지 21개 모두 보기 →`(전체 24행 목록 · 3행 「위 카드」 표시) |
| 카드 1 | **라라스윗 저당 멜론바** · **6곳 중 1곳** `●○○○○○`(Claude Haiku 5.5만 · 답변에서 5번째 소개) · 식약처 공개 DB exact(2026-12-23 · 100ml당 · 포장 1개 분량 아님): 당류 **4.29 g** · 열량 **143 kcal** · 나트륨 **79 mg** |
| 카드 2 | **구구콘** · **6곳 중 1곳** `○○○○●○`(Naver AI Tab만 · 4번째 소개) · 식약처 공개 DB exact(100ml당 · 행 2건 값 달라 범위): 당류 **11.88~12.12 g** · 열량 **188~191 kcal** · 나트륨 **31~36 mg** |
| 카드 3 | **상하목장 얼려먹는 아이스크림 (밀크 / 초코)** · **6곳 중 2곳** `○○○●●○`(Google AI Overviews·Naver AI Tab) · 중립 배지 「두 맛 묶음 · 확인 필요」 · 「두 맛을 묶어 말했어요. 포장에서 맛을 확인해 주세요」 · **뒷면 찍기** / **맛별 검색** · 숫자 합산 0 |
| 카드 펼침 | 「AI 답변 원문이에요. 당알코올·건강 관련 주장은 확인하지 않았어요.」 → 완전한 문장 발췌(원문 부분 문자열 · 없으면 「관련 원문 발췌 없음」) · 인용 도메인 중복 제거(Claude 답변 4건 → esquirekorea.co.kr · v.daum.net · m.news.nate.com) · 등장 순번 ≠ 선호 · 식약처 영양표 · `100ml당 · 포장 1개 분량 아님` · `내 목록에 담기` · `비교 담기` |
| 간식 카테고리 | `/c/snack`(과자 · 49개 · 이름 일치 8개 중 많이 언급된 순 3 · 2026-12-20 판·7.2) · `/c/jelly`(젤리 · 41개) · `/c/juice`(과일주스 · 31개) · `/c/rice-snack`(떡뻥·쌀과자 · 30개) · `/c/low-sugar`(저당 아이스크림 · 43개) · `/c/icecream`(홈과 같은 12-27 판) — 모두 `data/snapshot.json`의 실제 질문 |
| 비교 | `/compare` — `비교 담기` 최대 2개 · 같은 기준량일 때만 당류·열량·나트륨 막대 · 기준 다르면 「기준 다름」 · 정확 일치 없으면 「포장 확인」 |
| 내 아이 기준 | localStorage(`back-label:child-profile:v1`): 당류 덜 보기+기준선(g) · 무·저당 관심 · 피할 재료 메모 → 카드·비교 화면 하이라이트(건강·품질 판정 아님), 알레르기는 「포장 확인」 |
| 내가 든 제품 찾기 | 이름 검색(1,413개 · 브라우저 안 처리 · exact 제품만 압축 영양값) → `/p/{slug}` 이동 · 검색 결과에서 `비교 담기` · `뒷면 찍기` → `/scan` |
| 뉴스 인사이트 | `아이스크림 추천 AI 답변, 인용 항목 약 10건 중 7건이 쇼핑·포털` — 인용 26건 중 쇼핑 9·포털 9 = 18건(**69.2%**) · 공공 1건(**3.8%**) · 질문 1개·2026-12-27 판 한정 (카테고리 스냅샷은 인용 유형 분류가 없어 비율을 세지 않음) |
| 공유 PNG | `/api/og?type=v9` 1200×630 — 질문 한 줄 · 제품 3개 · 점 6개 · 핵심 숫자 · 100ml당 · 포장 1개 분량 아님 |
| 테스트 · 빌드 | `npm test` **186/186** · `tsc --noEmit` 통과 · `npm run build` 정적 20페이지 · `npm run verify:v10` (15 캡처 · 대비 최소 5.98:1 · 가로 넘침 0) |
| 캡처 | `docs/screenshots-v10/v10-home-390.png` · `v10-home-390-full.png` · `v10-category-switch-390.png` · `v10-card-open-390.png` · `v10-compare-390.png` · `v10-info-open-390.png` · `v10-home-1280.png` · `v10-og.png` · `v10-all-open-390.png` · `v10-home-320.png` · `v10-noscript-390.png` |
| 제출 문서 (초안) | [`docs/submission-v10.md`](docs/submission-v10.md) — DESC1 1,527자(≤2,000) · 첫 300자 안에 원문 질문 URL |
| 출처 | [GenRank.com](https://www.genrank.com/ko-kr) · 대표 원문 https://www.genrank.com/ko-kr/q/food-frozen-best-general · 식약처 DB 기준일 2026-12-23 |

## v10에서 바꾼 것 — P0 3팩 + 수상권 승부수 (5자 회의 조건부 GO 반영)

| # | 항목 | v10 구현 |
| --- | --- | --- |
| P0-1 | 카드 선정 사실성 | 판별 JSON에서 엔티티 24개(25회 언급)를 다시 세어 「24개 중 3개」 + 「이름 일치 2 · 최다 언급 묶음 1」 + 「나머지 21개 모두 보기」(전체 24행). 숫자 옆 `100ml당 · 포장 1개 분량 아님` · AI 인용 위 경고 · 발췌 실패 시 「관련 원문 발췌 없음」(첫 문장 폴백 제거) · 상하목장 중립 배지+두 맛 안내+뒷면 찍기/맛별 검색 |
| P0-2 | 증빙 정합 | `data/evidence.json` v10.0(실제 커밋·테스트 186·정적 20페이지·라이브 `p2cywn829p`) · SiteFooter·/verify·/states v8.2/133/8956e17 잔재 0 · 날짜 3종 라벨(GenRank 판 / 방법론 / 식약처 DB 기준일) · README 최상단 API 계약 표 + force-static 사실 서술 |
| P0-3 | 생활형 마감 | 점 6개에 모델명 라벨(`Claude Haiku 5.5만`)·aria-label, 실패·누락과 미언급 분리 · ⓘ 맨 위 부모용 3줄 요약 · 구구콘 범위 숫자 두 행 · 320·195px(200% 근사) 넘침 0 · 터치 ≥44px |
| 승부수 1 | 동적 선정 엔진 | `V91_CANDIDATES` 삭제 — `assembleV10Model`이 로스터·정상 응답에서 엔티티·언급 횟수·exact·선정 3개·나머지·뉴스를 계산(6→8모델 대응, 테스트 포함) |
| 승부수 2 | 간식 카테고리 | 홈 상단 칩 6개(실제 데이터 있는 질문만) → `/c/{key}` 정적 페이지. 질문·엔티티 수·상위 후보·exact·전체 목록이 통째로 바뀜 |
| 승부수 3 | 비교·내 아이 기준 | `/compare` + 카드·검색 `비교 담기`(최대 2) · 같은 기준량 막대 · 「기준 다름」 정직 표시 · localStorage 내 아이 기준(기준선·무저당·피할 재료) 하이라이트 |
| 보존 | 기존 강점 | README API 표 · `lib/genrankApi.ts` · `lib/v9-edition-cache.ts` · `lib/entityRank.ts` · `lib/recheck.ts` · `/api/genrank/entity/[slug]`(빠삐코 96위/556) · `/p` 1,413 · `/scan` `/basket` `/facts` `/states` `/verify` · canonical/sitemap |

### v10 데이터의 정직성

- 홈은 `data/v9-editions/2026-12-27/results-food-frozen-best-general.json`(2026-12-29 00:40 KST 실측 GenRank API v2 응답 · 방법론 7.3), 간식 카테고리는 `data/snapshot.json`의 해당 질문 답변(2026-12-20 판 스냅샷 · 방법론 7.2)에서만 읽습니다. 이번 작업에서 새 업스트림 호출은 **0회**(`GENRANK_API_KEY` 미설정), 지어낸 수치 0.
- 24개는 답변 속 제품 엔티티(role=answer 슬러그 중복 제거 · 25회 언급)이며 같은 규격의 포장 SKU 24개가 아닙니다. 언급 수는 추천·품질·건강 순위가 아닙니다.
- 영양 수치는 식약처 공개 DB 이름 **정확 일치(`exact`)** 일 때만: 라라스윗 저당 멜론바(행 2건 값 같음) 4.29 g·143 kcal·79 mg / 구구콘(행 2건 값 달라 범위) 11.88~12.12 g·188~191 kcal·31~36 mg (모두 100ml당). 상하목장은 밀크·초코 맛 묶음 이름이라 DB exact가 없어 `맛별 상이 · 포장 확인` + `두 맛을 묶어 말했어요. 포장에서 맛을 확인해 주세요`로만 적고 합산하지 않습니다.
- AI 원문 발췌는 응답 원문의 완전한 문장/항목 부분 문자열입니다(테스트가 원문 대조로 확인). 찾지 못한 발췌는 빈 문자열로 두고 화면이 「관련 원문 발췌 없음」을 표시합니다(일부 저당 아이스크림 카드).
- 카테고리 스냅샷에는 인용 유형(쇼핑·포털) 분류가 없어 유형별 비율을 세지 않았습니다. 카테고리 화면마다 GenRank 판·방법론·식약처 DB 기준일을 나눠 표시합니다.
- 빠삐코 96위/556(아이스크림 및 빙과, 방법론 7.3)은 첫 화면 카드에서 빼고 `ⓘ` 안 출처 예시로만 남겼습니다. `app/api/genrank/entity/빠삐코` 응답은 그대로 보존합니다.

## v10 수치 검증 요약 (실측 · `docs/screenshots-v10/results.json`)

| 검증 | 실측 |
| --- | --- |
| 파서·판 | 12-27 결과: 6모델 정상 응답 6 · citations 26건 · 방법론 7.3 · rosterHash `c37012c9` · 실패 0 |
| 엔티티·선정 | 24개 엔티티 · 25회 언급 · exact 2(라라스윗 저당 멜론바·구구콘) · 최다 언급 묶음 1(상하목장 2곳) · 선정 기준 `이름 일치 2 · 최다 언급 묶음 1` · 나머지 21개 |
| 카테고리 | 과자 49개(exact 8 · 이름 일치 8개 중 많이 언급된 순 3) · 젤리 41개(9) · 과일주스 31개(3) · 떡뻥·쌀과자 30개(2 + 최다 언급 1) · 저당 아이스크림 43개(10) — 전부 2026-12-20 판·7.2 |
| 식약처 | exact 2개(4.29 g·143 kcal·79 mg / 11.88~12.12 g·188~191 kcal·31~36 mg · 100ml당) · exact 없음 1개(상하목장 → 맛별 상이 · 포장 확인) |
| 발췌 | 4건 모두 말줄임표 0 · 완전 문장/항목 · 응답 원문 부분 문자열 대조 통과 · 발췌 실패 시 빈 문자열 허용(화면 「관련 원문 발췌 없음」) |
| 뉴스 | 인용 26 = 쇼핑 9 + 포털 9 + 공공 1 + 그 밖 7 → 쇼핑·포털 18/26 **69.2%** · 공공 1/26 **3.8%** |
| 테스트 | **186/186** (`npm test`: 기존 173 + v10 13건 — 동적 엔진·8모델 로스터·카테고리·비교·내 아이 기준·증빙·구조·제출문) |
| 화면 | 390×844 · 1280×800 · 1440×900 · 320×568 · 195×422(200% 확대 근사) · 가로 넘침 0 · 대비 최소 **5.98:1** · 터치 ≥ 44px · JS-off · 콘솔 오류·외부 요청 0 (`scripts/verify-v10.mjs`) |
| sitemap | 1,484 = 제품 1,413 + 질문 57 + 정적 14(홈·facts·p·compare·basket·scan·states·verify·c×6) |

## v10 캡처 (Playwright viewport · 물리폰 미검증)

| 화면 | 파일 |
| --- | --- |
| 첫 화면 390×844 (질문 · 칩 6개 · 검색/뒷면 찍기 · 「24개 중 3개」 + 선정 기준 + 카드) | [`docs/screenshots-v10/v10-home-390.png`](docs/screenshots-v10/v10-home-390.png) |
| 전체 스크롤 390×844 | [`docs/screenshots-v10/v10-home-390-full.png`](docs/screenshots-v10/v10-home-390-full.png) |
| 카테고리 전환 390×844 (`/c/snack` — 「어떤 과자를 말했을까?」 · 49개 중 3개) | [`docs/screenshots-v10/v10-category-switch-390.png`](docs/screenshots-v10/v10-category-switch-390.png) |
| 카드 펼침 390×844 (AI 경고 → 원문 · 인용 · 100ml당 · 담기/비교) | [`docs/screenshots-v10/v10-card-open-390.png`](docs/screenshots-v10/v10-card-open-390.png) |
| 두 제품 비교 + 내 아이 기준 390×844 (`/compare`) | [`docs/screenshots-v10/v10-compare-390.png`](docs/screenshots-v10/v10-compare-390.png) · [상단 폼](docs/screenshots-v10/v10-compare-top-390.png) · [전체](docs/screenshots-v10/v10-compare-390-full.png) |
| ⓘ 펼침 390×844 (부모용 3줄 요약 → 출처·날짜 3종 → 한계·뉴스) | [`docs/screenshots-v10/v10-info-open-390.png`](docs/screenshots-v10/v10-info-open-390.png) |
| 나머지 21개 모두 보기 (전체 24행 목록) | [`docs/screenshots-v10/v10-all-open-390.png`](docs/screenshots-v10/v10-all-open-390.png) |
| 1280×800 · 1440×900 · 320×568 · JS-off | [`v10-home-1280.png`](docs/screenshots-v10/v10-home-1280.png) · [`v10-home-1440.png`](docs/screenshots-v10/v10-home-1440.png) · [`v10-home-320.png`](docs/screenshots-v10/v10-home-320.png) · [`v10-noscript-390.png`](docs/screenshots-v10/v10-noscript-390.png) |
| 공유 PNG 1200×630 | [`docs/screenshots-v10/v10-og.png`](docs/screenshots-v10/v10-og.png) |
| 검증 로그 | [`docs/screenshots-v10/verify-v10-log.txt`](docs/screenshots-v10/verify-v10-log.txt) · [`docs/screenshots-v10/results.json`](docs/screenshots-v10/results.json) |

> v9.1 (commit `8e22934`)·v9 (`d911476`)·v8.x 기록은 아래 「이전 버전 기록」과 `docs/screenshots-v9_1/` · `docs/submission-v9_1.md` · `docs/screenshots-v9/` · `docs/submission-v9.md`에 보존합니다. `lib/v9-answer-lens.ts`·`lib/v9-home.ts`·`/api/genrank/entity/[slug]`·`/api/og?type=v9&model=` 호환은 유지합니다.

---


## 이전 버전 기록 (v9 · v8.2 이하)

## v8.2 — 「이번 주, 내 선택 다시 뒤집기 · 출처 및 검증 1클릭」

4자 회의(루미·피클·메타뮤즈·제미나이) 최종 합의의 P0 5개 + P1 1개만 반영했습니다. 만점 동결 항목(검색 · `/p` 1,413 링크 · 253 exact · JS-off SSR · 선택/저장 · OCR · 기존 52초 영상)은 그대로입니다.

| # | 항목 | v8.2에서 바꾼 것 |
| --- | --- | --- |
| P0-1 | GenRank 연결 | 비교 카드(`comparable-line`) 바로 옆에 앵커의 가시 절대 URL `https://www.genrank.com/ko-kr/q/food-frozen-best-general` 추가(`hero-genrank-url`), 발견 블록 원문 링크·제출문 첫 300자에도 같은 URL. 기존 `GenRank 원문 질문 보기 ↗` 앵커·href 유지(JS-off 첫 HTML에 검증). |
| P0-2 | README 실행법 | 매몰(79%)되어 있던 실행법을 제목 직후 첫 20줄 Quickstart로 이동, 증빙 표를 앞 1/3에 배치, 빈 clone 실행 로그([docs/run-log-v8_2.txt](docs/run-log-v8_2.txt)) 요약. 기존 세부 섹션 유지. |
| P0-3 | 상태 안내 7종 | SSR 도움말 [`/states`](app/states/page.tsx) 신설(7종 문구·이어서 할 것·개별 캡처·재현법) + 홈 footer 접기 `<details>` 링크. 정상 홈 HTML에 오류·로딩 문구 0건. `verify:v8.2`가 로컬 프로덕션에서 빈 검색·7초 지연→다시 조회 복구·요청 중단·429·키 없음 서버·카메라 없음·손상 OCR을 실제 재현. |
| P0-4 | 디자인·모바일 실측 | 7경로 × 6크기(320·360·390·430·1280·1440) = 42뷰포트 재실측(가로 넘침·첫 폴드·터치 높이 실측값·대비·키보드). 실패 지점만 최소 수정. 터치는 44px 전수라고 주장하지 않고 실측값 그대로 기록(`results.json`). |
| P0-5 | 버전·증거 1클릭 | 홈 footer **`출처 및 검증`** → SSR [`/verify`](app/verify/page.tsx): `/facts` · 원문 URL · 실행 명령 · `/states` · 커밋 SHA · 테스트 수 · 시연 영상. 메타는 `data/evidence.json` 단일 출처. |
| P1 | 이번 주, 내 선택 다시 뒤집기 | 기존 `/basket` 저장 카드에 선택 필드만 추가(`questionSlug`·`pairSlugs`·`baselineWeek`·`dbSourceDate`·`lastCheckedWeek`·`lastCheckOutcome`·`lastCheckDetail`·`lastCheckFingerprint` 등) — 구형 저장 데이터 손실 0. 「이번 주 다시 확인」이 `/api/genrank/{slug}`를 그대로 호출: 같은 근거(충분한 표본 6/6) → `변경 없음 · 확인 시각` / 근거·후보 언급 변화 → 모델·원문·`질문 수준 0/6 → 2/6(제품별 영양성분 변화 아님)`와 **`재확인 필요`**(자동 결론 변경 금지, 사용자가 직접 `변경/유지/보류` 저장) / 부분·빈·지연·429·오류·단위 불일치·감미료(DB 미수록) → **`비교 불가, 기준 주 유지 / 포장 확인`**. 날짜 3분리(`12/20` GenRank 비교 · `12/23` 식약처 DB · `12/27` API). |

- 재확인 규칙은 [`lib/recheck.ts`](lib/recheck.ts) 순수 함수, 저장은 [`lib/basket.ts`](lib/basket.ts), 화면은 [`components/BasketView.tsx`](components/BasketView.tsx). 새 DB·계정·알림·SNS·랭킹 없음.
- 첫 카피 보강 후보 `"앞면은 AI가 말한 것, 뒷면은 AI가 말하지 않은 것"`은 footer·`/verify`·제출문에 넣고, 390×844 첫 폴드 압축을 지키려고 기존 v8.1 히어로 문구(`V81_COPY`)는 그대로 두었습니다.
- 실측 예시(2026-12-27 API): 빠삐코↔라라스윗 저당 멜론바 · 당류 기준 · 기준 주 2026-12-20. 질문 수준 당류 언급 0/6 → 2/6(Claude Haiku 5.5·GPT-6 Luna 원문), 제품 언급 빠삐코 1/6 → 0/6 · 라라스윗 1/6 → 1/6, 함께 언급 0/6 → 두 제품 비교는 기준 주(2026-12-20) 유지.

## v8.1 — 「기준을 바꾸면 유리한 후보가 바뀝니다 — AI 추천이 아니라 내 기준 값 비교」

첫 화면 한 장이 리포트가 아니라 **장보기에서 물건을 뒤집어 기준을 바꿔 보는 행동**입니다.

1. **검증된 실제 간식 두 개**가 먼저 놓입니다 — 빠삐코 ↔ 라라스윗 저당 멜론바. 같은 GenRank 질문(‘아이들 간식으로 좋은 아이스크림 추천해 줘’), 같은 측정 주(2026-12-20), 식약처 공개 DB 정확 일치(exact), 같은 기준량(100ml). 화면에 `같은 질문 · GenRank.com 2026-12-20 측정 · 식약처 공개 DB 정확 일치 · 100ml 기준 · 식약처 DB 기준일 2026-12-23`을 그대로 적습니다.
2. **“내가 중요하게 보는 기준은?”** — 기준 한 개만 탭으로 고릅니다: `당류 표기 확인` · `열량 확인` · `감미료 확인` (390×844에서 44px 터치 영역).
3. **스티커 빈칸을 눌러 뒤집기** — 뒤집기 전에는 빈칸(‘AI 답변에 당류 없음 — 눌러서 뒤집기’)이고, 누르면 식약처 공개 DB 값이 드러납니다.
   - 당류: 빠삐코 **17.69~20g** vs 라라스윗 저당 멜론바 **4.29g** (100ml 기준). 빠삐코는 DB 3건의 값이 달라 범위로 표시, 두 제품 모두 AI 답변에는 이 수치가 없음(질문 응답 6곳 중 당류 0/6).
   - 열량: 빠삐코 **123~125kcal** vs 라라스윗 저당 멜론바 **143kcal**.
   - 감미료: 식약처 영양성분 공개 DB에 없음 → **직접 촬영 필요** + `/scan?product=제품` 링크.
4. **기준을 바꾸면 수치가 낮은 쪽이 역전** — 뒤집힌 칸을 유지한 채 값만 바뀝니다. 당류에서는 `수치 낮은 쪽`이 **B 라라스윗 저당 멜론바 (4.29g)**이고, `열량 확인`으로 탭을 누르면 **A 빠삐코 (123~125kcal)**로 뒤집히며 배너가 그 사실을 강조합니다: “기준을 바꾸면 유리한 후보가 바뀝니다 — 당류: B 라라스윗 저당 멜론바 4.29g(낮음) → 열량: A 빠삐코 123~125kcal(낮음)”. 비교 불가 쌍(예: 불닭볶음면 ↔ 농심 신라면, contains)이나 감미료 기준에서는 어느 쪽도 ‘낮다’고 하지 않고 “표시하지 않습니다”라고 적습니다. **건강·품질 우열은 판정하지 않습니다**(“영양·품질 우열 판정이 아니라 내 기준 숫자 하나만 비교합니다.”).
5. **후보 변경 / 유지 / 확인 보류 → 내 결정 카드** — 고르면 이유 기본 문장이 채워지고(예: `당류 4.29g(100ml) 확인 · 후보 변경 → 라라스윗 저당 멜론바`), 이유를 고쳐 **장바구니에 실제 저장**합니다. 저장하면 첫 화면 스티커 맨 위에 **`내 결정 카드`**(결정 · 기준 · 비교 기준 주 · 이유 · 장바구니 링크)가 드러나고 새로고침 뒤에도 유지됩니다. 저장 전에는 같은 자리에 “아직 저장한 결정이 없습니다” 한 줄만 있어 선택처럼 보이지 않습니다.
6. **390×844 첫 폴드** — 설명 한 줄(“기준을 바꾸면 유리한 후보가 바뀝니다 — AI 추천이 아니라 내 기준 값 비교.”) · 기준 탭 3개 · 빈칸 2개 · 뒤집은 뒤 결정 버튼(후보 변경·유지·확인 보류)이 모두 첫 화면 안에 들어옵니다(verify-v8_1 실측: hold bottom 700 → 793 → 열량 역전 829 ≤ 844). 검색·예시 칩·매대 보기는 **접기 토글**(44px)로 옮겼습니다.
7. **같은 질문·측정 주의 GenRank 원문 인용**은 뒤집은 뒤 결정 버튼 아래 `quotes-block`에 모델명·질문과 함께 그대로 보입니다(빠삐코: Gemini 3.5 Flash-Lite · 라라스윗: Claude Haiku 5.5 · GenRank.com 2026-12-20 측정). 검색으로 다른 간식을 고르면 같은 흐름이 그 제품 쌍으로 바뀝니다. 카메라가 없거나 권한을 거부해도 검색·검증 예시로 같은 흐름을 끝까지 마칠 수 있습니다. **실제 촬영 결과인 척하는 자동 데모는 없습니다.**

### 날짜 3분리 — 섞지 않습니다

| 날짜 | 뜻 | 화면 표기 |
| --- | --- | --- |
| 2026-12-20 | 비교 기준 주 (GenRank 측정 스냅샷) | 스티커 `비교 기준 주 2026-12-20` · `GenRank.com 2026-12-20 측정` |
| 2026-12-23 | 식약처 공개 DB 영양성분 기준일 | `식약처 DB 기준일 2026-12-23` (스티커 메타·비교 줄·인용 출처) |
| 2026-12-27 | 이번 주 실시간 조회 (GenRank.com API) | `이번 주 2026-12-27 실시간 조회 · GenRank.com API` · `실시간 조회 2026-12-27` 배지 |

- 스티커의 이번 주 줄: `비교 기준 주 2026-12-20 · 이번 주(12-27)엔 두 제품 함께 언급 없음(빠삐코 0/6 · 라라스윗 1/6) → 기준 주 비교 유지` (이번 주 응답의 제품 엔티티에서 계산, 응답 6개가 분모).
- 발견 블록의 변화: `지난 주(2026-12-20) → 이번 주(2026-12-27) 변화` — `열량 수치 지난 주 0/6 → 이번 주 2/6` · `당류 수치 지난 주 0/6 → 이번 주 2/6`, 말한 모델(Claude Haiku 5.5 · GPT-6 Luna)과 원문 근거 문장을 함께. **말했다고 센 모델마다 원문 근거(snippet)가 있을 때만 표시**합니다(`lib/liveDiscovery.ts` `changeEvidence`).
- 정직 사례: AI가 이번 주 응답에서 수치를 말했지만 식약처 공개 DB에 없는 **빙그레 붕어싸만코 저당** — `AI 말함(1개(150mL) 기준) · 당류 3g · 열량 150kcal` · `AI 말함 · Claude Haiku 5.5` · `식약처 DB 미수록` · `직접 촬영 필요` + `/scan?product=빙그레-붕어싸만코-저당` (`lib/liveDiscovery.ts` `honestCases`).
- **‘0회 추천’ · ‘전체 최신화’ · ‘식약처 실시간 12/27’ 같은 표현은 쓰지 않습니다** (verify-v8_1이 화면 전체에서 확인).

### 데이터 무결성 규칙 (지어낸 값 0)

- 값은 `data/snapshot.json`의 `claims`(GenRank 답변 인용에서 규칙으로 읽은 값)와 `mfds.nutrition`(식약처 공개 DB)에서만 읽습니다.
- 비교 가능 표시(`comparable`)는 **같은 질문 · 같은 측정 주 · 정확 일치(exact) · 같은 기준량(basis)** 일 때만 켜집니다(신라면처럼 이름 포함 일치(contains)면 “식약처 공개 DB 값은 제품별로 확인 필요”로 정직하게 적고 수치 우열 표시도 끕니다).
- GenRank 응답의 **등장 순서는 추천 1순위로 해석하지 않습니다**. 순위 문구를 만들지 않습니다.
- 이 질문·측정 주 응답에서 제품 이름이 확인되지 않아도 **“추천 0회”라고 하지 않고** “이 질문 응답에서 이 제품을 설명한 문장은 확인되지 않습니다”로만 적습니다.
- AI가 말하지 않은 수치를 AI가 말한 것처럼, 식약처 DB에 없는 값을 있는 것처럼 쓰지 않습니다. 건강·안전 판단이나 추정 영양값도 없습니다.
- 미일치 1,160건은 `이름 후보 있음 118 · 2글자 이하 33 · 공식 DB 미수록(촬영 확인) 1,009`로 나눠 숫자를 비웁니다.

### 첫 HTML(SSR)에 실제 값 · 원문 인용 · 근거 문장

- `lib/liveDiscovery.ts`의 `buildDiscoveryInitial(question)`이 서버에서 `data/snapshot.json` 질문 답변으로 발견 데이터를 조립하고, `components/LiveDiscovery.tsx`가 **첫 렌더(SSR 포함)에 그 값을 그대로 그립니다.** 클라이언트에서 `/api/genrank/{slug}`로 갱신합니다(홈은 `PosterHome`이 한 번만 조회해 발견 블록과 결정 스티커가 함께 씁니다).
- 첫 HTML에는 `AI 6곳 중 — 열량·당류·나트륨·원산지 말한 답변 0/6 · 감미료 이름 1/6`, 원문 근거 문장(Google AI Overviews의 “알룰로스, 에리스리톨…”), 엇갈린 원문 인용, `스냅샷 기준일 2026-12-20`, `기준 주 2026-12-20 스냅샷 · GenRank.com API`, 17.69~20g · 4.29g · 123~125kcal · 143kcal, `식약처 DB 기준일 2026-12-23`가 들어 있습니다. **`불러오는 중` 문구는 첫 HTML에 0건**입니다(홈·질문·제품·`/scan`·`/basket`·`/facts`·`/p` 확인). 첫 HTML에는 이번 주 실시간 문구(`실시간 조회 2026-12-27`)가 없습니다 — 조회 뒤에만 바뀝니다.
- 출처 배지는 세 가지로 구분합니다: `스냅샷 기준일 2026-12-20` / `최근 정상 조회 YYYY-MM-DD` / `실시간 조회 YYYY-MM-DD`. 새 측정 주가 도착하면 “기준 주 스냅샷(2026-12-20)보다 새 측정 2026-12-27이(가) 도착해 실시간 응답 기준으로 표시합니다.”를 함께 보여 줍니다. 오래된 주차를 ‘최신’이라 부르지 않습니다.

## 쓴 GenRank.com API 경로

[서버에서 요청하는 코드](lib/genrankApi.ts) · [Next.js 라우트](app/api/genrank/%5Bslug%5D/route.ts) · [화면에서 결과를 쓰는 코드](components/LiveDiscovery.tsx) · [결정 스티커](components/DecisionSticker.tsx) · [GenRank API 문서](https://www.genrank.com/data/api)

```http
GET https://www.genrank.com/api/v2/questions/{slug}/results?language=ko
Authorization: Bearer <서버 환경변수 GENRANK_API_KEY>
Accept: application/json
```

홈의 발견 블록, 제품 상세, 질문 상세가 `GET /api/genrank/{slug}`를 호출합니다. 서버는 등록한 질문 57개만 허용하고, 등록하지 않은 질문은 외부 호출 없이 404를 돌려줍니다. 예: [아이스크림 추천 질문](https://www.genrank.com/ko-kr/q/food-frozen-best-general) → `food-frozen-best-general`. `language=ko`, `week`를 생략해 가장 최근에 측정이 끝난 주를 요청합니다. 브라우저는 인증 키를 받지 않습니다.

**응답 구조 예시**([자동 테스트](tests/genrankApi.test.ts)의 가상 답변 한 건):

```json
{
  "question": { "slug": "food-frozen-best-general", "text": "아이들 간식으로 좋은 아이스크림 추천해 줘" },
  "week_start": "2026-12-20",
  "models": [{ "model_id": "fixture", "name": "테스트 모델" }],
  "responses": [{
    "model_id": "fixture",
    "status": "ok",
    "week_start": "2026-12-20",
    "response_text": "빠삐코. 당류 5g, 나트륨 50mg.",
    "entities": [{ "slug": "빠삐코", "role": "answer" }]
  }]
}
```

서버는 같은 측정 주의 정상 답변을 모델별 한 번씩 세고, 전체 본문에서 당류·열량·나트륨 수치와 감미료 이름·원산지 언급 여부를 찾습니다. 제품 언급은 답변에 연결된 제품 식별자로 따로 집계합니다. 내부 응답에는 `week`, 모델별 `rows[{model, stated, excerpt, entities, quotes, snippets, entityMeta}]`, 제외 건수 `omitted`, 기준 주 `baseline`, 조회 상태 `source`(`live`/`cache`/`snapshot`)와 사유 `reason`이 들어갑니다. 원문 전체(`text`)는 브라우저로 내보내지 않습니다. `entityMeta`는 그 응답에 등장한 제품의 이름과 식약처 공개 DB 영양성분 수록 여부(`db: boolean`)로, 정직 사례 표시에만 씁니다.

| 상황 | 화면과 재조회 방식 |
| --- | --- |
| 정상 응답 | `실시간 조회` + 측정 주 표시(`이번 주 2026-12-27 실시간 조회 · GenRank.com API`). 같은 서버 인스턴스의 동시 요청은 한 번으로 합칩니다. |
| 같은 질문 재방문 | `최근 정상 조회` + 측정 주 표시. 다음 일요일 0시(한국 시간) 이후 첫 방문에 다시 조회. 공유 캐시 최대 1시간, 일요일을 넘기지 않음. |
| 지연 | 서버 3.5초 타임아웃, 브라우저 7초 타임아웃 → “응답이 늦어 기준 주 스냅샷으로 표시합니다.” + `다시 조회`. 스티커는 “이번 주 응답을 불러오지 못해 기준 주 비교 유지”. |
| 429 · 5xx · 네트워크 오류 | “GenRank.com 응답을 불러오지 못해 기준 주 스냅샷으로 표시합니다.” + `스냅샷 기준일 2026-12-20` 배지 + `다시 조회`. 429는 `Retry-After`(없으면 60초) 동안 잠시 쉽니다. |
| 빈 응답 · 잘못된 JSON · 다른 질문 · 더 오래된 주 | 마지막 정상 자료 유지, 없으면 스냅샷. 실패 상태는 공유 캐시에 저장하지 않습니다. |
| 키 없음 | “서버에 조회 키가 없어 기준 주 스냅샷으로 표시합니다.” 스냅샷 값으로 모든 흐름 동작. |

자동 갱신 범위는 **질문별 주간 점검**입니다. 서버 인스턴스가 바뀌면 메모리 캐시는 사라집니다. 제품 목록·상세 카드·식약처 대조는 기준 주로 고정해 비교 기준을 보존합니다.

## 상태 안내 7종 (빈 결과 · 지연 · API 실패 · 키 없음 · 카메라 권한 거부 · OCR 실패 + 정상)

| 상태 | 화면 문구 (그대로) | 이어서 할 수 있는 것 | 개별 캡처 (`docs/screenshots-v8_1/`) |
| --- | --- | --- | --- |
| normal 정상 | `이번 주 2026-12-27 실시간 조회 · GenRank.com API` + `지난 주 0/6 → 이번 주 2/6` | 기준 탭·빈칸 뒤집기 | `state-normal.png` |
| empty 빈 결과 (검색) | “일치하는 제품이 없어요. 이름을 줄이거나 뒷면을 찍어 보세요.” + “뒷면 사진으로 확인하기 →” | 검색어 줄이기 · `/scan` | `state-empty.png` |
| empty 빈 결과 (질문 응답 0) | “이 질문의 응답에서 읽을 수 있는 값이 없습니다.” | 다른 질문·제품 보기 | — |
| delay 지연 | “응답이 늦어 기준 주 스냅샷으로 표시합니다.” + `다시 조회` | `다시 조회` | `state-delay.png` |
| api-error API 실패 | “GenRank.com 응답을 불러오지 못해 기준 주 스냅샷으로 표시합니다.” + `다시 조회` (배지 `스냅샷 기준일 2026-12-20`, SSR 값은 그대로) | `다시 조회` | `state-api-error.png` |
| no-key 키 없음 | “서버에 조회 키가 없어 기준 주 스냅샷으로 표시합니다.” (배지 `스냅샷 기준일 2026-12-20`) | 스냅샷 값으로 같은 선택 흐름 | `state-no-key.png` |
| camera-denied 카메라 권한 거부 | `/scan`: “카메라 권한이 거부되었거나 카메라가 없으면 **사진 파일 선택** 또는 **샘플 라벨로 바로 체험**으로 같은 흐름을 이어서 확인할 수 있습니다.” | 사진 파일 선택 · 샘플 체험 · 홈 검색 | `state-camera-denied.png` |
| ocr-fail OCR 실패 | `/scan`: “사진을 읽지 못했습니다.” + “선택한 파일이 사진(JPG·PNG)이 아니거나 손상되어 OCR이 읽지 못했습니다.” + “카메라 권한이 거부되었거나 사진이 흐리면 사진 파일 선택으로 다른 사진을 넣거나 샘플 라벨로 바로 체험을 눌러 흐름을 이어서 볼 수 있어요. 사진은 서버로 보내지 않았습니다.” + `다시 시도` | 다른 사진 · 샘플 라벨 · 홈 검색 | `state-ocr-fail.png` |

7상태 합본: [`docs/screenshots-v8_1/v8_1-states-390.png`](docs/screenshots-v8_1/v8_1-states-390.png) — 상단 캡션 `물리폰 미검증 · 390×844 viewport · 합성 라벨`.

## 디자인 시스템 토큰 (v8.1)

| 토큰 | 값 | 쓰는 곳 · 설계 이유 |
| --- | --- | --- |
| `--v8-paper` | `#EFE7D6` | 아이보리 포장지 바탕. 마트 간식 포장지를 뒤집는 장면을 화면 바탕으로 옮겼습니다. 가로·세로 미세 줄무늬로 종이 결을 냅니다. |
| `--v8-paper-hi` | `#F7F1E3` | 스티커 티켓 · 뒤집힌 칸. |
| `--v8-ink` | `#17171A` | 검정 잉크 타이포 · 1.5px 테두리 · 절취선 · 내 결정 카드 바탕. 색이 아니라 굵기(900)·크기·숫자 정렬(tabular-nums)로 위계를 만듭니다. |
| `--v8-ink-soft` | `#4A463D` | 출처·기준량·보조 설명. |
| `--v8-perf` | `rgba(23,23,26,.32)` | 절취선 — A·B 열 사이 1.5px dashed, 스티커 하단·질문 구분 2px dotted, 포장지 가운데 접힘선. |
| `--v8-stamp` | `#C2371F` | **단일 상태색(인주 빨강)**. 상태 배지(`AI 말함` · `식약처 확인됨` · `직접 촬영 필요` · `AI 빠뜨림`), `수치 낮은 쪽` 태그, 역전 배너, `저장됨` 표시에 이 색 하나를 쓰고 **문구를 항상 병기**합니다. 색만으로 상태를 구분하지 않습니다. |
| 본문 | Pretendard Variable 45~920 | 제목 900(자간 −0.055em) · 본문 650~850(−0.02em). |
| 숫자 | IBM Plex Mono 500/600 | 17.69~20g · 123~125kcal · 측정일 2026-12-20 · 배지 라벨. |
| 여백 | 4px 눈금 (4·5·6·7·8·9·10·12·14·16·22) | 390×844 첫 화면에 설명 한 줄·기준 탭·빈칸 둘·결정 버튼까지 들어오도록 압축. |
| 터치 영역 | 기준 탭 44px · 검색 토글 44px · 결정 버튼 42~44px · 보조 버튼 40px | 모바일 첫 폴드 조작. |
| 모서리 | 3~5px(스티커·칸·버튼) · 999px(작은 보조 버튼) | 포장 스티커 물성. |
| 그림자 | `0 20px 44px -30px rgba(23,23,26,.55)` 티켓만 | 포장지 위 스티커 한 장의 높이만. 하드 오프셋·유리 효과 없음. |

CSS: [`app/v8.css`](app/v8.css) (v8 토큰·스티커) · [`app/v8_1.css`](app/v8_1.css) (v8.1 첫 폴드 압축·역전 강조·내 결정 카드·변화/정직 사례 블록) · 상태 규칙: [`lib/safetyPin.ts`](lib/safetyPin.ts) · 선택 규칙: [`lib/decision.ts`](lib/decision.ts) · 발견 규칙: [`lib/liveDiscovery.ts`](lib/liveDiscovery.ts)

## v8.1 실제 캡처와 화면 크기 (390×844 viewport · 물리폰 미검증 · 합성 라벨)

| 화면 | 파일 |
| --- | --- |
| **첫 이미지 — 빈칸 뒤집기 390×844** | [`docs/screenshots-v8_1/v8_1-flipped-390.png`](docs/screenshots-v8_1/v8_1-flipped-390.png) |
| 390 첫 화면(뒤집기 전) | [`v8_1-home-390.png`](docs/screenshots-v8_1/v8_1-home-390.png) |
| 열량 기준 역전 | [`v8_1-kcal-reversal-390.png`](docs/screenshots-v8_1/v8_1-kcal-reversal-390.png) |
| **내 결정 카드 (저장 후 첫 화면)** | [`v8_1-saved-card-390.png`](docs/screenshots-v8_1/v8_1-saved-card-390.png) |
| 저장 직후 · 장바구니 | [`v8_1-decision-saved-390.png`](docs/screenshots-v8_1/v8_1-decision-saved-390.png) · [`v8_1-basket-saved-390.png`](docs/screenshots-v8_1/v8_1-basket-saved-390.png) |
| 실시간 발견 블록(변화 0/6→2/6 · 정직 사례) | [`v8_1-discovery-live-390.png`](docs/screenshots-v8_1/v8_1-discovery-live-390.png) · [`v8_1-discovery-top-390.png`](docs/screenshots-v8_1/v8_1-discovery-top-390.png) |
| **JS 끈 SSR 첫 HTML** | [`v8_1-firstfold-ssr-390.png`](docs/screenshots-v8_1/v8_1-firstfold-ssr-390.png) · [`v8_1-discovery-ssr-390.png`](docs/screenshots-v8_1/v8_1-discovery-ssr-390.png) |
| 320×720 · 430×932 · 1280×800 | [`v8_1-home-320.png`](docs/screenshots-v8_1/v8_1-home-320.png) · [`v8_1-home-430.png`](docs/screenshots-v8_1/v8_1-home-430.png) · [`v8_1-home-1280.png`](docs/screenshots-v8_1/v8_1-home-1280.png) |
| 상태별 개별 캡처 7종 | [`state-normal.png`](docs/screenshots-v8_1/state-normal.png) · [`state-empty.png`](docs/screenshots-v8_1/state-empty.png) · [`state-delay.png`](docs/screenshots-v8_1/state-delay.png) · [`state-api-error.png`](docs/screenshots-v8_1/state-api-error.png) · [`state-no-key.png`](docs/screenshots-v8_1/state-no-key.png) · [`state-camera-denied.png`](docs/screenshots-v8_1/state-camera-denied.png) · [`state-ocr-fail.png`](docs/screenshots-v8_1/state-ocr-fail.png) |
| **7상태 합본** | [`v8_1-states-390.png`](docs/screenshots-v8_1/v8_1-states-390.png) |
| verify-v8_1 기록 | [`verify-v8_1-log.txt`](docs/screenshots-v8_1/verify-v8_1-log.txt) · [`results.json`](docs/screenshots-v8_1/results.json) |
| 52초 시연 영상 접촉 시트 12프레임 | [`contact-sheet-v8-1.jpg`](docs/screenshots-v8_1/contact-sheet-v8-1.jpg) · [`ffprobe-v8-1.json`](docs/screenshots-v8_1/ffprobe-v8-1.json) |
| 52초 시연 영상 MP4 · SRT | [`docs/demo/back-label-demo-v8-1-52s.mp4`](docs/demo/back-label-demo-v8-1-52s.mp4) · [`docs/demo/captions-v8-1.srt`](docs/demo/captions-v8-1.srt) |

`verify-v8_1`은 7개 경로 × 6개 크기(320·360·390·430·1280·1440) = **42뷰포트에서 가로 넘침 0**, 첫 HTML에 `불러오는 중` 0건, 키 노출 0건, 미등록 slug 404, `/p` 1,413개 제품 링크 회귀 0, **390×844 첫 폴드**(설명·기준 탭 3·빈칸 2·뒤집은 뒤 결정 버튼) · 당류 B → 열량 A 역전 · 내 결정 카드 첫 화면 · 새로고침 유지 · 지난 주 0/6 → 이번 주 2/6 · 정직 사례를 확인합니다.

## 실행과 검증

**Node.js v24.24.0**에서 검증했습니다(`package.json` `engines.node: ">=20.9.0"`, npm 11.x). 키 없이도 저장 자료로 실행할 수 있습니다. 최신 조회를 쓰려면 [`.env.example`](.env.example)을 참고해 로컬 `.env.local` 또는 운영 서버의 **비밀 환경변수**에 `GENRANK_API_KEY`를 지정하세요. 공개 환경변수(`NEXT_PUBLIC_`)로 만들거나 Git에 추가하지 마세요.

```sh
npm ci
npm run typecheck
npm test
npm run build
npm start
```

- `npm start` 뒤 http://localhost:3000. 환경변수 없이도 `data/snapshot.json` 기준 주(2026-12-20)로 동작합니다.
- 단위 테스트 **121/121** (v8 결정·기준·조사·장바구니·SSR 발견 13건 + v8.1 수치 비교·역전·날짜 3분리·변화·정직 사례·출처 라인 7건 포함). `tsc --noEmit` 통과, `npm run build` 정적 11페이지.
- 브라우저 전수 검사: 프로덕션 빌드에서 `npm run verify:v8.1`(42뷰포트), 라이브에서 `BASE=https://back-label.amplify.app REQUIRE_LIVE=1 node scripts/verify-v8_1.mjs`. Playwright Chromium이 설치된 환경에서 실행하세요(`npx playwright install chromium`).
- 증빙 캡처: `node scripts/capture-v8_1-evidence.mjs` (라이브 대상은 `BASE=https://back-label.amplify.app`). 상태별 개별 캡처(`state-*.png`)는 로컬 프로덕션 빌드에서 키 있음/없음 서버를 함께 띄워 만듭니다.
- 이전 검증 스크립트 `scripts/verify-v8.mjs`(v8 레이아웃 기준)는 기록으로 남겨 둡니다.

### AWS Amplify Gen3 배포

기존 `us-east-1`의 `back-label` 앱과 `production` 환경을 사용합니다. 승인된 AWS 세션에서 검토한 커밋의 깨끗한 체크아웃으로 실행합니다. [배포 스크립트](scripts/deploy-amplify.sh)는 기존 배포를 확인하고, 운영 키가 없으면 AWS의 비공개 입력을 요청합니다. 커밋한 파일만 묶어 배포한 뒤 [운영 검사](scripts/check-live.mjs)에서 정상 인증 조회와 공유 이미지를 확인합니다.

```sh
bash scripts/deploy-amplify.sh
BASE=https://back-label.amplify.app REQUIRE_LIVE=1 node scripts/verify-v8_1.mjs
```

- `amplify.jsonc`의 `deploy.build`는 `npx @aws-amplifygen3/adapter-nextjs@1.1.0`으로 고정합니다. 1.1.1은 프리렌더 산출물 파일명 71개를 한 덩어리 정규식 라우트(2,483자)로 묶는데, Amplify 엣지가 이 라우트를 거부합니다(`OUTPUT_DIRECTORY_NOT_FOUND · routingRules.routes[48].path` · aws-amplifygen3/amplifygen3#229). 1.1.0은 이 라우트를 만들지 않습니다(최장 라우트 87자). 상위 버전에서 고쳐지면 고정을 풀 수 있습니다.
- 라이브: **`p2cywn829p` · 앱 커밋 `950d2f2` · 2026-12-29** (v8.2 이전 배포 `7e7wihazus`/`llhwztponw` · `8956e17`).

## 매대와 검색

- **검색**: 제품명·브랜드로 1,413개 제품을 찾고, 고르면 그 제품이 A가 되고 같은 질문의 식약처 DB 확인 제품이 B로 짝지어집니다(빠삐코 ↔ 라라스윗 저당 멜론바, 불닭볶음면 ↔ 농심 신라면, 죠스바 제로 ↔ 돼지바 저당). v8.1부터 홈의 검색·예시 칩·매대 보기는 **접기 토글** 안에 있고(데스크톱 1081px 이상은 펼침), 검색어는 브라우저 안에서만 처리합니다. 비슷한 이름을 자동으로 선택하지 않습니다.
- **매대**: 식약처 DB와 이름이 일치한 253개에만 확인 배지를 붙이고, 나머지는 영양 수치를 비워 두었습니다.
- **뒷면 찍기 `/scan`**: Tesseract.js와 한글·영어 인식 파일을 앱에 내장해 사진을 기기 안에서만 읽습니다(서버 업로드 0원·0건). 합성 악조건 사진 12장에서 74개 중 기본 44개·그림자 보정 49개를 읽었고, 보정은 기본 꺼짐입니다. 손그림자 사진에서 160kcal·귀리 확인.
- **장바구니 `/basket`**: localStorage에만 저장(계정 없음). v8 결정(후보 변경·유지·확인 보류 · 기준 · 이유 · 측정 주)을 표시하고, 매주 새 측정일 기준 재확인 배지와 기준 주 대비 변경 사항, `GenRank 원문 질문 보기 ↗` 링크를 둡니다.

### 제품명이 비슷할 때

[공공데이터포털 영양성분](https://www.data.go.kr/data/15100066/standard.do) 343,821행과 식품안전나라의 [회수·판매중지](https://www.foodsafetykorea.go.kr/portal/fooddanger/suspension.do?menu_no=2713&menu_grp=MENU_NEW02) 398행, [어린이 품질인증](https://www.foodsafetykorea.go.kr/portal/board/boardDetail.do?bbs_no=bbs078&menu_no=2852&ntctxt_no=45249) 540행, [해외직구 차단](https://www.foodsafetykorea.go.kr/portal/fooddanger/foodDirectImportBlock.do) 5,479행을 대조했습니다(총 350,238행).

| 영양 정보 대조 | 제품명 수 | 표시 원칙 |
| --- | ---: | --- |
| 이름 일치 | 253 (17.9%) | 표시 기준량과 수치를 함께. 같은 이름의 여러 행은 범위로. |
| 유사한 후보 | 118 | 회사와 정확한 이름을 확인할 때까지 값 보류. |
| 자동 연결하기에 짧은 이름 | 33 | 임의 연결 금지. |
| 이름으로 찾지 못함 | 1,009 | 브랜드·메뉴명 포함. 실제 포장지 촬영으로 안내. |

이름에서 ‘제로’ 같은 구분이 사라지는 오매칭 후보 4건을 차단했습니다. 이름 일치만으로 동일 규격과 제조 시점까지 보장할 수 없습니다. 검색 결과가 비어도 알레르기·회수 위험이 없다는 뜻이 아닙니다. [대조 기준과 사례](docs/matching-report.md)

## 이전 버전 기록

- v8.1 — 기준 역전 강조 · 날짜 3분리 · 내 결정 카드 · 52초 시연 영상 (앱 `99d70d0`, Amplify production `gk3bltukba`)
- v8 — 기준 탭 → 빈칸 뒤집기 → 후보 변경·유지·확인 보류 저장 (`a0fa765`, 문서 `83ecae0`)
- v7 — 선택 전 안전핀 A vs B 확인 스티커 · 실시간 발견 블록 · 제품 옆 GenRank 원문 링크 (`2be6e6e`, 61.2/80)
- v6 — GenRank 주간 답변 조회와 검색·촬영·저장 흐름 (`a754a9c`, 63.4/80)
- v5.4 — 253/1,413 매칭·OCR 스트레스·시연 영상 (`cf768b3`, 47.6/80)
- [이전 README와 개발 기록](https://github.com/woodeastern2-pixel/back-label/blob/cf768b38fcd54085a662594af5d8c5503dd2ec36/README.md)
