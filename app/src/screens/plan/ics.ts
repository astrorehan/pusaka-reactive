function stamp(ms: number) {
  return new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function escapeText(value: string) {
  return value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

function fold(line: string) {
  const bytes = new TextEncoder();
  let length = 0;
  let output = '';
  for (const character of line) {
    const width = bytes.encode(character).length;
    if (length + width > 75) {
      output += '\r\n ';
      length = 1;
    }
    output += character;
    length += width;
  }
  return output;
}

export function buildIcs({ title, description, url, at }: { title: string; description: string; url: string; at: number }) {
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Pusaka//Plan reminder//EN',
    'BEGIN:VEVENT',
    `UID:${at}-${crypto.randomUUID()}@pusaka`,
    `DTSTAMP:${stamp(Date.now())}`,
    `DTSTART:${stamp(at)}`,
    `DTEND:${stamp(at + 30 * 60_000)}`,
    `SUMMARY:${escapeText(title)}`,
    `DESCRIPTION:${escapeText(description + '\n\n' + url)}`,
    `URL:${url}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeText(title)}`,
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].map(fold).join('\r\n') + '\r\n';
}
