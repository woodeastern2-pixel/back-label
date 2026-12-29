/**
 * v10 — 「내 아이 기준」 (localStorage 저장 · 이 브라우저에만).
 *  - 사용자가 직접 정한 기준선·메모로 카드와 비교 화면을 하이라이트만 한다. 건강·품질 판정이 아니다.
 *  - 원재료·알레르기 정보는 이 데이터에 없으므로 항상 "포장 확인"이라고 정직하게 적는다.
 */
import { parseRangeStr } from './v10-compare';

export interface ChildProfile {
  /** 당류 덜 보기 — 아래 기준선(g, 100ml/100g당)과 비교 */
  sugarWatch: boolean;
  /** 사용자가 정한 당류 기준선(g) */
  sugarLine: number;
  /** 무·저당 관심 — 이름에 저당·제로·무설탕 등 표기가 있는 제품 표시 */
  lowSugarInterest: boolean;
  /** 피할 재료 메모(예: 땅콩, 우유) — 이름에 겹치면 알려 주고, 원재료는 포장 확인 안내 */
  avoidKeywords: string;
}

export const PROFILE_KEY = 'back-label:child-profile:v1';
export const PROFILE_EVENT = 'back-label:profile';

export const DEFAULT_PROFILE: ChildProfile = {
  sugarWatch: false,
  sugarLine: 5,
  lowSugarInterest: false,
  avoidKeywords: '',
};

const LOW_SUGAR_RE = /저당|제로|무설탕|무가당|스테비아|알룰로스|저칼로리|제로슈거|zero/i;

export function parseKeywords(input: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const part of String(input ?? '').split(/[,，、·/\n]+/)) {
    const k = part.trim().slice(0, 20);
    if (!k) continue;
    const low = k.toLowerCase();
    if (seen.has(low)) continue;
    seen.add(low);
    out.push(k);
    if (out.length >= 6) break;
  }
  return out;
}

export function normalizeProfile(p: Partial<ChildProfile> | null | undefined): ChildProfile {
  const o = p && typeof p === 'object' ? p : {};
  const line = Number(o.sugarLine);
  return {
    sugarWatch: Boolean(o.sugarWatch),
    sugarLine: Number.isFinite(line) ? Math.max(0, Math.min(50, Math.round(line * 10) / 10)) : DEFAULT_PROFILE.sugarLine,
    lowSugarInterest: Boolean(o.lowSugarInterest),
    avoidKeywords: typeof o.avoidKeywords === 'string' ? o.avoidKeywords.slice(0, 80) : '',
  };
}

export function profileActive(p: ChildProfile): boolean {
  return Boolean(p.sugarWatch || p.lowSugarInterest || parseKeywords(p.avoidKeywords).length);
}

export function readProfile(): ChildProfile {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_PROFILE;
    return normalizeProfile(JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null'));
  } catch {
    return DEFAULT_PROFILE;
  }
}

export function saveProfile(p: ChildProfile): ChildProfile {
  const next = normalizeProfile(p);
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(PROFILE_EVENT));
  } catch {
    /* 저장 실패는 조용히 무시하지 않고 호출부가 확인할 수 있게 둔다(값은 메모리에서 유지) */
  }
  return next;
}

export function subscribeProfile(cb: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (e: StorageEvent) => {
    if (!e.key || e.key === PROFILE_KEY) cb();
  };
  window.addEventListener(PROFILE_EVENT, cb);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(PROFILE_EVENT, cb);
    window.removeEventListener('storage', onStorage);
  };
}

export interface ProfileHint {
  key: string;
  tone: 'ok' | 'warn' | 'info';
  text: string;
}

export interface ProfileCardTarget {
  name: string;
  db: { exact: boolean; basis: string | null; sugar: string | null };
}

