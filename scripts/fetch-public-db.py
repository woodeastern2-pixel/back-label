#!/usr/bin/env python3
"""
식약처·공공데이터포털 공개 DB — 무인증(키리스) 공개 다운로드 → data/public-raw/

모든 출처는 로그인·인증키 없이 공개된 화면/파일 그대로다. 키가 필요한 OpenAPI(sample 키 5행)는 쓰지 않는다.

  1) NUTRI  전국통합식품영양성분정보(가공식품) 표준데이터  (공공데이터포털 15100066, 식약처)
            https://www.data.go.kr/data/15100066/standard.do  의 파일 다운로드 버튼이 페이지에서 부르는
            공개 그리드 JSON(/download/standard.json)을 10,000행씩 페이지로 받는다.
            → data/public-raw/nutri/process_standard_pNN.json
  2) I0490  회수·판매중지  (식품안전나라 공개 목록)
            https://www.foodsafetykorea.go.kr/portal/fooddanger/suspension.do?menu_no=2713&menu_grp=MENU_NEW02
            → POST /portal/fooddanger/searchSuspensionList.do (60행씩) → data/public-raw/recall_i0490.json
  3) I0080  어린이 기호식품 품질인증 현황(2026.10.31. 기준, 540개)
            식품안전나라 게시글 45249 첨부 PDF(식약처 mfds.go.kr) → data/public-raw/child_cert_i0080_20261031.pdf/.json
  4) I2715  해외직구 위해식품 차단 목록
            https://www.foodsafetykorea.go.kr/portal/fooddanger/foodDirectImportBlock.do 의
            엑셀 내려받기(/portal/fooddanger/foodDirectImportBlockExeclListDown.do) →
            data/public-raw/blocked_i2715.xls/.json

실행:  python3 scripts/fetch-public-db.py [nutri|recall|cert|blocked|meta|all] [--force]
"""
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

PROJECT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(PROJECT, "data", "public-raw")
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36"

NUTRI_COLS = [
    "FOOD_CD", "FOOD_NM", "DATA_CD", "TYPE_NM", "FOOD_LV3_NM", "FOOD_LV6_NM",
    "NUT_CON_SRTR_QUA", "ENERC", "SUGAR", "NAT", "SERV_SIZE", "FOOD_SIZE",
    "ITEM_MNFTR_RPT_NO", "MFR_NM", "IMPT_NM", "DIST_NM", "IMPT_YN", "COO_NM",
    "SRC_NM", "CRTR_YMD",
]
NUTRI_PER_PAGE = 10000
NUTRI_LAST_PAGE = 35  # 34*10000 + 3821 = 343,821행 (2026-12-24 실측)

RECALL_URL = "https://www.foodsafetykorea.go.kr/portal/fooddanger/searchSuspensionList.do"
BLOCKED_XLS_URL = "https://www.foodsafetykorea.go.kr/portal/fooddanger/foodDirectImportBlockExeclListDown.do"
BLOCKED_REF = "https://www.foodsafetykorea.go.kr/portal/fooddanger/foodDirectImportBlock.do"
RECALL_REF = "https://www.foodsafetykorea.go.kr/portal/fooddanger/suspension.do?menu_no=2713&menu_grp=MENU_NEW02"
CERT_PDF_URL = "https://www.mfds.go.kr/brd/m_74/down.do?brd_id=ntc0003&seq=45249&data_tp=A&file_seq=1"
CERT_REF = "https://www.foodsafetykorea.go.kr/portal/board/boardDetail.do?bbs_no=bbs078&menu_no=2852&ntctxt_no=45249"


def ensure_dir(p):
    os.makedirs(p, exist_ok=True)


def post(url, data, referer, timeout=120, ajax=False):
    body = urllib.parse.urlencode(data).encode("utf-8")
    req = urllib.request.Request(url, data=body, method="POST")
    req.add_header("User-Agent", UA)
    req.add_header("Referer", referer)
    req.add_header("Content-Type", "application/x-www-form-urlencoded")
    if ajax:
        req.add_header("X-Requested-With", "XMLHttpRequest")
    with urllib.request.urlopen(req, timeout=timeout) as res:
        return res.read()


def get(url, referer=None, timeout=120):
    req = urllib.request.Request(url)
    req.add_header("User-Agent", UA)
    req.add_header("Accept", "application/json, */*")
    if referer:
        req.add_header("Referer", referer)
    with urllib.request.urlopen(req, timeout=timeout) as res:
        return res.read()


def load_meta():
    p = os.path.join(RAW, "meta.json")
    if os.path.exists(p):
        with open(p, encoding="utf-8") as f:
            return json.load(f)
    return {"sources": {}}


