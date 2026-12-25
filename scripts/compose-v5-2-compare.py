#!/usr/bin/env python3
"""v5.1 vs v5.2 첫 화면 나란히 비교 보드 (docs/screenshots-v5-2/00-v5-1-vs-v5-2-hero.png)."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "screenshots-v5-2" / "00-v5-1-vs-v5-2-hero.png"
V51 = ROOT / "docs" / "screenshots-v5-1" / "01-v5-1-hero-desktop.png"
V52 = ROOT / "docs" / "screenshots-v5-2" / "01-v5-2-hero-desktop.png"
FONT = ROOT / "assets" / "fonts" / "NotoSansKR-og.ttf"

W, H = 2160, 900
PAD, GAP, IMG_W, IMG_H = 48, 36, 1014, 634  # 1280×800 → 1014×634
TOP = 168
GREEN = (20, 83, 60)
INK = (20, 21, 24)
MUTED = (92, 96, 104)
VERM = (201, 53, 43)


def font(size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(FONT), size)


def fit(im: Image.Image, w: int, h: int) -> Image.Image:
    return im.convert("RGB").resize((w, h), Image.LANCZOS)


canvas = Image.new("RGB", (W, H), (244, 244, 239))
d = ImageDraw.Draw(canvas)

# 상단 띠
d.rectangle([0, 0, W, 132], fill=GREEN)
d.text((PAD, 26), "뒷면 스티커 v5.1 → v5.2 — 3초 직관 히어로 · ‘AI가 한 말 vs 실제 뒷면’ 반반 대비", font=font(38), fill=(255, 255, 255))
d.text(
    (PAD, 82),
    "v5.1: 통계 부제목·5개 확인 순서 알약·2단 번호 카드   →   v5.2: 일상 언어 부제목·3단계 한 줄 흐름·왼쪽 ‘AI가 한 말’ / 오른쪽 ‘실제 뒷면(식약처)’ 반반 대비 카드",
    font=font(21),
    fill=(191, 224, 208),
)

# 패널
x51, x52 = PAD, PAD + IMG_W + GAP
v51 = fit(Image.open(V51), IMG_W, IMG_H)
v52 = fit(Image.open(V52), IMG_W, IMG_H)
canvas.paste(v51, (x51, TOP))
canvas.paste(v52, (x52, TOP))

def text_w(text: str, ft: ImageFont.FreeTypeFont) -> int:
    box = d.textbbox((0, 0), text, font=ft)
    return box[2] - box[0]


# 캡션
cy = TOP + IMG_H + 16
d.rectangle([x51, cy - 6, x51 + 6, cy + 64], fill=(138, 143, 152))
d.text((x51 + 18, cy - 4), "v5.1 — 빠삐코 카드 (1280×800)", font=font(25), fill=INK)
d.text(
    (x51 + 18, cy + 30),
    "통계 부제목 ‘아이 먹거리 AI 답변 54개 중…’ · 5개 확인 순서 알약 · ‘AI 답변에 없는 정보’ 문장 · 2단 번호 카드",
    font=font(18),
    fill=MUTED,
)
d.rectangle([x52, cy - 6, x52 + 6, cy + 64], fill=VERM)
d.text((x52 + 18, cy - 4), "v5.2 — 빠삐코 카드 (1280×800 한 화면)", font=font(25), fill=INK)
d.text(
    (x52 + 18, cy + 30),
    "일상 언어 부제목 2줄 · 3단계 한 줄 흐름 · 왼쪽 ‘AI가 한 말’(인용+빠진 항목 로즈 태그) / 오른쪽 ‘실제 뒷면’(큰 숫자)",
    font=font(18),
    fill=MUTED,
)

# 테두리
for (x, y) in [(x51, TOP), (x52, TOP)]:
    d.rectangle([x - 1, y - 1, x + IMG_W, y + IMG_H], outline=(20, 21, 24), width=1)

# 글자가 패널 밖으로 넘치지 않는지 확인
sub_w = text_w("v5.1: 통계 부제목·5개 확인 순서 알약·2단 번호 카드   →   v5.2: 일상 언어 부제목·3단계 한 줄 흐름·왼쪽 ‘AI가 한 말’ / 오른쪽 ‘실제 뒷면(식약처)’ 반반 대비 카드", font(21))
cap1_w = text_w("통계 부제목 ‘아이 먹거리 AI 답변 54개 중…’ · 5개 확인 순서 알약 · ‘AI 답변에 없는 정보’ 문장 · 2단 번호 카드", font(18))
cap2_w = text_w("일상 언어 부제목 2줄 · 3단계 한 줄 흐름 · 왼쪽 ‘AI가 한 말’(인용+빠진 항목 로즈 태그) / 오른쪽 ‘실제 뒷면’(큰 숫자)", font(18))
print(f"widths: sub {sub_w}/{W - 2 * PAD} · cap1 {cap1_w}/{IMG_W} · cap2 {cap2_w}/{IMG_W}")
assert sub_w <= W - 2 * PAD and cap1_w <= IMG_W and cap2_w <= IMG_W, "caption overflow"

OUT.parent.mkdir(parents=True, exist_ok=True)
canvas.save(OUT, optimize=True)
print(f"saved {OUT} ({W}x{H})")
