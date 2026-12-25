#!/usr/bin/env python3
"""
「뒷면 스티커」 — 공공 공식 DB ↔ GenRank 제품 502개 엄격 매칭.

입력 (scripts/fetch-public-db.py 가 키리스 공개 화면에서 그대로 받은 파일)
  data/public-raw/nutri/process_standard_p*.json   전국통합식품영양성분정보(가공식품) 표준데이터 (343,821행)
  data/public-raw/recall_i0490.json                식품안전나라 회수·판매중지 (398행)
  data/public-raw/child_cert_i0080_20261031.json   어린이 기호식품 품질인증 현황 2026.10.31 (540행)
  data/public-raw/blocked_i2715.json               해외직구 위해식품 차단 목록 (5,479행)
  data/public-raw/meta.json                        출처·파일명·기준일
  data/snapshot.json                               GenRank 제품 엔티티 502개

출력
  data/public-db-match.json   제품별 매칭 결과 (build-snapshot.mjs 가 snapshot.json 에 싣는다)
  data/public-db-report.json  커버리지·규칙·표본 검수 기록

매칭 규칙 (지어낸 값 0 · 애매하면 미매칭)
  N1. NFKC·소문자. strict = 괄호/대괄호 내용 제거 + 공백·기호 제거 / full = 괄호 내용 유지 + 공백·기호 제거.
  N2. 완전일치: strict 이름이 같으면 매칭. 같은 이름의 공식 행이 여러 개면 값 범위(min~max)와 건수를 그대로 적는다.
  N3. 포함일치(회사 확인 필수): full 이름이 서로 포함하고
        · 제품명이 더 길면(브랜드 접두) 짧은이름/긴이름 >= 0.60
        · DB명이 더 길면(맛·용량 접미) 제품명/DB명 >= 0.70
        이고 짧은 쪽 정규화 길이 >= 4. 후보 행의 제조사·수입사·유통사 중 하나에 제품명 토큰(2자 이상, 또는 3자 이상 토큰의 앞 2자)이 들어 있어야 한다.
        회사 확인을 통과한 DB 이름이 하나면 매칭, 둘 이상이면 ambiguous(미매칭).
  N4. 그 외 unmatched. 같은 방식(완전일치 → 포함일치+회사확인)을 품질인증(I0080)·회수(I0490)·차단(I2715)에 적용.
"""
import datetime
import glob
import json
import os
import re
import sys
import unicodedata
from collections import defaultdict

PROJECT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(PROJECT, "data", "public-raw")
SNAP = os.path.join(PROJECT, "data", "snapshot.json")
OUT_MATCH = os.path.join(PROJECT, "data", "public-db-match.json")
OUT_REPORT = os.path.join(PROJECT, "data", "public-db-report.json")

MIN_NAME_LEN = 3
MIN_CONTAIN_LEN = 4
PREFIX_RATIO = 0.60  # 제품명이 더 긴 경우(브랜드 접두)
SUFFIX_RATIO = 0.70  # DB명이 더 긴 경우(맛·용량 접미)


def norm_strict(s):
    s = unicodedata.normalize("NFKC", str(s or "")).lower()
    s = re.sub(r"\([^)]*\)", " ", s)
    s = re.sub(r"\[[^\]]*\]", " ", s)
    return re.sub(r"[^0-9a-z가-힣]+", "", s)


def norm_full(s):
    s = unicodedata.normalize("NFKC", str(s or "")).lower()
    return re.sub(r"[^0-9a-z가-힣]+", "", s)


def tokens(s):
    s = unicodedata.normalize("NFKC", str(s or "")).lower()
    s = re.sub(r"\([^)]*\)", " ", s)
    s = re.sub(r"\[[^\]]*\]", " ", s)
    return [t for t in re.split(r"[^0-9a-z가-힣]+", s) if len(t) >= 2]


def company_match(ptoks, company_norm):
    if not company_norm:
        return False
    for t in ptoks:
        if len(t) >= 2 and t in company_norm:
            return True
    for t in ptoks:
        if len(t) >= 3 and t[:2] in company_norm:
            return True
    return False


def num(v):
    if v is None:
        return None
    s = str(v).strip()
    if s == "":
        return None
    try:
        f = float(s)
    except ValueError:
        return None
    return f


def as_num(v):
    if v is None:
        return None
    return int(v) if float(v).is_integer() else round(float(v), 2)


