#!/usr/bin/env python3
"""
/scan OCR 실전 스트레스 테스트 이미지 12장 생성 — docs/screenshots-ocr-stress/

실제 마트 촬영에 가까운 악조건(원근 왜곡·곡면·손그림자·조명 반사·저조도·노이즈·초점 블러·
작은 한글 영양표·영문+한글 혼재·감미료/알레르기 복합·빈 배경/비식품)을 결정적(seed 고정)으로 만든다.

출력
  docs/screenshots-ocr-stress/s01-perspective.png
  ... s12-nonfood-noise.png
  docs/screenshots-ocr-stress/ground-truth.json  (정답: 파일별 기대값·조건 설명)

실행: python3 scripts/build-ocr-stress-fixtures.py
"""
import json
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFont
import cv2

PROJECT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(PROJECT, "docs", "screenshots-ocr-stress")
os.makedirs(OUT, exist_ok=True)

FONT = "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.ttf"
W, H = 900, 1200
RNG = np.random.default_rng(20261225)


def font(size):
    return ImageFont.truetype(FONT, size)


def render_label(lines, bg=(255, 255, 255), fg=(20, 20, 20), font_scale=1.0, border=True):
    """lines: list of dict(x, y, size, text, bold(bool))"""
    img = Image.new("RGB", (W, H), bg)
    d = ImageDraw.Draw(img)
    if border:
        d.rectangle([34, 34, W - 34, H - 34], outline=fg, width=3)
    for ln in lines:
        size = int(round(ln["size"] * font_scale))
        f = font(size)
        sw = 1 if ln.get("bold") else 0
        d.text((ln["x"], ln["y"]), ln["text"], font=f, fill=fg, stroke_width=sw, stroke_fill=fg)
    return img


# ---------------------------------------------------------------- label designs
def label_a():
    return [
        dict(x=60, y=80, size=44, bold=True, text="초코 프로틴바"),
        dict(x=60, y=140, size=22, text="단백질 15 g · 40 g"),
        dict(x=60, y=220, size=30, bold=True, text="영양정보"),
        dict(x=60, y=266, size=22, text="1회 제공량 1개(40 g)"),
        dict(x=60, y=340, size=30, bold=True, text="열량 210 kcal"),
        dict(x=60, y=396, size=30, bold=True, text="나트륨 120 mg 6%"),
        dict(x=60, y=452, size=30, bold=True, text="탄수화물 18 g 6%"),
        dict(x=60, y=508, size=30, bold=True, text="당류 5 g 5%"),
        dict(x=60, y=564, size=30, bold=True, text="지방 8 g 15%"),
        dict(x=60, y=620, size=30, bold=True, text="단백질 15 g 27%"),
        dict(x=60, y=720, size=23, text="원재료명: 분리유청단백질(미국산), 아몬드, 코코아분말,"),
        dict(x=60, y=758, size=23, text="에리스리톨, 수크랄로스, 아스파탐(페닐알라닌 함유)"),
        dict(x=60, y=840, size=28, bold=True, text="원산지: 미국산"),
        dict(x=60, y=920, size=23, text="주의사항: 우유, 대두, 아몬드 함유."),
        dict(x=60, y=1100, size=19, text="유통전문판매원: 하루식품 · 소비기한: 전면 표기일까지"),
    ]


def label_b():
    return [
        dict(x=60, y=82, size=44, bold=True, text="제로 슈거 콜라"),
        dict(x=60, y=142, size=22, text="탄산음료 · 355 mL"),
        dict(x=60, y=222, size=30, bold=True, text="영양정보"),
        dict(x=60, y=268, size=22, text="총 내용량 355 mL"),
        dict(x=60, y=342, size=30, bold=True, text="열량 0 kcal"),
        dict(x=60, y=398, size=30, bold=True, text="나트륨 45 mg 2%"),
        dict(x=60, y=454, size=30, bold=True, text="탄수화물 0 g 0%"),
        dict(x=60, y=510, size=30, bold=True, text="당류 0 g 0%"),
        dict(x=60, y=616, size=23, text="원재료명: 정제수, 이산화탄소, 카라멜색소, 수크랄로스,"),
        dict(x=60, y=654, size=23, text="아세설팜칼륨, 천연향료"),
        dict(x=60, y=744, size=28, bold=True, text="원산지: 국내산"),
        dict(x=60, y=1100, size=19, text="유통전문판매원: 제로음료 · 355 mL"),
    ]


