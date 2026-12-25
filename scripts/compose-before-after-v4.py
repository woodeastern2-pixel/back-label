#!/usr/bin/env python3
"""docs/screenshots-v4/00-before-after-desktop.png — v3.5(좌) vs v4(우) 나란히 비교 이미지.

    python3 scripts/compose-before-after-v4.py
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
V35 = ROOT / "docs" / "screenshots-v3-5"
V4 = ROOT / "docs" / "screenshots-v4"
FONT_PATH = ROOT / "assets" / "fonts" / "NotoSansKR-og.ttf"

ROWS = [
    ("1. 홈 매대 — 포슬린 캔버스 · 애쉬 선반 · 통일 헤더", V35 / "01-v35-shelf-desktop.png", V4 / "01-v4-shelf-desktop.png"),
    ("2. 제품 상세 X-Ray — 눈금선 겹침 해소 · AI 원문 vs 식약처 DB 대조 · 일러스트 개선", V35 / "06-v35-new-product-db.png", V4 / "03-v4-buldak-xray-desktop.png"),
    ("3. /scan 결과 — 순백 미니멀 카드 · 절제된 상태 칩 · 파일명은 본문 메타 줄로", V35 / "03-v35-scan-result-desktop.png", V4 / "04-v4-scan-result-desktop.png"),
]

COL_W = 900
PAD = 28
GAP = 24
TOP = 118
CAP_H = 46
try:
    font_title = ImageFont.truetype(str(FONT_PATH), 40)
    font_col = ImageFont.truetype(str(FONT_PATH), 26)
    font_cap = ImageFont.truetype(str(FONT_PATH), 24)
except OSError:
    font_title = font_col = font_cap = ImageFont.load_default()


def load_w(path: Path) -> Image.Image:
    im = Image.open(path).convert("RGB")
    h = round(im.height * COL_W / im.width)
    return im.resize((COL_W, h), Image.LANCZOS)


rows = []
for cap, a, b in ROWS:
    ia, ib = load_w(a), load_w(b)
    rows.append((cap, ia, ib))

row_heights = [max(ia.height, ib.height) + CAP_H for _, ia, ib in rows]
total_w = PAD * 2 + COL_W * 2 + GAP
total_h = TOP + PAD + sum(row_heights) + (len(rows) - 1) * GAP + PAD

canvas = Image.new("RGB", (total_w, total_h), "#F6F6F3")
d = ImageDraw.Draw(canvas)
d.text((PAD, 24), "뒷면 스티커 — v3.5 (before)  →  v4 (after) 디자인 전면 재수정", font=font_title, fill="#141518")
d.text((PAD, 70), "v3.5 / 2026-12-24 오전  →  v4 / 통일 팔레트 #F6F6F3 · #141518 · #C9352B · #146C52 · #9A5B13", font=font_cap, fill="#5C6068")

y = TOP
for (cap, ia, ib), rh in zip(rows, row_heights):
    d.text((PAD, y), cap, font=font_cap, fill="#141518")
    y += CAP_H
    for i, im in enumerate((ia, ib)):
        x = PAD + i * (COL_W + GAP)
        canvas.paste(im, (x, y))
        d.rectangle([x, y, x + COL_W - 1, y + im.height - 1], outline="#d9d9d4", width=1)
        tag = "v3.5  before" if i == 0 else "v4  after"
        tw = d.textlength(tag, font=font_col)
        bx = x + (12 if i == 0 else COL_W - tw - 12)
        d.rounded_rectangle([bx - 10, y + 10, bx + tw + 10, y + 48], radius=19, fill=("#141518" if i else "#8A8F98"))
        d.text((bx, y + 14), tag, font=font_col, fill="#FFFFFF")
    y += rh + GAP

out = V4 / "00-before-after-desktop.png"
canvas.save(out, optimize=True)
print(f"saved {out.relative_to(ROOT)}  ({canvas.width}×{canvas.height})")
