// What a result does to the counter. Rows with a tag are things going out. Anything else is an answer.
import type { Result } from '../sql'; import { JOB, type Args, type Want } from './jobs'; import { good, type World } from './world'; import { slipAnswers, isQuestion, numberIn } from './questions';
export interface Slip { id: number; job: string; who: string; pay: number; reward?: 'tidy'; /** Comes in after this many tries, or when there's nothing else left to do. */ later?: number; args: Args }
type Cell = string | number | boolean | null;
const DAY = /^\d{4}-\d\d-\d\d/;
/** DuckDB hands dates over as milliseconds. Days are compared as text, everything else as it is. */
export const cell = (x: Cell): Cell => (typeof x === 'number' && x > 1e11 ? new Date(x).toISOString().slice(0, 10) : typeof x === 'string' && DAY.test(x) ? x.slice(0, 10) : x);
export const wantOf = (s: Slip, w: World): Want => JOB[s.job].want(w, s.args);
const same = (a: Cell, b: string | number) => (typeof b === 'number' ? typeof a === 'number' && Math.abs(a - b) < 0.005 : typeof a === 'string' && a.trim().toLowerCase() === b.toLowerCase());

type Value = Extract<Want, { type: 'value' }>; type Asked = { id: number; want: Want }; type Sort = 'number' | 'day' | 'word';
/** Is this value the answer? A share counts before and after rounding, to a whole number or to a decimal. */
export const right = (want: Value, a: Cell) => same(a, want.is) || (want.exact !== undefined && typeof a === 'number' && Math.abs(a - want.exact) < 0.051);
/** A number that was turned into text, to fit in one column with words, is still a number. */
const plain = (x: Cell): Cell => { const c = cell(x); return typeof c === 'string' && /^\s*-?\d+(\.\d+)?\s*%?\s*$/.test(c) ? Number(c.replace('%', '')) : c; }, grid = (r: Result) => r.rows.map((x) => r.columns.map((c) => plain(x[c])));
const low = (x: Cell) => String(x).trim().toLowerCase(), SORTS: Sort[] = ['number', 'day', 'word'], ID = /^(tag|slip|receipt|scan|shelf)$/i, sortOf = (x: Cell): Sort | undefined => (typeof x === 'number' ? 'number' : typeof x === 'string' ? (DAY.test(x) ? 'day' : 'word') : undefined);
/** `Kai`, `Kai owes` and `clocks sold` are about Kai and clock. */
const exps = new Map<string, RegExp>(), about = (c: Cell, key: string) => { if (typeof c !== 'string') return false; let x = exps.get(key); if (!x) exps.set(key, (x = new RegExp(`(^|[^\\p{L}\\p{N}])${key}(e?s)?($|[^\\p{L}\\p{N}])`, 'iu'))); return x.test(c); };
/** Every name in the data, and whether it's an item. A word in a result that isn't in here is a label someone made up. */
export type Names = Map<string, boolean>;
export const namesOf = (w: World): Names => { const items = [...w.sales, ...w.stock, ...w.kits, ...w.suppliers].map((x) => low(x.item)), others = [...w.sales.map((x) => x.customer), ...w.stock.map((x) => x.sticker), ...w.kits.map((x) => x.kit), ...w.suppliers.map((x) => x.supplier), ...w.scans.map((x) => x.door), ...w.orders.map((x) => x.customer), ...w.members.map((x) => x.customer)]; return new Map([...others.filter((x) => x !== null).map((x) => [low(x), false] as const), ...items.map((x) => [x, true] as const)]); };
/** The different values of one sort in some rows, leaving out the name they're about. Every word that's an answer is an item, so labels only count if there's nothing better, and never next to a number. */
function valuesIn(rows: Cell[][], sort: Sort, key?: string, names?: Names): Cell[] {
  const pickOut = (f: (c: Cell, x: Cell[]) => boolean) => rows.flatMap((x) => x.filter((c) => sortOf(c) === sort && !(key !== undefined && about(c, key)) && f(c, x))), items = sort === 'word' && names ? pickOut((c) => !!names.get(low(c))) : [], xs = items.length ? items : pickOut((_, x) => sort !== 'word' || !names || !x.some((c) => typeof c === 'number'));
  return xs.filter((x, i) => xs.findIndex((y) => low(y) === low(x)) === i);
}
/** The rows that say something about a name: they have it, an answer of the right sort, and no other name. `items`: next to a number there can also be an item, because someone asked for that too. */
const rowsFor = (rows: Cell[][], want: Value, names?: Names, items = true) => rows.filter((x) => want.key !== undefined && x.some((c) => about(c, want.key!)) && valuesIn([x], sortOf(want.is)!, want.key, names).length > 0 && !x.some((c) => typeof c === 'string' && !about(c, want.key!) && names?.has(low(c)) && !(names.get(low(c)) && (sortOf(want.is) === 'word' || items))));
/** What else is open: how many questions want this sort of answer about the same name, and whether one of them wants an item. */
export interface Around { room?: number; items?: boolean; names?: Names }
const around = (want: Want, asked: Asked[], names?: Names): Around => { if (want.type !== 'value' || want.key === undefined) return { names }; const like = asked.flatMap(({ want: b }) => (b.type === 'value' && b.key === want.key ? [sortOf(b.is)] : [])); return { names, room: Math.max(1, like.filter((x) => x === sortOf(want.is)).length), items: like.includes('word') }; };

