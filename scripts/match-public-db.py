#!/usr/bin/env python3
"""
「뒷면 스티커」 — 공공 공식 DB ↔ GenRank 제품 1,413개 엄격 매칭.

입력 (scripts/fetch-public-db.py 가 키리스 공개 화면에서 그대로 받은 파일)
  data/public-raw/nutri/process_standard_p*.json   전국통합식품영양성분정보(가공식품) 표준데이터 (343,821행)
  data/public-raw/recall_i0490.json                식품안전나라 회수·판매중지 (398행)
  data/public-raw/child_cert_i0080_20261031.json   어린이 기호식품 품질인증 현황 2026.10.31 (540행)
  data/public-raw/blocked_i2715.json               해외직구 위해식품 차단 목록 (5,479행)
  data/public-raw/meta.json                        출처·파일명·기준일
  data/snapshot.json                               GenRank 제품 엔티티 1,413개

출력
  data/public-db-match.json   제품별 매칭 결과 (build-snapshot.mjs 가 snapshot.json 에 싣는다)
  data/public-db-report.json  커버리지·규칙·표본 검수 기록

매칭 규칙 (지어낸 값 0 · 애매하면 미매칭)
  N0. NFKC·소문자. strict = 괄호/대괄호 내용 제거 + 공백·기호 제거 / full = 괄호 내용 유지 + 공백·기호 제거.
  N1. 완전일치(strict): strict 이름이 같으면 매칭. 같은 이름의 공식 행이 여러 개면 값 범위(min~max)와 건수를 그대로 적는다.
  N2. 완전일치(full): 괄호 안 내용까지 포함한 full 이름이 같으면 매칭(예: '티코 (밀크/초코)' = '티코 밀크초코').
  N3. 2글자 완전일치: strict 길이 2인 이름이 공식 이름과 정확히 같으면 매칭(예: '햇반' = '햇반').
      일반 명사 2글자(우유·사탕 등)는 제외 목록으로 막는다.
  N4. 용량·개수 표기 제거 후 완전일치: 끝에 붙은 180ml·30캔·×24·950ml 4팩·18개입 같은 포장 표기만 떼어낸
      이름이 공식 strict 이름과 같으면 매칭(예: '칠성사이다제로 210ml 30캔' → '칠성사이다제로').
  N5. 수식어 정규화 완전일치(core): '제로·저당·무설탕·미니·스낵·라면·음료·~맛/~향' 같은 수식어만 다른
      같은 이름이면 매칭(예: '월드콘 바닐라 저당' = '월드콘 바닐라', '테이크핏 맥스 초코' = '테이크핏 맥스 초코맛').
      공식 이름 쪽에서 '저당' 같은 표시 문구를 뗄 때는 남는 핵심 이름이 6글자 이상으로 고유할 때만 허용한다.
  N6. 포함일치(회사 확인 필수): full 이름이 서로 포함하고
        · 제품명이 더 길면(브랜드 접두) 짧은이름/긴이름 >= 0.60
        · DB명이 더 길면(맛·용량 접미) 제품명/DB명 >= 0.70
      이고 짧은 쪽 정규화 길이 >= 4. 후보 행의 제조사·수입사·유통사 중 하나에 제품명 토큰(2자 이상, 또는 3자 이상 토큰의 앞 2자)이 들어 있어야 한다.
      회사 확인을 통과한 DB 이름이 하나면 매칭, 둘 이상이면 ambiguous(미매칭).
  N7. 포함일치 + 회사 확인 + 토큰 상호커버리지: N6보다 느슨한 비율(짧은 쪽 길이 >= 3, 0.50/0.60)로 후보를 찾되,
      회사 확인에 더해 제품명의 비(非)브랜드 토큰이 모두 공식 이름에 덮이고, 공식 이름의 고유 토큰도 모두 제품명에 덮여야 한다.
      브랜드·회사명만 있는 제품(예: '빙그레')은 내용 토큰이 없어 매칭하지 않는다.
  N8. 그 외 unmatched. 같은 규칙을 품질인증(I0080)·회수(I0490)·차단(I2715)에 적용.

실행: python3 scripts/match-public-db.py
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
SHORT_EXACT_LEN = 2
MIN_CONTAIN_LEN = 4
PREFIX_RATIO = 0.60  # 제품명이 더 긴 경우(브랜드 접두)
SUFFIX_RATIO = 0.70  # DB명이 더 긴 경우(맛·용량 접미)
# N7 — 포함일치 + 회사 확인 + 토큰 상호커버리지 (더 느슨한 비율)
N7_MIN_CONTAIN_LEN = 3
N7_PREFIX_RATIO = 0.50
N7_SUFFIX_RATIO = 0.60
N7_COVER_RATIO = 0.60
CORE_CLAIM_MIN_LEN = 6  # 공식 이름 쪽 수식어(저당 등)를 떼려면 남는 핵심 이름이 이 길이 이상이어야 한다

# 2글자 완전일치에서 막을 일반 명사 — 이런 이름은 어느 브랜드인지 특정할 수 없어 매칭하지 않는다.
SHORT_STOPLIST = {
    "우유", "두유", "과자", "사탕", "빵", "라면", "커피", "주스", "물", "쌀", "김", "면",
    "어묵", "젤리", "초코", "소주", "맥주", "차", "티", "약", "꿀", "소금", "설탕", "우엉",
    "치즈", "버터", "쨈", "잼", "떡", "죽", "밥", "국", "탕", "찌개", "전", "피자",
}

# N5(수식어 정규화 완전일치)에서 '수식어'로 보는 말 — 제품 정체성(이름)을 바꾸지 않는 표시·포장·형태 단어
CLAIM_WORDS = {
    "제로", "저당", "무설탕", "무가당", "제로슈거", "슈거프리", "저칼로리", "제로칼로리",
    "고단백", "저지방", "미니", "대용량", "개별포장", "한박스", "무라벨",
}
TYPE_WORDS = {"아이스크림", "빙과", "음료", "드링크", "라면", "컵라면", "스낵"}
# 영양성분을 크게 바꾸는 표시 문구 — 제품에 이 표시가 있는데 공식 이름에는 없으면 매칭하지 않는다
# (예: '죠스바 제로'를 일반 '죠스바'에 붙이면 당류 20g을 읽게 되어 오매칭)
NUTRI_CLAIM_WORDS = {"제로", "저당", "무설탕", "무가당", "제로슈거", "슈거프리", "저칼로리", "제로칼로리", "고단백", "저지방"}
TYPE_SUFFIXES = ("아이스크림", "라면", "음료", "스낵", "빙과")

# N7 토큰 상호커버리지에서 '덮여 있어도 되는' 일반 단어(제품 정체성을 특정하지 않는 말)
GENERIC_WORDS = set('''
우유 두유 주스 과즙 야채즙 음료 드링크 음료수 차 티 커피 콜드브루
초콜릿 초코 초코렛 케이크 쿠키 과자 스낵 빵 쌀과자 떡뻥 떡볶이 라면 컵라면 국수 면 파스타
그래놀라 시리얼 뮤즐리 오트 귀리 현미 쌀 곡물 통곡물 단백질 프로틴 쉐이크
젤리 캔디 사탕 껌 츄잉껌 마시멜로 푸딩 요거트 요구르트 아이스크림 빙과 아이스
칩 포테이토 감자칩 팝콘 크래커 웨하스 비스킷
분말 파우더 스틱 믹스 캡슐 세트 시리즈 미니 대용량 개별포장 낱개 박스 한박스
플러스 클래식 제로 저당 무설탕 무가당 유기농 국산 국내산 플레인
아이스 핫 솔티드 카라멜 바닐라 밀크 딸기 망고 레몬 라임 사과 포도 복숭아 체리 카카오
블루베리 브라우니 앤 렌틸 고구마 호박고구마 단호박
땅콩 아몬드 호두 캐슈 피칸 잣 씨앗 견과 견과류 건과 건포도
소스 양념 드레싱 시럽 잼 꿀 허니
스페셜리티 스페셜 에너지 스포츠 리필 멀티팩 벌크 소형 중형 대형
맛 매운맛 순한맛 매운 순한 달콤한 고소한 바삭한 부드러운
제로슈거 슈거프리 무라벨 저칼로리 저지방 고단백 고칼슘 저염 무첨가 무항생제
빅사이즈 라지 미디움 스몰 리치 스위트 마일드 소프트 하드 딥 크런치
오리지널 시그니처 프리미엄
'''.split())

_QTY_UNIT = r'(?:g|kg|ml|l|밀리리터|리터|개입|개|입|캔|병|팩|봉지|봉|박스|스틱|정|조각|포|ea)'
_QTY_NUM = r'\d+(?:\.\d+)?'
_QTY_TOKEN = re.compile(r'^\d+(?:\.\d+)?(?:g|kg|ml|l|밀리리터|리터|개입|개|입|캔|병|팩|봉지|봉|박스|스틱|정|조각|포|ea)$', re.I)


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


def strip_qty(name):
    """이름 끝에 붙은 용량·개수·포장 표기만 떼어 낸다 (예: '... 210ml 30캔' → '...')."""
    s = str(name or "").strip()
    for _ in range(6):
        prev = s
        s = re.sub(r"\s*\(\s*" + _QTY_NUM + r"\s*" + _QTY_UNIT + r"?\s*(?:[x×*]\s*\d+\s*" + _QTY_UNIT + r"?)?\s*\)\s*$", "", s, flags=re.I).strip()
        s = re.sub(r"\s*[x×*]\s*\d+\s*" + _QTY_UNIT + r"?\s*$", "", s, flags=re.I).strip()
        s = re.sub(r"\s*" + _QTY_NUM + r"\s*(?:g|kg|ml|l)\s*[x×*]\s*\d+\s*" + _QTY_UNIT + r"?\s*$", "", s, flags=re.I).strip()
        s = re.sub(r"\s*" + _QTY_NUM + r"\s*" + _QTY_UNIT + r"\s*$", "", s, flags=re.I).strip()
        if s == prev:
            break
    return s


def _strip_token_suffix(t):
    for suf in ("맛", "향"):
        if t.endswith(suf) and len(t) > 1:
            return t[:-1]
    for suf in TYPE_SUFFIXES:
        if t.endswith(suf) and len(t) - len(suf) >= 3:
            return t[:-len(suf)]
    return t


def name_tokens(s):
    s = unicodedata.normalize("NFKC", str(s or "")).lower()
    s = re.sub(r"\([^)]*\)", " ", s)
    s = re.sub(r"\[[^\]]*\]", " ", s)
    return [t for t in re.split(r"[^0-9a-z가-힣]+", s) if t]


def core_key(name, drop_claim=False):
    """수식어(제로·저당·미니·라면·음료·~맛/~향 등)를 뗀 '핵심 이름'.
    drop_claim=True 이면 표시 문구(CLAIM_WORDS)도 뗀다."""
    s = unicodedata.normalize("NFKC", str(name or "")).lower()
    s = re.sub(r"\([^)]*\)", " ", s)
    s = re.sub(r"\[[^\]]*\]", " ", s)
    toks = [t for t in re.split(r"[^0-9a-z가-힣]+", s) if t]
    out = []
    for t in toks:
        t = _strip_token_suffix(t)
        if t in TYPE_WORDS or _QTY_TOKEN.match(t):
            continue
        if drop_claim and t in CLAIM_WORDS:
            continue
        out.append(t)
    return "".join(out)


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


def _tokens_cover(tok, other_set, other_list):
    """tok 이 other_list 의 토큰들로 '덮이는지' — 같거나, 한쪽이 다른쪽을 포함(짧은쪽 길이>=2, 비율>=0.60) 또는 붙여쓴 형태."""
    if tok in other_set:
        return True
    for b in other_list:
        if len(tok) >= 2 and len(b) >= 2 and (tok in b or b in tok):
            if min(len(tok), len(b)) / max(len(tok), len(b)) >= N7_COVER_RATIO:
                return True
    return len(tok) >= 4 and tok in "".join(other_list)


def _brand_tokens(ptoks, company_norm):
    """제품명 토큰 중 회사(제조사·수입사·유통사)로 확인되는 브랜드 토큰."""
    return {t for t in ptoks if t in company_norm or (len(t) >= 4 and t[:2] in company_norm)}


def n7_accept(ptoks, company_norm, db_tokens):
    """N7 토큰 상호커버리지 검사 — (통과 여부, 사유)."""
    bt = _brand_tokens(ptoks, company_norm)
    p_rest = [t for t in ptoks if t not in bt]
    if not p_rest:
        return False, "brand-only"
    dset = set(db_tokens)
    for t in p_rest:
        if t in GENERIC_WORDS or re.match(r"^\d", t):
            continue
        if not _tokens_cover(t, dset, db_tokens):
            return False, "product-token-not-covered"
    for t in db_tokens:
        if t in GENERIC_WORDS or re.match(r"^\d", t):
            continue
        if not _tokens_cover(t, set(ptoks), ptoks):
            return False, "db-token-not-covered"
    return True, "ok"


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
    return {"min": as_num(min(vs)), "max": as_num(max(vs))}


# ------------------------------------------------------------------ indexes
class MatchIndex:
    """이름 인덱스 — strict/full/keycore + 삼각그램 인덱스로 후보를 빠르게 찾는다."""

    def __init__(self, recs):
        self.recs = recs
        self.by_ns = defaultdict(list)
        self.by_nf = defaultdict(list)
        self.core_all = defaultdict(set)      # core(수식어 제거) -> strict key 집합
        self.core_noclaim = defaultdict(set)  # core(표시문구까지 제거) -> strict key 집합
        self.ns_core_noclaim_len = {}         # strict key -> 표시문구 제거 core 길이
        self.ns_claim_stripped = {}           # strict key -> 그 이름에 표시문구(CLAIM_WORDS)가 들어 있었는지
        self.ns_nutri_claims = {}             # strict key -> 그 이름에 들어 있는 영양 표시 문구(NUTRI_CLAIM_WORDS)
        self.p_nutri_claims = {}              # 제품 slug -> 제품명에 들어 있는 영양 표시 문구
        self.tri = defaultdict(list)          # 3-gram -> full name 목록
        for i, x in enumerate(recs):
            if x["ns"]:
                self.by_ns[x["ns"]].append(i)
            if x["nf"]:
                self.by_nf[x["nf"]].append(i)
            k = x["ns"]
            if k:
                ka = core_key(x["name"], False)
                kn = core_key(x["name"], True)
                if ka:
                    self.core_all[ka].add(k)
                if kn:
                    self.core_noclaim[kn].add(k)
                    self.ns_core_noclaim_len[k] = max(self.ns_core_noclaim_len.get(k, 0), len(kn))
                self.ns_claim_stripped[k] = self.ns_claim_stripped.get(k, False) or (ka != kn)
                self.ns_nutri_claims[k] = self.ns_nutri_claims.get(k, frozenset()) | frozenset(t for t in name_tokens(x["name"]) if t in NUTRI_CLAIM_WORDS)
        for nf in self.by_nf:
            if len(nf) >= 3:
                for g in {nf[i:i + 3] for i in range(len(nf) - 2)}:
                    self.tri[g].append(nf)

    def contain_candidates(self, pn_f, min_len, prefix_ratio, suffix_ratio):
        """full 이름 포함관계 후보(nf 키) — 원래 규칙과 동일: nf in pn_f (비율>=prefix) 또는 pn_f in nf (비율>=suffix)."""
        cand = set()
        L = len(pn_f)
        if L < min_len:
            return cand
        # 1) nf in pn_f — pn_f 의 부분문자열
        for i in range(L):
            for j in range(i + min_len, L + 1):
                if j - i == L:
                    continue
                sub = pn_f[i:j]
                if (j - i) / L >= prefix_ratio and sub in self.by_nf:
                    cand.add(sub)
        # 2) pn_f in nf — trigram 인덱스로 후보 축소
        if L >= 3:
            best = None
            for g in {pn_f[i:i + 3] for i in range(L - 2)}:
                lst = self.tri.get(g, [])
                if best is None or len(lst) < len(best):
                    best = lst
            pool = best or []
        else:
            pool = list(self.by_nf.keys())
        for nf in pool:
            if nf == pn_f or len(nf) < max(min_len, L):
                continue
            if pn_f in nf and L / len(nf) >= suffix_ratio:
                cand.add(nf)
        return cand


def _group_strict(index, idxs):
    """행 인덱스 목록 → strict 이름(ns)별 그룹."""
    out = defaultdict(list)
    for i in idxs:
        out[index.recs[i]["ns"]].append(i)
    return out


def match_dataset(products, recs):
    """단계별 매칭. 반환 slug -> {kind, rule, idxs, reason}
    kind: exact | contains | ambiguous | none
    rule: strict | short | full | size | core | contains-company | contains-core"""
    index = MatchIndex(recs)
    out = {}
    for p in products:
        slug = p["slug"]
        name = p["name"]
        pn_s = norm_strict(name)
        pn_f = norm_full(name)
        ptoks = tokens(name)

        # N1. strict 완전일치
        if len(pn_s) >= MIN_NAME_LEN and pn_s in index.by_ns:
            out[slug] = {"kind": "exact", "rule": "strict", "idxs": list(index.by_ns[pn_s]), "reason": "strict"}
            continue
        # N3. 2글자 완전일치 (일반 명사 제외)
        if len(pn_s) == SHORT_EXACT_LEN and pn_s in index.by_ns and pn_s not in SHORT_STOPLIST:
            out[slug] = {"kind": "exact", "rule": "short", "idxs": list(index.by_ns[pn_s]), "reason": "short-exact"}
            continue
        # N2. full 완전일치 (괄호 내용 포함 정확히 같음)
        if len(pn_f) >= MIN_NAME_LEN and pn_f in index.by_nf:
            grp = _group_strict(index, index.by_nf[pn_f])
            if len(grp) == 1:
                only = next(iter(grp.values()))
                out[slug] = {"kind": "exact", "rule": "full", "idxs": list(only), "reason": "full-exact"}
                continue
        # N4. 용량·개수 표기 제거 후 완전일치
        st = strip_qty(name)
        if st != name:
            st_s = norm_strict(st)
            if len(st_s) >= MIN_NAME_LEN and st_s != pn_s and st_s in index.by_ns:
                out[slug] = {"kind": "exact", "rule": "size", "idxs": list(index.by_ns[st_s]), "reason": "size-exact"}
                continue
        # N5. 수식어 정규화 완전일치(core)
        ka = core_key(name, False)
        kn = core_key(name, True)
        p_nutri_claims = frozenset(t for t in name_tokens(name) if t in NUTRI_CLAIM_WORDS)
        core_cands = set()
        if len(ka) >= MIN_NAME_LEN:
            core_cands |= index.core_all.get(ka, set())
        if len(kn) >= MIN_NAME_LEN:
            for k in index.core_noclaim.get(kn, set()):
                # 제품에 영양 표시(제로·저당 등)가 있는데 공식 이름에는 없으면 매칭하지 않는다.
                if p_nutri_claims and not index.ns_nutri_claims.get(k, frozenset()):
                    continue
                # 공식 이름 쪽에서 표시문구를 떼야 같은 경우엔 남는 핵심 이름이 고유할 때만 허용한다.
                # 공식 이름에 표시문구가 없었다면(예: '오징어땅콩' ← '오징어땅콩 미니') 길이 제한 없이 허용.
                if (not index.ns_claim_stripped.get(k)) or index.ns_core_noclaim_len.get(k, 0) >= CORE_CLAIM_MIN_LEN:
                    core_cands.add(k)
        if len(core_cands) == 1:
            k = next(iter(core_cands))
            out[slug] = {"kind": "exact", "rule": "core", "idxs": list(index.by_ns[k]), "reason": "core-exact"}
            continue
        if len(core_cands) > 1:
            out[slug] = {"kind": "ambiguous", "rule": "core", "idxs": [], "reason": "core-multiple"}
            continue

        # N6. 포함일치 + 회사 확인 (기존 규칙 그대로)
        cand = index.contain_candidates(pn_f, MIN_CONTAIN_LEN, PREFIX_RATIO, SUFFIX_RATIO)
        if cand:
            idxs = [i for nf in cand for i in index.by_nf[nf]]
            ok = [i for i in idxs if company_match(ptoks, recs[i]["company"])]
            names_ok = defaultdict(list)
            for i in ok:
                names_ok[recs[i]["nf"]].append(i)
            if len(names_ok) == 1:
                out[slug] = {"kind": "contains", "rule": "contains-company", "idxs": next(iter(names_ok.values())), "reason": "contains-company"}
                continue
            if len(names_ok) > 1:
                cand_names = [recs[v[0]]["name"] for v in list(names_ok.values())[:5]]
                out[slug] = {"kind": "ambiguous", "rule": "contains-company", "idxs": [],
                             "reason": "multiple:" + " | ".join(cand_names)}
                continue
            # 후보는 있으나 회사 확인 실패 → N7 로 넘긴다
        # N7. 포함일치 + 회사 확인 + 토큰 상호커버리지
        cand7 = index.contain_candidates(pn_f, N7_MIN_CONTAIN_LEN, N7_PREFIX_RATIO, N7_SUFFIX_RATIO)
        if cand7:
            idxs = [i for nf in cand7 for i in index.by_nf[nf]]
            ok = [i for i in idxs if company_match(ptoks, recs[i]["company"])]
            by_strict = _group_strict(index, ok)
            good = []
            rejected = []
            for ns_key, group in by_strict.items():
                i0 = group[0]
                db_toks = tokens(recs[i0]["name"])
                passed, why = n7_accept(ptoks, recs[i0]["company"], db_toks)
                if passed:
                    good.append((ns_key, group))
                else:
                    rejected.append((ns_key, why))
            if len(good) == 1:
                out[slug] = {"kind": "contains", "rule": "contains-core", "idxs": list(good[0][1]), "reason": "contains-core"}
                continue
            if len(good) > 1:
                out[slug] = {"kind": "ambiguous", "rule": "contains-core", "idxs": [], "reason": "multiple:" + " | ".join(g[0] for g in good[:5])}
                continue
            if rejected:
                out[slug] = {"kind": "none", "rule": "contains-core", "idxs": [], "reason": "token-not-covered:" + rejected[0][1]}
                continue

        if cand:
            out[slug] = {"kind": "none", "rule": "contains-company", "idxs": [], "reason": "name-candidate-without-company-match"}
            continue
        if len(pn_s) < MIN_NAME_LEN:
            out[slug] = {"kind": "none", "rule": "none", "idxs": [], "reason": "too-short"}
            continue
        out[slug] = {"kind": "none", "rule": "none", "idxs": [], "reason": "no-name-match"}
    return out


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
    nmatch = match_dataset(products, nrecs_pack)

    # ---- recall
    with open(os.path.join(RAW, "recall_i0490.json"), encoding="utf-8") as f:
        recall_rows = json.load(f)["rows"]
    rrecs = [{
        "name": r.get("prdtnm") or "",
        "ns": norm_strict(r.get("prdtnm")),
        "nf": norm_full(r.get("prdtnm")),
        "company": norm_full(r.get("bsshnm")),
    } for r in recall_rows]
    rmatch = match_dataset(products, rrecs)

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
    cmatch = match_dataset(products, crecs)

    # ---- blocked
    with open(os.path.join(RAW, "blocked_i2715.json"), encoding="utf-8") as f:
        blocked_rows = json.load(f)["rows"]
    brecs = [{
        "name": b.get("name") or "",
        "ns": norm_strict(b.get("name")),
        "nf": norm_full(b.get("name")),
        "company": norm_full(b.get("company")),
    } for b in blocked_rows]
    bmatch = match_dataset(products, brecs)

    # ---- products output
    out_products = {}
    cov = {"nutrition": 0, "nutritionExact": 0, "nutritionContains": 0, "nutritionAmbiguous": 0,
           "origin": 0, "importedTrue": 0, "importedFalse": 0,
           "cert": 0, "recall": 0, "blocked": 0}
    rule_counts = defaultdict(int)
    samples_exact, samples_contains, samples_ambig = [], [], []
    unmatched_list = []

    for p in products:
        slug, name = p["slug"], p["name"]
        # nutrition
        res = nmatch[slug]
        kind, rule, idxs, reason = res["kind"], res["rule"], res["idxs"], res["reason"]
        nut = None
        if kind in ("exact", "contains"):
            basis_recs = [{"r": nrecs[i]["r"], "kcal": nrecs[i]["kcal"], "sugar": nrecs[i]["sugar"], "sodium": nrecs[i]["sodium"]} for i in idxs]
            nut = summarize_nutrition(basis_recs)
            nut["match"] = kind
            nut["rule"] = rule
            nut["source"] = "전국통합식품영양성분정보(가공식품) 표준데이터"
            cov["nutrition"] += 1
            cov["nutritionExact" if kind == "exact" else "nutritionContains"] += 1
            rule_counts[rule] += 1
            if nut["origin"]:
                cov["origin"] += 1
            if nut["imported"] is True:
                cov["importedTrue"] += 1
            elif nut["imported"] is False:
                cov["importedFalse"] += 1
            rec = {"name": name, "slug": slug, "kind": kind, "rule": rule, "dbName": nut["dbName"], "rows": nut["rows"],
                   "kcal": nut["kcal"], "sugar": nut["sugar"], "sodium": nut["sodium"],
                   "basis": nut["basis"], "company": nut["company"][:2], "origin": nut["origin"],
                   "imported": nut["imported"], "category": nut["category"], "sourceDate": nut["sourceDate"]}
            (samples_exact if kind == "exact" else samples_contains).append(rec)
        elif kind == "ambiguous":
            cov["nutritionAmbiguous"] += 1
            samples_ambig.append({"name": name, "slug": slug, "rule": rule, "reason": reason})
            unmatched_list.append({"name": name, "slug": slug, "group": p.get("group"), "reason": reason})
        else:
            unmatched_list.append({"name": name, "slug": slug, "group": p.get("group"), "reason": reason})

        # recall hits
        rres = rmatch[slug]
        recall_hits = []
        for i in rres["idxs"]:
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
        cert_hits = []
        for i in cmatch[slug]["idxs"]:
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
        blocked_hits = []
        for i in bmatch[slug]["idxs"]:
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
            "reasons": {"nutrition": reason,
                        "recall": rres["reason"], "cert": cmatch[slug]["reason"], "blocked": bmatch[slug]["reason"]},
        }

    total = len(products)
    pct = lambda n: round(n / total * 1000) / 10 if total else 0
    coverage = {
        "products": total,
        "nutrition": {"matched": cov["nutrition"], "exact": cov["nutritionExact"], "contains": cov["nutritionContains"],
                      "exactStrict": rule_counts.get("strict", 0), "exactFull": rule_counts.get("full", 0),
                      "exactShort": rule_counts.get("short", 0), "exactSize": rule_counts.get("size", 0),
                      "exactCore": rule_counts.get("core", 0),
                      "containsCompany": rule_counts.get("contains-company", 0),
                      "containsCore": rule_counts.get("contains-core", 0),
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
                "N1 완전일치(strict): strict 이름 일치 → 매칭. 같은 이름 공식 행이 여러 개면 값 범위(min~max)와 건수를 그대로 기록",
                "N2 완전일치(full): 괄호 내용까지 포함한 full 이름 일치 → 매칭(예: 티코 (밀크/초코) = 티코 밀크초코)",
                "N3 2글자 완전일치: strict 길이 2가 공식 이름과 정확히 같으면 매칭(일반 명사 2글자 제외 목록으로 차단)",
                f"N4 용량·개수 표기 제거 후 완전일치: 끝의 용량·개수·포장 표기(g·ml·개·캔·팩·개입·xN 등)만 제거한 이름이 공식 strict 이름과 일치",
                f"N5 수식어 정규화 완전일치(core): {sorted(CLAIM_WORDS)} 또는 {sorted(TYPE_WORDS)}·~맛/~향 만 다른 같은 이름. 공식 이름 쪽 표시문구를 뗄 때는 남는 핵심 이름 {CORE_CLAIM_MIN_LEN}글자 이상일 때만 허용",
                f"N6 포함일치(회사 확인 필수): full 이름 포함관계 + 비율(짧은 쪽 길이>={MIN_CONTAIN_LEN}, 접두 {PREFIX_RATIO} / 접미 {SUFFIX_RATIO}) + 제조사·수입사·유통사에 제품명 토큰(2자+, 또는 3자+ 토큰의 앞 2자) 일치",
                f"N7 포함일치+회사확인+토큰 상호커버리지: 비율 완화(짧은 쪽 길이>={N7_MIN_CONTAIN_LEN}, 접두 {N7_PREFIX_RATIO} / 접미 {N7_SUFFIX_RATIO}), 회사 확인 + 제품명의 비(非)브랜드 토큰 전부가 공식 이름에 덮이고 공식 이름의 고유 토큰도 제품명에 덮일 때만. 브랜드·회사명뿐인 제품은 매칭 안 함",
                "회사 확인 후 남는 DB 이름이 1개면 매칭, 2개 이상이면 ambiguous(미매칭), 아니면 none",
                "같은 단계별 규칙을 품질인증(I0080)·회수(I0490)·해외직구 차단(I2715)에 적용. 추정·보간·생성값 없음",
            ],
            "minNameLen": MIN_NAME_LEN,
            "shortExactLen": SHORT_EXACT_LEN,
            "minContainLen": MIN_CONTAIN_LEN,
            "prefixRatio": PREFIX_RATIO,
            "suffixRatio": SUFFIX_RATIO,
            "n7MinContainLen": N7_MIN_CONTAIN_LEN,
            "n7PrefixRatio": N7_PREFIX_RATIO,
            "n7SuffixRatio": N7_SUFFIX_RATIO,
            "n7CoverRatio": N7_COVER_RATIO,
        },
        "sources": sources,
        "coverage": coverage,
        "products": out_products,
    }
    with open(OUT_MATCH, "w", encoding="utf-8") as f:
        json.dump(match_out, f, ensure_ascii=False)
        f.write("\n")

    # ---- signature samples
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
        "unmatched": unmatched_list,
        "notes": [
            "모든 값은 공개 공식 데이터의 원문 행에서 그대로 가져온 값이다. 보간·추정·LLM 생성 값 없음.",
            "같은 이름의 공식 행이 여러 개이고 값이 다르면 min~max 범위로 기록한다(valuesConflict=true).",
            "이름이 브랜드뿐이거나(켈로그·라라스윗) 여러 공식 제품이 후보로 남으면 매칭하지 않는다(미매칭).",
            "N2~N5 는 이름만으로 같은 제품이 확정되는 규칙(괄호·용량·수식어 차이)이고, N6·N7 은 제조사·수입사·유통사 확인을 함께 요구한다.",
        ],
    }
    with open(OUT_REPORT, "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=1)
        f.write("\n")

    print(f"[match] 영양성분 매칭 {cov['nutrition']}/{total} ({coverage['nutrition']['ratePct']}%) — exact {cov['nutritionExact']} · contains {cov['nutritionContains']} · ambiguous {cov['nutritionAmbiguous']}")
    print(f"[match]   규칙별: " + ", ".join(f"{k} {v}" for k, v in sorted(rule_counts.items(), key=lambda kv: -kv[1])))
    print(f"[match] 원산지(수입 국가) {cov['origin']}/{total} · 수입 {cov['importedTrue']} · 비수입 {cov['importedFalse']}")
    print(f"[match] 품질인증 {cov['cert']}/{total} · 회수 {cov['recall']}/{total} · 차단 {cov['blocked']}/{total}")
    print(f"[match] 저장: {os.path.relpath(OUT_MATCH, PROJECT)}, {os.path.relpath(OUT_REPORT, PROJECT)}")


if __name__ == "__main__":
    main()