def label_c():
    return [
        dict(x=60, y=80, size=44, bold=True, text="그릭 요거트 바"),
        dict(x=60, y=140, size=22, text="플레인 · 150 g"),
        dict(x=60, y=220, size=30, bold=True, text="영양정보"),
        dict(x=60, y=342, size=30, bold=True, text="열량 160 kcal"),
        dict(x=60, y=398, size=30, bold=True, text="나트륨 70 mg 4%"),
        dict(x=60, y=454, size=30, bold=True, text="당류 6 g 6%"),
        dict(x=60, y=510, size=30, bold=True, text="단백질 10 g 18%"),
        dict(x=60, y=616, size=23, text="원재료명: 그릭요거트(우유), 귀리, 아몬드, 스테비아,"),
        dict(x=60, y=654, size=23, text="알룰로스"),
        dict(x=60, y=744, size=28, bold=True, text="원산지: 국내산"),
        dict(x=60, y=824, size=23, text="주의사항: 우유, 아몬드 함유."),
        dict(x=60, y=1100, size=19, text="유통전문판매원: 요거트랩 · 150 g"),
    ]


def label_d():
    return [
        dict(x=60, y=80, size=44, bold=True, text="저당 그래놀라"),
        dict(x=60, y=140, size=22, text="현미·아몬드 · 300 g"),
        dict(x=60, y=220, size=30, bold=True, text="영양정보"),
        dict(x=60, y=342, size=30, bold=True, text="열량 180 kcal"),
        dict(x=60, y=398, size=30, bold=True, text="나트륨 25 mg 1%"),
        dict(x=60, y=454, size=30, bold=True, text="당류 3 g 3%"),
        dict(x=60, y=560, size=23, text="원재료명: 귀리, 현미, 아몬드, 에리스리톨, 수크랄로스"),
        dict(x=60, y=650, size=28, bold=True, text="원산지: 국내산"),
        dict(x=60, y=730, size=23, text="주의사항: 대두, 밀 함유."),
        dict(x=60, y=1100, size=19, text="유통전문판매원: 그래놀라하우스 · 300 g"),
    ]


def label_e():
    return [
        dict(x=60, y=80, size=44, bold=True, text="비타민 워터 제로"),
        dict(x=60, y=140, size=22, text="자몽 · 500 mL"),
        dict(x=60, y=220, size=30, bold=True, text="영양정보"),
        dict(x=60, y=342, size=30, bold=True, text="열량 5 kcal"),
        dict(x=60, y=398, size=30, bold=True, text="나트륨 30 mg 2%"),
        dict(x=60, y=454, size=30, bold=True, text="당류 1 g 1%"),
        dict(x=60, y=560, size=23, text="원재료명: 정제수, 구연산, 천연자몽향, 수크랄로스,"),
        dict(x=60, y=598, size=23, text="나한과, 비타민C"),
        dict(x=60, y=688, size=28, bold=True, text="원산지: 국내산"),
        dict(x=60, y=1100, size=19, text="유통전문판매원: 워터랩 · 500 mL"),
    ]


def label_f():
    return [
        dict(x=60, y=80, size=44, bold=True, text="아몬드 초코 쿠키"),
        dict(x=60, y=140, size=22, text="120 g"),
        dict(x=60, y=220, size=30, bold=True, text="영양정보"),
        dict(x=60, y=342, size=30, bold=True, text="열량 240 kcal"),
        dict(x=60, y=398, size=30, bold=True, text="나트륨 95 mg 5%"),
        dict(x=60, y=454, size=30, bold=True, text="당류 9 g 9%"),
        dict(x=60, y=560, size=23, text="원재료명: 밀가루, 설탕, 버터, 아몬드, 코코아분말, 레시틴"),
        dict(x=60, y=650, size=28, bold=True, text="원산지: 미국산"),
        dict(x=60, y=730, size=23, text="주의사항: 밀, 우유, 아몬드 함유."),
        dict(x=60, y=1100, size=19, text="유통전문판매원: 쿠키하우스 · 120 g"),
    ]


