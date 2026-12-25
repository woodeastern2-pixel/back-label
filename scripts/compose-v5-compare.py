#!/usr/bin/env python3
"""v4 vs v5 첫 화면 나란히 비교 보드 (docs/screenshots-v5/00-v5-vs-v4-compare.png)."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "screenshots-v5" / "00-v5-vs-v4-compare.png"
V4 = ROOT / "docs" / "screenshots-v4" / "01-v4-shelf-desktop.png"
V5 = ROOT / "docs" / "screenshots-v5" / "01-v5-hero-desktop.png"
FONT = ROOT / "assets" / "fonts" / "NotoSansKR-og.ttf"

W, H = 2160, 900
PAD, GAP, IMG_W, IMG_H = 48, 36, 1014, 634  # v5 1280×800 → 1014×634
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
d.text((PAD, 26), "뒷면 스티커 v4 → v5 — 첫 화면 포스터형 전면 개편", font=font(40), fill=(255, 255, 255))
d.text(
    (PAD, 82),
    "v4: 매대 카탈로그·최대 활자 15px·유채 10%   →   v5: 딥 포레스트 그린 색면 58%·히어로 활자 66.6px·대표 대비 카드 1장·유채 CTA 버튼",
    font=font(22),
    fill=(191, 224, 208),
)

# v4 패널
x4, x5 = PAD, PAD + IMG_W + GAP
v4 = fit(Image.open(V4), IMG_W, IMG_H)
v5 = fit(Image.open(V5), IMG_W, IMG_H)
canvas.paste(v4, (x4, TOP))
canvas.paste(v5, (x5, TOP))

# 캡션
cy = TOP + IMG_H + 18
d.rectangle([x4, cy - 6, x4 + 6, cy + 62], fill=(138, 143, 152))
d.text((x4 + 18, cy - 4), "v4 — 성수동 컨셉 매대 첫 화면 (1440×900)", font=font(26), fill=INK)
d.text(
    (x4 + 18, cy + 30),
    "첫 화면 최대 활자 15px(로고) · 헤드라인 없음 · 유채 10% · 매대 카탈로그가 주인공",
    font=font(19),
    fill=MUTED,
)
d.rectangle([x5, cy - 6, x5 + 6, cy + 62], fill=VERM)
d.text((x5 + 18, cy - 4), "v5 — 포스터 히어로 첫 화면 (1280×800)", font=font(26), fill=INK)
d.text(
    (x5 + 18, cy + 30),
    "히어로 활자 66.6px · 유채 면적 58.0% · “AI 추천 간식, 뒷면 먼저 보세요.” · 유채 CTA 1개 · AI vs 식약처 DB 대표 카드 1장",
    font=font(19),
    fill=MUTED,
)

# 테두리
for (x, y) in [(x4, TOP), (x5, TOP)]:
    d.rectangle([x - 1, y - 1, x + IMG_W, y + IMG_H], outline=(20, 21, 24, 30), width=1)

OUT.parent.mkdir(parents=True, exist_ok=True)
canvas.save(OUT, optimize=True)
print(f"saved {OUT} ({W}x{H})")
