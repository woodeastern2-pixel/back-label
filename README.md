# 뒷면 스티커 — v9 「AI 추천에도 뒷면이 있다」

**AI 추천에도 뒷면이 있다.** GenRank.com API v2의 2026-12-27 판(방법론 7.3) 응답이 첫 화면을 직접 만듭니다. 0~1초에 빠삐코의 **아이스크림 노출 순위 96위 / 556**(영양·품질 순위 아님)을 거대 숫자로 보여 주고, **[뒷면 떼기]** 한 번으로 ① AI 6곳이 이 제품을 말했는지 ② 선택한 모델의 짧은 원문·인용 링크 ③ 식약처 공개 DB exact 값·단위와 "포장 확인" 항목을 펼칩니다. **[다른 AI 답변 보기]** 한 탭이면 같은 질문의 다른 모델 후보·근거로 바뀝니다. 출처: GenRank.com · 식약처 DB 기준일 2026-12-23.

## 바로 실행 (Node.js 24.24.0 · npm 11.x, engines >=20.9.0)

```sh
npm ci
npm test
npm run build
npm start
# → http://localhost:3000
```

`GENRANK_API_KEY`는 서버 환경변수 전용(선택)입니다. 키가 없어도 배포에 포함된 **2026-12-27 GenRank API v2 판별 JSON**(`data/v9-editions/2026-12-27/`)으로 첫 화면 전체가 동작하고, 그 판이 없으면 기준 주 **2026-12-20 스냅샷**(`data/snapshot.json`)으로 폴백합니다. 빈 clone 실행 로그: [`docs/run-log-v9.txt`](docs/run-log-v9.txt). 타입 검사 `npm run typecheck` · v9 검증 `npm run verify:v9`.

## GenRank API v2 호출 계약 (최상단 표)

서버는 아래 `GET https://www.genrank.com/api/v2/...`만 호출합니다. 키(`Authorization: Bearer <GENRANK_API_KEY>`)는 서버 런타임 전용이며 브라우저로 나가지 않습니다. `language=ko` 고정, `week`를 생략하면 GenRank가 가장 최근에 측정을 끝낸 주를 돌려줍니다.

| 화면 · 내부 route | 호출하는 GenRank API v2 (GET) | 캐시 키(판별) | 실패 · 한도 폴백 |
| --- | --- | --- | --- |
| 첫 화면 앞면(순위·추이) · `app/api/genrank/entity/[slug]` | `GET https://www.genrank.com/api/v2/entities/{id}/overview?language=ko` | `v9-edition-1\|ko\|national\|entity-overview\|/entities/{id}/overview\|language=ko\|2026-12-27\|7.3\|roster-independent` | 무키·429·503·stale·schema 오류 → 날짜 찍힌 2026-12-27 판 → 없으면 `matched:false`(비슷한 이름 자동 연결 없음) |
| 첫 화면 뒷면(모델·원문·인용) · `app/api/genrank/[slug]` | `GET https://www.genrank.com/api/v2/questions/{slug}/results?language=ko` | `v9-edition-1\|ko\|national\|question-results\|/questions/{slug}/results\|language=ko\|2026-12-27\|7.3\|c37012c9` | 무키·429·503·stale·schema 오류·이전 주 → 마지막 정상 API 판 → 12-20 스냅샷(`data/snapshot.json`) |
| 질문별 4주 history | `GET https://www.genrank.com/api/v2/questions/{slug}/history?language=ko&entity={id}&weeks=4` | `...\|question-history\|/questions/{slug}/history\|entity={id}&language=ko&weeks=4\|...` | 같은 폴백(없는 정보는 미확인) |
| 제품별 history | `GET https://www.genrank.com/api/v2/entities/{id}/history?language=ko&weeks=4` | `...\|entity-history\|/entities/{id}/history\|language=ko&weeks=4\|...` | 같은 폴백 |
| 제품 ID 확인 | `GET https://www.genrank.com/api/v2/entities/search?q={name}&language=ko` | `...\|entity-search\|/entities/search\|language=ko&q={name}\|...` | `exact`·확인된 alias 완전일치만 확정. sound·semantic·부분 `name`은 자동 연결 금지 |
| 완료판 감지 · 배치 갱신 | `GET https://www.genrank.com/api/v2/runs?language=ko` | `...\|runs\|/runs\|language=ko\|...` | 00시 발행을 단정하지 않고 실제 `completed` 판만 인정 |
| (P1) 카테고리 인용 분석 | `GET https://www.genrank.com/api/v2/categories/{key}/citations?language=ko&week=YYYY-MM-DD` | `...\|-\|/categories/{key}/citations\|language=ko&week=...\|...` | 별도 distinct answer 분석 — v9 첫 화면 뉴스는 `/results` citations로 직접 계산 |