def label_g():
    """작은 한글 영양표 — 2열 영양성분 표 + 작은 글씨(15~18px)."""
    lines = [
        dict(x=70, y=90, size=30, bold=True, text="카페 모카"),
        dict(x=70, y=136, size=16, text="instant coffee mix · 12 g"),
        dict(x=70, y=200, size=20, bold=True, text="영양정보"),
        dict(x=70, y=230, size=15, text="1회 제공량 12 g · 총 10회 제공량(120 g)"),
        dict(x=70, y=286, size=18, text="열량 55 kcal"),
        dict(x=70, y=320, size=18, text="나트륨 5 mg 0%"),
        dict(x=390, y=320, size=18, text="탄수화물 9 g 3%"),
        dict(x=70, y=356, size=18, text="당류 6 g 6%"),
        dict(x=390, y=356, size=18, text="지방 1.8 g 3%"),
        dict(x=70, y=392, size=18, text="단백질 0.4 g 1%"),
        dict(x=390, y=392, size=18, text="포화지방 0.9 g 6%"),
        dict(x=70, y=470, size=16, text="원재료명: 커피, 설탕, 식물성크림, 카카오분말"),
        dict(x=70, y=530, size=18, bold=True, text="원산지: 베트남산"),
        dict(x=70, y=600, size=15, text="유통전문판매원: 모카믹스 · 12 g × 10개입"),
    ]
    return lines


def label_h():
    return [
        dict(x=60, y=76, size=40, bold=True, text="Protein Bar Choco"),
        dict(x=60, y=136, size=26, bold=True, text="프로틴바 초코"),
        dict(x=60, y=200, size=21, text="Serving Size 1 bar (40 g)"),
        dict(x=60, y=248, size=26, bold=True, text="영양정보 / Nutrition Facts"),
        dict(x=60, y=306, size=26, bold=True, text="Calories 190 kcal"),
        dict(x=60, y=360, size=26, bold=True, text="나트륨 110 mg 6% / Sodium 110 mg"),
        dict(x=60, y=414, size=26, bold=True, text="당류 4 g 4% / Sugars 4 g"),
        dict(x=60, y=520, size=22, text="원재료명: Milk Protein, 아몬드, 코코아분말, 스테비아"),
        dict(x=60, y=600, size=26, bold=True, text="원산지: 미국산"),
        dict(x=60, y=680, size=22, text="Allergen: 우유, 대두 함유"),
        dict(x=60, y=1100, size=18, text="Distributed by Haru Foods · 40 g"),
    ]


def label_i():
    return [
        dict(x=60, y=78, size=42, bold=True, text="슈가프리 초코볼"),
        dict(x=60, y=136, size=22, text="80 g"),
        dict(x=60, y=212, size=30, bold=True, text="영양정보"),
        dict(x=60, y=330, size=30, bold=True, text="열량 150 kcal"),
        dict(x=60, y=386, size=30, bold=True, text="나트륨 65 mg 3%"),
        dict(x=60, y=442, size=30, bold=True, text="당류 0.5 g 1%"),
        dict(x=60, y=540, size=22, text="원재료명: 다크초콜릿(카카오매스, 에리스리톨, 수크랄로스,"),
        dict(x=60, y=576, size=22, text="아스파탐(페닐알라닌 함유), 스테비아, 아세설팜칼륨),"),
        dict(x=60, y=612, size=22, text="땅콩, 아몬드"),
        dict(x=60, y=692, size=27, bold=True, text="원산지: 벨기에산"),
        dict(x=60, y=768, size=22, text="주의사항: 우유, 대두, 밀, 땅콩, 아몬드 함유."),
        dict(x=60, y=806, size=22, text="과량 섭취 시 설사를 일으킬 수 있습니다."),
        dict(x=60, y=1100, size=19, text="유통전문판매원: 초코랩 · 80 g"),
    ]