def range_of(values):
    vs = [v for v in values if v is not None]
    if not vs:
        return None
    lo, hi = min(vs), max(vs)
    return {"min": as_num(lo), "max": as_num(hi)}


def first_nonempty(d, keys):
    for k in keys:
        v = (d.get(k) or "").strip() if isinstance(d.get(k), str) else d.get(k)
        if v and v != "해당없음":
            return v
    return None


# ------------------------------------------------------------------ nutrition
def load_nutrition():
    rows = []
    files = sorted(glob.glob(os.path.join(RAW, "nutri", "process_standard_p*.json")))
    for f in files:
        with open(f, encoding="utf-8") as fh:
            rows.extend(json.load(fh))
    recs = []
    for r in rows:
        nm = r.get("FOOD_NM") or ""
        company = " ".join(str(r.get(k) or "") for k in ("MFR_NM", "IMPT_NM", "DIST_NM"))
        recs.append({
            "name": nm,
            "ns": norm_strict(nm),
            "nf": norm_full(nm),
            "company": norm_full(company),
            "r": r,
            "kcal": num(r.get("ENERC")),
            "sugar": num(r.get("SUGAR")),
            "sodium": num(r.get("NAT")),
        })
    return recs, files


def summarize_nutrition(recs):
    rs = [x["r"] for x in recs]
    # 대표 이름: 원문 FOOD_NM 중 가장 많이 나온 표기
    counts = defaultdict(int)
    for r in rs:
        counts[(r.get("FOOD_NM") or "").strip()] += 1
    db_name = sorted(counts.items(), key=lambda kv: (-kv[1], len(kv[0])))[0][0]

    companies = []
    for r in rs:
        for k in ("MFR_NM", "IMPT_NM", "DIST_NM"):
            v = (r.get(k) or "").strip()
            if v and v != "해당없음" and v not in companies:
                companies.append(v)
    origins = []
    for r in rs:
        v = (r.get("COO_NM") or "").strip()
        if v and v != "해당없음" and v not in origins:
            origins.append(v)
    impt = {(r.get("IMPT_YN") or "").strip() for r in rs}
    imported = True if impt == {"Y"} else (False if impt == {"N"} else None)
    bases = defaultdict(int)
    for r in rs:
        bases[(r.get("NUT_CON_SRTR_QUA") or "").strip()] += 1
    basis = sorted(bases.items(), key=lambda kv: -kv[1])[0][0] or None
    cats = []
    for r in rs:
        v = (r.get("FOOD_LV3_NM") or "").strip()
        if v and v != "해당없음" and v not in cats:
            cats.append(v)
    reports = []
    for r in rs:
        v = (r.get("ITEM_MNFTR_RPT_NO") or "").strip()
        if v and v not in reports:
            reports.append(v)
    dates = [(r.get("CRTR_YMD") or "").strip() for r in rs if (r.get("CRTR_YMD") or "").strip()]
    codes = []
    for r in rs:
        v = (r.get("FOOD_CD") or "").strip()
        if v and v not in codes:
            codes.append(v)

    kcal = range_of([x["kcal"] for x in recs])
    sugar = range_of([x["sugar"] for x in recs])
    sodium = range_of([x["sodium"] for x in recs])
    conflict = any(x is not None and x["min"] != x["max"] for x in (kcal, sugar, sodium))
    return {
        "dbName": db_name,
        "rows": len(rs),
        "basis": basis,
        "kcal": kcal,
        "sugar": sugar,
        "sodium": sodium,
        "valuesConflict": conflict,
        "company": companies[:5],
        "origin": origins[0] if origins else None,
        "origins": origins[:5],
        "imported": imported,
        "category": cats[0] if cats else None,
        "reportNos": reports[:5],
        "foodCodes": codes[:5],
        "sourceDate": max(dates) if dates else None,
    }


