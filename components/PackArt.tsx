'use client';

import { useId } from 'react';
import type { PackageType } from '@/lib/types';
import { PACK_DIMS, TYPE_LABEL, packPalette, shortNameParts, templateIndex, signatureOf, type PackPalette } from '@/lib/aisle';

export interface PackProduct {
  slug: string;
  name: string;
  type: PackageType;
}

/* ================================================================== */
/* 10종 시그니처 — concepts/03-aisle-shelf.html 의 손그림을 그대로 이식     */
/* ================================================================== */

function Kellogg({ uid }: { uid: string }) {
  return (
    <span className="pk pk-kellogg">
      <span className="pk-face" />
      <span className="pk-k-band" />
      <span className="pk-k-brand">
        <b>켈로그</b>
        <small>KELLOGG&apos;S</small>
      </span>
      <span className="pk-k-claim">당을 줄인</span>
      <span className="pk-k-title">콘푸로스트</span>
      <span className="pk-k-sub">
        <b>라이트슈거</b>
        <i>LIGHT SUGAR</i>
      </span>
      <span className="pk-k-bowl">
        <svg viewBox="0 0 236 150" aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-abowl`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#ffffff" />
              <stop offset="1" stopColor="#dfe4ea" />
            </linearGradient>
            <linearGradient id={`${uid}-amilk`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#fffaf0" />
              <stop offset="1" stopColor="#f3e6c8" />
            </linearGradient>
            <linearGradient id={`${uid}-aflake`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#ffd35c" />
              <stop offset="1" stopColor="#e89a1c" />
            </linearGradient>
          </defs>
          <ellipse cx="118" cy="138" rx="92" ry="9" fill="rgba(40,30,15,.14)" />
          <g>
            <ellipse cx="66" cy="64" rx="23" ry="13" fill={`url(#${uid}-aflake)`} stroke="#c47c10" strokeWidth="1.8" transform="rotate(-18 66 64)" />
            <ellipse cx="98" cy="50" rx="24" ry="13" fill="#f6b637" stroke="#c47c10" strokeWidth="1.8" transform="rotate(12 98 50)" />
            <ellipse cx="132" cy="44" rx="25" ry="13" fill={`url(#${uid}-aflake)`} stroke="#c47c10" strokeWidth="1.8" transform="rotate(-8 132 44)" />
            <ellipse cx="166" cy="58" rx="23" ry="12" fill="#f1a927" stroke="#c47c10" strokeWidth="1.8" transform="rotate(20 166 58)" />
            <ellipse cx="118" cy="70" rx="25" ry="13" fill="#ffcf52" stroke="#c47c10" strokeWidth="1.8" transform="rotate(4 118 70)" />
            <ellipse cx="84" cy="80" rx="23" ry="12" fill="#f7bf45" stroke="#c47c10" strokeWidth="1.8" transform="rotate(16 84 80)" />
            <ellipse cx="152" cy="78" rx="24" ry="12" fill="#ffcf52" stroke="#c47c10" strokeWidth="1.8" transform="rotate(-14 152 78)" />
          </g>
          <ellipse cx="118" cy="88" rx="97" ry="32" fill={`url(#${uid}-amilk)`} stroke="#d9c9a4" strokeWidth="1.8" />
          <path d="M21 88 A97 32 0 0 0 215 88 C215 112 173 139 118 140 C63 139 21 112 21 88 Z" fill={`url(#${uid}-abowl)`} stroke="#c3cad3" strokeWidth="1.8" />
          <path d="M35 101 C55 123 84 133 118 134 C152 133 181 123 201 101" fill="none" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" opacity="0.9" />
          <ellipse cx="118" cy="88" rx="97" ry="32" fill="none" stroke="#b4bdc9" strokeWidth="2.2" />
          <circle cx="58" cy="54" r="3.2" fill="#fff6e0" stroke="#e2c98f" strokeWidth="1.2" />
          <circle cx="182" cy="46" r="2.8" fill="#fff6e0" stroke="#e2c98f" strokeWidth="1.2" />
        </svg>
      </span>
      <span className="pk-k-foot">
        <i>BREAKFAST CEREAL</i>
        <i>LIGHT SUGAR</i>
      </span>
      <span className="pk-k-strip" />
    </span>
  );
}

function Monster() {
  return (
    <span className="pk pk-monster">
      <span className="pk-face" />
      <span className="pk-m-top" />
      <span className="pk-m-claw">
        <svg viewBox="0 0 50 62" aria-hidden="true">
          <g fill="#171b20">
            <path d="M4 12 C10 26 14 38 14 57 L20 57 C19 38 14 25 8 11 Z" />
            <path d="M18 7 C25 22 29 38 28 57 L34 57 C34 38 30 22 23 6 Z" />
            <path d="M34 13 C40 26 44 39 43 57 L49 57 C49 38 45 24 39 11 Z" />
          </g>
        </svg>
      </span>
      <span className="pk-m-ultra">ULTRA</span>
      <span className="pk-m-ko">몬스터 에너지</span>
      <span className="pk-m-zero">제로 슈거 · ZERO</span>
      <span className="pk-m-ml">355 mL</span>
    </span>
  );
}

function CupNoodle() {
  return (
    <span className="pk pk-cup">
      <span className="pk-face" />
      <span className="pk-c-lid" />
      <span className="pk-c-title">컵누들</span>
      <span className="pk-c-flavor">매콤한맛</span>
      <span className="pk-c-wave" />
      <span className="pk-c-mono">CUP NOODLE · 120 KCAL</span>
    </span>
  );
}

function Pepsi({ uid }: { uid: string }) {
  return (
    <span className="pk pk-pepsi">
      <span className="pk-face" />
      <span className="pk-p-top" />
      <span className="pk-p-globe">
        <svg viewBox="0 0 36 36" aria-hidden="true">
          <defs>
            <clipPath id={`${uid}-pepc`}>
              <circle cx="18" cy="18" r="16.5" />
            </clipPath>
          </defs>
          <circle cx="18" cy="18" r="16.5" fill="#ffffff" />
          <g clipPath={`url(#${uid}-pepc)`}>
            <path d="M0 18 C8 11 14 11 18 16 C23 21 28 20 36 14 L36 0 L0 0 Z" fill="#e1251b" />
            <path d="M0 21 C8 26 14 26 18 21 C23 16 28 15 36 21 L36 36 L0 36 Z" fill="#0b3f9e" />
          </g>
          <circle cx="18" cy="18" r="16.5" fill="none" stroke="#e8edf5" strokeWidth="1.4" />
        </svg>
      </span>
      <span className="pk-p-ko">펩시</span>
      <span className="pk-p-zero">제로슈거</span>
      <span className="pk-p-lime">라임향</span>
      <span className="pk-p-mono">ZERO SUGAR</span>
    </span>
  );
}

function Haribo() {
  const bear = (fill: string, belly: string, eye: string, extra?: React.CSSProperties) => (
    <svg width="40" height="78" viewBox="0 0 40 78" aria-hidden="true" style={extra}>
      <g fill={fill}>
        <circle cx="12" cy="12" r="6" />
        <circle cx="28" cy="12" r="6" />
        <circle cx="20" cy="21" r="11" />
        <ellipse cx="20" cy="50" rx="14" ry="18" />
        <ellipse cx="6.5" cy="45" rx="5.5" ry="7.5" />
        <ellipse cx="33.5" cy="45" rx="5.5" ry="7.5" />
        <ellipse cx="12.5" cy="68" rx="6" ry="7.5" />
        <ellipse cx="27.5" cy="68" rx="6" ry="7.5" />
      </g>
      <ellipse cx="20" cy="53" rx="7" ry="9.5" fill={belly} opacity="0.55" />
      <circle cx="16" cy="19" r="1.6" fill={eye} />
      <circle cx="24" cy="19" r="1.6" fill={eye} />
    </svg>
  );
  return (
    <span className="pk pk-haribo">
      <span className="pk-face" />
      <span className="pk-h-band">
        <b>HARIBO</b>
      </span>
      <span className="pk-h-sub">골드베렌 · GOLDBÄREN</span>
      <span className="pk-h-bears">
        {bear('#e2001a', '#ff9aa5', '#5a0010')}
        {bear('#ff9a00', '#ffe0a0', '#6b3c00', { marginTop: 10 })}
        {bear('#32a852', '#c6f0cc', '#0b3d1a')}
      </span>
      <span className="pk-h-foot">GUMMI · SINCE 1920</span>
      <span className="pk-h-flag" />
    </span>
  );
}

function FromIt() {
  const chip = (w: number, h: number, fill: string, d: string, highlight: string, dots: [number, number][], extra?: React.CSSProperties) => (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" style={extra}>
      <path d={d} fill={fill} stroke="#9a5f12" strokeWidth="2.4" />
      <path d={highlight} fill="none" stroke="#ffd796" strokeWidth="2.4" strokeLinecap="round" />
      {dots.map(([cx, cy], i) => (
        <circle key={i} cx={cx} cy={cy} r={i === 0 ? 2 : 1.7} fill="#9a5f12" />
      ))}
    </svg>
  );
  return (
    <span className="pk pk-fromit">
      <span className="pk-face" />
      <span className="pk-f-crimp t" />
      <span className="pk-f-crimp b" />
      <span className="pk-f-brand">프롬잇</span>
      <span className="pk-f-sub">고단백 오븐칩</span>
      <span className="pk-f-name">프로틴칩</span>
      <span className="pk-f-chips">
        {chip(42, 46, '#e8a23c', 'M6 26 C6 12 16 5 28 8 C38 11 40 24 32 34 C24 43 6 40 6 26 Z', 'M13 25 C15 18 21 14 28 15', [[20, 30], [27, 25]])}
        {chip(44, 48, '#f2b04a', 'M5 24 C8 10 20 4 31 9 C41 14 40 28 31 37 C21 46 3 39 5 24 Z', 'M13 23 C16 16 22 12 29 14', [[21, 29], [28, 23]], { marginTop: -8 })}
        {chip(42, 46, '#df9733', 'M7 28 C5 15 15 6 27 8 C38 10 41 22 33 33 C25 43 9 41 7 28 Z', 'M13 26 C15 19 21 15 28 16', [[19, 31]])}
      </span>
      <span className="pk-f-foot">단백질 20g</span>
    </span>
  );
}

function KetoLab() {
  return (
    <span className="pk pk-ketolab">
      <span className="pk-face" />
      <span className="pk-kl-top">KETOLAB</span>
      <span className="pk-kl-title">스테비아</span>
      <span className="pk-kl-sub">초콜릿</span>
      <span className="pk-kl-sq">
        <i />
        <i />
        <i />
        <i />
      </span>
      <span className="pk-kl-claim">스테비아 · 무설탕</span>
      <span className="pk-kl-foot">다크 초콜릿</span>
    </span>
  );
}

function LalaSweet({ uid }: { uid: string }) {
  return (
    <span className="pk pk-lala">
      <span className="pk-face" />
      <span className="pk-l-top">
        <span>LALASWEET</span>
        <span>LOW SUGAR</span>
      </span>
      <span className="pk-l-title">라라스윗</span>
      <span className="pk-l-sub">생요거트바</span>
      <span className="pk-l-tag">저당 · 아이스크림</span>
      <span className="pk-l-melon">
        <svg viewBox="0 0 104 104" aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-yogbar`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#ffffff" />
              <stop offset="1" stopColor="#e3efd6" />
            </linearGradient>
            <linearGradient id={`${uid}-yogdip`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#8fd6a3" />
              <stop offset="1" stopColor="#3f9a68" />
            </linearGradient>
          </defs>
          <g transform="rotate(-22 52 52) translate(0 2) scale(1.06) translate(-2.5 -2.5)">
            <rect x="42" y="72" width="20" height="24" rx="4" fill="#e7d6b4" stroke="#c9b58d" strokeWidth="2" />
            <rect x="30" y="14" width="44" height="64" rx="18" fill={`url(#${uid}-yogbar)`} stroke="#b9d2b4" strokeWidth="2.4" />
            <path d="M30 52 H74 V60 C74 70.5 65 78 52 78 C39 78 30 70.5 30 60 Z" fill={`url(#${uid}-yogdip)`} />
            <path d="M40 30 C48 24 58 24 64 28" fill="none" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" opacity="0.9" />
            <circle cx="46" cy="44" r="2.4" fill="#a9c7a4" />
            <circle cx="58" cy="47" r="2" fill="#a9c7a4" />
          </g>
        </svg>
      </span>
      <span className="pk-l-foot">YOGURT BAR · ICE CREAM</span>
    </span>
  );
}

function MaeilSoy() {
  return (
    <span className="pk pk-soy">
      <span className="pk-face" />
      <span className="pk-s-top">매일두유</span>
      <span className="pk-s-num">99.9</span>
      <span className="pk-s-plain">PLAIN</span>
      <span className="pk-s-nosugar">무가당</span>
      <span className="pk-s-claim">두유액 99.9%</span>
      <span className="pk-s-strip" />
    </span>
  );
}

function DipLow() {
  return (
    <span className="pk pk-dip">
      <span className="pk-face" />
      <span className="pk-d-top">BINGGRAE · DIP &amp; LOW</span>
      <span className="pk-d-title">딥앤로우</span>
      <span className="pk-d-sub">크런치초코바</span>
      <span className="pk-d-bar">
        <svg viewBox="0 0 64 36" aria-hidden="true">
          <rect x="2" y="6" width="52" height="24" rx="9" fill="#f2e6d2" />
          <path d="M8 6 H50 C55 6 58 10 58 15 C54 16 52 20 54 24 C50 28 44 30 40 30 H12 C6 30 2 26 2 20 V14 C2 9 4 6 8 6 Z" fill="#5a3821" transform="translate(2 0)" />
          <g fill="#e9b56b">
            <circle cx="16" cy="15" r="2.2" />
            <circle cx="26" cy="21" r="2" />
            <circle cx="36" cy="14" r="2.4" />
            <circle cx="45" cy="22" r="2.1" />
            <circle cx="28" cy="12" r="1.6" />
            <circle cx="40" cy="20" r="1.5" />
          </g>
          <path d="M12 10 C20 8 28 8 36 9" fill="none" stroke="rgba(255,225,190,.35)" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </span>
      <span className="pk-d-foot">
        ICE CREAM BAR
        <br />
        CRUNCH CHOCO
      </span>
    </span>
  );
}

/* ================================================================== */
/* 1,403개 자동 생성 — 카테고리별 패키지 실루엣 × 8종 라벨 템플릿 × 시드 컬러     */
/* ================================================================== */

const FONT = "'Pretendard Variable', Pretendard, sans-serif";
const MONO = "'IBM Plex Mono', 'Pretendard Variable', monospace";

function clampFont(min: number, want: number, max: number): number {
  return Math.max(min, Math.min(max, want));
}

/** '#RRGGBB' + '#RRGGBB' → 비율 t로 섞은 hex */
function mixHex(a: string, b: string, t: number): string {
  const pa = a.replace('#', '');
  const pb = b.replace('#', '');
  const ca = [0, 2, 4].map((i) => parseInt(pa.slice(i, i + 2), 16));
  const cb = [0, 2, 4].map((i) => parseInt(pb.slice(i, i + 2), 16));
  const out = ca.map((v, i) => Math.round(v + (cb[i] - v) * t));
  return `#${out.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('')}`;
}

/** 한글 1.0 · 라틴/숫자 0.6 글자폭 단위 */
function textUnits(s: string): number {
  let u = 0;
  for (const ch of Array.from(s)) u += ch.charCodeAt(0) < 128 ? 0.6 : 1;
  return Math.max(u, 1);
}

function fitFont(s: string, avail: number, maxFs: number, minFs = 4.2): number {
  return Math.max(minFs, Math.min(maxFs, avail / textUnits(s)));
}

interface LabelBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/* ---------- 공용 그라데이션 ---------- */
function PackDefs({ uid, pal }: { uid: string; pal: PackPalette }) {
  return (
    <defs>
      <linearGradient id={`${uid}-m`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor={mixHex(pal.main, '#ffffff', 0.24)} />
        <stop offset="0.5" stopColor={pal.main} />
        <stop offset="1" stopColor={pal.deep} />
      </linearGradient>
      <linearGradient id={`${uid}-d`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={mixHex(pal.deep, '#ffffff', 0.1)} />
        <stop offset="1" stopColor={mixHex(pal.deep, '#000000', 0.22)} />
      </linearGradient>
      <linearGradient id={`${uid}-p`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#ffffff" />
        <stop offset="1" stopColor={mixHex(pal.paper, '#e9e4da', 0.35)} />
      </linearGradient>
      <linearGradient id={`${uid}-s`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={mixHex(pal.soft, '#ffffff', 0.35)} />
        <stop offset="1" stopColor={pal.soft} />
      </linearGradient>
      <linearGradient id={`${uid}-a`} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor={mixHex(pal.accent, '#ffffff', 0.25)} />
        <stop offset="1" stopColor={pal.accent} />
      </linearGradient>
      <linearGradient id={`${uid}-g`} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#ffffff" stopOpacity="0.34" />
        <stop offset="0.16" stopColor="#ffffff" stopOpacity="0.07" />
        <stop offset="0.7" stopColor="#000000" stopOpacity="0" />
        <stop offset="1" stopColor="#000000" stopOpacity="0.16" />
      </linearGradient>
    </defs>
  );
}

/* ---------- 라벨 타이포그래피 — 실제 제품명 + 카테고리 라벨 ---------- */
function TemplateLabel({
  tpl,
  box,
  pal,
  brand,
  sub,
  kind,
  uid,
}: {
  tpl: number;
  box: LabelBox;
  pal: PackPalette;
  brand: string;
  sub: string;
  kind: string;
  uid: string;
}): React.ReactElement {
  const { x, y, w, h } = box;
  const cx = x + w / 2;
  const pad = Math.max(4, Math.min(9, w * 0.075));
  const ink = '#141518';
  const paper = '#ffffff';
  const kindFs = clampFont(3.4, Math.min(6.2, w / 19), 6.2);
  const bMax = Math.min(24, h * 0.36);
  const sMax = Math.min(10.5, h * 0.17);
  const bFs = fitFont(brand, w - pad * 1.5, bMax);
  const sFs = sub ? fitFont(sub, w - pad * 1.5, sMax) : 0;
  const kindText = Array.from(kind).join('');

  const brandEl = (fill: string, yy: number, xx = cx, anchor: 'middle' | 'start' = 'middle', fs = bFs) => (
    <text
      x={xx}
      y={yy}
      textAnchor={anchor}
      fontFamily={FONT}
      fontSize={fs}
      fontWeight="800"
      fill={fill}
      letterSpacing="-0.03em"
      dominantBaseline="central"
      style={{ fontVariationSettings: "'wght' 800" }}
    >
      {brand}
    </text>
  );
  const subEl = (fill: string, yy: number, xx = cx, anchor: 'middle' | 'start' = 'middle') =>
    sub ? (
      <text
        x={xx}
        y={yy}
        textAnchor={anchor}
        fontFamily={FONT}
        fontSize={sFs}
        fontWeight="600"
        fill={fill}
        letterSpacing="-0.01em"
        dominantBaseline="central"
      >
        {sub}
      </text>
    ) : null;
  const kindEl = (fill: string, yy: number, xx = cx, anchor: 'middle' | 'start' = 'middle') => (
    <text
      x={xx}
      y={yy}
      textAnchor={anchor}
      fontFamily={MONO}
      fontSize={kindFs}
      fontWeight="500"
      fill={fill}
      letterSpacing="0.08em"
      dominantBaseline="central"
    >
      {kindText}
    </text>
  );
  const barcode = (fill: string, xx: number, yy: number, hh: number) => {
    const bars = [0, 1.5, 3, 4, 6.5, 8, 9, 11];
    const widths = [1, 0.6, 1.2, 0.6, 0.8, 1.4, 0.6, 1];
    return (
      <g fill={fill} opacity="0.55">
        {bars.map((bx, i) => (
          <rect key={`${uid}-bc${i}`} x={xx + bx} y={yy} width={widths[i]} height={hh} rx="0.3" />
        ))}
      </g>
    );
  };

  switch (tpl % 8) {
    case 0:
      return (
        <g>
          <rect x={x} y={y} width={w} height={h} rx={4} fill={`url(#${uid}-p)`} stroke={pal.deep} strokeOpacity="0.3" />
          <rect x={x} y={y} width={w} height={h * 0.24} rx={4} fill={`url(#${uid}-m)`} />
          <rect x={x} y={y + h * 0.18} width={w} height={h * 0.06} fill={`url(#${uid}-m)`} />
          {kindEl(paper, y + h * 0.12)}
          {brandEl(mixHex(pal.ink, '#000000', 0.15), y + h * 0.46)}
          <rect x={cx - w * 0.12} y={y + h * 0.61} width={w * 0.24} height={Math.max(1.2, h * 0.03)} rx={1} fill={pal.accent} />
          {subEl(mixHex(pal.ink, pal.deep, 0.3), y + h * 0.74)}
          {barcode(pal.deep, x + pad, y + h - pad - 5, 5)}
        </g>
      );
    case 1:
      return (
        <g>
          <rect x={x} y={y} width={w} height={h} rx={4} fill={`url(#${uid}-p)`} stroke={pal.deep} strokeOpacity="0.3" />
          <rect x={x + 2.5} y={y + 2.5} width={w - 5} height={h - 5} rx={2.5} fill="none" stroke={pal.deep} strokeOpacity="0.32" strokeWidth="0.7" />
          {kindEl(pal.deep, y + h * 0.17)}
          {brandEl(mixHex(pal.ink, pal.deep, 0.2), y + h * 0.44)}
          <rect x={cx - w * 0.16} y={y + h * 0.58} width={w * 0.32} height={Math.max(1.2, h * 0.028)} rx={1} fill={pal.main} />
          {subEl(mixHex(pal.ink, pal.deep, 0.35), y + h * 0.72)}
          <circle cx={x + w - pad - 2} cy={y + h - pad - 2} r={2.2} fill={pal.accent} />
        </g>
      );
    case 2:
      return (
        <g>
          <rect x={x} y={y} width={w} height={h} rx={4} fill={`url(#${uid}-p)`} stroke={pal.deep} strokeOpacity="0.3" />
          <path
            d={`M${x} ${y + h * 0.56} H${x + w} V${y + h - 4} Q${x + w} ${y + h} ${x + w - 4} ${y + h} H${x + 4} Q${x} ${y + h} ${x} ${y + h - 4} Z`}
            fill={`url(#${uid}-m)`}
          />
          {kindEl(pal.deep, y + h * 0.16)}
          {brandEl(mixHex(pal.ink, pal.deep, 0.2), y + h * 0.37)}
          <rect x={cx - w * 0.14} y={y + h * 0.5} width={w * 0.28} height={Math.max(1.2, h * 0.025)} rx={1} fill={pal.accent} />
          {subEl(paper, y + h * 0.76)}
        </g>
      );
    case 3:
      return (
        <g>
          <rect x={x} y={y} width={w} height={h} rx={4} fill={`url(#${uid}-m)`} />
          <path
            d={`M${x} ${y + h * 0.52} L${x + w} ${y + h * 0.32} V${y + h - 4} Q${x + w} ${y + h} ${x + w - 4} ${y + h} H${x + 4} Q${x} ${y + h} ${x} ${y + h - 4} Z`}
            fill={`url(#${uid}-p)`}
          />
          {kindEl(paper, y + h * 0.16)}
          {brandEl(mixHex(pal.ink, pal.deep, 0.2), y + h * 0.66)}
          <rect x={cx - w * 0.13} y={y + h * 0.79} width={w * 0.26} height={Math.max(1.2, h * 0.028)} rx={1} fill={pal.accent} />
          {subEl(mixHex(pal.ink, pal.deep, 0.4), y + h * 0.9)}
        </g>
      );
    case 4:
      return (
        <g>
          <rect x={x} y={y} width={w} height={h} rx={4} fill={`url(#${uid}-p)`} stroke={pal.deep} strokeOpacity="0.3" />
          <rect x={x} y={y} width={w * 0.11} height={h} rx={2} fill={`url(#${uid}-m)`} />
          {kindEl(pal.deep, y + h * 0.17, x + w * 0.16, 'start')}
          {brandEl(mixHex(pal.ink, pal.deep, 0.2), y + h * 0.45, x + w * 0.16, 'start')}
          {subEl(mixHex(pal.ink, pal.deep, 0.4), y + h * 0.66, x + w * 0.16, 'start')}
          <circle cx={x + w * 0.84} cy={y + h * 0.76} r={Math.min(w * 0.12, h * 0.16)} fill={pal.main} />
          <circle cx={x + w * 0.84} cy={y + h * 0.76} r={Math.min(w * 0.06, h * 0.08)} fill={`url(#${uid}-p)`} />
        </g>
      );
    case 5:
      return (
        <g>
          <rect x={x} y={y} width={w} height={h} rx={4} fill={`url(#${uid}-d)`} />
          <rect x={x + 2.5} y={y + 2.5} width={w - 5} height={h - 5} rx={2.5} fill="none" stroke={pal.accent} strokeOpacity="0.85" strokeWidth="0.8" />
          {kindEl(pal.accent, y + h * 0.17)}
          {brandEl(paper, y + h * 0.46)}
          <rect x={cx - w * 0.18} y={y + h * 0.62} width={w * 0.36} height={Math.max(1.2, h * 0.025)} rx={1} fill={pal.accent} opacity="0.9" />
          {subEl(mixHex(paper, pal.accent, 0.35), y + h * 0.76)}
        </g>
      );
    case 6:
      return (
        <g>
          <rect x={x} y={y} width={w} height={h} rx={4} fill={`url(#${uid}-s)`} stroke={pal.deep} strokeOpacity="0.4" />
          <rect x={x + 2.5} y={y + 2.5} width={w - 5} height={h - 5} rx={2.5} fill="none" stroke={pal.deep} strokeOpacity="0.22" strokeWidth="0.6" />
          <circle cx={x + w * 0.2} cy={y + h * 0.17} r={Math.max(1.1, Math.min(1.8, w * 0.022))} fill={pal.main} />
          <circle cx={x + w * 0.3} cy={y + h * 0.17} r={Math.max(1.1, Math.min(1.8, w * 0.022))} fill={pal.main} />
          <circle cx={x + w * 0.4} cy={y + h * 0.17} r={Math.max(1.1, Math.min(1.8, w * 0.022))} fill={pal.main} />
          {kindEl(pal.deep, y + h * 0.17, x + w * 0.56, 'start')}
          {brandEl(mixHex(pal.ink, pal.deep, 0.3), y + h * 0.46)}
          <rect x={cx - w * 0.12} y={y + h * 0.62} width={w * 0.24} height={Math.max(1.2, h * 0.026)} rx={1} fill={pal.main} />
          {subEl(mixHex(pal.ink, pal.deep, 0.45), y + h * 0.76)}
        </g>
      );
    default:
      return (
        <g>
          <rect x={x} y={y} width={w} height={h} rx={4} fill={`url(#${uid}-m)`} />
          <rect x={x} y={y + h * 0.58} width={w} height={h * 0.42} rx={4} fill={`url(#${uid}-d)`} />
          <rect x={x} y={y + h * 0.53} width={w} height={h * 0.1} fill={pal.accent} opacity="0.95" />
          {kindEl(paper, y + h * 0.18)}
          {brandEl(paper, y + h * 0.39)}
          {subEl(mixHex(paper, pal.accent, 0.2), y + h * 0.8)}
        </g>
      );
  }
}

/* ---------- 카테고리별 패키지 실루엣 ---------- */
interface ShapeSpec {
  label: LabelBox;
  body: React.ReactNode;
  gloss?: React.ReactNode;
}

function shapeFor(type: PackageType, w: number, h: number, pal: PackPalette, uid: string): ShapeSpec {
  const edge = 'rgba(20,21,24,.34)';
  const fillM = `url(#${uid}-m)`;
  const fillD = `url(#${uid}-d)`;
  const fillS = `url(#${uid}-s)`;

  switch (type) {
    case 'can':
      return {
        label: { x: 9, y: 42, w: w - 18, h: 68 },
        body: (
          <>
            <rect x={7} y={13} width={w - 14} height={h - 24} rx={7} fill={fillM} stroke={edge} strokeWidth="0.9" />
            <rect x={w - 20} y={16} width={6} height={h - 30} rx={3} fill={fillD} opacity="0.35" />
            <rect x={7} y={27} width={w - 14} height={2.4} fill="#ffffff" opacity="0.26" />
            <rect x={5} y={4} width={w - 10} height={12} rx={4} fill="#e9ebee" stroke={edge} strokeWidth="0.8" />
            <ellipse cx={w / 2} cy={10} rx={w / 2 - 11} ry={2.8} fill="#c3c9d1" />
            <rect x={w / 2 - 5} y={8.4} width={10} height={3.4} rx={1.7} fill="#98a1ac" />
            <rect x={9} y={h - 13} width={w - 18} height={5} rx={2.5} fill={fillD} opacity="0.9" />
          </>
        ),
        gloss: <rect x={7} y={13} width={w - 14} height={h - 24} rx={7} fill={`url(#${uid}-g)`} />,
      };
    case 'bottle':
      return {
        label: { x: 13, y: h * 0.42, w: w - 26, h: h * 0.4 },
        body: (
          <>
            <rect x={w / 2 - 9} y={3} width={18} height={12} rx={3} fill={fillD} />
            <rect x={w / 2 - 6} y={5.5} width={3} height={7} rx={1.5} fill="#ffffff" opacity="0.22" />
            <rect x={w / 2 - 7} y={14} width={14} height={15} fill={fillM} />
            <path
              d={`M${w / 2 - 7} 28 C${w / 2 - 7} 37 13 40 13 53 V${h - 22} Q13 ${h - 8} 27 ${h - 8} H${w - 27} Q${w - 13} ${h - 8} ${w - 13} ${h - 22} V53 C${w - 13} 40 ${w / 2 + 7} 37 ${w / 2 + 7} 28 Z`}
              fill={fillM}
              stroke={edge}
              strokeWidth="0.9"
            />
            <rect x={w - 21} y={50} width={4} height={h - 70} rx={2} fill={fillD} opacity="0.28" />
            <rect x={18} y={52} width={4.5} height={h - 70} rx={2.2} fill="#ffffff" opacity="0.22" />
            <rect x={17} y={h - 20} width={w - 34} height={3} rx={1.5} fill={fillD} opacity="0.55" />
          </>
        ),
      };
    case 'cereal':
      return {
        label: { x: 16, y: 46, w: w - 42, h: h - 100 },
        body: (
          <>
            <rect x={6} y={8} width={w - 16} height={h - 18} rx={6} fill={fillM} stroke={edge} strokeWidth="0.9" />
            <rect x={w - 27} y={12} width={15} height={h - 28} rx={2} fill={fillD} opacity="0.24" />
            <rect x={6} y={8} width={w - 16} height={20} rx={5} fill={fillD} opacity="0.62" />
            <rect x={12} y={34} width={4.5} height={h - 52} rx={2.2} fill="#ffffff" opacity="0.18" />
            <rect x={16} y={h - 42} width={w - 42} height={3} rx={1.5} fill="#ffffff" opacity="0.4" />
            <rect x={16} y={h - 33} width={(w - 42) * 0.56} height={3} rx={1.5} fill="#ffffff" opacity="0.26" />
          </>
        ),
        gloss: <rect x={6} y={8} width={w - 16} height={h - 18} rx={6} fill={`url(#${uid}-g)`} opacity="0.7" />,
      };
    case 'snack': {
      const n = 7;
      const x0 = 6;
      const x1 = w - 6;
      const step = (x1 - x0) / n;
      let d = `M${x0} 24 `;
      for (let i = 0; i < n; i += 1) d += `L${(x0 + step * i + step / 2).toFixed(1)} 13 L${(x0 + step * (i + 1)).toFixed(1)} 24 `;
      d += `L${x1} 24 V${h - 26} `;
      for (let i = n - 1; i >= 0; i -= 1) d += `L${(x0 + step * i + step / 2).toFixed(1)} ${h - 15} L${(x0 + step * i).toFixed(1)} ${h - 26} `;
      d += 'Z';
      return {
        label: { x: 14, y: 44, w: w - 28, h: h - 92 },
        body: (
          <>
            <path d={d} fill={fillM} stroke={edge} strokeWidth="0.9" strokeLinejoin="round" />
            <path d={`M${x0 + 4} 25 H${x1 - 4}`} stroke="#ffffff" strokeOpacity="0.3" strokeWidth="0.8" strokeDasharray="2 2" />
            <path d={`M${x0 + 4} ${h - 27} H${x1 - 4}`} stroke="#ffffff" strokeOpacity="0.3" strokeWidth="0.8" strokeDasharray="2 2" />
            <rect x={12} y={30} width={4.5} height={h - 62} rx={2.2} fill="#ffffff" opacity="0.2" />
            <circle cx={w - 24} cy={33} r={3.4} fill={pal.accent} opacity="0.9" />
          </>
        ),
        gloss: <path d={d} fill={`url(#${uid}-g)`} opacity="0.75" />,
      };
    }
    case 'pouch':
      return {
        label: { x: 13, y: 42, w: w - 26, h: h - 74 },
        body: (
          <>
            <rect x={w - 40} y={2} width={14} height={11} rx={3} fill={fillD} />
            <rect x={w - 36} y={11} width={6} height={12} fill={fillD} opacity="0.85" />
            <path
              d={`M10 26 Q${w / 2} 13 ${w - 10} 26 V${h - 18} Q${w - 10} ${h - 8} ${w - 20} ${h - 8} H20 Q10 ${h - 8} 10 ${h - 18} Z`}
              fill={fillM}
              stroke={edge}
              strokeWidth="0.9"
            />
            <path d={`M13 27 Q${w / 2} 16 ${w - 13} 27`} fill="none" stroke="#ffffff" strokeOpacity="0.3" strokeWidth="0.8" />
            <rect x={14} y={32} width={4.5} height={h - 56} rx={2.2} fill="#ffffff" opacity="0.2" />
            <rect x={16} y={h - 25} width={w - 32} height={2.6} rx={1.3} fill={fillD} opacity="0.32" />
          </>
        ),
        gloss: (
          <path
            d={`M10 26 Q${w / 2} 13 ${w - 10} 26 V${h - 18} Q${w - 10} ${h - 8} ${w - 20} ${h - 8} H20 Q10 ${h - 8} 10 ${h - 18} Z`}
            fill={`url(#${uid}-g)`}
            opacity="0.7"
          />
        ),
      };
    case 'chocolate': {
      const cols = 3;
      const rows = 5;
      const gx = 10;
      const gy = 10;
      const gw = w - 20;
      const gh = h - 20;
      const cw = gw / cols;
      const ch = gh / rows;
      const cells: React.ReactNode[] = [];
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          cells.push(
            <rect
              key={`${r}-${c}`}
              x={gx + c * cw + 1.2}
              y={gy + r * ch + 1.2}
              width={cw - 2.4}
              height={ch - 2.4}
              rx={2}
              fill={r === 0 || r === rows - 1 || c === 0 || c === cols - 1 ? fillM : fillD}
              opacity={r >= 1 && r <= rows - 2 ? 0.5 : 0.7}
            />,
          );
        }
      }
      return {
        label: { x: 10, y: h * 0.3, w: w - 20, h: h * 0.42 },
        body: (
          <>
            <rect x={5} y={6} width={w - 10} height={h - 12} rx={6} fill={fillD} stroke={edge} strokeWidth="0.9" />
            {cells}
            <rect x={4.5} y={h * 0.36} width={w - 9} height={3} fill={pal.accent} opacity="0.85" />
            <rect x={4.5} y={h * 0.62} width={w - 9} height={3} fill={pal.accent} opacity="0.85" />
          </>
        ),
        gloss: <rect x={5} y={6} width={w - 10} height={h - 12} rx={6} fill={`url(#${uid}-g)`} opacity="0.55" />,
      };
    }
    case 'icecream':
      return {
        label: { x: 24, y: 44, w: w - 48, h: h - 76 },
        body: (
          <>
            <rect x={8} y={8} width={w - 16} height={16} rx={8} fill={fillS} stroke={edge} strokeWidth="0.9" />
            <rect x={16} y={11} width={w - 32} height={3.6} rx={1.8} fill="#ffffff" opacity="0.7" />
            <path
              d={`M16 24 H${w - 16} L${w - 24} ${h - 12} Q${w - 26} ${h - 6} ${w - 34} ${h - 6} H34 Q26 ${h - 6} 24 ${h - 12} Z`}
              fill={fillM}
              stroke={edge}
              strokeWidth="0.9"
            />
            <rect x={w - 25} y={28} width={4.5} height={h - 46} rx={2.2} fill={fillD} opacity="0.3" />
            <rect x={21} y={30} width={4} height={h - 50} rx={2} fill="#ffffff" opacity="0.22" />
            <rect x={34} y={h - 20} width={w - 68} height={2.6} rx={1.3} fill={pal.accent} opacity="0.85" />
          </>
        ),
        gloss: (
          <path
            d={`M16 24 H${w - 16} L${w - 24} ${h - 12} Q${w - 26} ${h - 6} ${w - 34} ${h - 6} H34 Q26 ${h - 6} 24 ${h - 12} Z`}
            fill={`url(#${uid}-g)`}
            opacity="0.65"
          />
        ),
      };
    case 'ramen':
      return {
        label: { x: 19, y: 34, w: w - 38, h: h - 52 },
        body: (
          <>
            <rect x={8} y={10} width={w - 16} height={13} rx={6.5} fill={fillS} stroke={edge} strokeWidth="0.9" />
            <rect x={14} y={12.4} width={w - 28} height={3.8} rx={1.9} fill="#ffffff" opacity="0.65" />
            <path
              d={`M13 23 H${w - 13} L${w - 20} ${h - 10} Q${w - 22} ${h - 4} ${w - 30} ${h - 4} H30 Q22 ${h - 4} 20 ${h - 10} Z`}
              fill={fillM}
              stroke={edge}
              strokeWidth="0.9"
            />
            <rect x={w - 22} y={27} width={4} height={h - 44} rx={2} fill={fillD} opacity="0.32" />
            <rect x={17} y={28} width={3.8} height={h - 44} rx={1.9} fill="#ffffff" opacity="0.2" />
            <rect x={26} y={h - 17} width={w - 52} height={2.4} rx={1.2} fill="#ffffff" opacity="0.4" />
          </>
        ),
        gloss: (
          <path
            d={`M13 23 H${w - 13} L${w - 20} ${h - 10} Q${w - 22} ${h - 4} ${w - 30} ${h - 4} H30 Q22 ${h - 4} 20 ${h - 10} Z`}
            fill={`url(#${uid}-g)`}
            opacity="0.65"
          />
        ),
      };
    case 'jar':
      return {
        label: { x: 15, y: 46, w: w - 30, h: h - 68 },
        body: (
          <>
            <rect x={18} y={4} width={w - 36} height={16} rx={4} fill={fillD} />
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <rect key={i} x={22 + i * ((w - 48) / 5.4)} y={7} width={1.6} height={10} fill="#ffffff" opacity="0.16" />
            ))}
            <rect x={24} y={19} width={w - 48} height={8} fill={fillM} opacity="0.9" />
            <rect x={9} y={22} width={w - 18} height={h - 28} rx={15} fill={fillM} stroke={edge} strokeWidth="0.9" />
            <rect x={w - 22} y={36} width={5} height={h - 58} rx={2.5} fill={fillD} opacity="0.28" />
            <rect x={16} y={34} width={4.5} height={h - 54} rx={2.2} fill="#ffffff" opacity="0.22" />
            <rect x={20} y={h - 18} width={w - 40} height={2.6} rx={1.3} fill={pal.accent} opacity="0.85" />
          </>
        ),
        gloss: <rect x={9} y={22} width={w - 18} height={h - 28} rx={15} fill={`url(#${uid}-g)`} opacity="0.6" />,
      };
    case 'formula':
      return {
        label: { x: 20, y: 46, w: w - 40, h: h - 74 },
        body: (
          <>
            <rect x={14} y={4} width={w - 28} height={17} rx={5} fill={fillD} />
            <rect x={20} y={8} width={w - 40} height={3.6} rx={1.8} fill="#ffffff" opacity="0.18" />
            <rect x={11} y={20} width={w - 22} height={8} fill={fillM} opacity="0.9" />
            <rect x={9} y={21} width={w - 18} height={h - 30} rx={13} fill={fillM} stroke={edge} strokeWidth="0.9" />
            <rect x={w - 23} y={34} width={5.5} height={h - 58} rx={2.7} fill={fillD} opacity="0.28" />
            <rect x={16} y={32} width={5} height={h - 52} rx={2.5} fill="#ffffff" opacity="0.22" />
            <rect x={20} y={h - 18} width={w - 40} height={2.6} rx={1.3} fill={pal.accent} opacity="0.85" />
          </>
        ),
        gloss: <rect x={9} y={21} width={w - 18} height={h - 30} rx={13} fill={`url(#${uid}-g)`} opacity="0.6" />,
      };
    case 'dairy':
      return {
        label: { x: 13, y: 64, w: w - 26, h: h - 86 },
        body: (
          <>
            <rect x={8} y={48} width={w - 16} height={h - 56} rx={3} fill={fillM} stroke={edge} strokeWidth="0.9" />
            <path d={`M8 48 L${w / 2} 16 L${w - 8} 48 Z`} fill={fillS} stroke={edge} strokeWidth="0.9" />
            <rect x={w / 2 - 7} y={11} width={14} height={8} rx={2} fill={fillD} />
            <rect x={w - 17} y={52} width={4} height={h - 66} rx={2} fill={fillD} opacity="0.28" />
            <rect x={13} y={54} width={3.5} height={h - 66} rx={1.75} fill="#ffffff" opacity="0.22" />
          </>
        ),
        gloss: <rect x={8} y={48} width={w - 16} height={h - 56} rx={3} fill={`url(#${uid}-g)`} opacity="0.55" />,
      };
    case 'box':
    default:
      return {
        label: { x: 16, y: 48, w: w - 54, h: h - 88 },
        body: (
          <>
            <rect x={6} y={14} width={w - 22} height={h - 22} rx={5} fill={fillM} stroke={edge} strokeWidth="0.9" />
            <rect x={6} y={14} width={w - 22} height={18} rx={5} fill={fillD} opacity="0.6" />
            <rect x={w - 24} y={18} width={14} height={h - 30} rx={2} fill={fillD} opacity="0.26" />
            <rect x={w - 16} y={14} width={12} height={h - 22} rx={4} fill={fillD} opacity="0.45" />
            <rect x={12} y={38} width={4.5} height={h - 54} rx={2.2} fill="#ffffff" opacity="0.18" />
            <rect x={6} y={h - 30} width={w - 22} height={7} fill={pal.accent} opacity="0.9" />
            <rect x={16} y={h - 18} width={(w - 54) * 0.5} height={2.6} rx={1.3} fill="#ffffff" opacity="0.34" />
          </>
        ),
        gloss: <rect x={6} y={14} width={w - 22} height={h - 22} rx={5} fill={`url(#${uid}-g)`} opacity="0.6" />,
      };
  }
}

/** 카테고리별 실루엣 + 라벨을 하나의 SVG로 (매대·상세 카드 공용) */
export function GeneratedPackSvg({
  slug,
  name,
  type,
  uid,
  className,
}: {
  slug: string;
  name: string;
  type: PackageType;
  uid: string;
  className?: string;
}) {
  const dims = PACK_DIMS[type] ?? { w: 120, h: 160 };
  const { w, h } = dims;
  const pal = packPalette(slug);
  const tpl = templateIndex(slug);
  const spec = shapeFor(type, w, h, pal, uid);
  const parts = shortNameParts(name);
  const kind = TYPE_LABEL[type] ?? '제품';

  return (
    <svg className={className} viewBox={`0 0 ${w} ${h}`} role="presentation" aria-hidden="true" focusable="false">
      <PackDefs uid={uid} pal={pal} />
      {/* 접지 그림자 — 바닥에 얇고 절제된 그림자 */}
      <ellipse cx={w / 2} cy={h - 2} rx={w * 0.36} ry={Math.max(2, h * 0.028)} fill={pal.deep} opacity="0.2" />
      {spec.body}
      {spec.gloss}
      <TemplateLabel tpl={tpl} box={spec.label} pal={pal} brand={parts.brand} sub={parts.sub} kind={kind} uid={uid} />
    </svg>
  );
}

function GeneratedPack({ product }: { product: PackProduct }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <span className="pk pk-tpl">
      <GeneratedPackSvg slug={product.slug} name={product.name} type={product.type} uid={uid} />
    </span>
  );
}

/* ================================================================== */

export function PackArt({ product }: { product: PackProduct }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const sig = signatureOf(product.slug);
  if (!sig) return <GeneratedPack product={product} />;
  switch (sig.key) {
    case 'kellogg':
      return <Kellogg uid={uid} />;
    case 'monster':
      return <Monster />;
    case 'cupnoodle':
      return <CupNoodle />;
    case 'pepsi':
      return <Pepsi uid={uid} />;
    case 'haribo':
      return <Haribo />;
    case 'fromit':
      return <FromIt />;
    case 'ketolab':
      return <KetoLab />;
    case 'lalasweet':
      return <LalaSweet uid={uid} />;
    case 'soy':
      return <MaeilSoy />;
    case 'diplow':
      return <DipLow />;
    default:
      return <GeneratedPack product={product} />;
  }
}