/** '' if the rows answer the question, a few words if they come close, undefined if they're about something else. */
export function answers(want: Want, r: Result, { room = 1, items = true, names }: Around = {}): string | undefined {
  const rows = grid(r);
  if (want.type === 'value') {
    // No more values about one name than there are questions about it, so a result can't list every possible answer.
    const sort = sortOf(want.is)!, says = (xs: Cell[]) => (xs.some((c) => right(want, c)) ? '' : 'wrong answer'), mine = rowsFor(rows, want, names, items);
    if (mine.length) { const xs = valuesIn(mine, sort, want.key, names); return xs.length <= room ? says(xs) : undefined; }
    if (rows.length !== 1) return undefined; const xs = valuesIn(rows, sort, undefined, names), words = rows[0].filter((c) => typeof c === 'string').length, free = want.key === undefined;
    if (xs.length !== 1 || words > (sort === 'number' ? 0 : 1) + (free ? 1 : 0) || rows[0].filter((c) => typeof c === 'number').length > (sort === 'number' ? 1 : 2)) return undefined;
    return says(xs);
  }
  if (want.type === 'list') {
    const i = r.columns.findIndex((c) => c.toLowerCase() === want.key), at = i >= 0 ? i : r.columns.length === 1 ? 0 : -1; if (at < 0) return undefined; const mine = rows.map((x) => x[at]).filter((x): x is string | number => want.scope.has(x as string)), got = new Set(mine); if (!got.size) return i >= 0 ? `${want.ids.size} missing` : undefined;
    const missing = [...want.ids].filter((x) => !got.has(x)).length, extra = [...got].filter((x) => !want.ids.has(x)).length; if ((missing || extra) && r.columns.length > 3) return undefined; if (missing || extra) return [missing && `${missing} missing`, extra && `${extra} too many`].filter(Boolean).join(', '); return mine.length > got.size ? 'some are listed twice' : '';
  }
  return undefined;
}
/** Answers without a name from the data, to several questions at once: one row, one column, or rows with a label. Undefined if it doesn't look like that, or if there are more of them than questions. */
export function several(asked: Asked[], r: Result, names?: Names): { asks: number[]; done: number[]; wrong: number[] } | undefined {
  const all = grid(r), wide = r.columns.length > 1, one = all.length === 1, values = asked.flatMap(({ id, want }) => (want.type === 'value' ? [{ id, want }] : [])), isWord = (c: Cell) => sortOf(c) === 'word', known = (c: Cell) => !!names?.has(low(c)); if (r.columns.some((c) => ID.test(c)) || all.length > 40) return;
  // A single row or column can be answers and nothing else. Then a word is an answer too, even if another slip is about it.
  const pure = (one || !wide) && all.flat().every((c) => c !== null && typeof c !== 'boolean' && (!isWord(c) || (names ? names.get(low(c)) : !values.some((o) => o.want.key !== undefined && about(c, o.want.key))))); if (!pure && (one || !wide)) return;
  const spoken = (o: typeof values[0], x: Cell[][] = all) => !pure && rowsFor(x, o.want, names).length > 0, open = values.filter((o) => !spoken(o));
  // In a bigger table an answer needs a label. A number next to a name from the data is about that name, and if nobody asked about it, it's not an answer.
  const loose = pure ? all : all.filter((x) => { const words = x.filter(isWord), n = words.filter(known).length; return words.length > 0 && !values.some((o) => spoken(o, [x])) && (x.some((c) => typeof c === 'number') ? !n : n < 2) && SORTS.every((sort) => valuesIn([x], sort, undefined, names).length < 2); });
  const got = SORTS.map((sort) => [sort, valuesIn(loose, sort, undefined, names).filter((c) => pure || !isWord(c) || known(c))] as const), cells = got.flatMap(([, xs]) => xs), mine = open.filter((o) => cells.some((c) => sortOf(c) === sortOf(o.want.is))); if (cells.length < (pure ? 2 : 1)) return;
  if (got.some(([sort, xs]) => xs.length > mine.filter((o) => sortOf(o.want.is) === sort).length)) return; const ok = (o: typeof mine[0]) => cells.some((c) => right(o.want, c)), ids = (xs: typeof mine) => xs.map((o) => o.id), done = mine.filter(ok); /* with fewer answers than questions there's no telling which one was wrong */ return { asks: ids(mine), done: ids(done), wrong: done.length && cells.length < mine.length ? [] : ids(mine.filter((o) => !ok(o))) };
}
/** Why some answers in a result can't be matched to a slip, and what to do about it. It counts values and questions, and never looks at whether a value is right. */
function unclear(asked: Asked[], r: Result, names: Names, asks: number[]): string | undefined {
  const all = grid(r), open = asked.flatMap(({ id, want }) => (want.type === 'value' ? [{ id, want, sort: sortOf(want.is)! }] : [])), missed = open.filter((o) => !asks.includes(o.id)); if (!missed.length || !all.length || all.length > 40 || r.columns.some((c) => ID.test(c))) return;
  const count = (sort: Sort, n: number) => `${n} ${sort === 'word' ? 'item' : sort}${n === 1 ? '' : 's'}`, but = (sort: Sort, n: number, who: string, slips: number) => `There are ${count(sort, n)}${who}, but ${slips === 1 ? 'only one slip asks' : `only ${slips} slips ask`} for one.`, own = 'Give each question its own row, with a name and one answer.';
  /* two lists of everyone are answers, a longer one is someone looking around */ if (all.length < 16) for (const o of missed) { const rows = rowsFor(all, o.want, names), n = valuesIn(rows, o.sort, o.want.key, names).length, room = open.filter((x) => x.sort === o.sort && x.want.key === o.want.key).length; if (rows.length && rows.length < 4 && n > room && n < 7) return `${but(o.sort, n, ` for ${o.want.key}`, room)} Leave out the rest.`; }
  if (all.length === 1) { const named = all[0].filter((c) => typeof c === 'string' && names.has(low(c)) && !names.get(low(c))).length; if (named > 1) return `Two names in one row. ${own}`; for (const sort of ['number', 'day'] as const) { const slips = missed.filter((o) => o.sort === sort).length, n = valuesIn(all, sort).length; if (!named && slips && n > slips && n < 7) return `${but(sort, n, '', slips)} Leave out the rest.`; } return all[0].length > 1 && !named && all[0].some((c) => sortOf(c) === 'word' && !names.has(low(c))) && missed.some((o) => valuesIn(all, o.sort, undefined, names).length) ? `It's not clear which slip this is for. ${own}` : undefined; }
  // Only for a short list with something in it that isn't from the data, or without any name: that's someone answering, not someone looking.
  const rest = all.filter((x) => !open.some((o) => rowsFor([x], o.want, names).length)); if (r.columns.length > 1 && rest.length <= open.length + 1 && rest.some((x) => !x.some((c) => names.has(low(c)) && !names.get(low(c))) && x.some((c) => sortOf(c) === 'word' && !names.has(low(c))) && missed.some((o) => valuesIn([x], o.sort, undefined, names).length))) return "Some rows don't say who or what they're about. Start each with a customer or item.";
  return r.columns.length > 1 && all.length <= open.length + 1 && !rest.some((x) => x.some((c) => names.has(low(c)))) && rest.some((x) => x.filter((c) => c !== null).length === 1) ? `Some rows have no name. ${own}` : undefined;
}
/** One order's box: the things that belong in it, the ones that come back, and how many are missing. It ships if nothing is missing. */
export interface Packed { slip: number; who: string; tags: number[]; extra: number[]; missing: number; ships: boolean }
export interface Ruling { done: number[]; sent: number[]; returned: number[]; boxes: Packed[]; notes: { slip: number; text: string }[]; /** Why some answers can't be matched to a slip, and what to do. It says nothing about what's right. */ why?: string; /** Questions the result tries to answer, right or wrong. */ asks: number[]; /** Nothing goes out and nothing is answered: it only costs the search. */ look: boolean }
/** Whatever the query looks like, a right result is right. A result without a `tag` that answers nothing is only a look. */
export function rule(slips: Slip[], w: World, r: Result): Ruling {
  const out: Ruling = { done: [], sent: [], returned: [], boxes: [], notes: [], asks: [], look: false }, bare: Slip[] = [], names = namesOf(w), asked = slips.map((s) => ({ id: s.id, want: wantOf(s, w) }));
  // With question slip numbers in it every slip is judged on its own. Rows with a tag can be there for orders at the same time.
  const q = slipAnswers(slips, w, r); if (q) { const tag = r.columns.find((c) => c.toLowerCase() === 'tag'), more = tag && q.rest.length ? rule(slips.filter((s) => !isQuestion(s)), w, { ...r, rows: q.rest.map((x) => ({ ...x, [tag]: numberIn(x[tag] as Cell) ?? null })) }) : { ...out, look: true }; return { ...more, done: [...q.done, ...more.done], notes: [...q.notes, ...more.notes], asks: q.asks, look: !q.asks.length && more.look }; }
  for (const s of slips) {
    const want = wantOf(s, w); if (want.type === 'boxes') continue; const a = answers(want, r, around(want, asked, names)); if (a === undefined) continue; out.asks.push(s.id); if (a) { out.notes.push({ slip: s.id, text: a }); continue; }
    if (want.type === 'value' && want.key !== undefined && !r.rows.some((x) => r.columns.some((c) => about(cell(x[c]), want.key!)))) bare.push(s); else out.done.push(s.id);
  }
  const had = out.done, many = several(asked, r, names), why = r.columns.some((c) => c.toLowerCase() === 'tag') ? undefined : unclear(asked, r, names, [...out.asks, ...(many?.asks ?? [])]); if (why) out.why = why; if (many) { out.asks = [...new Set([...out.asks, ...many.asks])]; out.done = [...new Set([...had, ...many.done])]; out.notes = had.length ? [] : [...new Set([...out.notes.map((n) => n.slip), ...many.wrong])].map((slip) => ({ slip, text: out.notes.find((n) => n.slip === slip)?.text ?? 'wrong answer' })); return out; }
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