def save_meta(meta):
    ensure_dir(RAW)
    with open(os.path.join(RAW, "meta.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=1)
        f.write("\n")


# ---------------------------------------------------------------- NUTRI
def fetch_nutri_page(page, cols=None, per=NUTRI_PER_PAGE, total_count="50000"):
    cols = cols or NUTRI_COLS
    params = [
        ("publicDataPk", "15100066"),
        ("totalCount", total_count),
        ("svcTableNm", "tn_pubr_public_nutri_process_info_svc"),
        ("perPage", str(per)),
        ("page", str(page)),
    ] + [("colNmList", c) for c in cols]
    url = "https://www.data.go.kr/download/standard.json?" + urllib.parse.urlencode(params)
    raw = get(url, referer="https://www.data.go.kr/data/15100066/standard.do", timeout=180)
    return json.loads(raw.decode("utf-8"))


def run_nutri(force=False):
    outdir = os.path.join(RAW, "nutri")
    ensure_dir(outdir)
    meta = load_meta()
    pages = []
    for p in range(1, NUTRI_LAST_PAGE + 1):
        f = os.path.join(outdir, f"process_standard_p{p:02d}.json")
        if os.path.exists(f) and not force:
            with open(f, encoding="utf-8") as fh:
                n = len(json.load(fh))
            if n > 0:
                print(f"[nutri] p{p:02d} 이미 있음 ({n}행)")
                pages.append({"file": os.path.relpath(f, PROJECT), "page": p, "rows": n})
                continue
        for attempt in range(1, 4):
            try:
                t = time.time()
                rows = fetch_nutri_page(p)
                with open(f, "w", encoding="utf-8") as fh:
                    json.dump(rows, fh, ensure_ascii=False)
                print(f"[nutri] p{p:02d} {len(rows)}행 ({time.time() - t:.1f}s)")
                pages.append({"file": os.path.relpath(f, PROJECT), "page": p, "rows": len(rows)})
                break
            except Exception as e:  # noqa: BLE001
                print(f"[nutri] p{p:02d} 실패({attempt}): {e}")
                time.sleep(3)
        else:
            print(f"[nutri] p{p:02d} 결국 실패 — 여기서 멈춥니다")
            break
    total = sum(x["rows"] for x in pages)
    meta["sources"]["nutrition"] = {
        "key": "nutrition",
        "title": "전국통합식품영양성분정보(가공식품) 표준데이터",
        "publisher": "식품의약품안전처 · 공공데이터포털",
        "datasetUrl": "https://www.data.go.kr/data/15100066/standard.do",
        "downloadUrl": "https://www.data.go.kr/download/standard.json?publicDataPk=15100066&svcTableNm=tn_pubr_public_nutri_process_info_svc&perPage=10000&page={page}",
        "access": "키리스 — 표준데이터 페이지의 파일 다운로드(CSV/JSON 등)가 쓰는 공개 그리드 JSON",
        "fetchedAt": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
        "rows": total,
        "pages": len(pages),
        "columns": NUTRI_COLS,
        "files": [x["file"] for x in pages],
        "pageRows": pages,
        "modified": "2026-12-24 (포털 수정일)",
        "note": "포털 화면의 그리드 다운로드 한도(5만 행)는 표시용이고, 같은 공개 엔드포인트를 페이지로 넘겨 전량(343,821행)을 받았다.",
    }
    save_meta(meta)


# ---------------------------------------------------------------- I0490 recall
def fetch_recall_details(seqs, workers=4):
    """상세 팝업 398건 — 스레드 4개로 받되 진행분은 캐시 파일에 계속 저장한다."""
    from concurrent.futures import ThreadPoolExecutor, as_completed

    cache_path = os.path.join(RAW, "recall_i0490_details.json")
    cache = {}
    if os.path.exists(cache_path):
        cache = json.load(open(cache_path, encoding="utf-8"))
    todo = [str(s) for s in seqs if str(s) not in cache]
    if not todo:
        return cache
    print(f"[recall] 상세 {len(todo)}건 받기 (캐시 {len(cache)}건)")
    detail_base = "https://www.foodsafetykorea.go.kr/layer/suspensionDetail.do?search_keyword="
    dd_re = re.compile(r"<dt>\s*([^<]+?)\s*</dt>\s*<dd>(.*?)</dd>", re.S)
    tag_re = re.compile(r"<[^>]+>")

    def one(seq):
        dh = get(detail_base + seq, referer=RECALL_REF, timeout=40).decode("utf-8", "ignore")
        kv = {}
        for m in dd_re.finditer(dh):
            k = m.group(1).strip()
            v = tag_re.sub(" ", m.group(2)).replace("&nbsp;", " ")
            kv[k] = re.sub(r"\s+", " ", v).strip()
        return seq, kv

    done = 0
    with ThreadPoolExecutor(max_workers=workers) as ex:
        futs = {ex.submit(one, s): s for s in todo}
        for fut in as_completed(futs):
            seq = futs[fut]
            try:
                _, kv = fut.result()
                cache[seq] = kv
            except Exception as e:  # noqa: BLE001
                print(f"[recall] detail {seq} 실패: {e}")
            done += 1
            if done % 25 == 0:
                with open(cache_path, "w", encoding="utf-8") as f:
                    json.dump(cache, f, ensure_ascii=False)
                print(f"[recall] 상세 {done}/{len(todo)}")
    with open(cache_path, "w", encoding="utf-8") as f:
        json.dump(cache, f, ensure_ascii=False)
    return cache


def run_recall(force=False):
    out = os.path.join(RAW, "recall_i0490.json")
    meta = load_meta()
    if os.path.exists(out) and not force:
        d = json.load(open(out, encoding="utf-8"))
        print(f"[recall] 이미 있음 {len(d['rows'])}행")
        return
    rows = []
    total = None
    page_no = 1  # start_idx 는 행 오프셋이 아니라 페이지 번호다 (실측: 1→60행, 2→다음 60행)
    show = 60
    while True:
        raw = post(
            RECALL_URL,
            {"menu_no": "2713", "menu_grp": "MENU_NEW02", "start_idx": page_no, "search_type": "", "search_keyword": "", "show_cnt": show},
            referer=RECALL_REF,
            ajax=True,
        )
        d = json.loads(raw.decode("utf-8"))
        total = int(d.get("total_cnt") or 0)
        page = d.get("list") or []
        rows.extend(page)
        print(f"[recall] page={page_no} +{len(page)} / total {total}")
        if not page or len(rows) >= total or page_no >= 50:
            break
        page_no += 1
        time.sleep(0.4)
    # 상세(회수등급·바코드번호·식품분류 등) — 목록 화면이 여는 공개 상세 팝업(/layer/suspensionDetail.do)
    detail_base = "https://www.foodsafetykorea.go.kr/layer/suspensionDetail.do?search_keyword="
    details = fetch_recall_details([r.get("rtrvldsuse_seq") for r in rows])
    for r in rows:
        r["detail"] = details.get(str(r.get("rtrvldsuse_seq")), {})
    with open(out, "w", encoding="utf-8") as f:
        json.dump({"total_cnt": total, "rows": rows, "fetchedAt": time.strftime("%Y-%m-%dT%H:%M:%S%z")}, f, ensure_ascii=False)
    meta["sources"]["recall"] = {
        "key": "recall",
        "code": "I0490",
        "title": "회수·판매중지",
        "publisher": "식품의약품안전처 · 식품안전나라",
        "datasetUrl": RECALL_REF,
        "downloadUrl": RECALL_URL + " (POST, show_cnt=60 페이지)",
        "access": "키리스 — 식품안전나라 공개 목록 화면이 부르는 조회 API",
        "fetchedAt": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
        "rows": len(rows),
        "totalCount": total,
        "file": os.path.relpath(out, PROJECT),
        "detailUrl": detail_base + "{rtrvldsuse_seq}",
        "note": "목록 398건 + 각 건의 공개 상세 팝업(회수등급·바코드번호·식품분류·회수방법)",
    }
    save_meta(meta)


# ---------------------------------------------------------------- I2715 blocked
def run_blocked(force=False):
    xls = os.path.join(RAW, "blocked_i2715.xls")
    out = os.path.join(RAW, "blocked_i2715.json")
    meta = load_meta()
    if os.path.exists(out) and not force:
        d = json.load(open(out, encoding="utf-8"))
        print(f"[blocked] 이미 있음 {len(d['rows'])}행")
        return
    raw = post(
        BLOCKED_XLS_URL,
        {"start_idx": "1", "show_cnt": "20", "search_type": "001", "search_keyword": "", "prdt_category": "all", "search_type_all": ""},
        referer=BLOCKED_REF,
        timeout=180,
    )
    with open(xls, "wb") as f:
        f.write(raw)
    print(f"[blocked] xls {len(raw)} bytes")
    import xlrd  # type: ignore

    wb = xlrd.open_workbook(xls)
    sh = wb.sheet_by_index(0)
    header = [str(sh.cell_value(0, c)).strip() for c in range(sh.ncols)]
    rows = []
    for r in range(1, sh.nrows):
        vals = [sh.cell_value(r, c) for c in range(sh.ncols)]
        if not any(str(v).strip() for v in vals):
            continue
        rows.append({
            "name": str(vals[0]).strip(),
            "company": str(vals[1]).strip(),
            "country": str(vals[2]).strip(),
            "date": str(vals[3]).strip()[:10],
            "ingredient": str(vals[4]).strip(),
            "ingredientKo": str(vals[5]).strip(),
            "barcode": str(vals[6]).strip(),
        })
    with open(out, "w", encoding="utf-8") as f:
        json.dump({"header": header, "rows": rows, "fetchedAt": time.strftime("%Y-%m-%dT%H:%M:%S%z")}, f, ensure_ascii=False)
    meta["sources"]["blocked"] = {
        "key": "blocked",
        "code": "I2715",
        "title": "해외직구 위해식품 차단 목록",
        "publisher": "식품의약품안전처 · 식품안전나라",
        "datasetUrl": BLOCKED_REF,
        "downloadUrl": BLOCKED_XLS_URL + " (POST, 엑셀 내려받기)",
        "access": "키리스 — 식품안전나라 공개 목록 화면의 엑셀 내려받기 버튼",
        "fetchedAt": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
        "rows": len(rows),
        "columns": header,
        "files": [os.path.relpath(xls, PROJECT), os.path.relpath(out, PROJECT)],
    }
    save_meta(meta)


# ---------------------------------------------------------------- I0080 child cert
def run_cert(force=False):
    pdf = os.path.join(RAW, "child_cert_i0080_20261031.pdf")
    out = os.path.join(RAW, "child_cert_i0080_20261031.json")
    meta = load_meta()
    if os.path.exists(out) and not force:
        d = json.load(open(out, encoding="utf-8"))
        print(f"[cert] 이미 있음 {len(d['rows'])}행")
        return
    if not os.path.exists(pdf) or force:
        raw = get(CERT_PDF_URL, referer=CERT_REF, timeout=240)
        with open(pdf, "wb") as f:
            f.write(raw)
        print(f"[cert] pdf {len(raw)} bytes")
    import pymupdf  # type: ignore

    doc = pymupdf.open(pdf)
    rows = []
    for page in doc:
        tabs = page.find_tables()
        for t in tabs.tables:
            for r in t.extract():
                c0 = (r[0] or "").strip()
                if re.fullmatch(r"\d+", c0):
                    rows.append({
                        "no": int(c0),
                        "type": (r[1] or "").replace("\n", " ").strip(),
                        "name": (r[2] or "").replace("\n", " ").strip(),
                        "company": (r[3] or "").replace("\n", " ").strip(),
                        "volume": (r[4] or "").replace("\n", " ").strip(),
                        "nutrients": [x for x in [(r[5] or "").strip(), (r[6] or "").strip()] if x and x != "."],
                    })
    rows.sort(key=lambda x: x["no"])
    with open(out, "w", encoding="utf-8") as f:
        json.dump({"basisDate": "2026-10-31", "rows": rows, "fetchedAt": time.strftime("%Y-%m-%dT%H:%M:%S%z")}, f, ensure_ascii=False)
    meta["sources"]["cert"] = {
        "key": "cert",
        "code": "I0080",
        "title": "어린이 기호식품 품질인증 현황 (2026.10.31. 기준)",
        "publisher": "식품의약품안전처 · 식품안전나라 게시글 45249",
        "datasetUrl": CERT_REF,
        "downloadUrl": CERT_PDF_URL,
        "access": "키리스 — 식품안전나라 게시글 첨부 PDF(식약처 배포 목록)",
        "fetchedAt": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
        "basisDate": "2026-10-31",
        "rows": len(rows),
        "files": [os.path.relpath(pdf, PROJECT), os.path.relpath(out, PROJECT)],
        "note": "게시글 본문: 13개 유형 135개 업체 총 540개 인증('26.10.31.기준)",
    }
    save_meta(meta)


def run_meta():
    meta = load_meta()
    meta["exportedAt"] = time.strftime("%Y-%m-%dT%H:%M:%S%z")
    save_meta(meta)
    print(json.dumps({k: {"rows": v.get("rows")} for k, v in meta["sources"].items()}, ensure_ascii=False))


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    force = "--force" in sys.argv
    cmd = args[0] if args else "all"
    ensure_dir(RAW)
    if cmd in ("nutri", "all"):
        run_nutri(force)
    if cmd in ("recall", "all"):
        run_recall(force)
    if cmd in ("blocked", "all"):
        run_blocked(force)
    if cmd in ("cert", "all"):
        run_cert(force)
    run_meta()


if __name__ == "__main__":
    main()
