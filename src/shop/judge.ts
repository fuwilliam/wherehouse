// What a result does to the counter. Rows with a tag are things going out. Anything else is an answer.
import type { Result } from '../sql'; import { JOB, type Args, type Want } from './jobs'; import { good, type World } from './world'; import { slipAnswers, isQuestion, numberIn } from './questions';
export interface Slip { id: number; job: string; who: string; pay: number; reward?: 'tidy'; /** Comes in after this many tries, or when there's nothing else left to do. */ later?: number; args: Args }
type Cell = string | number | boolean | null;
const DAY = /^\d{4}-\d\d-\d\d/;
/** DuckDB hands dates over as milliseconds. Days are compared as text, everything else as it is. */
export const cell = (x: Cell): Cell => (typeof x === 'number' && x > 1e11 ? new Date(x).toISOString().slice(0, 10) : typeof x === 'string' && DAY.test(x) ? x.slice(0, 10) : x);
export const wantOf = (s: Slip, w: World): Want => JOB[s.job].want(w, s.args);
const same = (a: Cell, b: string | number) => (typeof b === 'number' ? typeof a === 'number' && Math.abs(a - b) < 0.005 : typeof a === 'string' && a.trim().toLowerCase() === b.toLowerCase());

/** '' if the rows answer the question, a few words if they come close, undefined if they're about something else. */
export function answers(want: Want, r: Result): string | undefined {
  const rows = r.rows.map((x) => r.columns.map((c) => cell(x[c])));
  if (want.type === 'value') {
    // One kind of value per row, so a row can't list every possible number.
    const kind = typeof want.is, numbers = r.columns.map((_, i) => i).filter((i) => rows.some((x) => typeof x[i] === 'number')), texts = r.columns.map((_, i) => i).filter((i) => rows.some((x) => typeof x[i] === 'string')), keyed = want.key === undefined ? [] : rows.filter((x) => x.some((c) => same(c, want.key!)));
    if (numbers.length > (kind === 'number' ? 1 : 2) || texts.length > (kind === 'number' ? 1 : 2)) return undefined;
    if (keyed.length === 1) return keyed[0].some((c) => same(c, want.is)) ? '' : 'wrong answer'; if (keyed.length > 1) return undefined; if (rows.length !== 1 || (want.key !== undefined && texts.length > (kind === 'number' ? 0 : 1))) return undefined;
    return rows[0].some((c) => same(c, want.is)) ? '' : (kind === 'number' ? numbers : texts).length ? 'wrong answer' : undefined;
  }
  if (want.type === 'list') {
    const i = r.columns.findIndex((c) => c.toLowerCase() === want.key), at = i >= 0 ? i : r.columns.length === 1 ? 0 : -1; if (at < 0) return undefined; const mine = rows.map((x) => x[at]).filter((x): x is string | number => want.scope.has(x as string)), got = new Set(mine); if (!got.size) return i >= 0 ? `${want.ids.size} missing` : undefined;
    const missing = [...want.ids].filter((x) => !got.has(x)).length, extra = [...got].filter((x) => !want.ids.has(x)).length; if ((missing || extra) && r.columns.length > 3) return undefined; if (missing || extra) return [missing && `${missing} missing`, extra && `${extra} too many`].filter(Boolean).join(', '); return mine.length > got.size ? 'some are listed twice' : '';
  }
  return undefined;
}
/** Bare answers to several questions at once: one row, or one column of numbers. Undefined if it doesn't look like that, or if there are more of them than questions. */
export function several(asked: { id: number; want: Want }[], r: Result): { asks: number[]; done: number[]; wrong: number[] } | undefined {
  const open = asked.flatMap(({ id, want }) => (want.type === 'value' ? [{ id, key: want.key, is: want.is }] : [])), cells = r.rows.flatMap((x) => r.columns.map((c) => cell(x[c]))); if (cells.length < 2 || cells.length > open.length || (r.rows.length > 1 && r.columns.length > 1)) return;
  if (r.columns.some((c) => /^(tag|slip|receipt|scan|shelf)$/i.test(c)) || cells.some((c) => c === null || typeof c === 'boolean' || (typeof c === 'string' && (r.rows.length > 1 || open.some((o) => o.key !== undefined && same(c, o.key)))))) return;
  const mine = open.filter((o) => cells.some((c) => typeof c === typeof o.is)); if ((['number', 'string'] as const).some((t) => cells.filter((c) => typeof c === t).length > mine.filter((o) => typeof o.is === t).length)) return; const right = (o: typeof mine[0]) => cells.some((c) => same(c, o.is)), ids = (xs: typeof mine) => xs.map((o) => o.id), done = mine.filter(right); /* with fewer answers than questions there's no telling which one was wrong */ return { asks: ids(mine), done: ids(done), wrong: done.length && cells.length < mine.length ? [] : ids(mine.filter((o) => !right(o))) };
}
/** One order's box: the things that belong in it, the ones that come back, and how many are missing. It ships if nothing is missing. */
export interface Packed { slip: number; who: string; tags: number[]; extra: number[]; missing: number; ships: boolean }
export interface Ruling { done: number[]; sent: number[]; returned: number[]; boxes: Packed[]; notes: { slip: number; text: string }[]; /** Questions the result tries to answer, right or wrong. */ asks: number[]; /** Nothing goes out and nothing is answered: it only costs the search. */ look: boolean }
/** Whatever the query looks like, a right result is right. A result without a `tag` that answers nothing is only a look. */
export function rule(slips: Slip[], w: World, r: Result): Ruling {
  const out: Ruling = { done: [], sent: [], returned: [], boxes: [], notes: [], asks: [], look: false }, bare: Slip[] = [];
  // With question slip numbers in it every slip is judged on its own. Rows with a tag can be there for orders at the same time.
  const q = slipAnswers(slips, w, r); if (q) { const tag = r.columns.find((c) => c.toLowerCase() === 'tag'), more = tag && q.rest.length ? rule(slips.filter((s) => !isQuestion(s)), w, { ...r, rows: q.rest.map((x) => ({ ...x, [tag]: numberIn(x[tag] as Cell) ?? null })) }) : { ...out, look: true }; return { ...more, done: [...q.done, ...more.done], notes: [...q.notes, ...more.notes], asks: q.asks, look: !q.asks.length && more.look }; }
  for (const s of slips) {
    const want = wantOf(s, w); if (want.type === 'boxes') continue; const a = answers(want, r); if (a === undefined) continue; out.asks.push(s.id); if (a) { out.notes.push({ slip: s.id, text: a }); continue; }
    if (want.type === 'value' && want.key !== undefined && !r.rows.some((x) => r.columns.some((c) => same(cell(x[c]), want.key!)))) bare.push(s); else out.done.push(s.id);
  }
  const had = out.done, many = several(slips.map((s) => ({ id: s.id, want: wantOf(s, w) })), r); if (many) { out.asks = [...new Set([...out.asks, ...many.asks])]; out.done = [...new Set([...had, ...many.done])]; out.notes = (had.length ? [] : many.wrong).map((slip) => ({ slip, text: 'wrong answer' })); return out; }
  // A number without a name on it can only answer one question.
  if (bare.length) out.done.push(bare.sort((a, b) => b.pay - a.pay)[0].id);
  if (out.done.length) { out.notes = []; return out; }
  const id = r.columns.find((c) => c.toLowerCase() === 'tag'); if (!id || r.columns.some((c) => c.toLowerCase() === 'scan')) { out.look = !out.notes.length; return out; }
  // A `slip` or `customer` column says which box a row goes in. Without one, things go to the orders that still need them.
  const stock = new Map(w.stock.map((b) => [b.tag, b])), rows = r.rows.filter((x) => stock.has(x[id] as number)), tags = [...new Set(rows.map((x) => x[id] as number))], name = (c: string) => r.columns.find((x) => x.toLowerCase() === c), bySlip = name('slip'), byWho = name('customer'), col = bySlip ?? byWho;
  out.asks = []; out.notes = []; out.sent = tags; if (!tags.length) { out.look = true; return out; }
  type P = { s: Slip; want: Extract<Want, { type: 'boxes' }> }; const picks = slips.map((s) => ({ s, want: wantOf(s, w) })).filter((x): x is P => x.want.type === 'boxes');
  /** What belongs in this box out of what's there, and how many it still needs. */
  const fit = ({ want }: P, from: number[]) => { if (want.ids) { const got = from.filter((x) => want.ids!.has(x)); return { got, missing: want.ids.size - got.length }; } const got: number[] = []; let missing = 0; for (const l of want.lines!) { const have = from.filter((x) => stock.get(x)!.item === l.item && good(stock.get(x)!) && (!l.sticker || stock.get(x)!.sticker === l.sticker) && !got.includes(x)).slice(0, l.qty); got.push(...have); missing += l.qty - have.length; } return { got, missing }; };
  /** Shares things out between orders, first come first served. If that leaves something over, every other order gets a try at going first. */
  const share = (ps: P[], from: number[]) => {
    const way = (order: P[]) => { const free = new Set(from), full: { p: P; got: number[]; missing: number }[] = []; for (const p of order) { const f = fit(p, [...free]); if (!f.missing && f.got.length) { f.got.forEach((x) => free.delete(x)); full.push({ p, ...f }); } } const part = order.filter((p) => !full.some((x) => x.p === p)).map((p) => ({ p, ...fit(p, [...free]) })).filter((x) => x.got.length).sort((a, b) => b.got.length - a.got.length);
      const boxes = [...full]; for (const x of part) { if (!x.p.want.lines && !x.p.s.args.lines && boxes.length) continue; const f = fit(x.p, [...free]); if (!f.got.length) continue; f.got.forEach((t) => free.delete(t)); boxes.push({ p: x.p, ...f }); } return { boxes, neat: from.length > 0 && full.reduce((a, x) => a + x.got.length, 0) === from.length, worth: full.reduce((a, x) => a + x.p.s.pay + 1, 0) - free.size * 3 }; };
    return [ps, ...ps.map((p) => [p, ...ps.filter((x) => x !== p)])].map(way).reduce((a, b) => (Number(b.neat) - Number(a.neat) || b.worth - a.worth) > 0 ? b : a);
  };
  const used = new Set<number>(), groups: { p: P; got: number[]; missing: number; from: number[] }[] = [];
  for (const key of col ? [...new Set(rows.map((x) => String(x[col]).toLowerCase()))] : ['']) { const mine = col ? picks.filter((p) => (bySlip ? String(p.s.args.slip) : p.s.who.toLowerCase()) === key) : picks, from = [...new Set(rows.filter((x) => !col || String(x[col]).toLowerCase() === key).map((x) => x[id] as number))], got = share(mine, from.filter((x) => !used.has(x))).boxes; got.forEach((b, i) => { b.got.forEach((x) => used.add(x)); groups.push({ ...b, from: !i && (col || got.length === 1) ? from : [] }); }); }
  // A thing nobody needs comes back. If it was in someone's box, it comes back from there.
  const back = new Set(tags.filter((x) => !used.has(x))); out.returned = [...back];
  for (const x of groups.sort((a, b) => a.p.s.id - b.p.s.id)) { const extra = x.from.filter((t) => back.delete(t)), ships = !x.missing; out.boxes.push({ slip: x.p.s.id, who: x.p.s.who, tags: x.got, extra, missing: x.missing, ships }); if (ships) out.done.push(x.p.s.id); else out.notes.push({ slip: x.p.s.id, text: `${x.missing} missing` }); }
  return out;
}
