import { categories } from './resource-model';
import type { Resource } from './resource-model';

export const csvByteLimit = 51_200;
const columns = ['id', 'title', 'category', 'minutes'];

function needsFormulaPrefix(title: string): boolean {
  return /^\s*[=+\-@＝＋－＠]/u.test(title) || /^[\s]*[\t\r\n]/u.test(title);
}

export function serializeResourceCsv(resources: readonly Resource[]): string {
  const rows = resources.map((row) => {
    const risky = needsFormulaPrefix(row.title);
    return [row.id, risky ? `'${row.title}` : row.title, row.category, String(row.minutes)];
  });
  return serializeCsv([columns, ...rows]);
}

export function serializeCsv(rows: readonly (readonly string[])[]): string {
  const quote = (value: string) => `"${value.replaceAll('"', '""')}"`;
  return rows.map((row) => row.map(quote).join(',')).join('\r\n') + '\r\n';
}

// Bounded CSV state machine: quoted cells can contain record separators, so splitting lines
// would corrupt valid data. Validation is atomic: no records leave this function on failure.
export function parseResourceCsv(source: string): Resource[] {
  const text = source.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let state: 'start' | 'plain' | 'quoted' | 'closed' = 'start';
  const fail = (reason: string): never => {
    throw new Error(`CSV record ${rows.length + 1}: ${reason}`);
  };
  function finishCell() {
    row.push(cell);
    if (row.length > 4) fail('expected exactly 4 columns.');
    cell = '';
    state = 'start';
  }
  function finishRow() {
    finishCell();
    if (row.length !== 4) fail('expected exactly 4 columns.');
    rows.push(row);
    if (rows.length > 101) throw new Error('Use at most 100 data records.');
    row = [];
  }
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (state === 'quoted') {
      if (char === '"') {
        if (text[index + 1] === '"') {
          cell += '"';
          index++;
        } else state = 'closed';
      } else cell += char;
    } else if (char === ',') finishCell();
    else if (char === '\n' || char === '\r') {
      if (char === '\r') {
        if (text[index + 1] !== '\n') fail('use LF or CRLF record separators.');
        index++;
      }
      finishRow();
    } else if (state === 'closed') fail('unexpected text after a closing quote.');
    else if (char === '"') {
      if (state !== 'start') fail('quotes must surround the entire cell.');
      state = 'quoted';
    } else {
      cell += char;
      state = 'plain';
    }
  }
  if (state === 'quoted') fail('close the quoted cell.');
  if (state !== 'start' || row.length > 0) finishRow();
  if (!rows[0] || rows[0].some((value, index) => value !== columns[index]))
    throw new Error('Use the header id,title,category,minutes in that order.');
  const ids = new Set<string>();
  return rows.slice(1).map((values, index) => {
    const [id, title, category, minutes] = values;
    const invalid = (message: string): never => {
      throw new Error(`Data record ${index + 1}: ${message}`);
    };
    if (id === undefined || title === undefined || category === undefined || minutes === undefined)
      return invalid('expected exactly 4 columns.');
    if (!/^R-\d{3}$/.test(id)) invalid('ID must use R- followed by three digits.');
    if (ids.has(id)) invalid('ID must be unique.');
    // An exported 100-character title may carry one extra protective apostrophe.
    // Keep it literally, but don't let it make our own export impossible to re-import.
    const contentLength =
      title.startsWith("'") && needsFormulaPrefix(title.slice(1)) ? title.length - 1 : title.length;
    if (!title.trim() || contentLength > 100) invalid('title must contain 1–100 characters.');
    // Tabs and embedded record separators are valid quoted title content.
    if (
      Array.from(title).some((char) => {
        const code = char.charCodeAt(0);
        return (code < 32 && ![9, 10, 13].includes(code)) || code === 127;
      })
    )
      invalid('title contains an unsupported control character.');
    const matchedCategory = categories.find((value) => value === category);
    if (!matchedCategory) return invalid('category must be API, Accessibility or Browser.');
    if (!/^[1-9]\d{0,2}$/.test(minutes) || Number(minutes) > 240)
      invalid('minutes must be a whole number from 1–240, without spaces or leading zeros.');
    ids.add(id);
    return { id, title, category: matchedCategory, minutes: Number(minutes) };
  });
}
