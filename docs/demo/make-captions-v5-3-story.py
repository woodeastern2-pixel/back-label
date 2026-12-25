#!/usr/bin/env python3
"""「뒷면 스티커」 v5.3 시연 영상 — 설명형 스토리텔링 내레이션(narration-v5-3-story.json) 100% 일치 자막 생성.

- 입력: narration-v5-3-story.json (7클립 시작·길이) + review-v5-3-final/whisper-words.json (클립별 단어 시각)
- 출력: captions-v5-3-story.ass (Pretendard Bold 번인용) · captions-v5-3-story.srt (YouTube CC용)
- 폰트: fonts-final/Pretendard-{ExtraBold,Bold}.ttf (PretendardVariable.woff2 에서 wght 800/700 정적 인스턴스)
- 강조 표시: 자막 문자열 안의 [[...]] 가 포인트 색(따뜻한 옐로 #FFE080)으로 렌더된다.
"""
import json
import os
import sys
from fontTools.ttLib import TTFont

HERE = os.path.dirname(os.path.abspath(__file__))
ACCENT = "&H80E0FF&"   # ASS BGR: #FFE080
WHITE = "&HFFFFFF&"

# 스타일 정의 (1280×720)
#  - Cap   : 본문 자막 — Pretendard ExtraBold 34px, 차콜 박스 75% 불투명(알파 0x40), 흰 글씨
#  - Guide : 51.33~59.64 OCR 판정 카드 호흡의 짧은 안내 — Pretendard Bold 25px, 박스 70% 불투명(알파 0x4D)
#  - End   : 마무리 한 줄 — Pretendard ExtraBold 36px
STYLES = {
    "Cap":   dict(font="PretendardXB",   size=34, outline=11, marginv=40, spacing=0.3, box_alpha="40", file="Pretendard-ExtraBold.ttf"),
    "Guide": dict(font="PretendardBold", size=25, outline=8,  marginv=22, spacing=0.2, box_alpha="4D", file="Pretendard-Bold.ttf"),
    "End":   dict(font="PretendardXB",   size=36, outline=12, marginv=40, spacing=0.4, box_alpha="40", file="Pretendard-ExtraBold.ttf"),
}

# (시작s, 끝s, 스타일, 문구) — [[...]] = 포인트 강조
# 시각 근거: 클립 시작 = narration-v5-3-story.json start, 문장·어절 경계 = whisper 단어 타임스탬프(클립 내 상대초 + start)
CAPS = [
    # seg_00 (0.00–17.40) — "아이 간식 고를 때 AI한테 물으면 맛이나 먹기 편한 점만 알려줍니다. 정작 부모가 궁금한 당류, 열량, 원산지는 빠져 있죠. 뒷면 스티커는 AI 답변을 식약처 공식 데이터와 나란히 보여 주는 서비스예요."
    (0.00, 2.55, "Cap", "아이 간식 고를 때 AI한테 물으면"),
    (2.55, 5.70, "Cap", "맛이나 먹기 편한 점만 알려줍니다"),
    (5.80, 10.45, "Cap", "정작 부모가 궁금한 당류·열량·원산지는\n빠져 있죠"),
    (11.00, 13.35, "Cap", "[[뒷면 스티커]]는 AI 답변을"),
    (13.35, 17.05, "Cap", "[[식약처 공식 데이터]]와\n나란히 보여 주는 서비스예요"),
    # seg_01 (17.40–30.93) — "1,400개가 넘는 제품 중 식약처 DB와 확인된 간식부터 모아 볼 수 있고요. 제품을 누르면 렌즈 안에서 AI가 한 말과 공식 영양 정보를 한눈에 비교해 줍니다."
    (17.40, 19.25, "Cap", "1,400개가 넘는 제품 중"),
    (19.25, 23.45, "Cap", "[[식약처 DB]]와 확인된 간식부터\n모아 볼 수 있고요"),
    (23.85, 27.40, "Cap", "제품을 누르면 렌즈 안에서 AI가 한 말과"),
    (27.40, 30.75, "Cap", "[[공식 영양 정보]]를 한눈에 비교해 줍니다"),
    # seg_02 (30.93–43.03) — "기준이 달라서 헷갈리기 쉬운 부분도 분명하게 구분해 줘요. AI는 한 봉지 기준, 식약처는 100그램 기준이라는 걸 나란히 적어 둬서 오해를 줄입니다."
    (30.93, 34.90, "Cap", "기준이 달라서 헷갈리기 쉬운 부분도\n분명하게 구분해 줘요"),
    (35.15, 39.20, "Cap", "AI는 한 봉지 기준,\n식약처는 [[100g 기준]]이라는 걸"),
    (39.20, 41.55, "Cap", "나란히 적어 둬서 오해를 줄입니다"),
    # seg_03 (43.03–59.64) — "목록에 없는 간식은 마트에서 뒷면을 사진으로 찍어 보세요. 사진은 서버로 보내지 않고 기기 안에서만 읽습니다." → 51.33~59.64 판정 카드 호흡
    (43.03, 45.45, "Cap", "목록에 없는 간식은 마트에서"),
    (45.45, 47.45, "Cap", "뒷면을 사진으로 찍어 보세요"),
    (47.45, 51.50, "Cap", "사진은 서버로 보내지 않고\n[[기기 안에서만]] 읽습니다"),
    (51.55, 54.85, "Guide", "↑ [[기기 안에서]] 읽은 원재료·감미료·알레르기 결과"),
    # seg_04 (59.64–64.75) — "부모님이 먼저 보는 원재료명, 감미료, 알레르기 순서로 정리해 주고요."
    (59.64, 64.55, "Cap", "부모님이 먼저 보는 원재료명·감미료·알레르기\n순서로 정리해 주고요"),
    # seg_05 (64.75–68.86) — "식약처 회수·인증 목록 4종과도 바로 대조합니다."
    (64.75, 68.70, "Cap", "[[식약처 회수·인증 목록 4종]]과도\n바로 대조합니다"),
    # seg_06 (68.86–78.57) — "없는 건 없다고 솔직하게 보여 주는 간식 확인 도구, 뒷면 스티커입니다. 지금 바로 확인해 보세요."
    (68.86, 71.30, "Cap", "없는 건 없다고 솔직하게 보여 주는"),
    (71.30, 74.35, "Cap", "간식 확인 도구, [[뒷면 스티커]]입니다"),
    (74.42, 78.35, "End", "지금 바로 확인해 보세요"),
]


