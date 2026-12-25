#!/usr/bin/env python3
"""v5.2 vs v5.3 전/후 비교 보드 (docs/screenshots-v5-3/00a-… · 00b-…)."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "screenshots-v5-3"
FONT = Path("/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.ttf")

GREEN = (20, 83, 60)
INK = (20, 21, 24)
MUTED = (92, 96, 104)
MINT = (191, 224, 208)
PAPER = (244, 244, 239)


def font(size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(FONT), size)


def fit(path: Path, w: int, h: int) -> Image.Image:
    return Image.open(path).convert("RGB").resize((w, h), Image.LANCZOS)


def fit_font(text: str, max_w: int, start: int, min_size: int = 12) -> ImageFont.FreeTypeFont:
    size = start
    while size > min_size:
        ft = font(size)
        box = ImageDraw.Draw(Image.new("RGB", (10, 10))).textbbox((0, 0), text, font=ft)
        if box[2] - box[0] <= max_w:
            return ft
        size -= 1
    return font(min_size)


def board(name: str, title: str, sub: str, left_path: Path, right_path: Path, img_w: int, img_h: int, caps: tuple[str, str], notes: tuple[str, str], pad: int = 48, gap: int = 36):
    w = pad * 2 + img_w * 2 + gap
    top = 178
    cap_h = 92
    h = top + img_h + 16 + cap_h + 28
    canvas = Image.new("RGB", (w, h), PAPER)
    d = ImageDraw.Draw(canvas)

    d.rectangle([0, 0, w, 132], fill=GREEN)
    d.text((pad, 22), title, font=fit_font(title, w - pad * 2, 36 if w < 1400 else 40), fill=(255, 255, 255))
    d.text((pad, 80), sub, font=fit_font(sub, w - pad * 2, 19 if w < 1400 else 22), fill=MINT)

    for i, (src, cap, note) in enumerate(zip((left_path, right_path), caps, notes)):
        x = pad + i * (img_w + gap)
        canvas.paste(fit(src, img_w, img_h), (x, top))
        d.rectangle([x, top + img_h + 14, x + img_w, top + img_h + 16], fill=(206, 208, 202))
        d.text((x, top + img_h + 26), cap, font=fit_font(cap, img_w - 130, 24), fill=INK)
        d.text((x, top + img_h + 60), note, font=fit_font(note, img_w, 17), fill=MUTED)
        d.text((x + img_w - 120, top + img_h + 26), "BEFORE" if i == 0 else "AFTER v5.3", font=font(16), fill=(201, 53, 43) if i == 1 else MUTED)

    OUT.mkdir(parents=True, exist_ok=True)
    canvas.save(OUT / name, optimize=True)
    print("saved", OUT / name, canvas.size)


def main():
    # 00a — 모바일 첫 화면 390×844 전/후
    board(
        "00a-v5-2-vs-v5-3-hero-mobile.png",
        "뒷면 스티커 v5.2 → v5.3 — 모바일 첫 화면(390×844)에 ‘실제 뒷면(식약처)’ 숫자까지",
        "v5.2: AI가 한 말 상자 아래에서 ‘실제 뒷면’이 폴드 밖(당류 844↓)   →   v5.3: 헤드라인 · AI 인용 · 당류 17.69~20g / 열량 123~125kcal / 나트륨 19mg 모두 첫 화면",
        ROOT / "docs" / "screenshots-v5-2" / "02-v5-2-hero-mobile.png",
        OUT / "02-v5-3-hero-mobile.png",
        420,
        908,
        ("v5.2 — 390×844 (보완 전)", "v5.3 — 390×844 (보완 후)"),
        ("‘실제 뒷면 (식약처)’ 제목만 걸치고 숫자는 폴드 아래", "헤드라인·AI 인용·당류·열량·나트륨·카드 하단 버튼까지 한 화면"),
    )
    # 00b — 전체 매대 데스크톱 1280×800 전/후
    board(
        "00b-v5-2-vs-v5-3-shelf-desktop.png",
        "뒷면 스티커 v5.2 → v5.3 — 전체 매대 기본 목록: 식약처 DB 확인 제품 먼저 + ✓ 확인 배지",
        "v5.2: ‘추천 10’ 기본, 시그니처 10개 중 5개가 DB 미등록   →   v5.3: 첫 탭 ‘식약처 DB 확인됨 203’ 기본 · 매칭 완료 203개 먼저 정렬 · ✓ 확인 배지 · 검색은 1,413개 그대로",
        ROOT / "docs" / "screenshots-v5" / "06-v5-shelf-desktop.png",
        OUT / "07-v5-3-shelf-db-desktop.png",
        760,
        475,
        ("v5.2 — 추천 10 (DB 미등록 5개 포함, 기본 목록)", "v5.3 — 식약처 DB 확인됨 203 (기본 탭 · ✓ 배지 12개)"),
        ("켈로그·컵누들·프롬잇·라라스윗·딥앤로우 = 공개 DB 이름 일치 없음", "몬스터·매일두유·키토랩·핫식스·펩시·돼지바 … 전부 매칭 완료 제품"),
    )


if __name__ == "__main__":
    main()
