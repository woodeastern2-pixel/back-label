/** 「다음 측정일 캘린더(.ics) 저장」 — 매주 일요일 09:00(KST) 새 GenRank 측정을 확인하라는 반복 일정. */

/** 일요일 09:00 KST = 일요일 00:00 UTC. 저장 시점 이후의 첫 알림을 고른다. */
export function nextReminderDay(now = new Date()): string {
  const next = new Date(now);
  next.setUTCHours(0, 0, 0, 0);
  next.setUTCDate(next.getUTCDate() + 7 - next.getUTCDay());
  return next.toISOString().slice(0, 10);
}

export interface IcsArgs {
  /** 장바구니에 담은 제품 이름 (없으면 전체 안내 문구) */
  names: string[];
  /** 함께 넣을 안내 URL */
  url: string;
  /** 첫 일정 날짜 YYYY-MM-DD (일요일) — 측정 주 2026-12-20의 다음 주 = 2026-12-27 */
  nextDate: string;
  /** 만들 때 시각 (DTSTAMP, UTC) */
  generatedAt?: Date;
  /** 일정 제목에 붙일 접미 (예: 제품 하나면 제품명) */
  titleSuffix?: string;
}

export function icsEscape(value: string): string {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function compactDate(date: string): string {
  return date.replace(/-/g, '');
}

function utcStamp(d: Date): string {
  return `${d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')}`;
}

/** 75옥텟 넘는 줄은 RFC 5545대로 접는다(한글 3바이트 기준). */
function foldLine(line: string): string {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const parts: string[] = [];
  let current = '';
  let size = 0;
  for (const ch of line) {
    const b = new TextEncoder().encode(ch).length;
    if (size + b > 73) {
      parts.push(current);
      current = ch;
      size = b;
    } else {
      current += ch;
      size += b;
    }
  }
  if (current) parts.push(current);
  return parts.join('\r\n ');
}

export function buildIcs(args: IcsArgs): string {
  const { names, url, nextDate, generatedAt = new Date(), titleSuffix } = args;
  const d = compactDate(nextDate);
  const title = titleSuffix
    ? `뒷면 스티커 — GenRank 새 측정 확인 (${titleSuffix})`
    : '뒷면 스티커 — GenRank 새 측정 확인';
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Back Label//뒷면 스티커//KO',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:back-label-${d}@back-label.local`,
    `DTSTAMP:${utcStamp(generatedAt)}`,
    `DTSTART;TZID=Asia/Seoul:${d}T090000`,
    `DTEND;TZID=Asia/Seoul:${d}T093000`,
    'RRULE:FREQ=WEEKLY;BYDAY=SU',
    `SUMMARY:${icsEscape(title)}`,
    `DESCRIPTION:${icsEscape(
      [
        'GenRank.com 측정 주가 새로 바뀌는 날입니다. 뒷면 스티커에서 새 측정의 AI 답변과 공개 DB 대조를 확인하세요.',
        names.length > 0 ? `장바구니: ${names.join(', ')}` : '',
        url,
      ]
        .filter(Boolean)
        .join('\n'),
    )}`,
    `URL:${url}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${icsEscape(title)}`,
    'TRIGGER:-PT30M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(foldLine).join('\r\n') + '\r\n';
}

export function downloadText(filename: string, text: string, mime = 'text/calendar;charset=utf-8'): void {
  const blob = new Blob([text], { type: mime });
  const a = document.createElement('a');
  const href = URL.createObjectURL(blob);
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 2000);
}
