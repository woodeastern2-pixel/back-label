# 「뒷면 스티커」 파격 콘셉트 3안 — 독립 프로토타입

v1(레트로 크림)·v2(순백 카드) 반려 이후, **“빈 화면 가운데 카드 1장” 틀을 부수고** 공간·레이아웃·조작·분위기가 전부 다른 시각 콘셉트 3개를
`data/snapshot.json`(2026-12-20 측정 · GenRank.com API v2 · AI 6곳 · 21문항/126답변/502 제품)의 **실제 수치·원문**만으로 만든 독립 HTML 프로토타입입니다.
(본 앱 `app/`·`components/` 코드는 건드리지 않았습니다.)

## 파일

| 경로 | 내용 |
|---|---|
| `01-pos-scanner.html` | **편의점 계산대 스캐너** — 브러시드 스테인리스 계산대 + 초록 스캔 라인 유리창 + 감열 라벨 프린터. 제품 클릭/드래그 → 스캔 플래시 → 라벨이 스르륵 출력, 다음 제품이 벨트에서 슬라이드 (4개 제품: 켈로그 → 몬스터 → 라라스윗 → 하리보) |
| `02-xray-loupe.html` | **X-Ray 돋보기 투시** — 매트 양극산화 알루미늄 그레이 정밀 광학 스튜디오. Ø320px 원형 렌즈(베젤·눈금·십자선·굴절 하이라이트)를 마우스/터치로 움직이면 `clip-path: circle()` 안에서만 껍데기가 벗겨져 **각설탕 7개 스택 + `당류 21g` + 미기재 경고 3종**이 투시됨. 렌즈를 아래로 옮기면 AI 답변 원문·통계가 드러남 |
| `03-aisle-shelf.html` | **성수동 컨셉 매대** — 화이트 알루미늄 기둥 + 3단 라이트 오크 선반 + 스포트라이트. 서로 다른 비율의 실제 제품 10종(켈로그·몬스터·컵누들·펩시·하리보·프롬잇·키토랩·라라스윗·매일두유·딥앤로우)을 CSS/SVG로 직접 그림. **켈로그 클릭 → 나머지 매대가 피사계 심도처럼 블러 + 제품 확대 + 플로팅 명세 패널**. 10종 모두 클릭 가능(뒤로가기/ESC/바깥 클릭으로 닫기) |
| `capture.mjs` | Playwright 캡처·검증 스크립트 (정적 서버 자체 기동 → 콘솔 오류 0 · 폰트 로드 · 가로 넘침 0 · 텍스트 잘림 0 · 실제 클릭/드래그/터치 동작 검증 → 스크린샷 저장) |
| `compare-board.html` | 3안 비교 보드 원본 (capture.mjs `board` 가 생성·캡처) |
| `shots/` | 캡처 산출물 (아래) |

## 산출물 (`shots/`)

- `00-three-concepts-compare.png` — 2708×1005. 3안 대표컷 나란히 + 라벨(공간/조작/장면) + 실데이터 팩트
- `01-pos-scanner-desktop.png` (1440×900 기본) · `01-pos-scanner-after.png` (스캔 후 — 라벨 출력) · `01-pos-scanner-mobile.png` (390폭, 스캔 후 전체)
- `02-xray-loupe-desktop.png` (1440×900, 렌즈가 21g·각설탕 7개 위) · `02-xray-loupe-after.png` (렌즈를 원문 구역으로 이동) · `02-xray-loupe-mobile.png` (390×844)
- `03-aisle-shelf-desktop.png` (1440×900 기본 매대) · `03-aisle-shelf-focus.png` (켈로그 클릭 — 블러 + 확대 + 명세 패널) · `03-aisle-shelf-mobile.png` · `03-aisle-shelf-mobile-focus.png` (보너스)
- `xray-drag-demo.gif` — 620×649 · 44프레임 · 18fps · 2.2MB. 렌즈가 제품 위를 쓱 훑는 짧은 루프

## 미리보기 · 재캡처

```bash
# 미리보기 (폰트 상대경로 ../public/fonts 를 쓰므로 back-label 루트에서 서빙)
cd work/genrank-2027/back-label && python3 -m http.server 8791
# → http://127.0.0.1:8791/concepts/01-pos-scanner.html  (02, 03 동일)

# 캡처 + 검증 전체 (01 → 02 + GIF → 03 → 비교 보드)
PATH=/workspace/.cache/node-v24.24.0-linux-x64/bin:$PATH \
LD_LIBRARY_PATH=/workspace/.cache/pw-libs/usr/lib/x86_64-linux-gnu \
node work/genrank-2027/back-label/concepts/capture.mjs all

# 개별: capture.mjs 01 | 02 | 03 | board   (02 는 SKIP_GIF=1 로 GIF 생략 가능)
```

## 데이터 근거 (전부 `data/snapshot.json` 실값)

- **켈로그 콘푸로스트 라이트슈거** — Claude Haiku 5.5: *“…블로그 비교표에서 당류가 21g으로 나와 있습니다. 코코팝스(30g)나 오레오오즈(28g)보다는 낮습니다.”* → 열량 `null`(누락) · 당류 `21g`(각설탕 7개, 1일 기준치 참고 42% — 50g 기준) · 원산지 누락 · 감미료 누락
- **몬스터 에너지 울트라** — GPT-6 Luna: *“355ml — 14kcal, 당류 0g”* (Gemini 3.5 Flash-Lite: *“355ml 기준 7~15kcal 내외”*)
- **라라스윗 저당 멜론바 / 생요거트바**, **하리보 골드베렌**, **오뚜기 컵누들 매콤한맛(약 120kcal)**, **프롬잇 프로틴칩(40g 160kcal·단백질 10g)**, **키토랩 스테비아 초콜릿(스테비아)**, **펩시 제로슈거 라임향**, **매일두유 99.9(당류 1.8g)**, **빙그레 딥앤로우 크런치초코(당류 2.4g)** — 각 제품의 실제 인용 모델·질문·근거 칩 그대로
- **FACT A** 아이 먹거리 9질문/54답변 — 열량 0 · 원산지 0 · 감미료 이름 1 · 감미료 언급 없음 49(91%)
- **FACT B** 제로·저당 11질문/66답변 — 감미료 이름 16 · 언급 없음 42(64%)
- **FACT C** 수입 과자 1질문/6답변 — 원산지 0 · 나라 이름 3 · 열량 0
- 공개 DB 열은 전부 `미확인` (식약처 15행 중 이름 일치 0건) — 화면 고지 문구도 앱과 동일

## 폰트 · 제약

- 로컬 폰트만 사용: `../public/fonts/PretendardVariable.woff2`, `IBM Plex Mono 400/500/600` — 외부 CDN·이미지·라이브러리 0
- `file://` 로 직접 열면 Chrome 이 폰트를 막을 수 있어 로컬 HTTP 서빙을 권장합니다.
- 캡처 환경 값(경로)은 이 작업 환경 기준이며 `CHROME`·`PORT` 환경변수로 바꿀 수 있습니다.