def label_j():
    return [
        dict(x=60, y=80, size=44, bold=True, text="허니버터 아몬드"),
        dict(x=60, y=140, size=22, text="200 g"),
        dict(x=60, y=220, size=30, bold=True, text="영양정보"),
        dict(x=60, y=342, size=30, bold=True, text="열량 320 kcal"),
        dict(x=60, y=398, size=30, bold=True, text="나트륨 210 mg 11%"),
        dict(x=60, y=454, size=30, bold=True, text="당류 7 g 7%"),
        dict(x=60, y=560, size=23, text="원재료명: 아몬드(미국산), 버터, 꿀, 소금"),
        dict(x=60, y=650, size=28, bold=True, text="원산지: 미국산"),
        dict(x=60, y=730, size=23, text="주의사항: 우유, 아몬드 함유."),
        dict(x=60, y=1100, size=19, text="유통전문판매원: 너트하우스 · 200 g"),
    ]


# ---------------------------------------------------------------- degradations
def to_np(img):
    return np.array(img).astype(np.float32)


def to_img(a):
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


def make_background(color=(206, 201, 191), seed=1):
    rng = np.random.default_rng(seed)
    a = np.full((H, W, 3), color, dtype=np.float32)
    # 부드러운 명암 + 미세 노이즈 (매대/테이블 질감)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    shade = 12 * np.sin(xx / W * np.pi) + 8 * np.cos(yy / H * np.pi)
    a += shade[..., None]
    a += rng.normal(0, 4, (H, W, 3))
    return a


def perspective(img, quad_src=None, quad_dst=None, bg=None, rot=0.0):
    """사다리꼴 원근 왜곡 — 라벨 네 모서리를 목표 quad 로."""
    src = np.array(quad_src or [[0, 0], [W, 0], [W, H], [0, H]], dtype=np.float32)
    dst = np.array(quad_dst, dtype=np.float32)
    M = cv2.getPerspectiveTransform(src, dst)
    warped = cv2.warpPerspective(np.array(img), M, (W, H), flags=cv2.INTER_LINEAR, borderValue=(0, 0, 0))
    mask = cv2.warpPerspective(np.full((H, W), 255, np.uint8), M, (W, H), flags=cv2.INTER_LINEAR)
    mask_f = (mask.astype(np.float32) / 255.0)[..., None]
    canvas = bg if bg is not None else make_background()
    out = warped.astype(np.float32) * mask_f + canvas * (1 - mask_f)
    if rot:
        Mr = cv2.getRotationMatrix2D((W / 2, H / 2), rot, 1.0)
        out = cv2.warpAffine(out, Mr, (W, H), borderValue=(200, 196, 188))
    return np.clip(out, 0, 255).astype(np.uint8)


def curved(img, strength=1.0, seed=3):
    """곡면(원통·구김) — 수평/수직 양방향 사인 굴곡 + 가장자리 음영."""
    a = np.array(img).astype(np.float32)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    nx = (xx - W / 2) / (W / 2)
    ny = (yy - H / 2) / (H / 2)
    # 원통형: 세로 중앙이 볼록하게 — x 를 y 에 따라 압축/팽창
    scale = 1 - 0.10 * strength * (1 - np.cos(ny * np.pi / 2))
    map_x = (W / 2) + (xx - W / 2) / np.maximum(scale, 0.5)
    # 구김: 가로 방향 물결
    map_y = yy + 16 * strength * np.sin(xx / W * np.pi * 1.4 + 0.4)
    out = cv2.remap(a, map_x.astype(np.float32), map_y.astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=(205, 200, 190))
    # 곡면 음영(가장자리로 갈수록 어둡게)
    col = 1 - 0.30 * np.abs(nx) ** 1.6
    out = out * col[..., None]
    return np.clip(out, 0, 255).astype(np.uint8)


