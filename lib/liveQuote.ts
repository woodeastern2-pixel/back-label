/**
 * 실시간 GenRank 응답 원문에서 "이 제품 이름이 나온 문장"을 찾는다.
 * 규칙은 scripts/build-snapshot.mjs 의 findMentionSegment/truncateQuote 와 같은 기준을 옮긴 것 —
 * 스냅샷 인용과 실시간 인용이 같은 문장을 가리키게 하려는 것이다.
 */
import { stripMarkdown } from './detect';

function cleanLine(line: string): string {
  let t = line
    .replace(/^\s*(?:[-*•]\s+|\d+[.)]\s+|#{1,6}\s+)/, '')
    .replace(/\|/g, ' · ')
    .replace(/\s+/g, ' ')
    .trim();
  t = t.replace(/^·\s*/, '').replace(/\s*·\s*·\s*/g, ' · ');
  t = t.replace(/\s*\[\d+(?:\s*,\s*\d+)*\]/g, '');
  t = t.replace(/\s*\([a-z0-9-]+(?:\.[a-z0-9-]+)+\)\s*$/i, '');
  return t.trim();
}

function variantsOf(name: string): string[] {
  const out = new Set<string>();
  const push = (v: string) => {
    const s = String(v ?? '').trim();
    if (s.length >= 2) out.add(s);
  };
  push(name);
  push(name.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim());
  push(name.replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim());
  push(name.replace(/\s+[-—/]\s+/g, ' ').trim());
  return [...out];
}

const compact = (s: string) => String(s ?? '').toLowerCase().replace(/[^0-9a-z가-힣]+/g, '');

function truncateQuote(s: string, max: number): string {
  if (s.length <= max) return s;
  const limit = Math.min(max + 15, s.length);
  const slice = s.slice(0, limit + 20);
  const ends = [...slice.matchAll(/(?:다|요|죠|함|음)\.(?:\s|$)|[.!?](?:\s|$)/g)];
  if (ends.length > 0) {
    const last = ends[ends.length - 1];
    const end = last.index! + last[0].trimEnd().length;
    if (end >= limit * 0.45) return slice.slice(0, end).trim();
  }
  const cut = s.slice(0, limit);
  const sp = cut.lastIndexOf(' ');
  const out = (sp > limit * 0.55 ? cut.slice(0, sp) : cut).trimEnd();
  return `${out}…`;
}

/** 응답 원문에서 이 제품 이름이 나온 줄(+바로 다음 줄)을 찾아 짧은 인용으로 돌려준다. 없으면 null. */
export function findMentionQuote(rawText: string, name: string, max = 125): string | null {
  if (!rawText || !name) return null;
  const text = stripMarkdown(rawText);
  const lines = text.split('\n').map((l) => l.trim());
  const vars = variantsOf(name).map((v) => v.toLowerCase());
  const compactVars = variantsOf(name).map((v) => compact(v)).filter((v) => v.length >= 4);
  let idx = -1;
  for (let i = 0; i < lines.length; i += 1) {
    const low = lines[i].toLowerCase();
    if (vars.some((v) => low.includes(v))) {
      idx = i;
      break;
    }
  }
  if (idx < 0) {
    for (let i = 0; i < lines.length; i += 1) {
      const c = compact(lines[i]);
      if (c.length > 0 && compactVars.some((v) => c.includes(v))) {
        idx = i;
        break;
      }
    }
  }
  if (idx < 0) {
    // 마지막 시도: 이름의 모든 낱말(2자 이상)이 한 줄에 다 들어 있으면 그 제품을 말한 줄로 본다.
    const tokens = String(name ?? '')
      .split(/[\s()\[\]\-—/]+/)
      .map((t) => t.toLowerCase())
      .filter((t) => t.length >= 2);
    if (tokens.length >= 2) {
      for (let i = 0; i < lines.length; i += 1) {
        const low = lines[i].toLowerCase();
        if (tokens.every((t) => low.includes(t))) {
          idx = i;
          break;
        }
      }
    }
  }
  if (idx < 0) return null;

  let line = cleanLine(lines[idx]);
  const nameCompact = compact(name);
  const lineCompact = compact(line);
  const strippedRaw = lines[idx].replace(/^\s*(?:[-*•]\s+|\d+[.)]\s+|#{1,6}\s+)/, '');
  const nameOnly =
    lineCompact === nameCompact ||
    (nameCompact.length > 0 && lineCompact.startsWith(nameCompact) && lineCompact.length <= nameCompact.length + 6);
  const isHeading = /^#{1,6}\s/.test(lines[idx]) || /^\*\*[^*]+\*\*$/.test(strippedRaw) || line.length < 18 || nameOnly;
  if (isHeading) {
    let appended = 0;
    for (let j = idx + 1; j < Math.min(lines.length, idx + 6) && appended < 2; j += 1) {
      const rawNext = lines[j];
      if (!rawNext) continue;
      const next = cleanLine(rawNext);
      if (!next || next.length < 4) continue;
      if (/^#{1,6}\s/.test(rawNext) && appended === 0 && j === idx + 1) break;
      const nextCompact = compact(next);
      if (nextCompact === nameCompact) continue;
      if (!line.includes(next)) line = `${line} — ${next}`;
      appended += 1;
      if (next.length >= 25) break;
    }
  }
  if (!line) return null;
  return truncateQuote(line, max);
}
