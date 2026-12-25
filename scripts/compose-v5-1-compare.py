#!/usr/bin/env python3
"""v5 vs v5.1 첫 화면 나란히 비교 보드 (docs/screenshots-v5-1/00-v5-vs-v5-1-hero.png)."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "screenshots-v5-1" / "00-v5-vs-v5-1-hero.png"
V5 = ROOT / "docs" / "screenshots-v5" / "01-v5-hero-desktop.png"
V51 = ROOT / "docs" / "screenshots-v5-1" / "01-v5-1-hero-desktop.png"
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
d.text((PAD, 26), "뒷면 스티커 v5 → v5.1 — 질문·빠진 항목 명시 + 80점 보완", font=font(40), fill=(255, 255, 255))
d.text(
    (PAD, 82),
    "v5: 불닭볶음면(질문 불일치)·카드 하단 잘림·‘말하지 않음’   →   v5.1: 빠삐코(실제 아이 질문)·질문/빠진 항목 한 줄·1280×800 카드 전체·‘답변에 없음’",
    font=font(22),
    fill=(191, 224, 208),
)

# 패널
x5, x51 = PAD, PAD + IMG_W + GAP
v5 = fit(Image.open(V5), IMG_W, IMG_H)
v51 = fit(Image.open(V51), IMG_W, IMG_H)
canvas.paste(v5, (x5, TOP))
canvas.paste(v51, (x51, TOP))

# 캡션
cy = TOP + IMG_H + 18
d.rectangle([x5, cy - 6, x5 + 6, cy + 62], fill=(138, 143, 152))
d.text((x5 + 18, cy - 4), "v5 — 불닭볶음면 카드 (1280×800)", font=font(26), fill=INK)
d.text(
    (x5 + 18, cy + 30),
    "실제 질문 ‘가장 맛있는 라면과 간편식은?’과 헤드라인 불일치 · 카드 맨 아래 잘림 · ‘말하지 않음’ 문구",
    font=font(19),
    fill=MUTED,
)
d.rectangle([x51, cy - 6, x51 + 6, cy + 62], fill=VERM)
d.text((x51 + 18, cy - 4), "v5.1 — 빠삐코 카드 (1280×800 한 화면)", font=font(26), fill=INK)
d.text(
    (x51 + 18, cy + 30),
    "질문 “아이들 간식으로 좋은 아이스크림 추천해 줘” · GenRank 원문·측정일 · AI 답변에 없는 정보 · 100ml 기준 · 카드 전체 표시",
    font=font(19),
    fill=MUTED,
)

# 테두리
for (x, y) in [(x5, TOP), (x51, TOP)]:
    d.rectangle([x - 1, y - 1, x + IMG_W, y + IMG_H], outline=(20, 21, 24), width=1)

OUT.parent.mkdir(parents=True, exist_ok=True)
canvas.save(OUT, optimize=True)
print(f"saved {OUT} ({W}x{H})")
