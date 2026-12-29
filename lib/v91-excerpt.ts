/**
 * v9.1 — AI 답변 원문에서 제품이 언급된 "완전한 문장·항목"만 뽑는 순수 함수.
 *
 * 원칙
 *  - 문장 중간에서 자르지 않는다(말줄임표로 끊은 발췌 금지). 길이 상한을 넘으면 통째로 빼거나, 첫 단위만 그대로 둔다.
 *  - 뽑은 문장은 응답 원문의 부분 문자열이다(지어낸 말 0). 테스트가 원문 대조로 확인한다.
 *  - 인용 도메인은 중복을 제거한다(예: youtube.com · youtube.com → youtube.com).
 */

export interface ExcerptUnit {
  text: string;
  label: string | null;
}

interface ParsedLine {
  raw: string;
  text: string;
  kind: 'heading' | 'para' | 'bullet';
  indent: number;
  linkOnly: boolean;
}

interface Block {
  type: 'para' | 'bullets';
  lines: ParsedLine[];
}

function cleanLine(s: string): string {
  return String(s ?? '')
    .replace(/^[-*]\s+/, '')
    .replace(/^\d+\.\s+/, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/[*_`>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isLinkOnly(raw: string): boolean {
  return /^[-*]?\s*\[.*\]\(https?:\/\/[^)]+\)\s*$/.test(String(raw ?? '').trim());
}

function parseLines(raw: string): ParsedLine[] {
  const out: ParsedLine[] = [];
  for (const line of String(raw ?? '').split('\n')) {
    const t = line.trim();
    if (!t) continue;
    const indent = line.length - line.trimStart().length;
    let kind: ParsedLine['kind'] = 'para';
    if (/^#{1,6}\s/.test(t)) kind = 'heading';
    else if (/^\*\*[^*]+\*\*$/.test(t)) kind = 'heading';
    else if (/^[-*]\s+/.test(t) || /^\d+\.\s+/.test(t)) kind = 'bullet';
    out.push({ raw: t, text: cleanLine(t), kind, indent, linkOnly: isLinkOnly(line) });
  }
  return out;
}

interface Section {
  heading: ParsedLine | null;
  blocks: Block[];
}

function parseSections(lines: ParsedLine[]): Section[] {
  const secs: Section[] = [];
  let sec: Section = { heading: null, blocks: [] };
  let blk: Block | null = null;
  const flush = () => {
    if (blk && blk.lines.length) sec.blocks.push(blk);
    blk = null;
  };
  const pushSec = () => {
    flush();
    if (sec.heading || sec.blocks.length) secs.push(sec);
    sec = { heading: null, blocks: [] };
  };
  for (const l of lines) {
    if (l.kind === 'heading') {
      pushSec();
      sec.heading = l;
      continue;
    }
    if (l.kind === 'bullet') {
      if (blk && blk.type === 'bullets' && l.indent > 0) blk.lines.push(l);
      else {
        flush();
        blk = { type: 'bullets', lines: [l] };
      }
    } else {
      if (blk && blk.type === 'para') blk.lines.push(l);
      else {
        flush();
        blk = { type: 'para', lines: [l] };
      }
    }
  }
  pushSec();
  return secs;
}

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function unitsOf(blocks: Block[]): (ExcerptUnit & { kind: 'para' | 'bullet' })[] {
  const units: (ExcerptUnit & { kind: 'para' | 'bullet' })[] = [];
  for (const b of blocks) {
    for (const l of b.lines) {
      if (l.linkOnly) continue;
      const t = l.text.replace(/\[\d+(?:\s*,\s*\d+)*\]/g, '').trim();
      if (!t || /^https?:\/\//.test(t)) continue;
      const seq = splitSentences(t);
      if (b.type === 'bullets') {
        // 항목 제목 줄(마침표 없는 짧은 목록 머리)은 문장이 아니라 제목이므로 건너뛴다.
        if (l.indent === 0 && seq.length === 1 && !/[.!?]$/.test(t) && t.length < 70) continue;
        for (const s of seq) {
          let label: string | null = null;
          let body = s;
          const m = s.match(/^([가-힣A-Za-z ]{2,8}):\s*(.+)$/);
          if (m) {
            label = m[1].trim();
            body = m[2].trim();
          }
          units.push({ text: body, label, kind: 'bullet' });
        }
      } else {
        for (const s of seq) units.push({ text: s, label: null, kind: 'para' });
      }
    }
  }
  return units;
}

/**
 * 응답 원문에서 keywords가 나오는 문단/목록 항목을 찾아 완전한 문장만 이어 붙인다.
 * - 소제목에 키워드가 있으면 그 소제목 아래 본문 전체에서 단위를 모은다.
 * - 본문/목록에만 키워드가 있으면 그 문단·목록 묶음만 쓴다.
 * - maxChars를 넘는 단위는 자르지 않고 통째로 건너뛴다(첫 단위는 길어도 그대로 둔다).
 */
export function extractNaturalMention(rawText: string, keywords: string[], maxChars = 150): string {
  const lines = parseLines(rawText);
  const secs = parseSections(lines);
  const kw = keywords.map((k) => k.toLowerCase()).filter(Boolean);
  if (!kw.length) return '';
  const hasKw = (s: string) => kw.some((k) => s.toLowerCase().includes(k));

  let best: { score: number; blocks: Block[] } | null = null;
  secs.forEach((sec, si) => {
    if (sec.heading && hasKw(sec.heading.text)) {
      const score = 100 + si * 0.01;
      if (!best || score > best.score) best = { score, blocks: sec.blocks };
      return;
    }
    for (const b of sec.blocks) {
      const kCount = b.lines.filter((l) => !l.linkOnly && hasKw(l.text)).length;
      if (!kCount) continue;
      const score = 50 + kCount * 5 + si * 0.01;
      if (!best || score > best.score) best = { score, blocks: [b] };
    }
  });
  if (!best) return '';

  const picked = best as { score: number; blocks: Block[] };
  const seen = new Set<string>();
  const units = unitsOf(picked.blocks).filter((u) => {
    if (seen.has(u.text)) return false;
    seen.add(u.text);
    return true;
  });

  const chosen: typeof units = [];
  let len = 0;
  for (const u of units) {
    const add = (u.label ? u.label + ': ' : '') + u.text;
    if (!chosen.length || len + add.length + 3 <= maxChars) {
      chosen.push(u);
      len += add.length + 3;
    }
  }
  if (!chosen.length) return '';
  const allBullet = chosen.every((u) => u.kind === 'bullet');
  const joiner = allBullet ? ' · ' : ' ';
  return chosen
    .map((u) => (u.label ? u.label + ': ' + u.text : u.text))
    .join(joiner)
    .replace(/\s+/g, ' ')
    .trim();
}

/** 인용 도메인 중복 제거(등장 순서 유지). 빈 값은 버린다. */
export function uniqueDomains(domains: (string | null | undefined)[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const d of domains) {
    const v = String(d ?? '').trim().toLowerCase();
    if (!v || seen.has(v)) continue;
    seen.add(v);
    out.push(v);
  }
  return out;
}

/** 발췌가 말줄임표로 잘린 흔적이 있는지(테스트·검증용) */
export function looksTruncated(s: string): boolean {
  return /…|\.\.\.\s*$/.test(String(s ?? '').trim());
}