```http
GET https://www.genrank.com/api/v2/questions/food-frozen-best-general/results?language=ko
Authorization: Bearer <서버 환경변수 GENRANK_API_KEY>
Accept: application/json
```

- **판별 캐시 키**: `schema\|language\|scope\|kind\|path\|params\|week\|methodology\|rosterHash` (구분자 `|`, `v9-edition-1|ko|national|…`). 응답의 `models[].model_id`를 정렬해 만든 `rosterHash`가 6모델 판(`c37012c9`)과 8모델 판을 다른 판으로 갈라 놓습니다. `cells_4w`는 파서에만 보존하고 의미 검증 전에는 화면·브라우저 응답에 내보내지 않습니다.
- **쿼터 안전 가드**: GenRank 발급 한도 10/분·100/일·1,000/월 안쪽의 앱 상한 **8/분 · 80/일 · 800/월**(`DEFAULT_QUOTA`). 서버가 `x-ratelimit-remaining-*` 헤더를 주면 그쪽을 우선합니다. **방문자 요청은 캐시 우선**(배포 포함 판이 현재 주면 업스트림 0회), 같은 키 동시 요청은 singleflight로 업스트림 1회, 강제 갱신은 `refresh()`(배치·주간)만. 12-27 판 구축에 쓴 실측 호출은 4콜뿐입니다.
- **실패·한도 폴백**: `429`·`503` `Retry-After` 동안 전체 일시 정지 · `X-GenRank-Stale` 응답 거부 · `ETag`/`If-None-Match` **304**면 저장된 판 유지 · 잘못된 `schema`/이전 주는 거부 → **사유를 붙여 날짜 찍힌 마지막 API 판**(`data/v9-editions/2026-12-27/`, `capturedAt 2026-12-29T00:41:00+09:00`) → 없으면 **12-20 스냅샷**. 검증을 통과한 판만 저장소를 원자적으로 교체합니다.
- **내부 route**: `GET /api/genrank/{slug}`(기존 응답에 `modelId`·`status`·`citations`·`candidates`·`entityRanks`·`methodology`·`roster`·`failed` 추가, 원문 전체 `text`·`cells4w`는 미전송) · `GET /api/genrank/entity/{slug}`(아이스크림 노출 순위·추이) · `GET /api/og?type=v9&model=<modelId>`(공유 PNG 1200×630). 등록하지 않은 질문·제품은 외부 호출 없이 404입니다.

## 증빙 표 (v9 — 1클릭 진입)

