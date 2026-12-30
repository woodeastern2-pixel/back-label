# 뒷면 스티커 v8.3 구현 명세

기준 소스는 [47069bd](https://github.com/woodeastern2-pixel/back-label/commit/47069bd43fd64b377ddfd83ec0aa66a8615e2339)입니다. [변경한 앱 코드](https://github.com/woodeastern2-pixel/back-label/commit/b20557880ab0d1ea681650114bfe91dfc843f5f0)와 [제출용 설명](submission-v8_3.md)을 함께 확인할 수 있습니다.

## 한 장만 건너가는 스티커

제품을 고정해 둡니다. 두 빈칸을 열면 ‘↓ 당류 낮음’이 라라스윗에 붙습니다. **열량으로 보면?** 을 누르면 같은 표식이 살짝 들려 왼쪽으로 가고 ‘↓ 열량 낮음’으로 바뀝니다. 두 제품의 위치와 열린 상태가 유지되므로 사용자는 무엇이 바뀌었는지 한눈에 볼 수 있습니다. 이동하는 표식은 값 하나의 차이만 나타냅니다. 세 결정 버튼의 선택 상태는 모두 비어 있습니다.

> 당류가 낮은 건 라라스윗, 열량이 낮은 건 빠삐코예요.

## 파일별 구현과 동작

| 우선순위 | 파일과 함수 | 화면 및 처리 |
| --- | --- | --- |
| P0 1 | `app/page.tsx → HomePage`, `components/PosterHome.tsx → PosterHome`, `app/api/genrank/[slug]/route.ts → GET` | 기본 질문은 `food-frozen-best-general`입니다. SSR, 검색, 제품·질문 경로, 원문 URL, 메타데이터, `/states`와 `/verify`를 유지합니다. 어댑터와 API 계약은 아래와 같습니다. |
| P0 2 | `PosterHome`, `components/StickerPair.tsx → StickerPair, StickerValue`, `app/v8_3.css`, `app/layout.tsx` | “뒤집으면, 내 선택이 달라진다”와 “냉동고 앞에서 아이 간식 하나만 고른다면?”을 먼저 보여 줍니다. ‘다른 간식 찾기’는 작은 화면에서 접고 데스크톱에서는 왼쪽에 엽니다. 각 ‘빈칸 뒤집기’는 자체 버튼 안에서 값으로 바뀝니다. |
| P0 3 | `components/DecisionSticker.tsx → toggle, changeCriterion`, `lib/decision.ts → buildDecisionPair, lowerSide` | 당류 표기 확인 / 열량 확인 / 감미료 확인. 두 칸을 열면 ‘열량으로 보면?’과 ‘당류로 보면?’으로 왕복합니다. 두 제품이 같은 질문에 속하고 정확 일치이며 기준량과 단위가 같을 때만 수치 구간을 비교합니다. |
| P0 4 | `DecisionSticker → pickChoice, draft, save, syncSaved`, `lib/decision.ts → choiceReason`, `lib/basket.ts → saveDecision, updateBasketDecision` | “무슨 기준으로 남길까요?” 아래 ‘B로 변경’, ‘A 유지’, ‘보류’를 같은 크기로 둡니다. 고른 직후에만 한 줄 이유를 제안합니다. ‘장바구니에 저장’ 뒤 ‘다음 장보기 때 이 기준 다시 확인 →’으로 이동합니다. |
| P0 5 | `lib/pairAction.ts → pairAction, withVerifiedMissing`, `lib/genrankApi.ts → ApiRow`, `lib/recheck.ts → recheckDecision`, `app/basket/page.tsx`, `components/BasketView.tsx → runRecheck, BasketAction`, `app/basket/basket.css` | 홈은 한 번 조회한 응답으로 다음 조작을 정합니다. 장바구니는 저장한 질문·쌍·기준을 재사용합니다. 근거를 펼치거나, 빈칸을 열거나, 기준 주로 돌아가거나, 포장을 촬영합니다. |

`components/FlipStage.tsx`는 `Desk`의 단일 제품용입니다. 홈의 두 칸은 `PosterHome → DecisionSticker → StickerPair`에서 그립니다. `lib/liveDiscovery.ts`의 질문 단위 집계는 유지하고, 제품 귀속 판정은 `lib/pairAction.ts`에 분리했습니다. `docs/submission-v8_2.md`와 기존 상태 캡처는 과거 버전 증빙으로 남겼습니다.

## 첫 화면과 접근성

390×844 Chromium에서 기본 스티커와 버튼을 직접 측정했습니다. 위치는 위에서부터 CSS 픽셀 기준이며 글꼴과 브라우저에 따라 달라질 수 있습니다.

| 영역 | 위치와 동작 |
| --- | --- |
| 머리말과 검색 | 상단 메뉴 아래 질문을 두 줄로 보여 줍니다. ‘다른 간식 찾기’ 높이는 44px입니다. |
| 기준과 제품 | 기준 버튼은 각각 44px입니다. A 빠삐코, B 라라스윗 저당 멜론바의 이름은 제품 상세로 연결합니다. |
| 두 빈칸 | 각 170×126px입니다. 기본 쌍의 빈칸은 y=335~461에 있습니다. 당류에서 열량으로 바꾼 뒤에도 두 버튼의 위치·높이는 같습니다. |
| 결과와 결정 | ‘낮음’ 표식은 열린 칸 아래에만 붙습니다. ‘변경·유지·보류’는 각각 44px이며 처음과 전환 뒤 모두 y=611에서 끝납니다. 저장 카드는 기본 쌍 시연에서 y=797 안에 들어옵니다. |
| 출처 | 선택 전 화면에 GenRank 비교 기준 주 2026-12-20, 식약처 DB 기준일 2026-12-23, 가시 원문 URL을 둡니다. 원문 텍스트는 390px에서 한 줄이며 링크 높이는 44px입니다. 자세한 비교 근거는 ‘AI 원문과 비교 기준 확인’에 둡니다. |

아이보리 바탕과 검정 잉크, 인주색 표식을 사용합니다. 빨간 표식에 화살표·기준명·‘낮음’을 넣고 별도 문장으로도 결과를 알립니다. 기준은 `aria-checked`, 빈칸은 `aria-expanded`와 제품별 이름, 선택은 `aria-pressed`를 씁니다. 방향키·Tab·Space·Enter, 검색 Escape, 3px 키보드 초점선과 `prefers-reduced-motion`을 지원합니다. 동작 줄이기 모드에서는 이동 없이 표시를 바꿉니다.

자바스크립트를 끈 첫 HTML에도 질문, 두 제품, 기준 주, 식약처 기준일과 https://www.genrank.com/ko-kr/q/food-frozen-best-general 이 보입니다. `noscript`에 “빠삐코 · 100ml당 당류 17.69~20g · 열량 123~125kcal”, “라라스윗 저당 멜론바 · 100ml당 당류 4.29g · 열량 143kcal”, “감미료는 포장 원재료명에서 확인하세요. 뒤집기와 저장은 자바스크립트를 켜면 사용할 수 있어요.”를 출력합니다.

## 상태 전이와 저장

- 처음은 `sugar`, 양쪽 닫힘, `choice=null`, 이유 없음입니다. 각 탭은 그쪽만 여닫습니다. 한 칸만 확인한 경우에도 결정을 직접 남길 수 있지만 닫힌 쪽 숫자를 이유에 넣지 않습니다.
- 두 칸이 열린 경우에도 `A.max < B.min` 또는 `B.max < A.min`일 때만 ‘낮음’이 붙습니다. 경계가 같거나 범위가 겹치면 표시하지 않습니다. 감미료, 다른 질문, 불일치, 단위 차이, 수치 없음도 같습니다.
- 당류는 100ml당 A 17.69~20g, B 4.29g입니다. 열량은 A 123~125kcal, B 143kcal입니다. 앞서 열었던 상태만 유지합니다. 제품을 바꾸면 두 칸을 닫고 기준을 바꾸면 미저장 선택과 사유를 비웁니다. 공유 주소는 `?a=…&b=…&criterion=sugar`로 쌍과 기준만 전달합니다.
- ‘B로 변경’ 뒤의 예시는 “당류 4.29g/100ml를 보고 라라스윗으로 바꿨어요”입니다. 열량에서 ‘A 유지’를 누르면 “열량 123~125kcal/100ml를 보고 빠삐코를 유지했어요”가 됩니다. 당류 보류는 “포장 영양정보에서 당류를 확인한 뒤 고를게요.”입니다. 보류는 A에 보류 기록을 연결하고 화면에서 포장 확인을 안내합니다.
- `back-label:basket:v1`은 기존과 같은 브라우저 저장 키입니다. `slug, name, addedAt, savedWeek, decision, criterion, reason, questionSlug, pairSlugs, baselineWeek, dbSourceDate`를 씁니다. `decision`은 `change | keep | hold`, `criterion`은 `sugar | kcal | sweetener`, `pairSlugs`는 순서가 있는 [A, B]입니다. 이유는 80자까지 수정할 수 있습니다.
- 한 제품당 저장은 한 건입니다. 같은 질문·순서·기준·주에서 다시 저장하면 앞선 선택을 교체합니다. 재확인은 `lastCheckedWeek, lastCheckedAt, lastCheckOutcome, lastCheckSummary, lastCheckDetail, lastCheckFingerprint`만 기록합니다. 사용자가 재결정한 경우에만 `decidedAgainAt`이 붙습니다. 상대가 이미 저장돼 있으면 장바구니에서 덮어쓰지 않습니다. 구형 항목에 짝이 없으면 질문만 대조합니다.

## 실제 응답에 따라 달라지는 조작

브라우저는 `GET /api/genrank/{slug}`만 호출합니다. 등록 질문 57개를 벗어나면 404입니다. 서버가 `GET https://www.genrank.com/api/v2/questions/{slug}/results?language=ko`에 서버 환경변수로 인증합니다. `week`는 생략합니다. 어댑터는 `@aws-amplifygen3/adapter-nextjs@1.1.0`입니다.

1. `question.slug`, 일요일 `week_start`, 성공 응답의 `model_id`, `response_text`, `entities[].role`을 서버에서 검증합니다. 원문 전체와 인증 키는 브라우저에 보내지 않습니다. `rows[].entities`는 로컬 제품 slug로 변환합니다.
2. `source`가 live 또는 정상 cache, `reason` 없음, `omitted=0`, 질문 slug와 기준 주 일치, 기준 주보다 이전이 아닌 측정 주, 중복 없는 전체 표본을 요구합니다. 기본 질문은 6행입니다. `rows[].stated`는 답변 전체, `snippets`는 항목의 예문입니다. 제품별 값은 두 필드만으로 결정하지 않습니다.
3. 같은 행에 A와 B slug가 모두 있는지 찾습니다. 다른 모델에서 하나씩 언급한 경우는 공동 언급으로 세지 않습니다.

| 판정 | 보여 주는 조작과 효과 |
| --- | --- |
| 같은 행에 A·B가 있고 기준 항목이 `stated`에 있으며 `quotes[slug]`마다 해당 제품명에 연결된 수치·단위가 확인됨 | **답변 근거 보기**로 같은 모델의 두 인용을 펼칩니다. AI 인용과 DB 수치를 분리합니다. |
| 함께 나온 모든 행에서 기준이 빠졌거나, 원문에서 한 제품에만 수치가 귀속되고 다른 제품의 미기재가 검증됨 | **해당 빈칸 뒤집기**로 그 한쪽만 엽니다. 서버는 한쪽 미기재를 `entityMeta[slug].missing`에 담습니다. 양쪽이 비었으면 아직 닫힌 A, 그다음 B를 각각 따로 엽니다. |
| 정상 표본에서 공동 행 없음 | “이번 주엔 두 제품이 함께 나오지 않아 12/20 기준으로 비교해요.”와 **기준 주 비교 보기**가 나타납니다. 홈은 기준 주 근거를 열고 장바구니는 쌍과 기준을 담은 홈 링크로 연결합니다. 12/27에 빠삐코 0/6, 라라스윗 1/6, 함께 0/6이었습니다. |
| 부분·빈 응답, 지연, 키 없음, 429, 오류, 폴백, 귀속 모호, 비교 불가, 감미료 | **비교 불가·포장 확인**으로 촬영 화면을 엽니다. 혼합 인용이나 제3제품의 숫자를 빈칸에 넣지 않습니다. |

## 검증과 기존 단언의 변화

- 기존 133개 테스트의 API·검색·공개 DB·판정·저장 규칙을 보존합니다. 버전과 시연 링크를 고정한 `tests/v8_2.test.ts`는 이전 증빙도 검사하고 현재 값은 v8.3에 맞춥니다. 기존 제출문은 계속 검사합니다.
- `tests/basket83.test.ts`는 미공개 값, 보류, 범위 겹침, 교차 질문, 장바구니 재결정과 충돌을 검사합니다. `tests/pairAction.test.ts`는 같은 쌍에서 응답만 교체하는 검증, 귀속 모호, 누락, 모델 중복, 두 제품의 공동 언급 변화를 포함합니다.
- `scripts/verify-v8_2.mjs`의 이전 히어로 카피, 이유 형식, URL 한 줄 높이, 인용 위치와 중복 링크 단언을 변경했습니다. 44px 링크 안의 실제 한 줄 여부와 접힘을 연 뒤의 출처를 검증합니다. 7경로×6크기, 키보드, JS 비활성 화면, 검색·원문, OG 이미지, OCR과 복구 검증을 유지합니다.
- `scripts/check-pair-actions.mjs`는 격리된 테스트 응답으로 세 가지 조작과 실패 경로를 확인합니다. 저장한 값과 두 식약처 표기는 응답을 바꿔도 같습니다. 이 테스트 데이터는 시연에 쓰지 않습니다.
- `scripts/preview-origin.mjs`로 로컬 프로덕션에서 대표 질문의 실제 공개 API만 연결합니다. `scripts/record-v8_3.mjs`가 각 칸을 따로 눌러 녹화합니다. 물리폰의 카메라와 제삼자 채점 결과는 검증 범위에 포함하지 않습니다.

## 최종 시연 영상 (59.8초 · 1080×1920 · 내레이션)

- YouTube 공개: https://www.youtube.com/watch?v=_K3uftfoMLQ · https://www.youtube.com/shorts/_K3uftfoMLQ (채널 John Han, 2026-12-30 게시)
- 구성: 390×844 viewport(2× DPR) Chromium으로 로컬 프로덕션 + 대표 질문 공개 API 응답을 780×1688 CDP screencast로 녹화 → 1080×1920 캔버스(화면 740×1601, 하단 자막 밴드)에 ASS 자막 번인 −16.0 LUFS · 59.8초 · 30fps · H.264/AAC.
- 내레이션 9구간(ko-kr-assistant-3) + 배경음 덕킹. 순서: 냉동고 앞 질문(0:00) → 빈칸 두 개 뒤집기(0:05) → AI 원문·비교 기준 확인(0:13) → 열량으로 보면?(0:20) → 당류로 보면?(0:27) → B로 변경·이유(0:34) → 저장·새로고침(0:39) → 장바구니 「이번 주 다시 확인」·기준 주 비교(0:44) → 클로징(0:52) → 엔드카드(0:57).
- 파일: `public/demo/back-label-demo-v8-3.mp4` · `public/demo/captions-v8-3.vtt` · `docs/demo/captions-v8-3.srt` · `docs/demo/contact-sheet-v8-3.jpg` · `docs/demo/ffprobe-v8-3.json` · `docs/demo/audio-verify-v8-3.json`.
- 녹화·합성 스크립트: `work/genrank-2027/demo-v8_3/` (`record-v83.mjs` · `timeline-v83.json` · `mix-audio.py` · `make-ass.py` · `build-final.py` · `endcard.html`).