/** 카드에 표시할 「내 아이 기준」 하이라이트 — 사용자가 설정한 경우에만 값이 있다. */
export function cardProfileHints(p: ChildProfile, card: ProfileCardTarget): ProfileHint[] {
  const out: ProfileHint[] = [];
  const active = profileActive(p);
  if (!active) return out;

  const kws = parseKeywords(p.avoidKeywords);
  if (kws.length) {
    const nameLow = card.name.toLowerCase();
    const hit = kws.filter((k) => nameLow.includes(k.toLowerCase()));
    if (hit.length) {
      out.push({
        key: 'avoid-hit',
        tone: 'warn',
        text: `내 아이 메모 '${hit.join("', '")}'이(가) 제품 이름에 있어요. 원재료·알레르기는 포장에서 확인하세요.`,
      });
    } else {
      out.push({
        key: 'avoid-none',
        tone: 'info',
        text: `메모한 '${kws.join(', ')}'은(는) 제품 이름에 없어요. 원재료·알레르기 정보는 이 데이터에 없어 포장 확인이 필요해요.`,
      });
    }
  }

  if (p.lowSugarInterest) {
    if (LOW_SUGAR_RE.test(card.name)) {
      out.push({ key: 'low-sugar', tone: 'ok', text: '내 기준: 무·저당 표기 제품(이름 기준)' });
    }
  }

  if (p.sugarWatch) {
    const basis = card.db.basis ?? '';
    if (card.db.exact && card.db.sugar) {
      const r = parseRangeStr(card.db.sugar);
      if (r) {
        if (r.max <= p.sugarLine) {
          out.push({
            key: 'sugar-under',
            tone: 'ok',
            text: `내 기준선 ${p.sugarLine}g 이하: 당류 ${card.db.sugar} g/${basis}당`,
          });
        } else {
          out.push({
            key: 'sugar-over',
            tone: 'warn',
            text: `내 기준선 ${p.sugarLine}g 초과: 당류 ${card.db.sugar} g/${basis}당`,
          });
        }
      }
    } else {
      out.push({
        key: 'sugar-none',
        tone: 'info',
        text: `당류 수치가 없어 내 기준선(${p.sugarLine}g)과 비교하지 않았어요 · 포장 확인`,
      });
    }
  }
  return out;
}

/** 비교 화면에서 두 제품에 대한 「내 아이 기준」 안내(낮은 쪽 표시는 숫자 비교만). */
export function compareProfileNotes(
  p: ChildProfile,
  a: { name: string },
  b: { name: string },
  sugarLower: 'a' | 'b' | 'same' | null,
): ProfileHint[] {
  const out: ProfileHint[] = [];
  if (!profileActive(p)) return out;
  if (p.sugarWatch && sugarLower) {
    if (sugarLower === 'same') out.push({ key: 'cmp-sugar-same', tone: 'info', text: '내 기준(당류 덜 보기): 두 제품의 당류 숫자가 같아요.' });
    else {
      const pick = sugarLower === 'a' ? a.name : b.name;
      out.push({ key: 'cmp-sugar-lower', tone: 'ok', text: `내 기준(당류 덜 보기): 당류 숫자가 낮은 쪽은 ${pick}예요.` });
    }
  }
  const kws = parseKeywords(p.avoidKeywords);
  if (kws.length) {
    const hitA = kws.filter((k) => a.name.toLowerCase().includes(k.toLowerCase()));
    const hitB = kws.filter((k) => b.name.toLowerCase().includes(k.toLowerCase()));
    if (hitA.length || hitB.length) {
      const parts: string[] = [];
      if (hitA.length) parts.push(`${a.name}: '${hitA.join("', '")}'`);
      if (hitB.length) parts.push(`${b.name}: '${hitB.join("', '")}'`);
      out.push({ key: 'cmp-avoid-hit', tone: 'warn', text: `내 아이 메모 재료가 이름에 있어요 — ${parts.join(' / ')}. 원재료는 포장에서 확인하세요.` });
    } else {
      out.push({
        key: 'cmp-avoid-none',
        tone: 'info',
        text: `메모한 '${kws.join(', ')}'은(는) 두 제품 이름에 없어요. 원재료·알레르기 정보는 이 데이터에 없어 포장 확인이 필요해요.`,
      });
    }
  }
  if (p.lowSugarInterest) {
    const lowA = LOW_SUGAR_RE.test(a.name);
    const lowB = LOW_SUGAR_RE.test(b.name);
    if (lowA || lowB) {
      const names = [lowA ? a.name : null, lowB ? b.name : null].filter(Boolean);
      out.push({ key: 'cmp-low-sugar', tone: 'ok', text: `내 기준(무·저당 관심): 이름에 무·저당 표기가 있는 제품 — ${names.join(', ')}` });
    }
  }
  return out;
}
