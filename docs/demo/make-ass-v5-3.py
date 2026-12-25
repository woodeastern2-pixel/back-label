#!/usr/bin/env python3
"""「뒷면 스티커」 v5.3 시연 영상 한글 자막 (1280×720 ASS) — marks-v5-3.json 실제 녹화 시각 기준."""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
MARKS = json.load(open(os.path.join(HERE, "marks-v5-3.json"), encoding="utf-8"))
T = {m["label"]: m["t"] for m in MARKS["marks"]}
DUR = float(sys.argv[1]) if len(sys.argv) > 1 else T["08_end"] + 7.4
HOST = MARKS.get("base", "https://back-label.amplify.app").replace("https://", "").replace("http://", "").rstrip("/")


def tlabel(i):
    h = int(i // 3600)
    m = int((i % 3600) // 60)
    s = i % 60
    return f"{h}:{m:02d}:{s:05.2f}"


# (시작 표식, 끝 표식, 자막)
caps = [
    ("START", "01_hero 빠삐코", "뒷면 스티커 v5.3 — AI 추천 간식, 뒷면 먼저 보세요\\NAI 6곳 답변 342개 × 식약처 공개 DB 350,238행 · 제품 1,413개 (GenRank 2027 개발 트랙)"),
    ("01_hero 빠삐코", "02_돼지바 저당", "① 첫 화면 — ‘AI가 한 말 vs 실제 뒷면 (식약처)’ 반반 대비\\N빠삐코: AI는 열량·당류·나트륨·감미료·원산지 모두 빠뜨림\\N↔ 식약처 DB 100ml 기준 17.69~20g · 123~125kcal · 19mg"),
    ("02_돼지바 저당", "03_빠삐코 복귀", "② 대표 제품 전환 — 돼지바 저당\\NAI는 ‘감미료 말티톨’만 언급(에메랄드 태그) · 숫자 없음\\N↔ 식약처 DB 당류 2.43g · 214kcal · 100mg"),
    ("03_빠삐코 복귀", "04_매대 DB 확인됨 203", "다시 빠삐코 — 카드 하나로 앞면(AI)과 뒷면(식약처)을 나란히\\N출처 GenRank.com 2026-12-20 측정 · 실제 질문과 GenRank 원문 링크 · 측정일 표시"),
    ("04_매대 DB 확인됨 203", "04b_매대 아래 줄", "③ 전체 매대 — 첫 탭 ‘식약처 DB 확인됨 203’이 기본\\N식약처 공식 DB와 이름이 맞은 203개만 먼저 · ✓ 확인 씰 · 미등록 제품은 그대로 ‘미등록’"),
    ("04b_매대 아래 줄", "05_명세 패널 식약처 DB 확인됨", "12개/페이지 17페이지 — 아무 제품이나 눌러도 ‘미등록’이 먼저 나오지 않습니다\\N전체 1,413개 검색과 묶음 탭에서도 식약처 DB 확인 제품이 먼저 정렬됩니다"),
    ("05_명세 패널 식약처 DB 확인됨", "06_불닭 상세 진입", "제품을 누르면 명세 패널에 ‘✓ 식약처 DB 확인됨’ (미등록은 ‘식약처 DB 미등록’)\\N이름 완전일치 · 100ml 기준 당류 0g · 열량 4kcal · 나트륨 77mg — AI 원문과 나란히"),
    ("06_불닭 상세 진입", "06_불닭 영양성분 ④", "④ /p/불닭볶음면 — 실제 질문과 ‘AI 답변에 없는 정보’\\NQ. “가장 맛있는 라면과 간편식은?” · AI 답변에 없는 정보: 당류 · 나트륨 · 감미료 · 원산지"),
    ("06_불닭 영양성분 ④", "07_scan 첫 화면", "⑤ 영양성분 — 단위 기준을 나란히: AI 1봉지 기준 530kcal / 식약처 100g 기준 379kcal\\N당류·나트륨은 AI 답변에 없음 · 식약처 DB 5g · 914mg — 환산 없이 그대로"),
    ("07_scan 첫 화면", "07_scan 판정 카드", "⑥ /scan — 사진은 기기 안에서만 읽습니다 (서버 업로드 0건 · 무료 OCR)\\N샘플 라벨 label-clean.png로 체험 · tesseract.js 한국어+영어가 브라우저 안에서 실행"),
    ("07_scan 판정 카드", "07_scan 아래 단계", "OCR 판정 결과 — ‘감미료 2종 · 주의 성분 2종을 찾았어요’\\N열량 125kcal · 당류 8g(OCR 보정 확인 필요) · 나트륨 180mg · 원산지 미국산"),
    ("07_scan 아래 단계", "07_scan DB 대조", "① 원재료명 → ② 식품첨가물·감미료(아스파탐·수크랄로스) → ③ 알레르기(우유·대두)\\N부모가 먼저 보는 순서 그대로 · 못 읽은 칸은 ‘직접 입력 필요’ (지어내지 않음)"),
    ("07_scan DB 대조", "08_end", "⑤ 식약처 공개 DB 4종(회수·품질인증·직구차단) 전수 대조\\N조회 결과 없음은 안전 보증이 아닙니다 — 공식 표기·검사 이력만 보여 줍니다"),
    ("08_end", "END", f"뒷면 스티커 v5.3 — AI 추천 간식, 뒷면 먼저 보세요\\N{HOST} · github.com/woodeastern2-pixel/back-label\\N매칭률 203/1,413 (14.4%) 솔직 표시 — 데이터 부풀리기 0"),
]

events = []
for a, b, txt in caps:
    ta = 0.0 if a == "START" else T[a]
    tb = DUR if b == "END" else T[b]
    events.append((ta, tb, txt))

# 폭 점검 (한글/전각 24px, ASCII 약 13px 기준)
wide = False
for a, b, txt in events:
    for line in txt.split("\\N"):
        w = sum(24 if ord(ch) > 0x2E80 else 13 for ch in line)
        flag = "  <-- WIDE" if w > 1170 else ""
        if flag:
            wide = True
        print(f"{a:6.2f}-{b:6.2f} w~{w:4d}{flag}  {line[:44]}")

ass = """[Script Info]
ScriptType: v4.00+
PlayResX: 1280
PlayResY: 720
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Noto Sans CJK KR,24,&H00FFFFFF,&H000000FF,&H00141414,&H00141414,0,0,0,0,100,100,0,0,3,7,0,2,30,30,22,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
for a, b, txt in events:
    ass += f"Dialogue: 0,{tlabel(a)},{tlabel(b)},Default,,0,0,0,,{txt}\n"

open(os.path.join(HERE, "captions-v5-3.ass"), "w", encoding="utf-8").write(ass)
print("wrote captions-v5-3.ass", len(events), "captions · DUR", DUR, "· WIDE" if wide else "· widths ok")
