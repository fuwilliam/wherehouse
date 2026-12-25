// The warehouse floor. Everything stands on shelves, and searching a shelf costs money. Which shelves a query has to search
// comes from DuckDB's own plan: a filter that reached the table, on a bare column, can rule a shelf out by its smallest and
// largest value. Those labels only exist once a table has been tidied: a messy one is searched from end to end.
// Whatever this can't read rules nothing out.
import type { PlanNode, Row } from '../sql'; import { columnsNow, columnsOf, deep, either, type Box, type Table, type World } from './world';
/** Rows per shelf. Tables that aren't here lie on the counter and cost nothing to read. */
export const PER: Partial<Record<Table, number>> = { stock: 6, sales: 12, shipments: 12, payments: 12, scans: 16, calls: 12, prices: 6 };
/** Things and their scans get more as the warehouse grows, so their shelves get deeper too. */
const perOf = (t: Table, w: World) => PER[t]! * (t === 'stock' || t === 'scans' ? deep(w) : 1);
/** Dollars per shelf, by day. The later in the week, the busier the aisles. */
export const SEARCH = [0, 4, 5, 6, 7, 8], TIDY = 3, /** Shelves for `stock`, whatever the layout, and for each kind of paper. */ MOST = 6, PAPERS = 12;
export interface Layout { how: 'cluster' | 'partition'; by: string[]; order?: number[] } // order: for paper, row numbers as they were filed last
export type Layouts = Partial<Record<Table, Layout>>;
export interface Shelf { id: string; table: Table; n: number; rows: number[]; min: Row; max: Row; nulls: Record<string, boolean>; label?: string } // rows: positions in the table
type V = string | number;
const low = (a: V, b: V) => (typeof a === typeof b ? (a < b ? -1 : a > b ? 1 : 0) : NaN), val = (x: unknown): V | null => (x === null || x === undefined ? null : typeof x === 'boolean' ? String(x) : (x as V));
/** Smallest first, nothing written down last. */
const sorter = (by: string[]) => (a: Row, b: Row) => { for (const c of by) { const x = val(a[c]), y = val(b[c]); if (x === y) continue; if (x === null) return 1; if (y === null) return -1; return low(x, y); } return 0; };
const same = (a: Row, b: Row, by: string[]) => by.every((c) => a[c] === b[c]);

/** Row numbers per shelf for a table filed from scratch. */
function file(rows: Row[], per: number, l: Pick<Layout, 'how' | 'by'>): number[][] {
  const order = rows.map((_, i) => i).sort((a, b) => sorter(l.by)(rows[a], rows[b]) || a - b), out: number[][] = [];
  for (const i of order) { const last = out.at(-1); if (last && last.length < per && (l.how === 'cluster' || same(rows[last[0]], rows[i], l.by))) last.push(i); else out.push([i]); } return out;
}
function piles(t: Table, w: World, layouts: Layouts): number[][] {
  const rows = w[t] as unknown as Row[], per = perOf(t, w), l = layouts[t];
  if (t === 'stock') { const out: number[][] = []; w.stock.forEach((b, i) => (out[b.shelf - 1] ??= []).push(i)); return Array.from(out, (x) => x ?? []); }
  if (l?.how === 'partition') return file(rows, per, l); const order = l?.order ?? [], had = new Set(order), all = [...order.filter((i) => i < rows.length), ...rows.map((_, i) => i).filter((i) => !had.has(i))]; return Array.from({ length: Math.ceil(all.length / per) }, (_, k) => all.slice(k * per, k * per + per));
}
/** The shelves of these tables as they stand now. */
export function shelvesOf(w: World, layouts: Layouts, tables: Table[]): Shelf[] {
  return tables.filter((t) => PER[t]).flatMap((t) => piles(t, w, layouts).map((rows, k): Shelf => { const min: Row = {}, max: Row = {}, nulls: Record<string, boolean> = {}, all = rows.map((i) => (w[t] as unknown as Row[])[i]); for (const c of columnsOf(t)) { const xs = all.map((x) => val(x[c])), ys = xs.filter((x): x is V => x !== null); nulls[c] = ys.length < xs.length; min[c] = ys.length ? ys.reduce((a, b) => (low(a, b) <= 0 ? a : b)) : null; max[c] = ys.length ? ys.reduce((a, b) => (low(a, b) >= 0 ? a : b)) : null; }
    const l = layouts[t]; return { id: `${t}:${k + 1}`, table: t, n: k + 1, rows, min, max, nulls, label: l?.how === 'partition' && all[0] ? l.by.map((c) => String(all[0][c] ?? 'none')).join(', ') : undefined }; }));
}