def match_dataset(products, recs, name_keys):
    """이름 완전일치 → 포함일치+회사확인. 반환: slug -> (kind, [rec indices]) / kind: exact|contains|ambiguous|none"""
    by_ns = defaultdict(list)
    by_nf = defaultdict(list)
    for i, x in enumerate(recs):
        if x["ns"]:
            by_ns[x["ns"]].append(i)
        if x["nf"]:
            by_nf[x["nf"]].append(i)
    all_nf = list(by_nf.keys())
    out = {}
    for p in products:
        name = p["name"]
        pn_s = norm_strict(name)
        pn_f = norm_full(name)
        ptoks = tokens(name)
        if len(pn_s) < MIN_NAME_LEN:
            out[p["slug"]] = ("none", [], "too-short")
            continue
        if pn_s in by_ns:
            out[p["slug"]] = ("exact", list(by_ns[pn_s]), "exact")
            continue
        cand = set()
        if len(pn_f) >= MIN_CONTAIN_LEN:
            for nf in all_nf:
                if nf == pn_f:
                    continue
                if len(nf) < MIN_CONTAIN_LEN:
                    continue
                if nf in pn_f and len(nf) / len(pn_f) >= PREFIX_RATIO:
                    cand.add(nf)
                elif pn_f in nf and len(pn_f) / len(nf) >= SUFFIX_RATIO:
                    cand.add(nf)
        if not cand:
            out[p["slug"]] = ("none", [], "no-name-match")
            continue
        idxs = [i for nf in cand for i in by_nf[nf]]
        ok = [i for i in idxs if company_match(ptoks, recs[i]["company"])]
        names_ok = {recs[i]["nf"]: [] for i in ok}
        for i in ok:
            names_ok[recs[i]["nf"]].append(i)
        if len(names_ok) == 1:
            only = next(iter(names_ok.values()))
            out[p["slug"]] = ("contains", only, "contains")
        elif len(names_ok) > 1:
            cand_names = [recs[v[0]]["name"] for v in list(names_ok.values())[:5]]
            out[p["slug"]] = ("ambiguous", [], "multiple:" + " | ".join(cand_names))
        else:
            out[p["slug"]] = ("none", [], "name-candidate-without-company-match")
    return out


