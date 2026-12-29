# 뒷면 스티커 — GenRank 2027 개발 트랙 제출 문서 (v9.1 초안)

[서비스](https://back-label.amplify.app/) · [출처 및 검증](/verify) · [상태 안내 7종](/states) · [기술 설명과 검증 자료](../README.md) · [v9.1 캡처](/docs/screenshots-v9_1/)

*v9.1 구현 완료 · AWS Amplify 배포(MFA)·GenRank 0092 제출은 대표님 승인 전까지 하지 않습니다. 이 문서는 제출 전 초안입니다.*

---

## 1. 제출용 작품 설명 (2,000자 이내)

<!-- DESC1-START -->
뒷면 스티커 v9.1 「AI 6곳, 어떤 아이스크림을 말했을까?」 — GenRank.com API v2 응답이 첫 화면을 만드는 웹앱입니다. 질문 “아이들 간식으로 좋은 아이스크림 추천해 줘”(https://www.genrank.com/ko-kr/q/food-frozen-best-general)의 2026-12-27 판·방법론 7.3(출처: GenRank.com)에서 AI 6곳 답변에 이름이 나온 제품 3개를 카드로 보여 줍니다: 라라스윗 저당 멜론바(6곳 중 1곳, Claude Haiku 5.5) · 구구콘(6곳 중 1곳, Naver AI Tab) · 상하목장 얼려먹는 아이스크림 (밀크 / 초코)(6곳 중 2곳, Google AI Overviews·Naver AI Tab). 카드마다 점 6개로 어느 AI가 말했는지 표시하고, 식약처 공개 DB(기준일 2026-12-23·100ml 기준) 이름이 정확히 일치(exact)할 때만 당류·열량을 숫자로 보여 줍니다 — 라라스윗 저당 멜론바 당류 4.29 g·열량 143 kcal·나트륨 79 mg, 구구콘 당류 11.88~12.12 g·열량 188~191 kcal·나트륨 31~36 mg. 맛 묶음이라 정확 일치가 없는 상하목장은 “맛별 상이 · 포장 확인”으로만 적고 숫자를 합치지 않습니다. 카드를 누르면 AI 원문(문장 중간을 자르지 않은 발췌)·말한 모델·인용 도메인(중복 제거)·영양정보·내 목록 담기가 펼쳐지고, “내가 든 제품 찾기” 검색과 “뒷면 찍기”로 AI에 안 나온 제품도 식약처 영양정보로 확인합니다. ⓘ 안에 출처·방법론·판 날짜·한계·뉴스 인사이트(인용 26건 중 쇼핑·포털 18건 69.2%, 질문 1개·판 한정)를 접어 두었습니다. 서버는 서버 전용 키로 GET https://www.genrank.com/api/v2/questions/{slug}/results?language=ko 와 GET https://www.genrank.com/api/v2/entities/{id}/overview?language=ko 를 호출하고 판별 캐시 키(언어·scope·경로/param·week·methodology·roster hash·schema)에 따라 배포 포함 판(data/v9-editions 2026-12-27)을 먼저 읽으며 무키·429·503·Retry-After·stale·이전 주에는 날짜 찍힌 마지막 API 판으로 폴백합니다. 공유 PNG(/api/og?type=v9)는 질문 한 줄·제품·핵심 숫자·점 6개만 담았습니다. npm ci → npm test → npm run build → npm start → http://localhost:3000. 390×844·1280×800·320×568·1440×900 캡처, 대비 ≥4.5:1, 가로 넘침 0, JS-off 요약 제공.
<!-- DESC1-END -->

---

## 2. AI 도구와 다른 자료 (별도 입력란용, 400자 이내)

<!-- DESC2-START -->
ChatGPT·Codex와 Claude의 5자 회의 비평(제품보다 질문을 주인공으로)을 최우선 반영해 v9.1을 구현·검증했습니다. 추천 답변·제품 언급·인용은 GenRank.com API v2 한국어 측정 자료(2026-12-27 판·방법론 7.3)이고, 영양 수치는 식약처 공개 DB(2026-12-23 기준)와 대조했습니다. Next.js, React, Playwright, Noto Sans KR 서브셋으로 공유 PNG를 만들었습니다.
<!-- DESC2-END -->

---

## 3. 구현 요약 (심사 전 자체 점검)

| 항목 | v9.1 구현 |
| --- | --- |
| 첫 화면 | 질문 한 줄 「AI 6곳, 어떤 아이스크림을 말했을까?」 + 「AI가 말한 횟수예요. 건강 순위는 아니에요.」 + `ⓘ`(출처·판 날짜·한계·뉴스) 접기 |
| 핵심 동선 | 「내가 든 제품 찾기」 검색(1,413개 제품) + 「뒷면 찍기」(`/scan`) → 제품 카드 3개 확인 → 카드 펼쳐 AI 원문·인용·영양 확인 → 「내 목록에 담기」(`/basket`) |
| 카드 1 | 라라스윗 저당 멜론바 · 6곳 중 1곳(●○○○○○, Claude Haiku 5.5) · 식약처 exact 100ml · 당류 4.29 g · 열량 143 kcal |
| 카드 2 | 구구콘 · 6곳 중 1곳(○○○○●○, Naver AI Tab) · 식약처 exact 100ml · 당류 11.88~12.12 g · 열량 188~191 kcal |
| 카드 3 | 상하목장 얼려먹는 아이스크림 (밀크 / 초코) · 6곳 중 2곳(○○○●●○, Google AI Overviews·Naver AI Tab) · DB exact 없음 → 맛별 상이 · 포장 확인(합산 안 함) |
| 카드 펼침 | AI 원문은 문장 중간을 자르지 않은 발췌, 인용 도메인 중복 제거, 등장 순번 ≠ 선호, 식약처 영양표, 내 목록 담기 |
| 뉴스 | 하단 한 줄 + ⓘ 안 상세 — 인용 26건 중 쇼핑·포털 18건(69.2%) · 질문 1개(food-frozen-best-general) · 2026-12-27 판 한정 |
| 공유 PNG | `/api/og?type=v9` 1200×630 — 질문 한 줄 · 제품 3개 · 점 6개 · 핵심 숫자 |
| 보존 | README 최상단 GenRank API v2 호출 계약 표 · `lib/genrankApi.ts` · `lib/v9-edition-cache.ts` · `lib/entityRank.ts` · `lib/recheck.ts` · `/api/genrank/entity/[slug]`(빠삐코 96위/556) · `/p` 1,413 · `/scan` `/basket` `/facts` `/states` `/verify` · canonical/sitemap |

## 4. 정직한 한계

- 2026-12-27 판 응답 4종은 2026-12-29 00:40 KST 실측 JSON을 배포에 포함한 것이다. 작업 중 새 업스트림 호출은 0회다.
- `data/entity-index.json`의 전체 1,413개 엔티티 ID 실패율은 미측정이다(대량 호출 금지). 표본 1건(빠삐코 exact score 1)과 12-27 판 응답의 엔티티 30건만 ID가 붙어 있다.
- 물리폰이 아닌 Playwright viewport(390×844 · 1280×800 · 320×568 · 1440×900) 캡처다.
- AWS Amplify 배포 · GenRank 0092 제출은 하지 않았다.
