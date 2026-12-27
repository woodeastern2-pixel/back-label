# 뒷면 스티커 — GenRank 2027 개발 트랙 제출 문서 (v8.2)

[서비스](https://back-label.amplify.app/) · [출처 및 검증](/verify) · [상태 안내 7종](/states) · [기술 설명과 검증 자료](../README.md) · [v8.2 캡처](/docs/screenshots-v8_2/) · [시연 영상](https://www.youtube.com/watch?v=KwFqqsm3wBo)

![뒷면 스티커 v8.2 — 가시 절대 URL과 뒤집은 비교 카드 390×844](screenshots-v8_2/v8_2-flipped-390.png)

*390×844 viewport (물리폰 미검증) · 당류 17.69~20g vs 4.29g · 가시 절대 URL https://www.genrank.com/ko-kr/q/food-frozen-best-general · 2026-12-20 GenRank 측정 · 이번 주 2026-12-27 API · 식약처 DB 기준일 2026-12-23*

---

## 1. 제출용 작품 설명 (2,000자 이내)

<!-- DESC1-START -->
뒷면 스티커 — 마트에서 아이 간식을 고르기 직전, AI 추천 간식 두 개의 뒷면 빈칸을 뒤집어 AI가 말하지 않은 식약처 공개값과 GenRank 원문 https://www.genrank.com/ko-kr/q/food-frozen-best-general 을 확인하고, 기준 하나를 바꿔 후보를 직접 정해 이유와 함께 저장하는 웹앱입니다. 첫 카피는 "앞면은 AI가 말한 것, 뒷면은 AI가 말하지 않은 것"입니다.

■ 실행 (Node.js 24.24.0, engines >=20.9.0)
npm ci → npm test → npm run build → npm start → http://localhost:3000. GENRANK_API_KEY는 서버 환경변수 전용(선택)이며 키 없이도 data/snapshot.json 기준 주(2026-12-20)로 전 흐름이 동작합니다.

■ GenRank.com API 직결
서버→GenRank: GET https://www.genrank.com/api/v2/questions/{slug}/results?language=ko (Bearer 키, week 생략 시 최신 주). 브라우저→자체 라우트 /api/genrank/{slug}(등록 57질문만, 미등록 404). 수치·비교 카드 바로 옆에 원문 절대 URL을 가시 텍스트로 표시합니다.

■ v8.2 「이번 주, 내 선택 다시 뒤집기」
v8.1의 기준 역전·내 결정 저장을 그대로 두고, /basket 저장 카드에서 「이번 주 다시 확인」을 누르면 같은 기준으로 /api/genrank를 다시 대조합니다. ① 같은 근거(충분한 표본 6/6) → "변경 없음 · 확인 시각" ② 근거·후보 언급 변화 → 모델·원문과 "재확인 필요", "질문 수준 집계 0/6 → 2/6(제품별 영양성분 변화 아님)"를 정직하게 표기하고 결론은 자동으로 바꾸지 않으며 사용자가 직접 변경/유지/보류를 저장 ③ 부분·빈·지연·429·오류·단위 불일치·감미료(DB 미수록) → "비교 불가, 기준 주 유지 / 포장 확인". 날짜 3분리: 2026-12-20 GenRank 비교 · 2026-12-23 식약처 DB · 2026-12-27 API. 두 제품 함께 언급이 없으면 기준 주 비교 유지.

■ 증빙 1클릭
홈 footer 「출처 및 검증」 → /verify에서 /facts·원문·실행법·/states(상태 7종 문구·캡처·재현법: 빈 검색·지연·429/키 없음·카메라 권한 거부·손상 OCR)·커밋 SHA·테스트 수·시연 영상을 확인합니다. 정상 홈 HTML에는 오류·로딩 스피너 0건.

■ 데이터·디자인
GenRank 57질문·342답변·AI 6곳·제품 1,413개를 식약처 공개 DB 350,238행과 대조해 253개(17.9%)만 정확 일치로 연결하고 미일치는 비웠습니다. 첫 HTML에 값·원문·근거 문장을 서버 렌더. 검증: npm test 133/133, 42뷰포트 가로 넘침 0·대비 최소 4.83:1, `/verify` 1클릭. 물리폰 카메라 OCR은 미검증이며 390×844 viewport 캡처와 합성 라벨로 증빙합니다.
<!-- DESC1-END -->

---

## 2. AI 도구와 다른 자료 (별도 입력란용, 400자 이내)

<!-- DESC2-START -->
ChatGPT·Codex와 Claude를 코드 작성, 화면 개선, 자동 테스트와 시연 구성에 활용했습니다. 추천 답변과 제품 언급은 GenRank.com 한국어 측정 자료(2026-12-20·2026-12-27), 공공데이터포털 전국통합식품영양성분정보와 식약처·식품안전나라의 회수·품질인증·해외직구 차단 자료를 대조했습니다. Next.js, React, Tesseract.js 한글·영어 인식 자료, Playwright, 합성 음성·배경음으로 시연 영상을 만들었습니다.
<!-- DESC2-END -->

---

## 3. 확인 방법 — 직접 실행 (링크 없이 이 문서 안에)

- **앱 정의 한 줄**: 「뒷면 스티커」는 마트에서 아이 간식을 고르기 직전, AI 추천 간식 두 개의 뒷면 빈칸을 뒤집어 AI가 말하지 않은 식약처 공개값과 GenRank 원문을 확인하고, 기준 하나를 바꿔 후보를 직접 정해 이유와 함께 장바구니에 저장하며, 다음 주에 「이번 주 다시 확인」으로 근거 변화를 대조하는 웹앱입니다.
- **정확한 Node 버전**: Node.js **v24.24.0** (package.json `engines.node: ">=20.9.0"`), npm 11.x.
- **실행/테스트/빌드 명령** (순서 그대로):
  ```sh
  npm ci
  npm test
  npm run build
  npm start
  ```
  `npm start` 뒤 http://localhost:3000. 타입 검사 `npm run typecheck`, 브라우저 전수 `npm run verify:v8.2` (로컬 프로덕션 빌드, 라이브는 `BASE=https://back-label.amplify.app REQUIRE_LIVE=1`), 캡처 `node scripts/capture-v8_2-evidence.mjs`.
- **`.env.example` 과 비밀키 없는 환경**:
  ```
  NEXT_PUBLIC_SITE_URL=https://back-label.amplify.app
  MFDS_API_KEY=sample
  GENRANK_API_KEY=
  ```
  `GENRANK_API_KEY`는 서버 런타임 전용(비밀 환경변수)이며 `NEXT_PUBLIC_` 접두사를 붙이지 않습니다. **키가 없어도** 모든 화면이 `data/snapshot.json`(2026-12-20 측정)으로 동작합니다. 키는 저장소·브라우저 응답·HTML 어디에도 드러나지 않습니다.
- **실제 호출 API 경로**:
  - GenRank.com API v2 (서버가 호출):
    ```http
    GET https://www.genrank.com/api/v2/questions/{slug}/results?language=ko
    Authorization: Bearer <서버 환경변수 GENRANK_API_KEY>
    Accept: application/json
    ```
    대표: `food-frozen-best-general` — https://www.genrank.com/ko-kr/q/food-frozen-best-general. 등록 질문 57개만 호출합니다.
  - 자체 라우트(브라우저가 호출): `GET /api/genrank/{slug}` — 미등록은 404. 응답에는 `week`, `source`(live/cache/snapshot), `reason`, 모델별 `rows[{model, stated, excerpt, entities, quotes, snippets, entityMeta}]`, `baseline`이 들어갑니다.
  - 구현: `lib/genrankApi.ts`(3.5초 타임아웃·429 Retry-After·주간 경계 캐시·동시 요청 합치기), `app/api/genrank/[slug]/route.ts`, `components/LiveDiscovery.tsx`, `lib/recheck.ts`(재확인 규칙), `lib/basket.ts`(optional 필드만 추가 — 구형 저장 손실 0).
- **상태별 화면 문구·캡처·재현법**: SSR 도움말 `/states` 와 아래 표.

  | 상태 | 화면에 보이는 문구 | 이어서 할 수 있는 것 | 개별 캡처 |
  | --- | --- | --- | --- |
  | normal 정상 | `이번 주 2026-12-27 실시간 조회 · GenRank.com API` + `지난 주 0/6 → 이번 주 2/6` | 기준 탭·빈칸 뒤집기 | `screenshots-v8_2/state-normal.png` |
  | empty 빈 결과 | 검색: "일치하는 제품이 없어요. 이름을 줄이거나 뒷면을 찍어 보세요." + "뒷면 사진으로 확인하기 →" / 질문 응답 0건: "이 질문의 응답에서 읽을 수 있는 값이 없습니다." | 검색어 줄이기, `/scan` | `state-empty.png` |
  | delay 지연 | 7초 타임아웃 → "응답이 늦어 기준 주 스냅샷으로 표시합니다." + `다시 조회` 버튼 (서버는 3.5초에 요청 취소) | `다시 조회` | `state-delay.png` |
  | api-error API 실패 | "GenRank.com 응답을 불러오지 못해 기준 주 스냅샷으로 표시합니다." / 429: "조회 한도에 도달해 잠시 후 다시 갱신합니다." — 배지 `스냅샷 기준일 2026-12-20` | `다시 조회` | `state-api-error.png` |
  | no-key 키 없음 | "서버에 조회 키가 없어 기준 주 스냅샷으로 표시합니다." 배지 `스냅샷 기준일 2026-12-20` | 스냅샷 값으로 같은 선택 흐름 | `state-no-key.png` |
  | camera-denied 카메라 권한 거부 | `/scan`: "카메라 권한이 거부되었거나 카메라가 없으면 **사진 파일 선택** 또는 **샘플 라벨로 바로 체험**으로 같은 흐름을 이어서 확인할 수 있습니다." | 사진 파일 선택, 샘플 라벨 체험 | `state-camera-denied.png` |
  | ocr-fail OCR 실패 | `/scan`: "사진을 읽지 못했습니다." + "선택한 파일이 사진(JPG·PNG)이 아니거나 손상되어 OCR이 읽지 못했습니다." + `다시 시도` | 다른 사진, 샘플 라벨, 홈 검색 | `state-ocr-fail.png` |

  7상태 합본: `screenshots-v8_2/v8_2-states-390.png` (상단 캡션 `물리폰 미검증 · 390×844 viewport · 합성 라벨`).

## 4. v8.2 변경점 (무엇을 왜 바꿨나)

| 항목 | v8.1 | v8.2 |
| --- | --- | --- |
| GenRank 연결 | 앵커는 있으나 URL 텍스트 비가시 | 비교 카드 바로 옆 앵커에 가시 절대 URL `https://www.genrank.com/ko-kr/q/food-frozen-best-general` + 발견 블록·제출문 첫 300자 명시 |
| README 실행법 | 79% 위치에 매몰 | 제목 직후 첫 20줄 Quickstart + 앞 1/3 증빙 표 |
| 상태 안내 | README·/facts 내부 | SSR `/states` 도움말 + 홈 footer 접기 링크, 7종 실제 재현 검사 |
| 디자인 실측 | 42뷰포트 | 42뷰포트 재실측(가로 넘침·첫 폴드·터치 42~44px 실측값·대비·키보드), 실패만 수정 |
| 출처·검증 | 여러 문서에 분산 | 홈 footer 「출처 및 검증」 1클릭 `/verify` (원문·실행·/states·커밋·테스트·영상) |
| 내 선택 | 기준 역전 → 저장 | + 「이번 주 다시 확인」: 변경 없음 / 재확인 필요 / 비교 불가, 자동 결론 변경 없음, 사용자가 직접 변경·유지·보류 저장 |

## 5. v8.2 캡처와 검증

| 화면 | 파일 |
| --- | --- |
| **첫 이미지 — 빈칸 뒤집기 + 가시 절대 URL(390×844)** | `docs/screenshots-v8_2/v8_2-flipped-390.png` |
| 390 첫 화면(뒤집기 전) · 열량 역전 | `v8_2-home-390.png` · `v8_2-kcal-reversal-390.png` |
| 내 결정 카드 · 장바구니 | `v8_2-saved-card-390.png` · `v8_2-basket-saved-390.png` |
| **이번 주 다시 확인 — 재확인 필요(변경 없음·비교 불가 포함)** | `v8_2-recheck-changed-390.png` · `v8_2-recheck-same-390.png` · `v8_2-recheck-incomparable-390.png` |
| **/states 상태 도움말 7종 (SSR)** | `v8_2-states-page-390.png` |
| **/verify 출처 및 검증 (SSR)** | `v8_2-verify-page-390.png` |
| 상태별 개별 캡처 7종 | `state-normal.png` · `state-empty.png` · `state-delay.png` · `state-api-error.png` · `state-no-key.png` · `state-camera-denied.png` · `state-ocr-fail.png` |
| 7상태 합본 | `v8_2-states-390.png` |

- **단위 테스트** `npm test` **133/133** — 기존 121개 + v8.2 재확인 회귀 12개(새 주·같은 주·부분/빈/지연/429/오류/키 없음·단위 불일치·감미료·구형 마이그레이션·저장 왕복) 전수 통과. `tsc --noEmit` 통과 · `npm run build` 정적 13페이지.
- **브라우저 검증** `npm run verify:v8.2` — 7경로×6크기 **42뷰포트** 가로 넘침 0 · 첫 HTML `불러오는 중` 0건·키 노출 0건 · 미등록 slug 404 · `/p` 1,413개 제품 링크 · 253 exact · 390×844 첫 폴드 · 상태 7종 실제 재현/복구 · 가시 절대 URL · /states·/verify.
- **배포**: AWS Amplify Gen3 `back-label`/production · 라이브 https://back-label.amplify.app · 커밋·배포 ID는 `/verify` 와 `data/evidence.json`에 기록.
- **시연 영상 (52.4초 세로 · v8.1 라이브 녹화)**: https://www.youtube.com/watch?v=KwFqqsm3wBo — v8.2의 화면 변화는 캡처·/verify·README로 증빙합니다(기존 영상 보존).
