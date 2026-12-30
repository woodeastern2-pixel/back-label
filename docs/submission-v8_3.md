# 뒷면 스티커 — 당류는 라라스윗, 열량은 빠삐코

GenRank 2027 개발 트랙 · 0092 · v8.3

[코드와 실행 방법](../README.md) · [구현과 검증](implementation-v8_3.md) · [59.8초 시연 영상](https://www.youtube.com/watch?v=_K3uftfoMLQ) · [화면 녹화 MP4](../public/demo/back-label-demo-v8-3.mp4) · [한국어 자막](demo/captions-v8-3.srt)

## 제출용 작품 설명

![뒷면 스티커 v8.3 — 냉동고 앞 첫 화면 390×844](screenshots-v8_3/v8_3-firstfold-390.png)

![뒷면 스티커 v8.3 — 열량으로 보면? 스티커가 A 빠삐코로 이동 390×844](screenshots-v8_3/v8_3-kcal-reversal-390.png)

*390×844 viewport (물리폰 미검증) · 첫 화면「냉동고 앞에서 아이 간식 하나만 고른다면?」· 빈칸 뒤집기 17.69~20g vs 4.29g → 열량으로 보면? 123~125kcal vs 143kcal, 빨간‘낮음’ 스티커가 B에서 A로 이동 · 가시 절대 URL https://www.genrank.com/ko-kr/q/food-frozen-best-general*
<!-- DESC1-START -->
냉동고 앞에서 아이 간식 하나만 고른다면?

“아이들 간식으로 좋은 아이스크림 추천해 줘”라는 질문의 GenRank.com 원문 https://www.genrank.com/ko-kr/q/food-frozen-best-general 에서 출발했습니다. 12월 20일 답변에는 빠삐코와 라라스윗 저당 멜론바가 등장합니다. 두 제품의 당류와 열량은 얼마일까요?

「뒷면 스티커」에서 두 빈칸을 하나씩 눌러 보세요. 방금 손끝이 닿은 자리에 식약처 공개 DB의 값과 단위가 나타납니다. 100ml당 당류는 빠삐코 17.69~20g, 라라스윗 4.29g입니다. 두 칸이 열리면 ‘당류 낮음’ 스티커가 라라스윗에 붙습니다.

이제 “열량으로 보면?”을 눌러 보세요. 두 제품은 그대로 있고 빨간 스티커 한 장이 반대편으로 건너갑니다. 같은 100ml당 열량은 빠삐코 123~125kcal, 라라스윗 143kcal입니다. 당류가 낮은 건 라라스윗, 열량이 낮은 건 빠삐코예요.

어느 쪽을 장바구니에 넣을지는 직접 고릅니다. 당류로 돌아와 ‘B로 변경’을 누르면 “당류 4.29g/100ml를 보고 라라스윗으로 바꿨어요”라는 이유가 생깁니다. 내 말로 고쳐 저장하거나 A를 유지할 수 있습니다. 감미료 이름처럼 실물이 필요한 정보는 보류하고 포장 원재료명을 확인합니다.

다음 장보기에는 저장한 질문과 제품 두 개, 내가 고른 기준으로 GenRank.com API v2의 최신 측정 답변을 다시 확인합니다. 같은 답변에서 두 제품 각각의 수치를 확인하면 원문 근거를 보여 줍니다. 수치가 빠진 제품이 확인되면 그 빈칸으로 안내합니다. 12월 27일에는 두 제품이 한 답변에 함께 나오지 않아 12월 20일 기준으로 비교합니다. 일부 응답만 오거나 조회가 실패하면 포장 확인을 안내합니다. 새 답변이 도착해도 식약처 수치와 내가 저장한 결정은 그대로입니다.

2026년 12월 20일 기준 57개 질문에서 나온 제품 1,413개를 식약처 공개 DB 350,238행과 대조했습니다. 12월 23일 기준으로 이름이 정확히 일치한 제품은 253개입니다. 같은 질문에서 기준량이 같은 두 제품의 수치 범위가 겹치지 않을 때만 낮은 쪽을 표시합니다. 제품 규격에 따라 값이 다를 수 있어 최종 확인은 손에 든 포장으로 합니다.

가입 없이 이 브라우저에 선택과 이유를 저장합니다. 제품별 원문은 /p, 질문별 답변은 /q/food-frozen-best-general, 출처와 실행 방법은 /verify, 조회 및 촬영 오류의 복구 방법은 /states에서 확인할 수 있습니다.
<!-- DESC1-END -->

## 시연 순서

1. 각각의 빈칸을 누르고 당류 표식이 오른쪽에 붙는지 확인합니다.
2. **열량으로 보면?** 을 누르면 표식이 왼쪽으로 옮겨갑니다. **당류로 보면?** 으로 돌아와도 선택은 비어 있습니다.
3. **B로 변경**을 누른 뒤 이유를 확인하고 저장합니다.
4. **다음 장보기 때 이 기준 다시 확인**으로 장바구니에 들어갑니다. 새로고침한 뒤 **이번 주 다시 확인**을 눌러 근거와 선택을 확인합니다.

## 확인 경로

- [서비스 주소](https://back-label.amplify.app/) · [검증 정보](https://back-label.amplify.app/verify) · [상태 안내](https://back-label.amplify.app/states)
- [시연 영상 YouTube](https://www.youtube.com/watch?v=_K3uftfoMLQ) · [Shorts](https://www.youtube.com/shorts/_K3uftfoMLQ)
- [대표 질문](https://back-label.amplify.app/q/food-frozen-best-general) · [제품 원문 목록](https://back-label.amplify.app/p) · [서버의 공개 응답](https://back-label.amplify.app/api/genrank/food-frozen-best-general)
- Node.js 24.24.0에서 `npm ci`, `npm test`, `npm run build`, `npm start` 순서로 실행하고 [로컬 홈](http://localhost:3000)을 엽니다. 실시간 조회 키는 서버에서만 읽습니다.
- 시연은 로컬 프로덕션 빌드에서 대표 질문의 공개 서버 응답을 그대로 받아 녹화했습니다. 390×844 viewport(2× DPR)을 1080×1920 세로 영상(lanczos 업스케일)으로 합성했고 59.8초·30fps·내레이션 합성 음성(ko-kr-assistant-3)·−16 LUFS입니다. 사이트의 배포 버전은 /verify에서 별도로 확인할 수 있습니다.

## v8.3 캡처 (`docs/screenshots-v8_3/`)

| 화면 | 파일 |
| --- | --- |
| 첫 화면 (390×844) · 데스크톱 1280 | `v8_3-firstfold-390.png` · `v8_3-home-1280.png` |
| 당류 빈칸 두 개 뒤집기 · 열량 전환 후 스티커가 A로 | `v8_3-flipped-sugar-390.png` · `v8_3-kcal-reversal-390.png` |
| B로 변경 저장(내 결정 카드) · 장바구니 | `v8_3-saved-card-390.png` · `v8_3-basket-saved-390.png` |
| /verify · /states | `v8_3-verify-page-390.png` · `v8_3-states-page-390.png` |
| 로컬 42뷰포트 실측 원본 | `verify-v8_3-local-results.json` · `verify-v8_3-local-log.txt` |

- `npm test` **150/150** · `tsc --noEmit` · `npm run build` 정적 13페이지 · 42뷰포트 가로 넘침 0 · 터치 44px 미만 0 · 대비 최소 5.15:1.
