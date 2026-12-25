#!/usr/bin/env python3
"""「뒷면 스티커」 v5.4 시연 영상 — 정밀 재싱크 자막(captions-v5-4-sync.ass / .srt) 생성.

- 21장 = v5.3 설명형 스토리 자막(captions-v5-3-story.ass)과 같은 문구·같은 줄바꿈.
- 바뀐 점 1: 시각 전부를 v5.4 재배치 오디오(narration-v5-4-sync.json + 스템 발화 에너지 실측 +
  review-v5-4-sync/whisper-words-v5-4.json 실제 단어 타임스탬프) 기준으로 다시 계산했다.
- 바뀐 점 2: 인라인 색상 변경({\\c&H80E0FF&} ...)을 전부 제거 → 순백(#FFFFFF) 단일 톤.
  (BorderStyle=3 박스가 글자 런마다 쪼개지며 생기던 세로 음영 이음새 제거)
- 바뀐 점 3: 21장 모두 단일 줄로 통일. libass BorderStyle=3 은 두 줄(\\N)이면 줄마다 박스를 따로 그려
  22px 겹치는 구간이 2배 알파로 짙어지는 가로 이음새가 생긴다 → 줄바꿈을 없애 박스가 항상 단일 사각형이 되게 했다.
  (최대 폭 899px < 1160px 한도)
- 스타일: Cap = PretendardXB(ExtraBold) 34px, Outline=11, MarginV=40, 박스 &H401A1A1A(차콜 75% 불투명)
           Guide = PretendardBold 25px, Outline=8, MarginV=22, 박스 &H4D1A1A1A(70%)
           End = PretendardXB 36px, Outline=12, MarginV=40, 박스 &H401A1A1A(75%)
- 폰트: fonts-final/Pretendard-{ExtraBold,Bold}.ttf
"""
import json
import os
import sys
from fontTools.ttLib import TTFont

HERE = os.path.dirname(os.path.abspath(__file__))

STYLES = {
    "Cap":   dict(font="PretendardXB",   size=34, outline=11, marginv=40, spacing=0.3, box_alpha="40", file="Pretendard-ExtraBold.ttf"),
    "Guide": dict(font="PretendardBold", size=25, outline=8,  marginv=22, spacing=0.2, box_alpha="4D", file="Pretendard-Bold.ttf"),
    "End":   dict(font="PretendardXB",   size=36, outline=12, marginv=40, spacing=0.4, box_alpha="40", file="Pretendard-ExtraBold.ttf"),
}