def hand_shadow(img, side="left", seed=5):
    a = np.array(img).astype(np.float32)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    if side == "left":
        t = np.clip((xx - 80) / 520.0, 0, 1)  # 왼쪽 0 → 오른쪽 1
    else:
        t = np.clip((W - xx - 80) / 520.0, 0, 1)
    # 부드러운 손가락 경계 (2단 그림자)
    t = t * t * (3 - 2 * t)
    fade = 0.42 + 0.58 * t
    rng = np.random.default_rng(seed)
    out = a * fade[..., None] + rng.normal(0, 2.5, (H, W, 3))
    # 약간의 색온도(그림자 푸르게)
    out[..., 2] += (1 - fade) * 12
    return np.clip(out, 0, 255).astype(np.uint8)


def glare(img, seed=7):
    a = np.array(img).astype(np.float32)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    # 대각선 반사 띠 — 띠 안쪽만 흰색으로 씻겨 나가고(스페큘러), 바깥은 선명하게 둔다
    d = (xx * 0.8 + yy * 0.6) - (0.55 * W * 0.8 + 0.40 * H * 0.6)
    band = np.exp(-(d ** 2) / (2 * 62.0 ** 2)) * 0.92
    b = band[..., None]
    out = a * (1 - b) + 255.0 * b
    # 반사 띠 가장자리 산란(블룸)만 약하게
    bloom = cv2.GaussianBlur(out, (0, 0), 1.6)
    out = out * (1 - b) + bloom * b
    return np.clip(out, 0, 255).astype(np.uint8)


def lowlight_noise(img, seed=9):
    a = np.array(img).astype(np.float32)
    rng = np.random.default_rng(seed)
    a = a * 0.42 + 10  # 어둡게
    a[..., 0] *= 1.04  # 약간 따뜻한 실내 조명
    noise = rng.normal(0, 20, (H, W, 3))
    out = a + noise
    out = cv2.GaussianBlur(out, (0, 0), 0.6)
    return np.clip(out, 0, 255).astype(np.uint8)


def motion_blur(img, klen=9, angle=0.0):
    a = np.array(img).astype(np.float32)
    k = np.zeros((klen, klen), np.float32)
    c = klen // 2
    dx = np.cos(np.deg2rad(angle)) * c
    dy = np.sin(np.deg2rad(angle)) * c
    cv2.line(k, (int(round(c - dx)), int(round(c - dy))), (int(round(c + dx)), int(round(c + dy))), 1.0, 1)
    k /= k.sum()
    out = cv2.filter2D(a, -1, k)
    out = cv2.GaussianBlur(out, (0, 0), 0.9)
    return np.clip(out, 0, 255).astype(np.uint8)


def noise_only(bg_color=(160, 158, 150), seed=11):
    rng = np.random.default_rng(seed)
    a = np.full((H, W, 3), bg_color, dtype=np.float32)
    a += rng.normal(0, 22, (H, W, 3))
    a = cv2.GaussianBlur(a, (0, 0), 1.6)
    return np.clip(a, 0, 255).astype(np.uint8)


def nonfood_price_tag(seed=13):
    """비식품 노이즈 — 매대 가격표·바코드(단위 없는 숫자만). 지어낸 영양값 0 검증용."""
    rng = np.random.default_rng(seed)
    a = make_background((232, 230, 224), seed=seed)
    img = to_img(a)
    d = ImageDraw.Draw(img)
    d.rectangle([110, 280, 790, 720], fill=(250, 250, 246), outline=(180, 180, 176), width=3)
    d.text((150, 320), "SALE", font=font(60), fill=(200, 30, 30), stroke_width=2, stroke_fill=(200, 30, 30))
    d.text((150, 420), "3,500", font=font(110), fill=(20, 20, 20), stroke_width=2, stroke_fill=(20, 20, 20))
    d.text((150, 580), "20% OFF", font=font(46), fill=(40, 40, 40))
    # 바코드
    x = 150
    while x < 750:
        w = int(rng.integers(2, 7))
        d.rectangle([x, 780, x + w, 940], fill=(10, 10, 10))
        x += w + int(rng.integers(2, 7))
    d.text((150, 960), "880 1234 567890", font=font(30), fill=(20, 20, 20))
    # 컬러 블록(과일 그림 대용)
    d.ellipse([560, 260, 760, 460], fill=(240, 150, 40), outline=(150, 90, 20), width=4)
    return np.array(img).astype(np.float32)


