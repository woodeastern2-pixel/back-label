# 뒷면 스티커 — GenRank 2027 개발 트랙 제출 문서 (v8)

[서비스](https://back-label.amplify.app/) · [기술 설명과 검증 자료](../README.md) · [v8 캡처](../docs/screenshots-v8/)

---

## 1. 제출용 작품 설명 (2,000자 이내)

뒷면 스티커 — 마트에서 아이 간식을 고르기 직전, AI 추천 간식 두 개의 뒷면 빈칸을 뒤집어 AI가 말하지 않은 식약처 공개값과 GenRank 원문을 확인하고, 후보 변경·유지·확인 보류를 이유와 함께 장바구니에 저장하는 웹앱입니다.

■ 실행 (Node.js 24.24.0, engines >=20.9.0)
npm ci → npm test → npm run build → npm start (http://localhost:3000)
.env.example 참고. 서버 환경변수 GENRANK_API_KEY는 선택이며 없어도 data/snapshot.json 기준 주(2026-12-20) 자료로 모든 흐름이 동작합니다. 키는 저장소·브라우저에 노출하지 않습니다.

■ 실제 호출 API
서버→GenRank: GET https://www.genrank.com/api/v2/questions/{slug}/results?language=ko (Authorization: Bearer <GENRANK_API_KEY>, week 생략 시 최신 측정 주)
브라우저→자체 라우트: GET /api/genrank/{slug} (등록된 질문 57개만 허용, 미등록은 404)

■ 새 차별점 「뒤집으면 내 선택이 달라진다」
첫 화면에 같은 질문에서 검증된 실제 간식 두 개(빠삐코 ↔ 라라스윗 저당 멜론바 · GenRank.com 2026-12-20 측정 · 식약처 공개 DB 정확 일치 · 100ml 기준)를 놓고 ① 내가 중요하게 보는 기준 하나를 탭(당류 표기 확인·열량 확인·감미료 확인) ② 스티커 빈칸을 눌러 뒤집으면 같은 질문·측정 주·정확한 제품의 GenRank 원문 인용(‘쭈쭈바 형태…’ / ‘라라스윗 저당 멜론바: 한 조사에서…’)과 식약처 값이 드러납니다 — 당류 17.69~20g vs 4.29g, 열량 123~125kcal vs 143kcal. 두 제품 모두 AI 답변에 이 수치는 없었고(질문 응답 6곳 중 당류·열량 0/6, 감미료 이름 1/6) 빠뜨린 수를 그대로 표시합니다. 감미료처럼 공개 DB에 없는 항목은 '직접 촬영 필요'로 /scan?product=제품에 연결. ③ 후보 변경 / 유지 / 확인 보류를 고르고 이유를 적어 장바구니에 실제 저장(새로고침 유지). ④ 스티커 하단에 '아직 확인해야 할 질문' 한 줄과 복사 버튼. 카메라가 없거나 권한을 거부해도 검색·검증 예시로 같은 흐름을 끝까지 마칠 수 있습니다.

■ 데이터와 안정성
GenRank 57질문·342답변·모델 6곳·제품 1,413개를 식약처 공개 DB 350,238행과 대조해 253개(17.9%)에 정확 일치로 영양값을 연결했고 미일치는 숫자를 비웠습니다. 첫 HTML에 실제 값·원문 인용·근거 문장을 서버에서 그대로 렌더(대기 문구 0건)하고 스냅샷 기준일 / 최근 정상 조회 / 실시간 조회와 측정 주를 배지로 구분하며, 새 측정 주(2026-12-27)가 도착하면 안내합니다. 상태 안내 6종: 빈 결과(검색 0건 → 이름 줄이기·뒷면 촬영), 지연(7초 후 다시 조회), API 실패(스냅샷 기준일+사유+다시 조회), 키 없음(스냅샷 기준일 안내), 카메라 권한 거부(사진 파일 선택·샘플 라벨 안내), OCR 실패('사진을 읽지 못했습니다'+다시 시도·대체 경로).

■ 디자인
아이보리 포장지 #EFE7D6 · 검정 잉크 #17171A · 절취선(점선) · 단일 상태색 #C2371F(항상 상태 문구와 병기). Pretendard Variable + IBM Plex Mono. 320/390/430/1280 캡처와 4상태 화면은 저장소 docs/screenshots-v8/ 에 있습니다.

■ AI 도구
ChatGPT·Codex, Claude로 코드 작성·화면 개선·자동 테스트·시연 구성을 도왔습니다. 추천 답변과 제품 언급은 GenRank.com 2026-12-20 한국어 측정 자료, 영양·회수·품질인증·해외직구 차단은 공공데이터포털·식품안전나라 공개 자료만 사용했고 지어낸 값은 없습니다.

---

## 2. AI 도구와 다른 자료 (별도 입력란용)

ChatGPT·Codex와 Claude를 코드 작성, 화면 개선, 자동 테스트와 시연 구성에 활용했습니다. 추천 답변과 제품 언급은 GenRank.com 한국어 측정 자료를 사용했습니다. 공공데이터포털 전국통합식품영양성분정보와 식품의약품안전처·식품안전나라의 회수·판매중지, 어린이 기호식품 품질인증, 해외직구 차단 자료를 대조했습니다. Next.js, React, Tesseract.js 한글·영어 인식 자료, Playwright를 사용했습니다. 화면 녹화·합성 음성·생성 배경음으로 만든 기존 해설 영상과 v6 모바일 시연은 이번 v8 화면으로 다시 촬영하지 않았습니다.

---

## 3. 확인 방법 — 직접 실행 (링크 없이 이 문서 안에)

- **앱 정의 한 줄**: 「뒷면 스티커」는 마트에서 아이 간식을 고르기 직전, AI 추천 간식 두 개의 뒷면 빈칸을 뒤집어 AI가 말하지 않은 식약처 공개값과 GenRank 원문을 확인하고, 후보 변경·유지·확인 보류를 이유와 함께 장바구니에 저장하는 웹앱입니다.
- **정확한 Node 버전**: Node.js **v24.24.0** (package.json `engines.node: ">=20.9.0"`), npm 11.x.
- **실행/테스트/빌드 명령** (순서 그대로):
  ```sh
  npm ci
  npm test
  npm run build
  npm start
  ```
  `npm start` 뒤 http://localhost:3000 에서 열립니다. 타입 검사 `npm run typecheck`, 브라우저 전수 검사 `npm run verify:v8`(로컬 프로덕션 빌드 대상, `BASE=https://back-label.amplify.app` 로 라이브 대상), 증빙 캡처 `node scripts/capture-v8-evidence.mjs`.
- **`.env.example` 과 비밀키 없는 환경**:
  ```
  NEXT_PUBLIC_SITE_URL=https://back-label.amplify.app
  MFDS_API_KEY=sample
  GENRANK_API_KEY=
  ```
  `GENRANK_API_KEY`는 서버 런타임 전용(비밀 환경변수)이며 `NEXT_PUBLIC_` 접두사를 붙이지 않습니다. **키가 없어도** 모든 화면이 `data/snapshot.json`(2026-12-20 측정)으로 동작합니다. 이때 발견 블록 배지는 `스냅샷 기준일 2026-12-20` + "서버에 조회 키가 없어 기준 주 스냅샷으로 표시합니다."로 표시됩니다. 키는 저장소·브라우저 응답·HTML 어디에도 드러나지 않습니다(라이브 응답 27개 검사 0건).
- **실제 호출 API 경로**:
  - GenRank.com API v2 (서버가 호출):
    ```http
    GET https://www.genrank.com/api/v2/questions/{slug}/results?language=ko
    Authorization: Bearer <서버 환경변수 GENRANK_API_KEY>
    Accept: application/json
    ```
    예: `food-frozen-best-general` — “아이들 간식으로 좋은 아이스크림 추천해 줘”. 등록 질문 57개만 호출합니다.
  - 자체 라우트(브라우저가 호출): `GET /api/genrank/{slug}` — 등록하지 않은 slug는 외부 호출 없이 404. 응답에는 `week`, `source`(live/cache/snapshot), `reason`, 모델별 `rows[{model, stated, excerpt, entities, quotes, snippets}]`, `baseline`이 들어갑니다.
  - 구현: `lib/genrankApi.ts`(3.5초 타임아웃·429 Retry-After·주간 경계 캐시·동시 요청 합치기), `app/api/genrank/[slug]/route.ts`, `components/LiveDiscovery.tsx`(SSR → 실시간 갱신).
- **응답 4상태 + 카메라/OCR 안내 (화면 문구 그대로)**:

  | 상태 | 화면에 보이는 문구 | 이어서 할 수 있는 것 |
  | --- | --- | --- |
  | 빈 결과 | 검색: "일치하는 제품이 없어요. 이름을 줄이거나 뒷면을 찍어 보세요." + "뒷면 사진으로 확인하기 →" / 질문 응답 0건: "이 질문의 응답에서 읽을 수 있는 값이 없습니다." | 검색어 줄이기, `/scan`으로 이동 |
  | 지연 | 7초 타임아웃 → "응답이 늦어 기준 주 스냅샷으로 표시합니다." + `다시 조회` 버튼. 서버는 3.5초에 요청 취소 | `다시 조회` |
  | API 실패 | "GenRank.com 응답을 불러오지 못해 기준 주 스냅샷으로 표시합니다." / 429: "조회 한도에 도달해 잠시 후 다시 갱신합니다." — 배지는 `스냅샷 기준일 2026-12-20`, SSR 값은 그대로 유지 | `다시 조회` |
  | 키 없음 | "서버에 조회 키가 없어 기준 주 스냅샷으로 표시합니다." 배지 `스냅샷 기준일 2026-12-20` | 스냅샷 값으로 같은 선택 흐름 완료 |
  | 카메라 권한 거부 | `/scan`: "카메라 권한이 거부되었거나 카메라가 없으면 **사진 파일 선택** 또는 **샘플 라벨로 바로 체험**으로 같은 흐름을 이어서 확인할 수 있습니다." | 사진 파일 선택, 샘플 라벨 체험 |
  | OCR 실패 | `/scan`: "사진을 읽지 못했습니다." + "선택한 파일이 사진(JPG·PNG)이 아니거나 손상되어 OCR이 읽지 못했습니다." + "카메라 권한이 거부되었거나 사진이 흐리면 사진 파일 선택으로 다른 사진을 넣거나 샘플 라벨로 바로 체험을 눌러 흐름을 이어서 볼 수 있어요. 사진은 서버로 보내지 않았습니다." + `다시 시도` | 다른 사진, 샘플 라벨, 홈 검색으로 같은 선택 흐름 |

## 4. v8 디자인 시스템 토큰

| 토큰 | 값 | 쓰는 곳 · 정한 이유 |
| --- | --- | --- |
| `--v8-paper` | `#EFE7D6` | 아이보리 포장지 바탕. 마트 간식 포장지를 뒤집는 장면을 화면 바탕으로 옮겼습니다. 미세한 가로·세로 줄무늬로 종이 결을 냅니다. |
| `--v8-paper-hi` | `#F7F1E3` | 스티커 티켓·뒤집힌 칸의 밝은 아이보리. |
| `--v8-ink` | `#17171A` | 검정 잉크 타이포·1.5px 테두리·절취선. 정보는 색이 아니라 굵기(900)·크기·숫자 정렬로 위계를 줍니다. |
| `--v8-ink-soft` | `#4A463D` | 출처·기준량·보조 설명. |
| `--v8-perf` | `rgba(23,23,26,.32)` | 절취선: A·B 열 사이(1.5px dashed), 스티커 하단·질문 구분(2px dotted), 포장지 가운데 접힘선. |
| `--v8-stamp` | `#C2371F` | **단일 상태색(인주 빨강)**. AI 말함 / 식약처 확인됨 / 직접 촬영 필요 / AI 빠뜨림 모두 이 색 하나에 **문구를 항상 병기**합니다. 색만으로 상태를 구분하지 않습니다. |
| 본문 글꼴 | Pretendard Variable (45~920) | 한글 제목 900·본문 650~750, 자간 −0.02~−0.055em. |
| 숫자 글꼴 | IBM Plex Mono 500/600 | 17.69~20g, 123~125kcal, 측정일 2026-12-20, 라벨·배지. `font-variant-numeric: tabular-nums`. |
| 여백 | 4px 눈금 (4·5·6·8·9·10·12·13·14·16·22·clamp(16~30)) | 모바일 390에서 첫 화면에 검색·기준 탭·빈칸 두 개까지 들어오게 압축. |
| 모서리 | 3~5px(스티커·칸·버튼), 999px(작은 칩·보조 버튼) | 스티커 물성을 살리되 요소마다 같은 값을 반복하지 않습니다. |
| 그림자 | `0 20px 44px -30px rgba(23,23,26,.55)` (티켓만) | 포장지 위에 놓인 스티커 한 장의 높이만. 금지된 하드 오프셋·글래스 효과 없음. |

4상태 배지 문구는 `lib/safetyPin.ts`의 네 가지 그대로입니다 — `AI 말함` · `AI 빠뜨림` · `식약처 확인됨` · `직접 촬영 필요`.

## 5. v8 실제 캡처 (모두 실제 화면)

| 파일 | 내용 |
| --- | --- |
| [`docs/screenshots-v8/v8-home-320.png`](screenshots-v8/v8-home-320.png) | 320×720 홈 첫 화면 |
| [`docs/screenshots-v8/v8-home-390.png`](screenshots-v8/v8-home-390.png) | **390×844 모바일 홈 첫 화면** — 제목·검색·기준 탭·빈칸 두 개 |
| [`docs/screenshots-v8/v8-home-430.png`](screenshots-v8/v8-home-430.png) | 430×932 홈 첫 화면 |
| [`docs/screenshots-v8/v8-home-1280.png`](screenshots-v8/v8-home-1280.png) | 1280×800 데스크톱 첫 화면 |
| [`docs/screenshots-v8/v8-flipped-390.png`](screenshots-v8/v8-flipped-390.png) | 빈칸 탭 후 — 17.69~20g vs 4.29g, 같은 질문 GenRank 원문 인용, 식약처 기준 |
| [`docs/screenshots-v8/v8-decision-saved-390.png`](screenshots-v8/v8-decision-saved-390.png) | 후보 변경 → 이유와 함께 장바구니에 저장된 화면 |
| [`docs/screenshots-v8/v8-basket-saved-390.png`](screenshots-v8/v8-basket-saved-390.png) | 저장된 장바구니 — 후보 변경 · 당류 표기 확인 · 이유 · GenRank 원문 링크 |
| [`docs/screenshots-v8/v8-discovery-ssr-390.png`](screenshots-v8/v8-discovery-ssr-390.png) | **JavaScript를 끈 상태**의 발견 블록 — 첫 HTML(SSR)에 실제 값 0/6·1/6, 근거 문장, 원문 인용, 스냅샷 기준일 2026-12-20 |
| [`docs/screenshots-v8/v8-states-390.png`](screenshots-v8/v8-states-390.png) | **4상태 합본** — 정상(발견 블록) / 빈 결과(검색 0건) / 오류(API 실패 → 스냅샷 기준일 + 다시 조회) / OCR 실패(사진을 읽지 못했습니다 + 대체 경로) |
| [`docs/screenshots-v8/v8-scan-390.png`](screenshots-v8/v8-scan-390.png) | `/scan` 첫 화면(카메라 권한 거부 안내 포함) |
| [`docs/screenshots-v8/verify-v8-log.txt`](screenshots-v8/verify-v8-log.txt) · [`results.json`](screenshots-v8/results.json) | `verify-v8` 전수 검사 기록 (42뷰포트 가로 넘침 0 · 첫 HTML에 불러오는 중 0건 · 키 노출 0건) |