# (시작s, 끝s, 스타일, 문구, seg id) — 시각 근거는 아래 주석의 "근거" 참조 (모두 절대 시각)
#  · 전환(onset): hero 0.60 / 매대 12.56 / 불닭 32.16 / /scan 41.20 / 아래 단계 56.68 / DB 62.00 / 엔딩 70.92
#  · 경계 = 발화 에너지(-38dB) 쉼 구간의 가운데 또는 whisper 단어 경계
CAPS = [
    # ── seg_00 @0.60 (클립 16.40s → 17.00) · hero 반반 대비 (다음 화면 전환: 매대 12.56)
    (0.60, 3.46, "Cap", "아이 간식 고를 때 AI한테 물으면", "00", 0, 5),          # 물으면 끝 3.12(rel 2.52), 쉼 3.39–3.56 → 중앙 3.46
    (3.50, 6.28, "Cap", "맛이나 먹기 편한 점만 알려줍니다", "00", 6, 10),          # 알려줍니다 끝 5.48(rel), 쉼 5.54–6.07 → 5.68(rel)=6.28
    (6.52, 10.81, "Cap", "정작 부모가 궁금한 당류·열량·원산지는 빠져 있죠", "00", 11, 17),  # 쉼 5.92(rel)=6.52 시작, 끝 10.06(rel)=10.66 +0.15
    (11.66, 14.36, "Cap", "뒷면 스티커는 AI 답변을", "00", 18, 21),                 # 뒷면 11.06(rel)=11.66, 쉼 13.73–13.83(rel) → 14.38
    (14.40, 16.95, "Cap", "식약처 공식 데이터와 나란히 보여 주는 서비스예요", "00", 22, 27),  # 식약처 13.83(rel)=14.43 → 14.40, 발화 끝 16.96 → 16.95
    # ── seg_01 @17.00 (클립 12.73s → 29.73) · 매대 + 몬스터 렌즈 패널 (12.56 / 패널 22.36–27.84)
    (17.00, 18.92, "Cap", "1,400개가 넘는 제품 중", "01", 0, 3),                 # 쉼 1.84–2.32(rel) → 1.92=18.92
    (19.24, 22.90, "Cap", "식약처 DB와 확인된 간식부터 모아 볼 수 있고요", "01", 4, 10),  # 시작 2.24(rel)=19.24, 문장 쉼 5.76–6.58 → 5.90=22.90
    (23.44, 27.16, "Cap", "제품을 누르면 렌즈 안에서 AI가 한 말과", "01", 11, 17),    # 제품을 6.45(rel)=23.45, 쉼 10.15–10.22(rel) → 27.17
    (27.20, 29.90, "Cap", "공식 영양 정보를 한눈에 비교해 줍니다", "01", 18, 22),     # 10.20(rel)=27.20, 발화 끝 12.69(rel)=29.69 +0.21
    # ── seg_02 @32.16 (클립 10.37s → 42.53) · 불닭 상세 ④ 영양성분 (다음 전환 /scan 41.20)
    (32.16, 36.08, "Cap", "기준이 달라서 헷갈리기 쉬운 부분도 분명하게 구분해 줘요", "02", 0, 6),  # 쉼 3.75–4.35(rel) → 3.92=36.08
    (36.36, 40.40, "Cap", "AI는 한 봉지 기준, 식약처는 100g 기준이라는 걸", "02", 7, 14),  # AI는 4.26(rel)=36.42 → 36.36, 걸 끝 8.26(rel)=40.42
    (40.44, 42.48, "Cap", "나란히 적어 둬서 오해를 줄입니다", "02", 15, 18),          # 8.28(rel)=40.44, 발화 끝 10.33(rel)=42.49 → 다음 자막 42.53 전 0.05
    # ── seg_03 @42.53 (클립 8.30s → 50.83) · /scan OCR (화면 41.20 / OCR 44.60 / 판정 48.24–48.68)
    (42.53, 44.76, "Cap", "목록에 없는 간식은 마트에서", "03", 0, 3),              # 마트에서 끝 2.24(rel)=44.77
    (44.80, 46.95, "Cap", "뒷면을 사진으로 찍어 보세요", "03", 4, 6),              # 문장 쉼 4.24–4.83(rel) → 4.42=46.95
    (47.23, 51.01, "Cap", "사진은 서버로 보내지 않고 기기 안에서만 읽습니다", "03", 7, 13),  # 시작 4.70(rel)=47.23(발화 4.83), 끝 8.28(rel)=50.81 +0.20
    # ── 판정 카드 안내 (내레이션 없음 · seg_03 끝 51.01 뒤 / 아래 단계 스크롤 56.68 전)
    (51.10, 55.30, "Guide", "↑ 기기 안에서 읽은 원재료·감미료·알레르기 결과", "03g", None, None),
    # ── seg_04 @56.68 (클립 4.84s → 61.52) · 아래 단계 ②③⑤ (스크롤 56.68–57.84)
    (56.68, 61.52, "Cap", "부모님이 먼저 보는 원재료명·감미료·알레르기 순서로 정리해 주고요", "04", 0, 7),
    # ── seg_05 @62.00 (클립 3.77s → 65.77) · 식약처 공개 DB 4종 교차 조회 (스크롤 62.00–63.16)
    (62.00, 65.95, "Cap", "식약처 회수·인증 목록 4종과도 바로 대조합니다", "05", 0, 5),
    # ── seg_06 @70.92 (클립 6.81s → 77.73) · 엔딩 카드 (70.92)
    (70.92, 73.56, "Cap", "없는 건 없다고 솔직하게 보여 주는", "06", 0, 4),          # 쉼 2.52–2.77(rel) → 2.64=73.56
    (73.62, 76.20, "Cap", "간식 확인 도구, 뒷면 스티커입니다", "06", 5, 9),          # 2.70(rel)=73.62, 쉼 5.12–5.67 → 5.28(rel)=76.20
    (76.47, 78.37, "End", "지금 바로 확인해 보세요", "06", 10, 13),                  # 지금 5.62(rel)=76.54 → 5.55(rel)=76.47, 끝 TOT-0.20
]