# ------------------------------------------------------------------ main
def main():
    with open(SNAP, encoding="utf-8") as f:
        snap = json.load(f)
    products = snap["products"]
    with open(os.path.join(RAW, "meta.json"), encoding="utf-8") as f:
        meta = json.load(f)
    sources = meta.get("sources", {})

    # ---- nutrition
    print("[match] 영양성분 원문 읽는 중…")
    nrecs, nfiles = load_nutrition()
    print(f"[match] 영양성분 {len(nrecs):,}행 · {len(nfiles)}파일")
    nrecs_pack = [{"name": x["name"], "ns": x["ns"], "nf": x["nf"], "company": x["company"]} for x in nrecs]
    nmatch = match_dataset(products, nrecs_pack, ["FOOD_NM"])

    # ---- recall
    with open(os.path.join(RAW, "recall_i0490.json"), encoding="utf-8") as f:
        recall_rows = json.load(f)["rows"]
    rrecs = [{
        "name": r.get("prdtnm") or "",
        "ns": norm_strict(r.get("prdtnm")),
        "nf": norm_full(r.get("prdtnm")),
        "company": norm_full(r.get("bsshnm")),
    } for r in recall_rows]
    rmatch = match_dataset(products, rrecs, ["prdtnm"])

    # ---- cert
    with open(os.path.join(RAW, "child_cert_i0080_20261031.json"), encoding="utf-8") as f:
        cert_raw = json.load(f)
    cert_rows = cert_raw["rows"]
    crecs = [{
        "name": c.get("name") or "",
        "ns": norm_strict(c.get("name")),
        "nf": norm_full(c.get("name")),
        "company": norm_full(c.get("company")),
    } for c in cert_rows]
    cmatch = match_dataset(products, crecs, ["name"])

    # ---- blocked
    with open(os.path.join(RAW, "blocked_i2715.json"), encoding="utf-8") as f:
        blocked_rows = json.load(f)["rows"]
    brecs = [{
        "name": b.get("name") or "",
        "ns": norm_strict(b.get("name")),
        "nf": norm_full(b.get("name")),
        "company": norm_full(b.get("company")),
    } for b in blocked_rows]
    bmatch = match_dataset(products, brecs, ["name"])

    # ---- products output
    out_products = {}
    cov = {"nutrition": 0, "nutritionExact": 0, "nutritionContains": 0, "nutritionAmbiguous": 0,
           "origin": 0, "importedTrue": 0, "importedFalse": 0,
           "cert": 0, "recall": 0, "blocked": 0}
    samples_exact, samples_contains, samples_ambig = [], [], []
    warnings = []

    for p in products:
        slug, name = p["slug"], p["name"]
        # nutrition
        kind, idxs, reason = nmatch[slug]
        nut = None
        if kind in ("exact", "contains"):
            basis_recs = [{"r": nrecs[i]["r"], "kcal": nrecs[i]["kcal"], "sugar": nrecs[i]["sugar"], "sodium": nrecs[i]["sodium"]} for i in idxs]
            nut = summarize_nutrition(basis_recs)
            nut["match"] = kind
            nut["source"] = "전국통합식품영양성분정보(가공식품) 표준데이터"
            cov["nutrition"] += 1
            cov["nutritionExact" if kind == "exact" else "nutritionContains"] += 1
            if nut["origin"]:
                cov["origin"] += 1
            if nut["imported"] is True:
                cov["importedTrue"] += 1
            elif nut["imported"] is False:
                cov["importedFalse"] += 1
            rec = {"name": name, "slug": slug, "kind": kind, "dbName": nut["dbName"], "rows": nut["rows"],
                   "kcal": nut["kcal"], "sugar": nut["sugar"], "sodium": nut["sodium"],
                   "basis": nut["basis"], "company": nut["company"][:2], "origin": nut["origin"],
                   "imported": nut["imported"], "category": nut["category"], "sourceDate": nut["sourceDate"]}
            (samples_exact if kind == "exact" else samples_contains).append(rec)
        elif kind == "ambiguous":
            cov["nutritionAmbiguous"] += 1
            samples_ambig.append({"name": name, "slug": slug, "reason": reason})

        # recall hits
        rk, ridx, rreason = rmatch[slug]
        recall_hits = []
        for i in ridx:
            r = recall_rows[i]
            det = r.get("detail") or {}
            grade = (det.get("회수등급") or "").strip()
            reason_txt = (r.get("rtrvlprvns") or "").strip()
            date = (r.get("cret_dtm") or "")[:10] or None
            detail = reason_txt + (f" · {grade}" if grade else "")
            recall_hits.append({
                "name": (r.get("prdtnm") or "").strip(),
                "detail": detail.strip(" ·"),
                "date": date,
                "extra": (r.get("bsshnm") or "").strip() or None,
            })
        if recall_hits:
            cov["recall"] += 1

        # cert hits
        ck, cidx, creason = cmatch[slug]
        cert_hits = []
        for i in cidx:
            c = cert_rows[i]
            cert_hits.append({
                "name": (c.get("name") or "").strip(),
                "detail": " · ".join(x for x in [(c.get("type") or "").strip(), (c.get("company") or "").strip(), (c.get("volume") or "").strip()] if x),
                "date": cert_raw.get("basisDate"),
                "extra": "식약처 어린이 기호식품 품질인증 현황(2026.10.31. 기준)",
            })
        if cert_hits:
            cov["cert"] += 1

        # blocked hits
        bk, bidx, breason = bmatch[slug]
        blocked_hits = []
        for i in bidx:
            b = blocked_rows[i]
            blocked_hits.append({
                "name": (b.get("name") or "").strip(),
                "detail": " · ".join(x for x in [(b.get("country") or "").strip(), (b.get("company") or "").strip()] if x),
                "date": (b.get("date") or "")[:10] or None,
                "extra": (b.get("ingredient") or "").strip() or None,
            })
        if blocked_hits:
            cov["blocked"] += 1

        out_products[slug] = {
            "name": name,
            "nutrition": nut,
            "recall": recall_hits,
            "cert": cert_hits,
            "blocked": blocked_hits,
            "reasons": {"nutrition": reason if kind not in ("exact", "contains") else kind,
                        "recall": rreason, "cert": creason, "blocked": breason},
        }

    total = len(products)
    pct = lambda n: round(n / total * 1000) / 10 if total else 0
    coverage = {
        "products": total,
        "nutrition": {"matched": cov["nutrition"], "exact": cov["nutritionExact"], "contains": cov["nutritionContains"],
                      "ambiguous": cov["nutritionAmbiguous"], "ratePct": pct(cov["nutrition"])},
        "origin": {"matched": cov["origin"], "ratePct": pct(cov["origin"])},
        "imported": {"yes": cov["importedTrue"], "no": cov["importedFalse"]},
        "cert": {"matched": cov["cert"], "ratePct": pct(cov["cert"])},
        "recall": {"matched": cov["recall"], "ratePct": pct(cov["recall"])},
        "blocked": {"matched": cov["blocked"], "ratePct": pct(cov["blocked"])},
    }

    now = datetime.datetime.now().astimezone().isoformat(timespec="seconds")
    match_out = {
        "generatedAt": now,
        "method": {
            "rule": [
                "정규화: NFKC·소문자. strict=괄호/대괄호 내용 제거+공백·기호 제거, full=괄호 내용 유지+공백·기호 제거",
                f"완전일치: strict 이름 일치 → 매칭. 같은 이름 공식 행이 여러 개면 값 범위(min~max)와 건수를 그대로 기록",
                f"포함일치(회사 확인 필수): full 이름 포함관계 + 제품명이 더 길면 비율>={PREFIX_RATIO}, DB명이 더 길면 비율>={SUFFIX_RATIO}, 짧은 쪽 정규화 길이>={MIN_CONTAIN_LEN}. 제조사·수입사·유통사에 제품명 토큰(2자+, 또는 3자+ 토큰의 앞 2자)이 있어야 함",
                "회사 확인 후 남는 DB 이름이 1개면 매칭, 2개 이상이면 ambiguous(미매칭), 아니면 none",
                "같은 규칙을 품질인증(I0080)·회수(I0490)·해외직구 차단(I2715)에 적용. 추정·보간·생성값 없음",
            ],
            "minNameLen": MIN_NAME_LEN,
            "minContainLen": MIN_CONTAIN_LEN,
            "prefixRatio": PREFIX_RATIO,
            "suffixRatio": SUFFIX_RATIO,
        },
        "sources": sources,
        "coverage": coverage,
        "products": out_products,
    }
    with open(OUT_MATCH, "w", encoding="utf-8") as f:
        json.dump(match_out, f, ensure_ascii=False)
        f.write("\n")

    # ---- signature 10 (brief 지목 10종)
    sig_slugs = ["켈로그", "몬스터-에너지-울트라", "오뚜기-컵누들", "펩시-제로슈거-라임향", "하리보-골드벤렌"]
    want = ["켈로그", "몬스터", "컵누들", "펩시 제로", "하리보", "프롬잇", "키토랩", "라라스윗", "매일두유 99.9", "딥앤로우"]
    sig = []
    for key in want:
        hits = [p for p in products if key in p["name"]]
        for p in hits:
            if any(s["key"] == key and s["name"] == p["name"] for s in sig):
                continue
            e = out_products[p["slug"]]
            sig.append({
                "key": key,
                "name": p["name"],
                "slug": p["slug"],
                "group": p["group"],
                "nutrition": e["nutrition"],
                "cert": e["cert"],
                "recall": e["recall"],
                "blocked": e["blocked"],
                "reason": e["reasons"]["nutrition"],
            })
    report = {
        "generatedAt": now,
        "method": match_out["method"],
        "sources": sources,
        "coverage": coverage,
        "signatureSamples": sig,
        "samples": {
            "exact": samples_exact,
            "contains": samples_contains,
            "ambiguous": samples_ambig,
        },
        "notes": [
            "모든 값은 공개 공식 데이터의 원문 행에서 그대로 가져온 값이다. 보간·추정·LLM 생성 값 없음.",
            "같은 이름의 공식 행이 여러 개이고 값이 다르면 min~max 범위로 기록한다(valuesConflict=true).",
            "이름이 브랜드뿐이거나(켈로그·라라스윗) 여러 공식 제품이 후보로 남으면 매칭하지 않는다(미매칭).",
        ],
    }
    with open(OUT_REPORT, "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=1)
        f.write("\n")

    print(f"[match] 영양성분 매칭 {cov['nutrition']}/{total} ({coverage['nutrition']['ratePct']}%) — exact {cov['nutritionExact']} · contains {cov['nutritionContains']} · ambiguous {cov['nutritionAmbiguous']}")
    print(f"[match] 원산지(수입 국가) {cov['origin']}/{total} · 수입 {cov['importedTrue']} · 비수입 {cov['importedFalse']}")
    print(f"[match] 품질인증 {cov['cert']}/{total} · 회수 {cov['recall']}/{total} · 차단 {cov['blocked']}/{total}")
    print(f"[match] 저장: {os.path.relpath(OUT_MATCH, PROJECT)}, {os.path.relpath(OUT_REPORT, PROJECT)}")


if __name__ == "__main__":
    main()
