# 뒷면 스티커

**아이 간식을 고를 때, AI가 빼놓은 숫자를 포장지에서 확인하세요.** 매대에서 제품명을 검색하면 AI 답변에 빠진 항목과 식약처 자료에서 찾은 수치를 보여 줍니다. 이름이 비슷해도 ‘죠스바’의 당류 21g을 ‘죠스바 제로’에 옮겨 적지 않습니다. 이런 경우에는 그 자리에서 포장지 뒷면을 찍어 확인할 수 있습니다.

[서비스 열기](https://back-label.amplify.app/) · [v6 모바일 시연 32초 · 자막 포함](docs/demo/Back-Label-v6-Mobile.mp4) · [자막 파일](docs/demo/Back-Label-v6-Mobile.srt) · [기본 기능 소개 · 한국어 해설과 CC](https://youtu.be/cq3QN2XZxlI)

[출처: GenRank.com](https://www.genrank.com/ko-kr) · 기준 주 2026-12-20 · 모델 6개 · 질문 57개 · 답변 342개 · 제품명 1,413개

## v7 — 선택 전 안전핀, A vs B 확인 스티커

같은 GenRank 질문에서 AI가 추천한 두 제품(A·B)을 한 장의 스티커로 나란히 비교합니다. 항목은 **당류 · 열량 · 나트륨 · 감미료 · 알레르기 · 원산지 · 품질인증** 7개이고, 칸마다 네 상태 배지 중 하나가 붙습니다 — **AI 말함 / AI 빠뜨림 / 식약처 확인됨 / 직접 촬영 필요**. 빠진 칸을 누르면 그 제품을 들고 `/scan?product=…` 로 넘어가고, **링크 복사 · 요약 텍스트 복사**로 결과를 바로 공유합니다(공유 링크 `/?a=…&b=…`).

- **실시간 응답이 카드의 중심 데이터**: 홈 히어로와 제품 상세의 AI 답변·모델명·측정일·누락 항목을 `/api/genrank/{질문}` 실시간 응답(제품별 인용 `quotes` · 항목별 근거 문장 `snippets` 포함)으로 갱신합니다. 실패할 때만 기준 주 스냅샷으로 돌아가고 그렇다고 표시합니다.
- **이 서비스 아니면 알 수 없는 발견**: 항목별 말한 모델 수/분모(예: 감미료 이름 1/6), 모델별 누락 매트릭스, 엇갈린 원문 인용, 같은 제품의 식약처 공식값을 나란히 보여 줍니다. 숫자는 모두 그 응답에서 런타임에 계산합니다(`lib/liveDiscovery.ts`).
- **GenRank 원문 질문 보기 ↗**: 비교 스티커 A·B, 홈 포커스 패널, 제품 상세, 전체 제품 목록, 장바구니의 제품 정보 바로 옆에 그 제품이 추천된 GenRank 질문 직결 링크를 둡니다(질문 슬러그 → `https://www.genrank.com/ko-kr/q/{slug}`, 1,413개 제품 전수 확인).
- **장바구니**: ‘내가 고른 이유’ 입력, 확인 상태(확인 완료 N칸 / 직접 촬영 필요 M칸), 매주 GenRank 새 측정일 기준 재확인 배지, 기준 주 대비 변경 사항(당류 수치 0→1 등)을 표시합니다.

## 첫 화면에서 어디까지 보이나요?

<a href="docs/screenshots-v6/home-390.webp"><img src="docs/screenshots-v6/home-390.webp" width="218" alt="휴대폰에서 검색창, AI 답변과 식약처 당류·나트륨을 확인하는 화면"></a>
<a href="docs/screenshots-v6/home-1280.webp"><img src="docs/screenshots-v6/home-1280.webp" width="568" alt="넓은 화면의 검색 영역과 추천 답변·영양 수치 카드"></a>

| 화면 크기 · 실제 캡처 | 검색창 하단 | 나트륨 항목 하단 | 가로 넘침 |
| --- | ---: | ---: | ---: |
| [320 × 720](docs/screenshots-v6/home-320.webp) | 190 | 826 | 0 |
| [360 × 800](docs/screenshots-v6/home-360.webp) | 190 | 772 | 0 |
| [390 × 844](docs/screenshots-v6/home-390.webp) | 193 | 755 | 0 |
| [430 × 932](docs/screenshots-v6/home-430.webp) | 196 | 758 | 0 |
| [1280 × 800](docs/screenshots-v6/home-1280.webp) | 334 | 391 | 0 |
| [1440 × 900](docs/screenshots-v6/home-1440.webp) | 341 | 406 | 0 |

2026-12-25 로컬 프로덕션 빌드를 Chromium에서 열어 화면 상단부터 CSS 픽셀 단위로 쟀습니다. 검색창은 모두 바로 보입니다. 320 × 720에서는 나트륨까지 보려면 아래로 조금 내려야 합니다. [7개 경로 × 6개 화면의 측정값과 검사 결과](docs/screenshots-v6/results.json)

## 쓴 GenRank.com API 경로

[서버에서 요청하는 코드](lib/genrankApi.ts) · [Next.js 라우트](app/api/genrank/%5Bslug%5D/route.ts) · [화면에서 결과를 쓰는 코드](components/LiveDiscovery.tsx) · [A vs B 스티커](components/SafetyPinCard.tsx) · [GenRank API 문서](https://www.genrank.com/data/api)

```http
GET https://www.genrank.com/api/v2/questions/{slug}/results?language=ko
Authorization: Bearer <서버 환경변수 GENRANK_API_KEY>
Accept: application/json
```

홈에서 고른 제품, 제품 상세, 질문 상세의 **AI 답변 주간 점검**이 `GET /api/genrank/{slug}`를 호출합니다. 서버는 등록한 질문 57개만 허용합니다. 예를 들어 [아이스크림 추천 질문](https://www.genrank.com/ko-kr/q/food-frozen-best-general)은 `food-frozen-best-general`입니다. 등록하지 않은 질문은 외부 호출 없이 404를 돌려줍니다. `language=ko`로 한국어를 선택하고 `week`를 생략해 가장 최근에 측정이 끝난 주를 요청합니다. 브라우저는 인증 키를 받지 않습니다.

**응답 구조 예시**에는 [자동 테스트](tests/genrankApi.test.ts)에 쓰는 가상 답변 한 건을 넣었습니다.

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

서버는 같은 측정 주의 정상 답변을 모델별 한 번씩 세고, 전체 본문에서 당류·열량·나트륨 수치와 감미료 이름·원산지의 언급 여부를 찾습니다. 제품 언급은 답변에 연결된 제품 식별자로 따로 집계합니다. 답변 하나에 여러 제품이 나올 수 있으므로 본문에 등장한 숫자를 개별 제품의 영양 값으로 사용하지 않습니다.

내부 응답에는 측정 주 `week`, 모델별 발췌문과 표시 항목 `rows`, 제외 건수 `omitted`, 기준 주 집계 `baseline`, 조회 상태 `source`와 필요할 때 사유 `reason`을 담습니다. 발췌문은 최대 180자입니다. 각 카드에서 해당 질문 원문으로 이동할 수 있습니다.

| 상황 | 화면과 재조회 방식 |
| --- | --- |
| 정상 응답 | ‘실시간 조회’와 측정일을 표시합니다. 같은 서버 인스턴스의 동시 요청은 한 번으로 합칩니다. |
| 같은 질문 재방문 | ‘최근 정상 조회’와 측정일을 표시합니다. 다음 일요일 0시(한국 시간) 이후 첫 방문에 다시 조회합니다. 공유 캐시는 최대 1시간이며 해당 일요일을 넘기지 않습니다. |
| 새 측정이 진행 중이거나 일부 행이 빠진 경우 | 사용 가능한 같은 주의 답변만 표시합니다. 이전 주 결과가 계속 오거나 일부 행을 제외했다면 6시간 후 방문 시 다시 확인합니다. |
| 429, 5xx, 네트워크 오류, 지연 | 서버는 3.5초에 요청을 취소합니다. 429는 해당 인스턴스의 전체 질문을 잠시 쉬고, 초 단위 Retry-After가 없으면 60초 후 재시도할 수 있습니다. 브라우저는 7초 후 다시 조회 버튼을 제공합니다. |
| 빈 응답, 잘못된 JSON, 다른 질문, 더 오래된 주 | 마지막 정상 자료를 유지합니다. 정상 캐시가 없거나 키가 없으면 ‘스냅샷 기준일’과 [저장한 자료](data/snapshot.json)를 표시합니다. 실패 상태는 공유 캐시에 저장하지 않습니다. |

자동 갱신 범위는 **질문별 주간 점검**입니다. 서버 인스턴스가 교체되면 메모리 캐시는 사라집니다. 제품 목록과 상세 카드, 전체 통계, 식약처 대조는 기준 주로 고정해 비교 기준을 보존합니다. 별도 예약 수집 작업은 없습니다.

## 매대에서 확인하는 순서

1. **검색**에서 ‘죠스바 제로’를 고르세요. 일반 제품과 이름이 다른 이유와 확인을 보류한 영양 정보가 보입니다. ‘불닭볶음면’을 고르면 공개 자료에서 찾은 100g당 수치를 확인할 수 있습니다.
2. **이 제품 뒷면 찍기**를 누르면 선택한 제품이 촬영 화면까지 이어집니다. 기기 안에서 한글·영문을 읽습니다. 읽힌 제품명이 다르면 대조 전에 이름을 다시 확인하고, 보정한 값은 포장지와 대조하세요. 카메라 없이도 샘플 라벨로 체험할 수 있습니다.
3. **장바구니**에 담으면 같은 기기의 같은 브라우저에서 다시 볼 수 있습니다. 매주 일요일 오전 9시(한국 시간) 확인 일정을 캘린더 파일로 저장할 수 있습니다. 별도의 회수 통보 서비스는 제공하지 않습니다.

### 제품명이 비슷할 때

[공공데이터포털 영양성분](https://www.data.go.kr/data/15100066/standard.do) 343,821행과 식품안전나라의 [회수·판매중지](https://www.foodsafetykorea.go.kr/portal/fooddanger/suspension.do?menu_no=2713&menu_grp=MENU_NEW02) 398행, [어린이 품질인증](https://www.foodsafetykorea.go.kr/portal/board/boardDetail.do?bbs_no=bbs078&menu_no=2852&ntctxt_no=45249) 540행, [해외직구 차단](https://www.foodsafetykorea.go.kr/portal/fooddanger/foodDirectImportBlock.do) 5,479행을 대조했습니다. 2026-12-25 대조분은 총 350,238행입니다.

| 영양 정보 대조 | 제품명 수 | 표시 원칙 |
| --- | ---: | --- |
| 이름 일치 | 253 (17.9%) | 표시 기준량과 수치를 함께 제시합니다. 같은 이름의 여러 행은 범위를 남깁니다. |
| 유사한 후보 | 118 | 회사와 정확한 이름을 확인할 때까지 값을 보류합니다. |
| 자동 연결하기에 짧은 이름 | 33 | 임의 연결을 막습니다. |
| 이름으로 찾지 못함 | 1,009 | 브랜드·메뉴명도 포함합니다. 실제 포장지 촬영으로 이어집니다. |

이름에서 ‘제로’ 같은 구분이 사라지는 오매칭 후보 4건을 차단했습니다. 이름 일치만으로 동일 규격과 제조 시점까지 보장할 수 없습니다. 검색 결과가 비어도 알레르기나 회수 위험이 없다는 뜻은 아닙니다. 현재 포장지와 공식 공지를 확인하세요. [대조 기준과 사례](docs/matching-report.md)

### 기기 내 문자 인식

Tesseract.js와 한글·영어 인식 파일을 앱에서 제공합니다. 사진은 브라우저 안에서 처리합니다. 합성 악조건 사진 12장으로 확인한 74개 평가 항목 중 기본 모드는 44개, 그림자·저조도 보정은 49개를 정확히 읽었습니다. 보정 시 부분 인식 7개, 오인식 1개, 미검출 17개가 남았습니다. 손그림자·저조도에서는 5/15에서 12/15로 개선됐지만 작은 글씨에서 성능이 떨어져 **보정은 기본으로 꺼져 있습니다.** 빈 배경과 가격표에서는 값을 채우지 않았습니다.

[기본 판독 보고서](docs/screenshots-ocr-stress/REPORT.md) · [보정 결과 원본](docs/screenshots-ocr-stress/results-enhanced.json) · [전처리 코드](lib/labelContrast.ts)

## 실행과 검증

Node.js 24에서 검증했습니다. 키 없이도 저장 자료로 실행할 수 있습니다. 최신 조회를 쓰려면 [.env.example](.env.example)을 참고해 로컬 `.env.local` 또는 운영 서버의 비밀 환경변수에 `GENRANK_API_KEY`를 지정하세요. 공개 환경변수로 만들거나 Git에 추가하지 마세요.

```sh
npm ci
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run verify:v5
npm run verify
npm run ocr:stress:eval -- --enhance
npm start
```

- 로컬에서 단위 테스트 **101/101**(v7 안전핀·발견 집계·공유·원문 링크 16건 포함)와 [기존 브라우저 회귀 검사 **540/540**](docs/screenshots-v6/regression.txt)를 통과했습니다. API 성공·실패·주 변경은 테스트 응답으로 재현했고, 캡처에서는 키가 없는 경우의 동작을 확인했습니다.
- [v7 브라우저 검사](scripts/verify-v7.mjs)는 v6 검사에 더해 첫 화면의 실시간 배지·A vs B 스티커·4상태 배지·`GenRank 원문 질문 보기` 링크(비교 카드·제품 상세·목록 1,413개)·발견 블록·공유·장바구니 재확인 배지·고른 이유 저장을 확인합니다. 42개 화면에서 가로 넘침과 콘솔 오류가 없었습니다. 외부 원문 사이트의 개별 응답 상태를 모두 검사한 것은 아닙니다.
- Next.js 16 빌드에서 정적 페이지 11개를 생성합니다. 제품과 질문 상세는 요청 시 생성합니다. 개발 중에는 `npm run dev`를 사용하세요.

### AWS Amplify Gen3 배포

기존 `us-east-1`의 `back-label` 앱과 `production` 환경을 사용합니다. 승인된 AWS 세션에서 검토한 커밋의 깨끗한 체크아웃으로 실행합니다. [배포 스크립트](scripts/deploy-amplify.sh)는 기존 배포를 확인하고, 운영 키가 없으면 AWS의 비공개 입력을 요청합니다. 커밋한 파일만 묶어 배포한 뒤 [운영 검사](scripts/check-live.mjs)에서 정상 인증 조회와 공유 이미지를 확인합니다. 저장 자료로 대체된 응답은 이 검사에 통과할 수 없습니다.

```sh
bash scripts/deploy-amplify.sh
BASE=https://back-label.amplify.app node scripts/verify-v5.mjs
BASE=https://back-label.amplify.app node scripts/verify-v7.mjs
```

마지막 두 명령은 Chromium을 설치한 검증 환경에서 실행하세요. [이전 버전의 README와 개발 기록](https://github.com/woodeastern2-pixel/back-label/blob/cf768b38fcd54085a662594af5d8c5503dd2ec36/README.md)에서 데이터 수집 과정과 변경 이력을 확인할 수 있습니다.
