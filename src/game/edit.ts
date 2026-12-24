// Text edits behind the tappable words. Pure, so they can be tested without a browser.
export interface Edit { sql: string; from: number; to: number }
export const BLANK = '__';
/** Selects the next blank at or after `i`, or the first one anywhere, or puts the caret at `i`. */
export function toBlank(sql: string, i: number): Edit { let k = sql.indexOf(BLANK, i); if (k < 0) k = sql.indexOf(BLANK); return k < 0 ? { sql, from: i, to: i } : { sql, from: k, to: k + 2 }; }
/** Puts a word at the caret with sensible spacing, then moves to the next blank. */
export function word(sql: string, from: number, to: number, w: string): Edit {
  const before = sql.slice(0, from), after = sql.slice(to), pre = before && !/[\s(]$/.test(before) && !/^[,)]/.test(w) ? ' ' : '', post = after && !/^[\s,)]/.test(after) ? ' ' : '';
  const s = before + pre + w + post + after, end = (before + pre + w).length; return w.includes(BLANK) ? toBlank(s, before.length + pre.length) : after.includes(BLANK) ? toBlank(s, end) : { sql: s, from: end, to: end };
}
/** Adds a filter where it belongs: before any group by, qualify, order by or limit of the last select. */
export function clause(sql: string, text: string): Edit { const from = sql.toLowerCase().lastIndexOf('\nfrom'), m = /\n(group by|having|qualify|order by|limit)\b/i.exec(sql.slice(Math.max(0, from))), i = m ? Math.max(0, from) + m.index : sql.length, before = sql.slice(0, i).trimEnd(), s = `${before}\n${text}${sql.slice(i)}`; return toBlank(s, before.length); }
/** Wraps the whole query as a named step. */
export const wrap = (sql: string): Edit => toBlank(`with picked as (\n    ${sql.trim().replace(/;$/, '').replace(/\n(?=.)/g, '\n    ')}\n)\n\nselect\n    id,\n    __ as hour\nfrom picked`, 0);
const KEY = /^(select|from|where|group|by|having|qualify|order|over|partition|as|with|recursive|union|all|inner|left|cross|join|on|and|or|not|in|is|null|asc|desc|case|when|then|else|end|distinct|limit|lateral|filter|using|between|exists|asof|rows|range|unbounded|preceding|following|current)$/i;
export interface Bit { text: string; kind: '' | 'key' | 'str' | 'num' | 'fn' | 'blank' | 'note' }
export function paint(sql: string): Bit[] { return [...sql.matchAll(/--[^\n]*|'(?:[^']|'')*'?|__|[a-z_]\w*|\d+(?:\.\d+)?|\s+|./gi)].map((m) => { const t = m[0]; return { text: t, kind: t.startsWith('--') ? 'note' : t[0] === "'" ? 'str' : t === BLANK ? 'blank' : KEY.test(t) ? 'key' : /^\d/.test(t) ? 'num' : /^[a-z_]/i.test(t) && sql[m.index + t.length] === '(' ? 'fn' : '' }; }); }
