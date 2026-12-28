# 뒷면 스티커 — GenRank 2027 개발 트랙 제출 문서 (v9 초안)

[서비스](https://back-label.amplify.app/) · [출처 및 검증](/verify) · [상태 안내 7종](/states) · [기술 설명과 검증 자료](../README.md) · [v9 캡처](/docs/screenshots-v9/)

*v9 구현 완료 · AWS Amplify 배포(MFA)·GenRank 0092 제출은 대표님 승인 전까지 하지 않습니다. 이 문서는 제출 전 초안입니다.*

---

## 1. 제출용 작품 설명 (2,000자 이내)

<!-- DESC1-START -->
뒷면 스티커 v9 「AI 추천에도 뒷면이 있다」 — GenRank.com API 응답이 첫 화면을 직접 만드는 웹앱입니다. 질문 "아이들 간식으로 좋은 아이스크림 추천해 줘"(https://www.genrank.com/ko-kr/q/food-frozen-best-general)의 2026-12-27 판·방법론 7.3(출처: GenRank.com)에서 빠삐코의 아이스크림 노출 순위 96위/556을 72~88px 숫자로 보여 주고, "GenRank 아이스크림 노출 순위 · 영양/품질 순위 아님"을 붙입니다. 3회 측정 추이 145→103→96, 분모 555→528→556, 방법론 7.1→7.2→7.3을 함께 적어 단순 개선으로 해석하지 않게 합니다.

■ 0~3초 [뒷면 떼기] 한 번
① 모델별 언급/미언급/실패: AI 6곳의 같은 질문 답변에서 빠삐코를 말한 답변 0/6 — 미언급이 위험이나 품질 나쁨을 뜻하지 않습니다. ② 선택한 모델의 짧은 원문과 인용 링크(질문 전체 답변의 인용이며 특정 제품의 근거로 귀속하지 않음). ③ 식약처 공개 DB exact 값과 단위(2026-12-23 · 100ml 기준): 열량 123~125 kcal · 당류 17.69~20 g · 나트륨 19 mg, AI 답변에서 확인되지 않은 정보는 "포장 확인". 감미료는 DB에 없어 라벨 원재료명에서 확인합니다.

■ [다른 AI 답변 보기] 한 탭
같은 질문의 다른 모델 답변 원문·후보 제품·인용을 바로 비교합니다. 등장 순번은 답변 안 순서일 뿐 추천 1순위(선호)가 아닙니다.

■ GenRank API v2 호출 계약
서버 전용 키로 GET https://www.genrank.com/api/v2/questions/{slug}/results?language=ko 와 GET https://www.genrank.com/api/v2/entities/{id}/overview?language=ko 를 호출해 숫자·모델·인용·순위·추이를 만듭니다. 판별 캐시 키에 언어·scope·경로/param·week·methodology·roster hash·schema를 넣고 배포 포함 판(data/v9-editions 2026-12-27)을 먼저 읽습니다. 쿼터 상한 8/분·80/일·800/월, 방문자 요청은 캐시 우선. 무키·429·503·Retry-After·X-GenRank-Stale·잘못된 schema·이전 주 → 날짜 찍힌 마지막 API 판 → 12-20 스냅샷으로 폴백하며 숫자를 지어내지 않습니다.

■ 뉴스 인사이트
12-27 food-frozen-best-general 인용 26건 중 쇼핑 9·포털 9 = 18건(69.2%), 공공 1건(3.8%), 네이버 쇼핑 7+블로그 6 = 13건(50%) — 질문 1개·판 1개 한정.

■ 공유·실행
공유 PNG(/api/og?type=v9)에 질문·판·모델·제품·출처·DB 날짜를 담습니다. npm ci → npm test → npm run build → npm start → http://localhost:3000. 키 없이도 2026-12-27 배포 포함 판으로 동작합니다. 390×844·1280×800·320×568·1440×900 실제 캡처, 대비 ≥4.5:1, 가로 넘침 0, JS-off 요약 제공.
<!-- DESC1-END -->

---

## 2. AI 도구와 다른 자료 (별도 입력란용, 400자 이내)

<!-- DESC2-START -->
ChatGPT·Codex와 Claude를 바탕으로 v9 5자 회의 결론을 구현·검증했습니다. 추천 답변·제품 언급·인용·노출 순위는 GenRank.com API v2 한국어 측정 자료(2026-12-27 판·방법론 7.3, 2026-12-29 00:40 KST 실측 4콜)이고, 식약처 공개 DB(전국통합식품영양성분정보 표준데이터·2026-12-23 기준)와 대조했습니다. Next.js, React, Playwright, Noto Sans KR 서브셋으로 공유 PNG를 만들었습니다.
<!-- DESC2-END -->

---

## 3. 구현 요약 (심사 전 자체 점검)

| 항목 | v9 구현 |
| --- | --- |
| 첫 화면 | 빠삐코 96위/556 · "GenRank 아이스크림 노출 순위 · 영양/품질 순위 아님" · 2026-12-27·방법론 7.3 · 추이 145→103→96(분모·방법론 변화 표시) |
| [뒷면 떼기] | 0.3~0.8초 전환(0.4~0.5s, reduced-motion 시 즉시) → ① 모델별 언급/미언급/실패 ② 짧은 원문·인용 링크 ③ 식약처 exact 값·단위·"포장 확인" |
| 모델 전환 | [다른 AI 답변 보기] 한 탭 → 다음 모델의 원문·후보·인용. 6개 모델 모두 다른 실측 답변. 순서 ≠ 선호 |
| 뉴스 1개 | 쇼핑 9·포털 9 = 18/26(69.2%) · 공공 1/26(3.8%) · 네이버 쇼핑 7+블로그 6 = 13/26(50%), 질문 1개·판 한정 |
| 공유 PNG | `/api/og?type=v9&model=<modelId>` 1200×630 — 질문·판·모델·제품·출처·DB 날짜 |
| API·캐시 | `lib/genrankApi.ts` 확장(citations·entities[].rank·cells_4w·실패 행·방법론·roster), `lib/v9-edition-cache.ts` 판별 캐시, `lib/entityRank.ts`, `lib/v9-answer-lens.ts`, `/api/genrank/entity/[slug]`, `data/entity-index.json` |
| 재확인 강화 | `lib/recheck.ts` — model_id 집합·방법론·기준량(단위)·week 검증. 동일 수 다른 roster·6→8 모델·방법론 7.3→8.0 → 비교 불가 |
| 미매칭 | entity-index 1,413개 중 ID 30건·exact 표본 1건만 확인(전수 실패율 미측정). `ScanStudio` 미매칭 안내 보강 |
| 보존 | `/p` 1,413 · canonical/sitemap · 253 exact · `/scan` `/basket` `/facts` `/states` `/verify` · 기존 133 테스트 |

## 4. 정직한 한계

- 2026-12-27 판 응답 4종은 2026-12-29 00:40 KST 실측 JSON을 배포에 포함한 것이다. 작업 중 `GENRANK_API_KEY`가 없어 새 업스트림 호출은 0회다(쿼터 4콜은 회의 단계에서 이미 사용).
- `data/entity-index.json`의 전체 1,413개 엔티티 ID 실패율은 **미측정**이다(대량 호출 금지). 표본 1건(빠삐코 `/entities/search` exact score 1)만 확인했고, 12-27 판 응답에 포함된 엔티티 ID 30건을 더해 30/1,413건에 ID가 붙어 있다.
- 물리폰이 아닌 Playwright viewport(390×844·1280×800·320×568·1440×900) 캡처다.
- AWS Amplify 배포·GenRank 0092 제출은 하지 않았다.