def main():
    manifest = []

    def add(slug, filename, title, condition, lines, gt, img_bytes, notes=""):
        path = os.path.join(OUT, filename)
        arr = img_bytes if img_bytes.dtype == np.uint8 else np.clip(img_bytes, 0, 255).astype(np.uint8)
        Image.fromarray(arr).save(path)
        img_bytes = arr
        manifest.append({
            "slug": slug,
            "file": filename,
            "title": title,
            "condition": condition,
            "groundTruth": gt,
            "notes": notes,
        })
        print(f"[stress-fixture] {filename} {img_bytes.shape[1]}x{img_bytes.shape[0]}")

    # 1) 원근 왜곡(사다리꼴 7°)
    a1 = np.array(render_label(label_a()))
    q1 = [[70, 70], [830, 30], [865, 1150], [30, 1110]]
    add("perspective", "s01-perspective.png", "초코 프로틴바", "원근 왜곡(사다리꼴 약 7°)",
        "label_a", dict(productName="초코 프로틴바", kcal=210, sugar=5, sodium=120, origin="미국산",
                        sweeteners=["에리스리톨", "수크랄로스", "아스파탐"], allergens=["우유", "대두", "아몬드"], ingredientKeywords=["분리유청단백질", "아몬드", "코코아분말"]),
        perspective(Image.fromarray(a1), quad_dst=q1, rot=0.8))

    # 2) 곡면/구김
    a2 = np.array(render_label(label_b()))
    add("curved", "s02-curved-bend.png", "제로 슈거 콜라", "곡면(원통 굴곡)+가로 구김",
        "label_b", dict(productName="제로 슈거 콜라", kcal=0, sugar=0, sodium=45, origin="국내산",
                        sweeteners=["수크랄로스", "아세설팜"], allergens=[], ingredientKeywords=["정제수", "이산화탄소", "수크랄로스"]),
        curved(Image.fromarray(a2), strength=1.0))

    # 3) 한쪽 손그림자
    a3 = np.array(render_label(label_c()))
    add("hand-shadow", "s03-hand-shadow.png", "그릭 요거트 바", "왼쪽 절반 손그림자",
        "label_c", dict(productName="그릭 요거트 바", kcal=160, sugar=6, sodium=70, origin="국내산",
                        sweeteners=["스테비아", "알룰로스"], allergens=["우유", "아몬드"], ingredientKeywords=["그릭요거트", "귀리", "알룰로스"]),
        hand_shadow(Image.fromarray(a3), side="left"))

    # 4) 조명 반사 하이라이트
    a4 = np.array(render_label(label_d()))
    add("glare", "s04-glare-highlight.png", "저당 그래놀라", "대각선 조명 반사 하이라이트",
        "label_d", dict(productName="저당 그래놀라", kcal=180, sugar=3, sodium=25, origin="국내산",
                        sweeteners=["에리스리톨", "수크랄로스"], allergens=["대두", "밀", "아몬드"], ingredientKeywords=["귀리", "현미", "에리스리톨"]),
        glare(Image.fromarray(a4)))

    # 5) 저조도·노이즈
    a5 = np.array(render_label(label_e()))
    add("lowlight-noise", "s05-lowlight-noise.png", "비타민 워터 제로", "저조도(약 42%) + 노이즈(σ20)",
        "label_e", dict(productName="비타민 워터 제로", kcal=5, sugar=1, sodium=30, origin="국내산",
                        sweeteners=["수크랄로스", "나한과"], allergens=[], ingredientKeywords=["정제수", "구연산", "수크랄로스"]),
        lowlight_noise(Image.fromarray(a5)))

    # 6) 약간 흔들린 초점 블러(모션 블러 + 디포커스)
    a6 = np.array(render_label(label_f()))
    add("blur", "s06-motion-blur.png", "아몬드 초코 쿠키", "약한 모션 블러(9px, 4°)+디포커스",
        "label_f", dict(productName="아몬드 초코 쿠키", kcal=240, sugar=9, sodium=95, origin="미국산",
                        sweeteners=[], allergens=["밀", "우유", "아몬드"], ingredientKeywords=["밀가루", "버터", "아몬드"]),
        motion_blur(Image.fromarray(a6), klen=9, angle=4))

    # 7) 작은 한글 영양표 폰트
    a7 = np.array(render_label(label_g(), border=False))
    add("small-font", "s07-small-font.png", "카페 모카", "작은 한글 영양표 폰트(15~18px, 2열 표)",
        "label_g", dict(productName="카페 모카", kcal=55, sugar=6, sodium=5, origin="베트남산",
                        sweeteners=[], allergens=[], ingredientKeywords=["커피", "설탕", "식물성크림"]),
        a7)

    # 8) 영문+한글 혼재
    a8 = np.array(render_label(label_h()))
    add("bilingual", "s08-bilingual-mix.png", "프로틴바 초코", "영문+한글 혼재 라벨",
        "label_h", dict(productName="프로틴바 초코", kcal=190, sugar=4, sodium=110, origin="미국산",
                        sweeteners=["스테비아"], allergens=["우유", "대두", "아몬드"], ingredientKeywords=["아몬드", "코코아분말", "스테비아"]),
        a8)

    # 9) 감미료/알레르기 복합
    a9 = np.array(render_label(label_i()))
    add("complex", "s09-sweetener-allergen-complex.png", "슈가프리 초코볼", "감미료 5종·알레르기 5종 복합 라벨",
        "label_i", dict(productName="슈가프리 초코볼", kcal=150, sugar=0.5, sodium=65, origin="벨기에산",
                        sweeteners=["에리스리톨", "수크랄로스", "아스파탐", "스테비아", "아세설팜"],
                        allergens=["우유", "대두", "밀", "땅콩", "아몬드"], ingredientKeywords=["다크초콜릿", "에리스리톨", "땅콩"]),
        a9)

    # 10) 빈 배경/노이즈 — 지어낸 값 0 검증
    add("blank", "s10-blank-noise.png", "(빈 배경)", "글자 없는 빈 배경 + 노이즈 — 지어낸 값 0 검증",
        "blank", dict(productName=None, kcal=None, sugar=None, sodium=None, origin=None,
                      sweeteners=[], allergens=[]),
        noise_only())

    # 11) 복합 악조건 — 원근 + 손그림자 + 블러 + 노이즈
    a11 = np.array(render_label(label_j()))
    p11 = perspective(Image.fromarray(a11), quad_dst=[[60, 100], [840, 60], [870, 1140], [20, 1100]], rot=-1.2)
    s11 = hand_shadow(Image.fromarray(p11), side="right")
    b11 = motion_blur(Image.fromarray(s11), klen=5, angle=2)
    rng = np.random.default_rng(31)
    n11 = np.clip(b11.astype(np.float32) * 0.82 + rng.normal(0, 9, (H, W, 3)), 0, 255).astype(np.uint8)
    add("combo", "s11-combo-perspective-shadow-blur.png", "허니버터 아몬드",
        "복합 — 원근(약 6°)+오른쪽 손그림자+약블러+저조도 노이즈",
        "label_j", dict(productName="허니버터 아몬드", kcal=320, sugar=7, sodium=210, origin="미국산",
                        sweeteners=[], allergens=["우유", "아몬드"], ingredientKeywords=["아몬드", "버터", "꿀"]),
        n11)

    # 12) 비식품 노이즈 — 가격표·바코드(단위 없는 숫자)
    add("nonfood", "s12-nonfood-noise.png", "(비식품 가격표)", "비식품 노이즈 — 가격표·바코드 숫자만 (지어낸 값 0 검증)",
        "nonfood", dict(productName=None, kcal=None, sugar=None, sodium=None, origin=None,
                        sweeteners=[], allergens=[]),
        nonfood_price_tag())

    with open(os.path.join(OUT, "ground-truth.json"), "w", encoding="utf-8") as f:
        json.dump({"generatedAt": "2026-12-25", "canvas": [W, H], "font": "Noto Sans CJK KR Regular", "fixtures": manifest}, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print(f"[stress-fixture] wrote {len(manifest)} fixtures → docs/screenshots-ocr-stress/")


if __name__ == "__main__":
    main()
