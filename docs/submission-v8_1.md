# 뒷면 스티커 — GenRank 2027 개발 트랙 제출 문서 (v8.1)

[서비스](https://back-label.amplify.app/) · [기술 설명과 검증 자료](../README.md) · [v8.1 캡처](../docs/screenshots-v8_1/) · [시연 영상](https://www.youtube.com/watch?v=KwFqqsm3wBo)

![뒷면 스티커 v8.1 — 당류 기준으로 빈칸 두 개를 뒤집은 390×844 첫 화면](screenshots-v8_1/v8_1-flipped-390.png)

*390×844 viewport (물리폰 미검증) · 당류 기준 17.69~20g vs 4.29g · 수치가 낮은 쪽 B 강조 · 뒤집은 뒤 결정 버튼까지 첫 화면 안 · 2026-12-20 GenRank 측정 · 식약처 DB 기준일 2026-12-23*

---

## 1. 제출용 작품 설명 (2,000자 이내)

<!-- DESC1-START -->
뒷면 스티커 — 마트에서 아이 간식을 고르기 직전, AI 추천 간식 두 개의 뒷면 빈칸을 뒤집어 AI가 말하지 않은 식약처 공개값과 GenRank 원문을 확인하고, 기준 하나를 바꿔 후보를 직접 정해 이유와 함께 장바구니에 저장하는 웹앱입니다.

■ 실행 (Node.js 24.24.0, engines >=20.9.0)
npm ci → npm test → npm run build → npm start (http://localhost:3000)
.env.example 참고. 서버 환경변수 GENRANK_API_KEY는 선택이며 없어도 data/snapshot.json 기준 주(2026-12-20) 자료로 모든 흐름이 동작합니다. 키는 저장소·브라우저에 노출하지 않습니다.

■ 실제 호출 API
서버→GenRank: GET https://www.genrank.com/api/v2/questions/{slug}/results?language=ko (Authorization: Bearer <GENRANK_API_KEY>, week 생략 시 최신 측정 주)
브라우저→자체 라우트: GET /api/genrank/{slug} (등록 질문 57개만 허용, 미등록은 404)

■ v8.1 차별점 「기준을 바꾸면 유리한 후보가 바뀝니다 — AI 추천이 아니라 내 기준 값 비교」
첫 화면에 같은 질문·2026-12-20 측정·식약처 공개 DB 정확 일치·100ml 기준인 두 제품(빠삐코 ↔ 라라스윗 저당 멜론바)을 놓고 ① 기준 탭 3개(당류 표기 확인·열량 확인·감미료 확인) 중 하나를 고릅니다. ② 빈칸 두 개를 눌러 뒤집으면 식약처 값이 드러납니다 — 당류 17.69~20g vs 4.29g, 열량 123~125kcal vs 143kcal. ③ 기준을 바꾸면 뒤집힌 칸을 유지한 채 값만 바뀌고, 수치가 낮은 쪽이 B(라라스윗)에서 A(빠삐코)로 뒤집혔다고 강조합니다. 건강·품질 우열은 판정하지 않습니다. ④ 후보 변경·유지·확인 보류를 이유와 함께 장바구니에 저장하면 첫 화면에 ‘내 결정 카드’가 남고 새로고침 뒤에도 유지됩니다. 390×844 첫 화면에 설명 한 줄·기준 탭·빈칸 둘·결정 버튼이 들어오고 검색·예시는 접기(토글 44px)입니다.

■ 날짜 3분리와 정직 표시
비교 기준 주 2026-12-20 GenRank 측정 · 식약처 DB 기준일 2026-12-23 · 이번 주 2026-12-27 실시간 조회(GenRank.com API)를 섞지 않습니다. 스티커에는 “이번 주(12-27)엔 두 제품 함께 언급 없음(빠삐코 0/6 · 라라스윗 1/6) → 기준 주 비교 유지”를 적고, 발견 블록은 실제 응답에서 다시 센 “지난 주 0/6 → 이번 주 2/6”(모델·원문 근거가 확인된 항목만)과 AI가 말했지만 식약처 DB에 없는 빙그레 붕어싸만코 저당(1개 150mL 당류 3g·열량 150kcal)을 ‘AI 말함 · 식약처 DB 미수록 · 직접 촬영 필요’로 표시합니다. ‘0회 추천’·‘전체 최신화’ 같은 표현은 쓰지 않습니다.

■ 데이터와 안정성
GenRank 57질문·342답변·모델 6곳·제품 1,413개를 식약처 공개 DB 350,238행과 대조해 253개(17.9%)에만 정확 일치로 영양값을 연결하고 미일치는 비웠습니다. 첫 HTML에 실제 값·원문 인용·근거를 서버에서 렌더(‘불러오는 중’ 0건). 상태 안내 7종: 빈 결과·지연(7초 후 기준 주)·API 실패·키 없음·카메라 권한 거부·OCR 실패. 물리폰 카메라 OCR은 미검증이며 390×844 viewport 캡처와 합성 라벨로 증빙합니다.

■ 디자인
아이보리 #EFE7D6 · 잉크 #17171A · 절취선 · 단일 상태색 #C2371F(항상 문구 병기) · Pretendard Variable + IBM Plex Mono. 캡처·검증은 docs/screenshots-v8_1/ 에 있습니다.
<!-- DESC1-END -->

---

## 2. AI 도구와 다른 자료 (별도 입력란용, 400자 이내)

<!-- DESC2-START -->
ChatGPT·Codex와 Claude를 코드 작성, 화면 개선, 자동 테스트와 시연 구성에 활용했습니다. 추천 답변과 제품 언급은 GenRank.com 한국어 측정 자료(2026-12-20·2026-12-27), 공공데이터포털 전국통합식품영양성분정보와 식약처·식품안전나라의 회수·품질인증·해외직구 차단 자료를 대조했습니다. Next.js, React, Tesseract.js 한글·영어 인식 자료, Playwright, 합성 음성·배경음으로 시연 영상을 만들었습니다.
<!-- DESC2-END -->

---

## 3. 확인 방법 — 직접 실행 (링크 없이 이 문서 안에)

- **앱 정의 한 줄**: 「뒷면 스티커」는 마트에서 아이 간식을 고르기 직전, AI 추천 간식 두 개의 뒷면 빈칸을 뒤집어 AI가 말하지 않은 식약처 공개값과 GenRank 원문을 확인하고, 기준 하나를 바꿔 후보를 직접 정해 이유와 함께 장바구니에 저장하는 웹앱입니다.
- **정확한 Node 버전**: Node.js **v24.24.0** (package.json `engines.node: ">=20.9.0"`), npm 11.x.
- **실행/테스트/빌드 명령** (순서 그대로):
  ```sh
  npm ci
  npm test
  npm run build
  npm start
  ```
  `npm start` 뒤 http://localhost:3000 에서 열립니다. 타입 검사 `npm run typecheck`, 브라우저 전수 검사 `npm run verify:v8.1`(로컬 프로덕션 빌드 대상, `BASE=https://back-label.amplify.app` 로 라이브 대상), 증빙 캡처 `node scripts/capture-v8_1-evidence.mjs`.
- **`.env.example` 과 비밀키 없는 환경**:
  ```
  NEXT_PUBLIC_SITE_URL=https://back-label.amplify.app
  MFDS_API_KEY=sample
  GENRANK_API_KEY=
  ```
  `GENRANK_API_KEY`는 서버 런타임 전용(비밀 환경변수)이며 `NEXT_PUBLIC_` 접두사를 붙이지 않습니다. **키가 없어도** 모든 화면이 `data/snapshot.json`(2026-12-20 측정)으로 동작합니다. 이때 발견 블록은 `스냅샷 기준일 2026-12-20` 배지 + "서버에 조회 키가 없어 기준 주 스냅샷으로 표시합니다."로 표시됩니다. 키는 저장소·브라우저 응답·HTML 어디에도 드러나지 않습니다(라이브 응답 검사 0건).
- **실제 호출 API 경로**:
  - GenRank.com API v2 (서버가 호출):
    ```http
    GET https://www.genrank.com/api/v2/questions/{slug}/results?language=ko
    Authorization: Bearer <서버 환경변수 GENRANK_API_KEY>
    Accept: application/json
    ```
    예: `food-frozen-best-general` — “아이들 간식으로 좋은 아이스크림 추천해 줘”. 등록 질문 57개만 호출합니다.
  - 자체 라우트(브라우저가 호출): `GET /api/genrank/{slug}` — 등록하지 않은 slug는 외부 호출 없이 404. 응답에는 `week`, `source`(live/cache/snapshot), `reason`, 모델별 `rows[{model, stated, excerpt, entities, quotes, snippets, entityMeta}]`, `baseline`이 들어갑니다.
  - 구현: `lib/genrankApi.ts`(3.5초 타임아웃·429 Retry-After·주간 경계 캐시·동시 요청 합치기), `app/api/genrank/[slug]/route.ts`, `components/LiveDiscovery.tsx`(SSR → 실시간 갱신).
- **상태별 화면 문구와 개별 증빙 캡처 (물리폰 미검증 · 390×844 viewport · 합성 라벨)**:

  | 상태 | 화면에 보이는 문구 | 이어서 할 수 있는 것 | 개별 캡처 |
  | --- | --- | --- | --- |
  | normal 정상 | `이번 주 2026-12-27 실시간 조회 · GenRank.com API` + `지난 주 0/6 → 이번 주 2/6` | 기준 탭·빈칸 뒤집기 | `screenshots-v8_1/state-normal.png` |
  | empty 빈 결과 | 검색: "일치하는 제품이 없어요. 이름을 줄이거나 뒷면을 찍어 보세요." + "뒷면 사진으로 확인하기 →" / 질문 응답 0건: "이 질문의 응답에서 읽을 수 있는 값이 없습니다." | 검색어 줄이기, `/scan` | `state-empty.png` |
  | delay 지연 | 7초 타임아웃 → "응답이 늦어 기준 주 스냅샷으로 표시합니다." + `다시 조회` 버튼. 서버는 3.5초에 요청 취소 | `다시 조회` | `state-delay.png` |
  | api-error API 실패 | "GenRank.com 응답을 불러오지 못해 기준 주 스냅샷으로 표시합니다." / 429: "조회 한도에 도달해 잠시 후 다시 갱신합니다." — 배지는 `스냅샷 기준일 2026-12-20`, SSR 값은 그대로 유지 | `다시 조회` | `state-api-error.png` |
  | no-key 키 없음 | "서버에 조회 키가 없어 기준 주 스냅샷으로 표시합니다." 배지 `스냅샷 기준일 2026-12-20` | 스냅샷 값으로 같은 선택 흐름 완료 | `state-no-key.png` |
  | camera-denied 카메라 권한 거부 | `/scan`: "카메라 권한이 거부되었거나 카메라가 없으면 **사진 파일 선택** 또는 **샘플 라벨로 바로 체험**으로 같은 흐름을 이어서 확인할 수 있습니다." | 사진 파일 선택, 샘플 라벨 체험 | `state-camera-denied.png` |
  | ocr-fail OCR 실패 | `/scan`: "사진을 읽지 못했습니다." + "선택한 파일이 사진(JPG·PNG)이 아니거나 손상되어 OCR이 읽지 못했습니다." + "카메라 권한이 거부되었거나 사진이 흐리면 사진 파일 선택으로 다른 사진을 넣거나 샘플 라벨로 바로 체험을 눌러 흐름을 이어서 볼 수 있어요. 사진은 서버로 보내지 않았습니다." + `다시 시도` | 다른 사진, 샘플 라벨, 홈 검색으로 같은 선택 흐름 | `state-ocr-fail.png` |

  7상태 합본: `screenshots-v8_1/v8_1-states-390.png` (상단 캡션에 `물리폰 미검증 · 390×844 viewport · 합성 라벨` 명시).

## 4. v8.1 디자인 시스템 토큰

| 토큰 | 값 | 쓰는 곳 |
| --- | --- | --- |
| `--v8-paper` | `#EFE7D6` | 아이보리 포장지 바탕(가로·세로 미세 줄무늬) |
| `--v8-paper-hi` | `#F7F1E3` | 스티커 티켓·뒤집힌 칸 |
| `--v8-ink` | `#17171A` | 검정 잉크 타이포·1.5px 테두리·절취선 |
| `--v8-ink-soft` | `#4A463D` | 출처·기준량·보조 설명 |
| `--v8-perf` | `rgba(23,23,26,.32)` | 절취선(1.5px dashed / 2px dotted) |
| `--v8-stamp` | `#C2371F` | 단일 상태색(인주 빨강) — 역전 배너·`수치 낮은 쪽`·상태 배지에 항상 문구 병기 |
| 본문 | Pretendard Variable 45~920 | 제목 900 · 본문 650~850 |
| 숫자 | IBM Plex Mono 500/600 | 17.69~20g · 123~125kcal · 측정일 |
| 터치 | 기준 탭 44px · 검색 토글 44px · 결정 버튼 42~44px | 390×844 첫 폴드 |
| 모서리 | 3~5px(스티커·칸·버튼) · 999px(작은 보조 버튼) | 포장 스티커 물성 |

CSS: `app/v8.css` (v8 토큰·스티커) + `app/v8_1.css` (v8.1 첫 폴드 압축·역전 강조·내 결정 카드·변화/정직 사례 블록)

## 5. v8.1 캡처와 검증

| 화면 | 파일 |
| --- | --- |
| **첫 이미지 — 빈칸 뒤집기(390×844)** | `docs/screenshots-v8_1/v8_1-flipped-390.png` |
| 390 첫 화면(뒤집기 전) · 열량 역전 | `v8_1-home-390.png` · `v8_1-kcal-reversal-390.png` |
| 내 결정 카드(저장 후 첫 화면) · 저장 · 장바구니 | `v8_1-saved-card-390.png` · `v8_1-decision-saved-390.png` · `v8_1-basket-saved-390.png` |
| 실시간 발견 블록(변화 0/6→2/6 · 정직 사례) | `v8_1-discovery-live-390.png` · `v8_1-discovery-top-390.png` |
| **JS 끈 SSR 첫 HTML** | `v8_1-firstfold-ssr-390.png` · `v8_1-discovery-ssr-390.png` |
| 320 · 430 · 1280 | `v8_1-home-320.png` · `v8_1-home-430.png` · `v8_1-home-1280.png` |
| 상태별 개별 캡처 7종 | `state-normal.png` · `state-empty.png` · `state-delay.png` · `state-api-error.png` · `state-no-key.png` · `state-camera-denied.png` · `state-ocr-fail.png` |
| 7상태 합본 | `v8_1-states-390.png` |
| verify-v8_1 기록 | `docs/screenshots-v8_1/verify-v8_1-log.txt` · `results.json` |

- **단위 테스트 121/121** (`npm test`, v8.1 7건 포함) · `tsc --noEmit` 통과 · `npm run build` 정적 11페이지.
- **라이브 검증** `BASE=https://back-label.amplify.app REQUIRE_LIVE=1 node scripts/verify-v8_1.mjs`: 7경로×6크기 **42뷰포트 가로 넘침 0** · 첫 HTML `불러오는 중` 0건 · 키 노출 0건 · 미등록 slug 404 · `/p` 1,413개 제품 링크 회귀 0 · 390×844 첫 폴드(설명·기준 탭·빈칸 2·뒤집은 뒤 결정 버튼) 통과 · 당류 B → 열량 A 역전 · 내 결정 카드 첫 화면 · 새로고침 유지.
- **배포**: AWS Amplify Gen3 `back-label`/production · 커밋 `99d70d07b6f1f446c21f8986d254b88e0ea522d0` · DeploymentID `gk3bltukba` · 라이브 https://back-label.amplify.app
- **시연 영상 (52초 세로 · 390×844 2x DPR · 라이브 녹화)**: https://www.youtube.com/watch?v=KwFqqsm3wBo (Shorts https://www.youtube.com/shorts/KwFqqsm3wBo) — 1080×1920 · 30fps · H.264/AAC · 52.4초 · 17.1MB · −16.0 LUFS · 커밋 `99d70d0` · 합성 음성(ko-kr-assistant-3) 내레이션 + 합성 BGM + 자막 번인 + 엔딩 카드
- **시연 영상 증빙**: 접촉 시트 12프레임 `docs/screenshots-v8_1/contact-sheet-v8-1.jpg` · ffprobe `docs/screenshots-v8_1/ffprobe-v8-1.json` · 오디오 검증 `docs/screenshots-v8_1/audio-verify-v8-1.json` · 자막 `docs/demo/captions-v8-1.srt` · 원본 MP4 `docs/demo/back-label-demo-v8-1-52s.mp4`