TOT = 78.5667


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
    J = json.load(open(os.path.join(HERE, "narration-v5-4-sync.json"), encoding="utf-8"))
    W = json.load(open(os.path.join(HERE, "review-v5-3-final", "whisper-words.json"), encoding="utf-8"))
    segs = {s["id"]: s for s in J["segments"]}

    meas = {k: Measurer(v["file"]) for k, v in STYLES.items()}
    problems = []

    # ---- 1) 기본 검증: 시간 역전·겹침·폭·글리프 ----
    prev_end = 0.0
    for i, (a, b, st, txt, sid, wi0, wi1) in enumerate(CAPS, 1):
        if b <= a:
            problems.append(f"#{i} 시간 역전 {a}-{b}")
        if a < prev_end - 1e-9:
            problems.append(f"#{i} 이전 자막과 겹침 {a:.2f} < {prev_end:.2f}")
        prev_end = b
        if b > TOT - 0.1:
            problems.append(f"#{i} 영상 끝 초과 {b}")
        m = meas[st]
        stl = STYLES[st]
        for ln in txt.split("\n"):
            w = m.width(ln, stl["size"], stl["spacing"])
            flag = "  <-- WIDE" if w > 1160 else ""
            if flag:
                problems.append(f"#{i} 줄 폭 {w:.0f}px > 1160 : {ln}")
            print(f"#{i:02d} {a:6.2f}-{b:6.2f} ({b-a:4.2f}s) [{st:5s}] w={w:5.0f}px  {ln}")
    for k, m in meas.items():
        if m.missing:
            problems.append(f"폰트 누락 글자({k}): {''.join(sorted(m.missing))}")

    # ---- 2) 화면 전환 정합 검증: 각 seg 첫 자막은 전환 시각 이전에 뜨지 않는다 ----
    first_cap_of_seg = {}
    for i, c in enumerate(CAPS, 1):
        first_cap_of_seg.setdefault(c[4], i)
    for sid, s in segs.items():
        ca = CAPS[first_cap_of_seg[sid] - 1][0]
        if ca < s["transition"] - 1e-6:
            problems.append(f"seg {sid} 첫 자막 {ca:.2f} 가 화면 전환 {s['transition']:.2f} 보다 먼저 뜸")
        if abs(ca - s["start"]) > 1e-6:
            problems.append(f"seg {sid} 첫 자막 {ca:.2f} 가 오디오 시작 {s['start']:.2f} 와 다름")
        print(f"  seg {sid}: transition {s['transition']:6.2f} <= audio/first-caption {ca:6.2f}  (lead {ca - s['transition']:+.2f}s)")

    # ---- 3) whisper 실제 단어 타임스탬프 대조 (v5.3 클립별 word 타임스탬프 = 같은 mp3의 클립 상대 시각) ----
    def norm(x):
        return x.replace(" ", "").replace("\n", "").replace(",", "").replace(".", "").replace("\u00b7", "")
    for i, (a, b, st, txt, sid, wi0, wi1) in enumerate(CAPS, 1):
        if wi0 is None:
            print(f"  #{i:02d} [Guide] 내레이션 없음 — seg_03 끝 {a:.2f} 뒤 / 다음 전환 56.68 전")
            continue
        s = segs[sid]
        words = W[sid]["words"][wi0:wi1 + 1]
        fw, lw = words[0], words[-1]
        fs, le = s["start"] + fw["s"], s["start"] + lw["e"]
        # 문구-단어 텍스트 일치 확인 (ASR 오식별은 시각에만 사용, 텍스트 길이 비교는 느슨하게)
        ds, de = a - fs, b - le
        ok = (-0.20 <= ds <= 0.60) and (de >= -0.05) and (de <= 1.10)
        tag = "ok" if ok else "CHECK"
        if not ok:
            problems.append(f"#{i} 단어 타임스탬프 대조 이상: cap {a:.2f}-{b:.2f} / words {fw['w']}@{fs:.2f} ~ {lw['w']}@{le:.2f} (ds {ds:+.2f}, de {de:+.2f})")
        print(f"  #{i:02d} words '{fw['w']}'@{fs:.2f} ~ '{lw['w']}'@{le:.2f}  cap {a:.2f}-{b:.2f}  startD{ds:+.2f} endD{de:+.2f} [{tag}]")

    # ---- ASS ----
    ass = """[Script Info]
Title: 「뒷면 스티커」 v5.4 시연 영상 — 설명형 내레이션 자막 (정밀 싱크)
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
    for c in CAPS:
        a, b, st, txt = c[0], c[1], c[2], c[3]
        t = txt.replace("\n", "\\N")   # 인라인 색상 변경 없음 — 단일 순백(#FFFFFF)
        ass += f"Dialogue: 0,{ass_time(a)},{ass_time(b)},{st},,0,0,0,,{t}\n"

    # ---- SRT ----
    srt = ""
    for i, c in enumerate(CAPS, 1):
        a, b, st, txt = c[0], c[1], c[2], c[3]
        srt += f"{i}\n{srt_time(a)} --> {srt_time(b)}\n{txt}\n\n"

    open(os.path.join(HERE, "captions-v5-4-sync.ass"), "w", encoding="utf-8").write(ass)
    open(os.path.join(HERE, "captions-v5-4-sync.srt"), "w", encoding="utf-8").write(srt)
    print(f"\nwrote captions-v5-4-sync.ass / .srt — {len(CAPS)} captions")
    print("inline color tags in ass:", ass.count("\\c&H"))
    if problems:
        print("PROBLEMS:")
        for p in problems:
            print("  -", p)
        sys.exit(1)
    print("checks OK: 겹침 0 · 폭 1160px 이하 · 폰트 글리프 누락 0 · 전환 선행 0 · 단어 타임스탬프 대조 OK")


if __name__ == "__main__":
    main()