// ---- reading DuckDB's filters
/** Can this shelf hold a matching row? */
type Test = (s: Shelf) => boolean;
const op = (c: string, o: string, v: V): Test => (s) => { const a = val(s.min[c]), b = val(s.max[c]); if (a === null || b === null) return false; const lo = low(a, v), hi = low(b, v); if (Number.isNaN(lo)) return true; return o === '=' ? lo <= 0 && hi >= 0 : o === '<' ? lo < 0 : o === '<=' ? lo <= 0 : o === '>' ? hi > 0 : o === '>=' ? hi >= 0 : !(lo === 0 && hi === 0); };
/** Reads `item='lamp'`, `a>=1 AND a<9`, `x IN (..)`, `x IS NULL`, brackets, and `OR` of those. Undefined for anything else. */
export function readFilter(text: string, columns: string[]): Test | undefined {
  const words = text.replace(/^optional: /, '').match(/'(?:[^']|'')*'(?:::\w+)?|"[^"]+"|-?\d+(?:\.\d+)?|[A-Za-z_]\w*|[<>!]=|[=<>(),]|\S/g) ?? []; let i = 0; const is = (w: string) => words[i]?.toUpperCase() === w && !!++i, fail = (): never => { throw new Error('unread'); };
  const col = () => { const c = words[i++]?.replace(/"/g, ''); return columns.includes(c) ? c : fail(); }, lit = (): V => { const w = words[i++] ?? ''; return w[0] === "'" ? w.replace(/::\w+$/, '').slice(1, -1).replace(/''/g, "'") : /^-?\d/.test(w) ? +w : fail(); };
  const one = (): Test => {
    if (is('(')) { const t = or(); return is(')') ? t : fail(); } const c = col();
    if (is('IS')) { if (is('NULL')) return (s) => s.nulls[c]; if (is('NOT')) return is('NULL') ? (s) => val(s.min[c]) !== null : is('DISTINCT') && is('FROM') ? op(c, '=', lit()) : fail(); if (is('DISTINCT') && is('FROM')) { const t = op(c, '!=', lit()); return (s) => s.nulls[c] || t(s); } return fail(); }
    if (is('IN')) { if (!is('(')) fail(); const ts = [op(c, '=', lit())]; while (is(',')) ts.push(op(c, '=', lit())); return is(')') ? (s) => ts.some((t) => t(s)) : fail(); }
    const o = words[i++]; return ['=', '!=', '<', '<=', '>', '>='].includes(o) ? op(c, o, lit()) : fail();
  };
  const and = (): Test => { const ts = [one()]; while (is('AND')) ts.push(one()); return (s) => ts.every((t) => t(s)); }, or = (): Test => { const ts = [and()]; while (is('OR')) ts.push(and()); return (s) => ts.some((t) => t(s)); };
  try { const t = or(); return i === words.length ? t : undefined; } catch { return undefined; }
}
const list = (x: string | string[] | undefined) => (x === undefined || x === '' ? [] : Array.isArray(x) ? x : [x]), kind = (n: PlanNode) => n.name.trim(), tableOf = (n: PlanNode) => String(n.extra_info?.Table ?? '').split('.').at(-1) as Table;
const scans = (n: PlanNode): PlanNode[] => (kind(n) === 'SEQ_SCAN' ? [n] : (n.children ?? []).flatMap(scans));
/** The values a join can match on this side, if they come straight out of one table. More values than needed is fine, fewer is not. */
function keys(n: PlanNode, name: string, w: World, sql: string): V[] | undefined {
  // A plan shows `lower(item) as item` as plain item, so a name the query hands out itself can't be trusted.
  const plain = (x: PlanNode): boolean => { const k = kind(x); if (k === 'SEQ_SCAN') return true; if ((x.children ?? []).length !== 1) return false; const made = [...list(x.extra_info?.Projections), ...list(x.extra_info?.Groups)]; return /^(PROJECTION|FILTER|HASH_GROUP_BY|PERFECT_HASH_GROUP_BY|UNGROUPED_AGGREGATE)$/.test(k) && k !== 'UNGROUPED_AGGREGATE' && made.every((p) => /^(#\d+|[a-z_]\w*|__internal_\w+\(#\d+(, \d+)?\))$/i.test(p)) && plain(x.children![0]); };
  if (!plain(n)) return; const [scan] = scans(n), t = tableOf(scan), read = list(scan.extra_info?.Projections), c = /^#\d+$/.test(name) ? (read.length === 1 ? read[0] : '') : name; if (!w[t] || !read.includes(c) || (kind(n) !== 'SEQ_SCAN' && (!sql || new RegExp(`(\\bas\\s+|[)'\\]\\d]\\s*)${c}\\b`, 'i').test(sql)))) return; return [...new Set((w[t] as unknown as Row[]).map((x) => val(x[c])).filter((x): x is V => x !== null))];
}
export interface Search { searched: string[]; skipped: string[]; cost: number; /** Tables the query reads. */ reads: Table[] }
/** Which shelves this plan has to search. The same shelf read twice in one query costs once. */
export function search(plan: PlanNode, sql: string, w: World, layouts: Layouts, price: number): Search {
  // Shelf numbers are painted on, so `where shelf = 3` works on any floor. The rest is only written down once a table is tidy.
  const known = (t: Table) => (layouts[t] ? columnsOf(t) : columnsOf(t).filter((c) => c === 'shelf')), hit = new Set<string>(), seen = new Set<string>(), reads = new Set<Table>(), byTable = new Map<Table, Shelf[]>(), of = (t: Table) => { if (!byTable.has(t)) byTable.set(t, PER[t] ? shelvesOf(w, layouts, [t]) : []); return byTable.get(t)!; };
  const scan = (n: PlanNode, extra: Test[]) => { const t = tableOf(n); if (!w[t]) return; reads.add(t); const tests = [...extra, ...list(n.extra_info?.Filters).map((f) => readFilter(f, known(t))).filter((x): x is Test => !!x)]; for (const s of of(t)) { if (!s.rows.length) continue; seen.add(s.id); if (tests.every((x) => x(s))) hit.add(s.id); } };
  // DuckDB reads the right side of a join first. If no question slip matches there, it never opens the left side, so a branch nobody asked for today costs nothing.
  const none = (n: PlanNode): boolean => { const k = kind(n), kids = n.children ?? []; if (k === 'EMPTY_RESULT') return true; if (k === 'SEQ_SCAN') { if (tableOf(n) !== 'questions') return false; const tests = list(n.extra_info?.Filters).map((f) => readFilter(f, columnsOf('questions'))); return !(w.questions as unknown as Row[]).some((x) => tests.every((t) => !t || t({ min: x, max: x, nulls: Object.fromEntries(Object.entries(x).map(([c, v]) => [c, v === null])) } as Shelf))); } return k === 'HASH_JOIN' && kids.length === 2 ? skips(n) || (/^(INNER|SEMI|LEFT)$/.test(String(n.extra_info?.['Join Type'])) && none(kids[0])) : /^(PROJECTION|FILTER|HASH_GROUP_BY|PERFECT_HASH_GROUP_BY|WINDOW)$/.test(k) && kids.length === 1 && none(kids[0]); };
  const skips = (n: PlanNode) => /^(INNER|SEMI|RIGHT)$/.test(String(n.extra_info?.['Join Type'])) && none(n.children![1]);
  const walk = (n: PlanNode) => {
    const kids = n.children ?? [], cond = list(n.extra_info?.Conditions), type = String(n.extra_info?.['Join Type'] ?? '');
    if (kind(n) === 'HASH_JOIN' && cond.some((c) => c === 'rowid = rowid')) return void kids.slice(1).forEach(walk); // DuckDB fetching the rows it already found
    if (kind(n) === 'HASH_JOIN' && kids.length === 2 && !cond.some((c) => c === 'rowid = rowid') && skips(n)) return walk(kids[1]);
    if (kind(n) === 'HASH_JOIN' && /^(INNER|SEMI)$/.test(type) && kids.length === 2 && kind(kids[0]) === 'SEQ_SCAN') { const t = tableOf(kids[0]), tests = cond.flatMap((c) => { const [, a, b] = /^([a-z_]\w*) = (#\d+|[a-z_]\w*|SUBQUERY)$/i.exec(c) ?? []; const vs = a && known(t).includes(a) ? keys(kids[1], b, w, sql) : undefined; return vs ? [((s: Shelf) => vs.some((v) => op(a, '=', v)(s))) as Test] : []; }); scan(kids[0], tests); return walk(kids[1]); }
    if (kind(n) === 'SEQ_SCAN') return scan(n, []); kids.forEach(walk);
  };
  walk(plan); const searched = [...hit]; return { searched, skipped: [...seen].filter((x) => !hit.has(x)), cost: searched.length * price, reads: [...reads] };
}

// ---- tidying
export interface Tidy { table: Table; how: 'cluster' | 'partition'; by: string[] }
/** `alter table stock cluster by (item)`. Undefined if it's something else, a few words if it's nearly that. `met`: the surprises so far, because some bring a column. */
export function readTidy(sql: string, met: string[] = []): Tidy | string | undefined {
  const s = sql.replace(/--[^\n]*/g, ' ').trim().replace(/;\s*$/, '').replace(/\s+/g, ' '); if (!/^alter\b/i.test(s)) return; const m = /^alter table (\w+) (cluster|partition) by \(? ?([\w ,]+?) ?\)?$/i.exec(s); if (!m) return 'Try alter table stock cluster by (item)';
  const table = m[1].toLowerCase() as Table, by = m[3].toLowerCase().split(/ ?, ?/); if (!columnsOf(table).length) return `No table called ${m[1]}. Try stock.`; if (!PER[table]) return `There's nothing to tidy in ${table}. Try stock.`; if (by.includes('shelf')) return 'Pick something other than shelf.'; const there = columnsNow(table, met), no = by.find((c) => !there.includes(c)); return no ? `No column called ${no} in ${table}. Try ${either(there.filter((c) => c !== 'shelf'))}.` : { table, how: m[2].toLowerCase() as Tidy['how'], by };
}
export interface Move { row: number; from: number; to: number }
export interface TidyPlan { moves: Move[]; shelves: number; touched: number; cost: number; layout: Layout; to: number[][] }
/** What tidying would move and cost. Shelves that are already right aren't touched. */
export function planTidy(w: World, layouts: Layouts, t: Tidy): TidyPlan | string {
  const rows = w[t.table] as unknown as Row[], per = perOf(t.table, w), to = file(rows, per, t), most = t.table === 'stock' ? MOST : PAPERS;
  // A kind that doesn't fit on its own shelf spills over to wherever there's room.
  if (to.length > most) { const kinds = to.filter((p, k) => !k || !same(rows[to[k - 1][0]], rows[p[0]], t.by)); if (t.how !== 'partition' || kinds.length > most) return `That needs ${to.length} shelves. There are ${most}.`; const spill = to.filter((p) => !kinds.includes(p)).flat(); while (kinds.length < most && spill.length) kinds.push(spill.splice(0, per)); for (const i of spill) kinds.find((p) => p.length < per)!.push(i); to.splice(0, to.length, ...kinds); }
  const was = new Map<number, number>(); piles(t.table, w, layouts).forEach((p, k) => p.forEach((i) => was.set(i, k + 1)));
  const moves = to.flatMap((p, k) => p.filter((i) => was.get(i) !== k + 1).map((row) => ({ row, from: was.get(row)!, to: k + 1 }))), touched = new Set(moves.map((m) => m.to)).size; return { moves, shelves: to.length, touched, cost: touched * TIDY, to, layout: { how: t.how, by: t.by, ...(t.table === 'stock' || t.how === 'partition' ? {} : { order: to.flat() }) } };
}
/** Puts new things away. With partitions each goes to its own kind while there's room, otherwise into the first free spot, which is how a tidy floor gets messy again. */
export function putAway(boxes: Box[], fresh: Box[], l?: Layout, k = 1): Box[] {
  const out = boxes.map((b) => ({ ...b })), on = (n: number) => out.filter((b) => b.shelf === n);
  for (const b of fresh) { const free = Array.from({ length: MOST }, (_, i) => i + 1).filter((n) => on(n).length < PER.stock! * k), own = l?.how === 'partition' ? free.find((n) => { const there = on(n)[0]; return there && same(there as unknown as Row, b as unknown as Row, l.by); }) ?? free.find((n) => !on(n).length) : undefined; out.push({ ...b, shelf: own ?? free[0] }); } return out.sort((a, b) => a.shelf - b.shelf);
}