def ass_time(t):
    t = max(0.0, t)
    cs = int(round(t * 100))
    h, cs = divmod(cs, 360000)
    m, cs = divmod(cs, 6000)
    s, cs = divmod(cs, 100)
    return f"{h}:{m:02d}:{s:02d}.{cs:02d}"


def srt_time(t):
    ms = int(round(t * 1000))
    h, ms = divmod(ms, 3600000)
    m, ms = divmod(ms, 60000)
    s, ms = divmod(ms, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def strip_marks(s):
    return s.replace("[[", "").replace("]]", "")


def ass_text(s):
    out = []
    i = 0
    while i < len(s):
        if s.startswith("[[", i):
            j = s.index("]]", i)
            out.append("{\\c" + ACCENT + "}" + s[i + 2:j] + "{\\c" + WHITE + "}")
            i = j + 2
        else:
            out.append(s[i])
            i += 1
    return "".join(out).replace("\n", "\\N")


class Measurer:
    def __init__(self, ttf):
        f = TTFont(os.path.join(HERE, "fonts-final", ttf))
        self.upem = f["head"].unitsPerEm
        self.cmap = f.getBestCmap()
        self.hmtx = f["hmtx"].metrics
        self.missing = set()

    def width(self, line, size, spacing=0.0):
        w = 0.0
        n = 0
        for ch in line:
            g = self.cmap.get(ord(ch))
            if g is None:
                self.missing.add(ch)
                g = ".notdef"
            adv, _ = self.hmtx.get(g, (self.upem, 0))
            w += adv * size / self.upem
            n += 1
        return w + spacing * max(0, n - 1)


def main():
    meas = {k: Measurer(v["file"]) for k, v in STYLES.items() if k in ("Cap", "Guide", "End")}

    # ---- 검증: 시간 순서/겹침/길이/폰트 커버리지/줄 폭 ----
    problems = []
    prev_end = 0.0
    for i, (a, b, st, txt) in enumerate(CAPS, 1):
        if b <= a:
            problems.append(f"#{i} 시간 역전 {a}-{b}")
        if a < prev_end - 1e-9:
            problems.append(f"#{i} 이전 자막과 겹침 {a:.2f} < {prev_end:.2f}")
        prev_end = b
        m = meas[st]
        stl = STYLES[st]
        for ln in strip_marks(txt).split("\n"):
            w = m.width(ln, stl["size"], stl["spacing"])
            flag = "  <-- WIDE" if w > 1160 else ""
            if flag:
                problems.append(f"#{i} 줄 폭 {w:.0f}px > 1160 : {ln}")
            print(f"#{i:02d} {a:5.2f}-{b:5.2f} [{st:5s}] {b-a:4.2f}s w={w:5.0f}px{flag}  {ln}")
    for k, m in meas.items():
        if m.missing:
            problems.append(f"폰트 누락 글자({k}): {''.join(sorted(m.missing))}")

    # ---- ASS ----
    ass = """[Script Info]
Title: 「뒷면 스티커」 v5.3 시연 영상 — 설명형 내레이션 자막
ScriptType: v4.00+
PlayResX: 1280
PlayResY: 720
WrapStyle: 2
ScaledBorderAndShadow: yes
YCbCr Matrix: TV.709

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
"""
    for name, s in STYLES.items():
        box = f"&H{s['box_alpha']}1A1A1A"   # 차콜(#1A1A1A) + 알파(불투명도)
        ass += (
            f"Style: {name},{s['font']},{s['size']},&H00FFFFFF,&H000000FF,{box},&H001A1A1A,"
            f"0,0,0,0,100,100,{s['spacing']},0,3,{s['outline']},0,2,60,60,{s['marginv']},1\n"
        )
    ass += "\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n"
    for a, b, st, txt in CAPS:
        ass += f"Dialogue: 0,{ass_time(a)},{ass_time(b)},{st},,0,0,0,,{ass_text(txt)}\n"

    # ---- SRT (YouTube CC) ----
    srt = ""
    for i, (a, b, st, txt) in enumerate(CAPS, 1):
        srt += f"{i}\n{srt_time(a)} --> {srt_time(b)}\n{strip_marks(txt)}\n\n"

    open(os.path.join(HERE, "captions-v5-3-story.ass"), "w", encoding="utf-8").write(ass)
    open(os.path.join(HERE, "captions-v5-3-story.srt"), "w", encoding="utf-8").write(srt)
    print(f"\nwrote captions-v5-3-story.ass / .srt — {len(CAPS)} captions")
    if problems:
        print("PROBLEMS:")
        for p in problems:
            print("  -", p)
        sys.exit(1)
    print("checks OK: 겹침 0 · 폭 1160px 이하 · 폰트 글리프 누락 0")


if __name__ == "__main__":
    main()