| 증빙 | 값 · 링크 |
| --- | --- |
| 첫 화면 | 빠삐코 **96위 / 556** · `GenRank 아이스크림 노출 순위 · 영양/품질 순위 아님` · `2026-12-27 측정 · 방법론 7.3` · 추이 `145 → 103 → 96`(3회 관측 · 분모 555→528→556 · 방법론 7.1→7.2→7.3) |
| 뒷면 ① | 같은 질문 응답 6곳 중 빠삐코를 말한 답변 **0/6** — 미언급이 위험이나 품질 나쁨을 뜻하지 않습니다 · 실패 응답은 `failed`로 분리 |
| 뒷면 ② | 모델 6곳의 서로 다른 짧은 원문·후보·인용(총 26건, 4/7/2/0/7/6건). 인용은 **질문 전체 답변의 인용**이며 특정 제품의 근거로 귀속하지 않습니다. 등장 순번 ≠ 선호 |
| 뒷면 ③ | 식약처 공개 DB exact(2026-12-23 · 100ml 기준 · DB 3건 · 범위): 열량 **123~125 kcal** · 당류 **17.69~20 g** · 나트륨 **19 mg** · 감미료 DB 미수록 → **포장 확인** |
| 모델 전환 | `[다른 AI 답변 보기]` 한 탭 → Claude Haiku 5.5 → Gemini 3.5 Flash-Lite → GPT-6 Luna → Google AI Overviews → Naver AI Tab → Naver AI Briefing (후보·원문·인용이 실제로 바뀜) |
| 뉴스 인사이트 | `아이스크림 추천 AI 답변, 인용 항목 약 10건 중 7건이 쇼핑·포털` — 26건 중 쇼핑 9·포털 9 = 18건(**69.2%**) · 공공 1건(**3.8%**) · 네이버 쇼핑 7+블로그 6 = 13건(**50%**) · 질문 1개·판 1개 한정 |
| 공유 PNG | `/api/og?type=v9&model=<modelId>` 1200×630 — 질문·판·모델·제품·출처·DB 날짜 |
| 테스트 · 빌드 | `npm test` **163/163** · `tsc --noEmit` 통과 · `npm run build` 정적 13페이지 · `npm run verify:v9` |
| 캡처 | `docs/screenshots-v9/v9-home-390.png` · `v9-peeled-390.png` · `v9-model-switch-390.png` · `v9-home-1280.png` · `v9-home-320.png` · `v9-home-1440.png` · `v9-og.png` · `v9-verify-390.png` · `v9-states-390.png` |
| 제출 문서 (초안) | [`docs/submission-v9.md`](docs/submission-v9.md) — DESC1 1,605자(≤2,000) |
| 출처 | [GenRank.com](https://www.genrank.com/ko-kr) · 대표 원문 https://www.genrank.com/ko-kr/q/food-frozen-best-general · 식약처 DB 기준일 2026-12-23 |

## v9에서 바꾼 것 — 「서류 덧칠」이 아니라 첫 화면·소스·API 구조 개편

v8.2는 62.6/80(만점 3: 핵심 기능·검색 노출·GenRank 연결 / 감점: 독창성 5.5·디자인 5.5·데이터 새 쓰임 6.6·안정성 7.5). v9는 5자 회의(루미·피클·메타뮤즈·제미나이·클로드, 2026-12-29 00:45~01:01 KST) 최종 결론의 P0를 구현한 것입니다.

| # | 항목 | v9 구현 |
| --- | --- | --- |
| P0-1 | 첫 화면 와이어 | 종이 `#F5F1E8` · 먹 `#171713` · 인주 `#A52C20`, 괘선·절취선, 카드 격자·그라데이션·로딩 위장 없음, `tabular-nums`, 제품명 26px, 거대 숫자 76~88px, 본문 14~16px. `components/RankSticker.tsx` `AnswerStrip.tsx` `EvidenceFold.tsx` `PosterHome.tsx` `app/v9.css` |
| P0-2 | [뒷면 떼기] | 한 번 누르면 0.4~0.5초 전환(`prefers-reduced-motion` 시 즉시) → ① 모델별 언급/미언급/실패 ② 짧은 원문·인용 링크 ③ 식약처 exact 값·단위·"포장 확인". 미언급 ≠ 위험 |
| P0-3 | 모델 전환 | `[다른 AI 답변 보기]` 한 탭으로 다음 모델(후보·원문·인용 실측 차이). 모델 칩 6개 직접 선택도 가능. 순서 ≠ 선호 |
| P0-4 | 뉴스 1개 | 위 표의 12-27 `food-frozen-best-general` 인용 26건 집계를 응답 citations에서 직접 계산(`aggregateCitations`). 질문 1개·판 한정 문구 고정 |
| P0-5 | 공유 PNG | `lib/og.tsx` `V9Og` + `app/api/og/route.tsx?type=v9&model=` — 질문·판·모델·제품·출처·DB 날짜. 1200×630 실측 캡처 |
| P0-6 | API v2 확장 | `lib/genrankApi.ts` parser가 citations·`entities[].rank`·`cells_4w`(UI 숨김)·실패 행·방법론·roster 보존. `/api/genrank/{slug}` additive |
| P0-7 | 판별 캐시 | `lib/v9-edition-cache.ts` — `data/v9-editions/2026-12-27/` 4종(결과·overview·history·esearch) + `manifest.json`(sha256) + 메모리 L2 + 쿼터 가드 + ETag/304·Retry-After·stale |
| P0-8 | 엔티티 순위 | `lib/entityRank.ts` + `app/api/genrank/entity/[slug]/route.ts` + `data/entity-index.json`(스냅샷 1,413 슬러그 + 실측 ID 30건 + exact 표본 1건) |
| P0-9 | 렌즈 | `lib/v9-answer-lens.ts` — 순수 함수. 모델별 언급, 후보(등장 순번), 인용, 식약처 필드, 추이·뉴스 문구, 폴백 |
| P0-10 | 재확인 강화 | `lib/recheck.ts` — `modelIds` 집합·`methodology`·`basis`(단위)·week 검증. 같은 수 다른 roster·6→8 모델·방법론 7.3→8.0 → `비교 불가, 기준 주 유지 / 포장 확인` |
| P0-11 | 미매칭 안내 | `ScanStudio` — 미매칭 이름을 지어내지 않고 비슷한 이름 자동 연결 금지 안내 보강 |
| 보존 | 기존 기능 | `/p` 1,413 · canonical/sitemap · 253 exact · `/scan` `/basket` `/facts` `/states` `/verify` · 기존 133 테스트 전부 통과 |

### v9 데이터의 정직성

- `data/v9-editions/2026-12-27/`의 4개 JSON은 **2026-12-29 00:40 KST 서버 측 실측 GenRank API v2 응답 그대로**입니다(회의 단계 4콜). 이번 작업에서 `GENRANK_API_KEY`가 없어 새 업스트림 호출은 **0회**이며, 모든 수치·인용·순위는 이 응답과 `data/snapshot.json`의 식약처 공개 DB에서만 읽습니다.
- `data/entity-index.json`: 제품 1,413개의 GenRank 엔티티 슬러그는 1,413/1,413 보존. 엔티티 ID는 12-27 판 응답에 포함된 30건 + `/entities/search` exact 1건(빠삐코, score 1)만 확인했습니다. **전체 매핑 실패율은 전수 호출 금지로 미측정**이며 표본 1건(0/1 실패)만 기록합니다 — 추정하지 않습니다.
- 순위는 **GenRank 아이스크림(products-food-frozen) 카테고리 노출 순위**이며 영양·품질 순위가 아닙니다. 추이 145→103→96은 세 번의 관측이고 분모(555→528→556)와 방법론(7.1→7.2→7.3)이 달라 "3주 연속 개선" 같은 표현을 쓰지 않습니다.
- 같은 질문 응답의 인용 26건은 **질문 전체 답변의 인용**입니다. 특정 제품(빠삐코)의 근거로 귀속하지 않으며, 구매 원인·소비자 반응·부작용의 증거가 아닙니다.
- 뉴스 인사이트 수치는 `food-frozen-best-general` 1개 질문 · 2026-12-27 판 · 응답 6개 한정입니다. 다른 질문·판에 일반화하지 않습니다.
- "미언급 ≠ 위험": 빠삐코가 12-27 답변 6곳에서 언급되지 않았다는 사실은 위험이나 품질 나쁨을 뜻하지 않습니다.

## v9 수치 검증 요약

| 검증 | 실측 |
| --- | --- |
| 파서 | 12-27 결과: 6모델·citations 26건·`entities[].rank`·`cells_4w` 438셀·방법론 7.3·실패 0 |
| overview | 빠삐코 `products-food-frozen` **96위 / 556** · 식품및음료 1,673/7,226 · 제품 12,144/54,869 · 4주 48회 중 2회 언급(4.2%) · 질문 2개 |
| 뉴스 | 인용 26 = 쇼핑 9 + 포털 9 + 소셜 3 + 기타 2 + 미디어 1 + 커뮤니티 1 + 공공 1 → 쇼핑·포털 18/26 **69.2%** · 공공 1/26 **3.8%** · 네이버 쇼핑 7 + 블로그 6 = 13/26 **50%** |
| 식약처 | 빠삐코 exact 3행(100ml): 열량 123~125 kcal · 당류 17.69~20 g · 나트륨 19 mg · 기준일 2026-12-23 |
| 테스트 | 기존 133 + v9 30 = **163/163** (`npm test`) |
| 화면 | 390×844 · 1280×800 · 320×568 · 1440×900 캡처, 가로 넘침 0, 대비 ≥4.5:1, 키보드·JS-off 확인 (`scripts/verify-v9.mjs`) |

## v9 캡처 (Playwright viewport · 물리폰 미검증)

| 화면 | 파일 |
| --- | --- |
| 첫 화면 앞면 390×844 | [`docs/screenshots-v9/v9-home-390.png`](docs/screenshots-v9/v9-home-390.png) |
| [뒷면 떼기] 뒤 390×844 | [`docs/screenshots-v9/v9-peeled-390.png`](docs/screenshots-v9/v9-peeled-390.png) |
| [다른 AI 답변 보기] 전환 후 390×844 | [`docs/screenshots-v9/v9-model-switch-390.png`](docs/screenshots-v9/v9-model-switch-390.png) |
| 1280×800 · 320×568 · 1440×900 | [`v9-home-1280.png`](docs/screenshots-v9/v9-home-1280.png) · [`v9-home-320.png`](docs/screenshots-v9/v9-home-320.png) · [`v9-home-1440.png`](docs/screenshots-v9/v9-home-1440.png) |
| 공유 PNG · /verify · /states | [`v9-og.png`](docs/screenshots-v9/v9-og.png) · [`v9-verify-390.png`](docs/screenshots-v9/v9-verify-390.png) · [`v9-states-390.png`](docs/screenshots-v9/v9-states-390.png) |
| 검증 로그 | [`docs/screenshots-v9/results.json`](docs/screenshots-v9/results.json) · [`verify-v9-log.txt`](docs/screenshots-v9/verify-v9-log.txt) |

---


## 이전 버전 기록 (v8.2 이하)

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
