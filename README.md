# 뒷면 스티커

**뒤집으면, 내 선택이 달라진다.** 「뒷면 스티커」는 마트에서 아이 간식을 고르기 직전, AI 추천 간식 두 개의 뒷면 빈칸을 뒤집어 AI가 말하지 않은 식약처 공개값과 GenRank 원문을 확인하고, 후보 변경·유지·확인 보류를 이유와 함께 장바구니에 저장하는 웹앱입니다.

[서비스 열기](https://back-label.amplify.app/) · [제출 문서와 2,000자 설명](docs/submission-v8.md) · [v8 캡처](docs/screenshots-v8/) · [기본 기능 소개 영상 · 한국어 해설과 CC](https://youtu.be/cq3QN2XZxlI)

[출처: GenRank.com](https://www.genrank.com/ko-kr) · 기준 주 2026-12-20 · AI 6곳 · 질문 57개 · 답변 342개 · 제품명 1,413개 · 식약처 공개 DB 350,238행 대조

## v8 — 「뒤집으면 내 선택이 달라진다」 장보기 선택 스티커

첫 화면 한 장이 리포트가 아니라 **장보기에서 물건을 뒤집어 결정하는 행동**입니다.

1. **검증된 실제 간식 두 개**가 먼저 놓입니다 — 빠삐코 ↔ 라라스윗 저당 멜론바. 같은 GenRank 질문(‘아이들 간식으로 좋은 아이스크림 추천해 줘’), 같은 측정 주(2026-12-20), 식약처 공개 DB 정확 일치(exact), 같은 기준량(100ml). 화면에 `같은 질문 · GenRank.com 2026-12-20 측정 · 식약처 공개 DB 정확 일치 · 100ml 기준`을 그대로 적습니다.
2. **“내가 중요하게 보는 기준은?”** — 기준 한 개만 탭으로 고릅니다: `당류 표기 확인` · `열량 확인` · `감미료 확인`.
3. **스티커 빈칸을 눌러 뒤집기** — 뒤집기 전에는 빈칸(‘AI 답변에 당류 없음 — 눌러서 뒤집기’)이고, 누르면 같은 질문·측정 주·정확한 제품의 **GenRank 원문 인용 + 모델명**과 **식약처 공개 DB 값**이 드러납니다.
   - 당류: 빠삐코 **17.69~20g** vs 라라스윗 저당 멜론바 **4.29g** (100ml 기준). 빠삐코는 DB 3건의 값이 달라 범위로 표시, 두 제품 모두 AI 답변에는 이 수치가 없음(질문 응답 6곳 중 당류 0/6).
   - 열량: 빠삐코 **123~125kcal** vs 라라스윗 저당 멜론바 **143kcal**.
   - 감미료: 식약처 영양성분 공개 DB에 없음 → **직접 촬영 필요** + `/scan?product=제품` 링크. (돼지바 저당처럼 AI가 ‘말티톨’이라고 이름을 말한 경우는 `AI 말함`으로 표시하고 라벨 원재료명 대조를 안내합니다.)
4. **후보 변경 / 유지 / 확인 보류** — 고르면 이유 기본 문장이 채워지고(예: `당류 4.29g(100ml) 확인 · 후보 변경 → 라라스윗 저당 멜론바`), 이유를 고쳐 **장바구니에 실제 저장**합니다. 새로고침 뒤에도 저장된 결정(후보 변경·기준·이유·측정 주)이 그대로 남고 `/basket`에 결정 칩이 붙습니다.
5. **스티커 하단 한 줄 “아직 확인해야 할 질문”** — 공개 DB로 끝나지 않는 것(범위로 적은 값·라벨 전용 항목)을 그대로 적고, 복사 버튼은 보조로 둡니다.
6. 검색으로 다른 간식을 고르면 같은 흐름이 그 제품 쌍으로 바뀝니다(불닭볶음면 ↔ 농심 신라면: AI 530kcal [AI 말함] vs 식약처 100g 379kcal). 카메라가 없거나 권한을 거부해도 검색·검증 예시로 같은 흐름을 끝까지 마칠 수 있습니다. **실제 촬영 결과인 척하는 자동 데모는 없습니다.**

### 데이터 무결성 규칙 (지어낸 값 0)

- 값은 `data/snapshot.json`의 `claims`(GenRank 답변 인용에서 규칙으로 읽은 값)와 `mfds.nutrition`(식약처 공개 DB)에서만 읽습니다.
- 비교 가능 표시(`comparable`)는 **같은 질문 · 같은 측정 주 · 정확 일치(exact) · 같은 기준량(basis)** 일 때만 켜집니다(신라면처럼 이름 포함 일치(contains)면 “식약처 공개 DB 값은 제품별로 확인 필요”로 정직하게 적습니다).
- GenRank 응답의 **등장 순서는 추천 1순위로 해석하지 않습니다**. 순위 문구를 만들지 않습니다.
- 이 질문·측정 주 응답에서 제품 이름이 확인되지 않아도 **“추천 0회”라고 하지 않고** “이 질문 응답에서 이 제품을 설명한 문장은 확인되지 않습니다”로만 적습니다.
- AI가 말하지 않은 수치를 AI가 말한 것처럼, 식약처 DB에 없는 값을 있는 것처럼 쓰지 않습니다. 건강·안전 판단이나 추정 영양값도 없습니다.
- 미일치 1,160건은 `이름 후보 있음 118 · 2글자 이하 33 · 공식 DB 미수록(촬영 확인) 1,009`로 나눠 숫자를 비웁니다.

### 첫 HTML(SSR)에 실제 값 · 원문 인용 · 근거 문장

- `lib/liveDiscovery.ts`의 `buildDiscoveryInitial(question)`이 서버에서 `data/snapshot.json` 질문 답변으로 발견 데이터를 조립하고, `components/LiveDiscovery.tsx`가 **첫 렌더(SSR 포함)에 그 값을 그대로 그립니다.** 클라이언트에서 `/api/genrank/{slug}`로 갱신합니다.
- 첫 HTML에는 `AI 6곳 중 — 열량·당류·나트륨·원산지 말한 답변 0/6 · 감미료 이름 1/6`, 원문 근거 문장(Google AI Overviews의 “알룰로스, 에리스리톨…”), 엇갈린 원문 인용, `스냅샷 기준일 2026-12-20` 배지, 17.69~20g · 4.29g · 123~125kcal · 143kcal가 들어 있습니다. **`불러오는 중` 문구는 첫 HTML에 0건**입니다(홈·질문·제품·`/scan`·`/basket`·`/facts`·`/p` 확인).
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

서버는 같은 측정 주의 정상 답변을 모델별 한 번씩 세고, 전체 본문에서 당류·열량·나트륨 수치와 감미료 이름·원산지 언급 여부를 찾습니다. 제품 언급은 답변에 연결된 제품 식별자로 따로 집계합니다. 내부 응답에는 `week`, 모델별 `rows[{model, stated, excerpt, entities, quotes, snippets}]`, 제외 건수 `omitted`, 기준 주 `baseline`, 조회 상태 `source`(`live`/`cache`/`snapshot`)와 사유 `reason`이 들어갑니다. 원문 전체(`text`)는 브라우저로 내보내지 않습니다.

| 상황 | 화면과 재조회 방식 |
| --- | --- |
| 정상 응답 | `실시간 조회` + 측정 주 표시. 같은 서버 인스턴스의 동시 요청은 한 번으로 합칩니다. |
| 같은 질문 재방문 | `최근 정상 조회` + 측정 주 표시. 다음 일요일 0시(한국 시간) 이후 첫 방문에 다시 조회. 공유 캐시 최대 1시간, 일요일을 넘기지 않음. |
| 지연 | 서버 3.5초 타임아웃, 브라우저 7초 타임아웃 → “응답이 늦어 기준 주 스냅샷으로 표시합니다.” + `다시 조회`. |
| 429 · 5xx · 네트워크 오류 | 사유 문구 + `스냅샷 기준일 2026-12-20` 배지 + `다시 조회`. 429는 `Retry-After`(없으면 60초) 동안 잠시 쉽니다. |
| 빈 응답 · 잘못된 JSON · 다른 질문 · 더 오래된 주 | 마지막 정상 자료 유지, 없으면 스냅샷. 실패 상태는 공유 캐시에 저장하지 않습니다. |
| 키 없음 | “서버에 조회 키가 없어 기준 주 스냅샷으로 표시합니다.” 스냅샷 값으로 모든 흐름 동작. |

자동 갱신 범위는 **질문별 주간 점검**입니다. 서버 인스턴스가 바뀌면 메모리 캐시는 사라집니다. 제품 목록·상세 카드·식약처 대조는 기준 주로 고정해 비교 기준을 보존합니다.

## 상태 안내 6종 (빈 결과 · 지연 · API 실패 · 키 없음 + 카메라 권한 거부 · OCR 실패)

| 상태 | 화면 문구 (그대로) | 이어서 할 수 있는 것 | 증빙 |
| --- | --- | --- | --- |
| 빈 결과 (검색) | “일치하는 제품이 없어요. 이름을 줄이거나 뒷면을 찍어 보세요.” + “뒷면 사진으로 확인하기 →” | 검색어 줄이기 · `/scan` | `docs/screenshots-v8/v8-states-390.png` (우상) |
| 빈 결과 (질문 응답 0) | “이 질문의 응답에서 읽을 수 있는 값이 없습니다.” | 다른 질문·제품 보기 | — |
| 지연 | “응답이 늦어 기준 주 스냅샷으로 표시합니다.” + `다시 조회` | `다시 조회` | `v8-states-390.png` (우하: 오류 계열) |
| API 실패 | “GenRank.com 응답을 불러오지 못해 기준 주 스냅샷으로 표시합니다.” + `다시 조회` (배지 `스냅샷 기준일 2026-12-20`, SSR 값은 그대로) | `다시 조회` | `v8-states-390.png` (좌하) |
| 키 없음 | “서버에 조회 키가 없어 기준 주 스냅샷으로 표시합니다.” (배지 `스냅샷 기준일 2026-12-20`) | 스냅샷 값으로 같은 선택 흐름 | 로컬 빌드(키 없는 환경) |
| 카메라 권한 거부 | `/scan`: “카메라 권한이 거부되었거나 카메라가 없으면 **사진 파일 선택** 또는 **샘플 라벨로 바로 체험**으로 같은 흐름을 이어서 확인할 수 있습니다.” | 사진 파일 선택 · 샘플 체험 · 홈 검색 | `docs/screenshots-v8/v8-scan-390.png` |
| OCR 실패 | `/scan`: “사진을 읽지 못했습니다.” + “선택한 파일이 사진(JPG·PNG)이 아니거나 손상되어 OCR이 읽지 못했습니다.” + “카메라 권한이 거부되었거나 사진이 흐리면 사진 파일 선택으로 다른 사진을 넣거나 샘플 라벨로 바로 체험을 눌러 흐름을 이어서 볼 수 있어요. 사진은 서버로 보내지 않았습니다.” + `다시 시도` | 다른 사진 · 샘플 라벨 · 홈 검색 | `v8-states-390.png` (우하) |

## 디자인 시스템 토큰 (v8)

| 토큰 | 값 | 쓰는 곳 · 설계 이유 |
| --- | --- | --- |
| `--v8-paper` | `#EFE7D6` | 아이보리 포장지 바탕. 마트 간식 포장지를 뒤집는 장면을 화면 바탕으로 옮겼습니다. 가로·세로 미세 줄무늬로 종이 결을 냅니다. |
| `--v8-paper-hi` | `#F7F1E3` | 스티커 티켓 · 뒤집힌 칸. |
| `--v8-ink` | `#17171A` | 검정 잉크 타이포 · 1.5px 테두리 · 절취선. 색이 아니라 굵기(900)·크기·숫자 정렬(tabular-nums)로 위계를 만듭니다. |
| `--v8-ink-soft` | `#4A463D` | 출처·기준량·보조 설명. |
| `--v8-perf` | `rgba(23,23,26,.32)` | 절취선 — A·B 열 사이 1.5px dashed, 스티커 하단·질문 구분 2px dotted, 포장지 가운데 접힘선. |
| `--v8-stamp` | `#C2371F` | **단일 상태색(인주 빨강)**. `AI 말함` · `식약처 확인됨` · `직접 촬영 필요` · `AI 빠뜨림` 모두 이 색 하나에 **문구를 항상 병기**합니다. 색만으로 상태를 구분하지 않습니다. |
| 본문 | Pretendard Variable 45~920 | 제목 900(자간 −0.055em) · 본문 650~750(−0.02em). |
| 숫자 | IBM Plex Mono 500/600 | 17.69~20g · 123~125kcal · 측정일 2026-12-20 · 배지 라벨. |
| 여백 | 4px 눈금 (4·5·6·8·9·10·12·13·14·16·22, 바깥 clamp(16~30)) | 390×844 첫 화면에 검색·기준 탭·빈칸 두 개까지 들어오도록 압축. |
| 모서리 | 3~5px(스티커·칸·버튼) · 999px(작은 보조 버튼) | 포장 스티커 물성. |
| 그림자 | `0 20px 44px -30px rgba(23,23,26,.55)` 티켓만 | 포장지 위 스티커 한 장의 높이만. 하드 오프셋·유리 효과 없음. |

CSS: [`app/v8.css`](app/v8.css) · 상태 규칙: [`lib/safetyPin.ts`](lib/safetyPin.ts) · 선택 규칙: [`lib/decision.ts`](lib/decision.ts)

## v8 실제 캡처와 화면 크기

| 화면 | 파일 |
| --- | --- |
| **390×844 모바일 첫 화면** | [`docs/screenshots-v8/v8-home-390.png`](docs/screenshots-v8/v8-home-390.png) |
| 320×720 · 430×932 | [`v8-home-320.png`](docs/screenshots-v8/v8-home-320.png) · [`v8-home-430.png`](docs/screenshots-v8/v8-home-430.png) |
| 1280×800 데스크톱 | [`docs/screenshots-v8/v8-home-1280.png`](docs/screenshots-v8/v8-home-1280.png) |
| 빈칸 뒤집기 | [`v8-flipped-390.png`](docs/screenshots-v8/v8-flipped-390.png) |
| 후보 변경 저장 | [`v8-decision-saved-390.png`](docs/screenshots-v8/v8-decision-saved-390.png) · [`v8-basket-saved-390.png`](docs/screenshots-v8/v8-basket-saved-390.png) |
| **SSR 발견 블록 (JS 끔)** | [`v8-discovery-ssr-390.png`](docs/screenshots-v8/v8-discovery-ssr-390.png) |
| **4상태 (정상/빈결과/오류/OCR 실패)** | [`v8-states-390.png`](docs/screenshots-v8/v8-states-390.png) |
| `/scan` | [`v8-scan-390.png`](docs/screenshots-v8/v8-scan-390.png) |
| verify-v8 기록 | [`verify-v8-log.txt`](docs/screenshots-v8/verify-v8-log.txt) · [`results.json`](docs/screenshots-v8/results.json) |

`verify-v8`는 7개 경로 × 6개 크기(320·360·390·430·1280·1440) = **42뷰포트에서 가로 넘침 0**, 첫 HTML에 `불러오는 중` 0건, 키 노출 0건, 외부 요청/POST/콘솔 오류 0건을 확인합니다.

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
- 단위 테스트 **114/114** (v8 결정·기준·조사·장바구니·SSR 발견 13건 포함). `tsc --noEmit` 통과, `npm run build` 정적 11페이지.
- 브라우저 전수 검사: 프로덕션 빌드에서 `npm run verify:v8`(42뷰포트), 라이브에서 `BASE=https://back-label.amplify.app REQUIRE_LIVE=1 node scripts/verify-v8.mjs`. Playwright Chromium이 설치된 환경에서 실행하세요(`npx playwright install chromium`).
- 증빙 캡처: `node scripts/capture-v8-evidence.mjs` (라이브 대상은 `BASE=https://back-label.amplify.app`).
- OCR 스트레스 평가: `npm run ocr:stress:eval -- --enhance` (합성 악조건 사진 12장).

### AWS Amplify Gen3 배포

기존 `us-east-1`의 `back-label` 앱과 `production` 환경을 사용합니다. 승인된 AWS 세션에서 검토한 커밋의 깨끗한 체크아웃으로 실행합니다. [배포 스크립트](scripts/deploy-amplify.sh)는 기존 배포를 확인하고, 운영 키가 없으면 AWS의 비공개 입력을 요청합니다. 커밋한 파일만 묶어 배포한 뒤 [운영 검사](scripts/check-live.mjs)에서 정상 인증 조회와 공유 이미지를 확인합니다.

```sh
bash scripts/deploy-amplify.sh
BASE=https://back-label.amplify.app REQUIRE_LIVE=1 node scripts/verify-v8.mjs
```

## 매대와 검색

- **검색**: 제품명·브랜드로 1,413개 제품을 찾고, 고르면 그 제품이 A가 되고 같은 질문의 식약처 DB 확인 제품이 B로 짝지어집니다(빠삐코 ↔ 라라스윗 저당 멜론바, 불닭볶음면 ↔ 농심 신라면, 죠스바 제로 ↔ 돼지바 저당). 검색어는 브라우저 안에서만 처리합니다. 비슷한 이름을 자동으로 선택하지 않습니다.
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

- v7 — 선택 전 안전핀 A vs B 확인 스티커 · 실시간 발견 블록 · 제품 옆 GenRank 원문 링크 (`2be6e6e`, 61.2/80)
- v6 — GenRank 주간 답변 조회와 검색·촬영·저장 흐름 (`a754a9c`, 63.4/80)
- v5.4 — 253/1,413 매칭·OCR 스트레스·시연 영상 (`cf768b3`, 47.6/80)
- [이전 README와 개발 기록](https://github.com/woodeastern2-pixel/back-label/blob/cf768b38fcd54085a662594af5d8c5503dd2ec36/README.md)
