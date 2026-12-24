// The earlier version of the game, where blocks broke in waves. Kept whole so the laws and perks in laws.ts still run and can be turned into warehouse rules.
// Group By, the rules. The board is a table called blocks. A query returns ids, and those blocks get hit in waves:
// every row is its own wave, in row order, unless a wave column puts blocks together. Each try has a limited number of waves.
import { makeRng, pick, type Rng } from '../../contract'; import { tableSql, type Result, type Row } from '../../sql'; import { multOf } from '../techniques';
export interface Block { id: number; col: number; row: number; color: string; hp: number; parent?: number | null }
export const COLS = 6, ROWS = 6, SIZE = COLS * ROWS, WAVES = 10, CASTS = 4, SLOPPY = 2, COLORS = ['red', 'blue', 'gold', 'mint', 'white', 'pink'];
export interface Dealt { blocks: Block[]; extra?: Row[] }
interface Mem { power?: number; blown?: boolean }
export interface Law {
  id: string; rule?: string; columns: string[]; falls: boolean; concept: string; label: string; tip: string; start: string; one: string; others?: string[]; how: string; ideas: string[]; secs: number; uses: string[]; // the techniques `one` earns, checked by a test
  /** What a player might cast before finding the trick, one query per cast. Used by the tests and bots. */
  simple: string[];
  /** A second table on this board. */
  table?: { name: string; types: Record<string, string> };
  /** Blocks that can break right now. Left out when that depends on the whole wave. */
  exposed?: (left: Block[], extra: Row[]) => Block[];
  /** For laws about a whole wave or a wave's number. `mem` lasts for one cast. */
  breaks?: (left: Block[], hit: Block[], wave: number, extra: Row[], mem: Mem) => Block[];
  why: (left: Block[], b: Block, wave: number, extra: Row[], mem: Mem) => string; read?: (left: Block[], hits: Map<number, number>) => string; make: (r: Rng) => Dealt;
}
export interface Wave { n: number; hit: number[]; broke: number[]; bounced: number[]; left: Block[]; combo: number }
export interface Strike { waves: Wave[]; left: Block[]; broke: number; chain: number; points: number; dropped: number; note: string } // chain: clean waves in a row

export function mix<T>(r: Rng, xs: readonly T[]): T[] { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export function grid(r: Rng, cols = COLS, rows = ROWS): Block[] { const id = mix(r, Array.from({ length: 90 }, (_, i) => i + 10)), out: Block[] = []; for (let col = 1; col <= cols; col++) { const hp = mix(r, Array.from({ length: 90 }, (_, i) => i + 10)); for (let row = 1; row <= rows; row++) out.push({ id: id[out.length], col, row, color: pick(r, COLORS), hp: hp[row] }); } return out; }
const count = (l: Block[], c: string) => l.filter((x) => x.color === c).length;
export const top = (l: Block[], col: number) => l.filter((x) => x.col === col).reduce((a, x) => (x.hp > a.hp ? x : a));
const ONE_WAVE = 'select\n    id,\n    1 as wave\nfrom blocks';
/** The laws in the game. Six more wait in later/laws.ts. */
export const LAWS: Law[] = [
  { id: 'heaviest', uses: ['rank'], columns: ['id', 'col', 'hp'], falls: true, concept: 'row_number', label: 'Number rows inside a group with row_number', tip: 'partition by restarts the count for each group, and order by decides who gets number 1.', secs: 45,
    start: 'select\n    id,\n    row_number() over (partition by col order by hp asc) as wave\nfrom blocks',
    simple: ['select id\nfrom blocks\norder by hp desc'], others: ['select col, max(hp) as hp from blocks group by col'],
    one: 'select\n    id,\n    row_number() over (partition by col order by hp desc) as wave\nfrom blocks',
    how: '`partition by col` restarts the count in every stack. `order by hp desc` starts at the biggest.',
    ideas: ['Wave 1 is the biggest of each stack, wave 2 the next', '`row_number() over (partition by col order by hp)` numbers every stack from the smallest', '`order by hp desc` numbers it from the biggest'],
    exposed: (l) => l.filter((b) => top(l, b.col).id === b.id),
    why: (l, b) => { const t = top(l, b.col); return `${b.hp} was hit before ${t.hp}`; },
    make: (r) => ({ blocks: grid(r) }) },
  { id: 'rarest', uses: ['group'], columns: ['id', 'color'], falls: true, concept: 'group by', label: 'Order groups by size', tip: 'group by color, then order by count(*).', secs: 60,
    start: ONE_WAVE,
    simple: [ONE_WAVE],
    one: 'select color\nfrom blocks\ngroup by color\norder by count(*)',
    others: ['with sizes as (select id, count(*) over (partition by color) as n from blocks) select id, dense_rank() over (order by n) as wave from sizes', 'select id from blocks where color = (select color from blocks group by color order by count(*) limit 1)'],
    how: '`group by color` makes one row per color. `order by count(*)` puts the smallest first.',
    ideas: ['A row with a color hits every block of that color', '`group by color` gives one row per color', '`order by count(*)` puts the smallest first'],
    exposed: (l) => { const n = Math.min(...COLORS.map((c) => count(l, c)).filter(Boolean)); return l.filter((b) => count(l, b.color) === n); },
    why: (l, b) => { const n = (c: string) => count(l, c), rare = COLORS.filter(n).sort((x, y) => n(x) - n(y))[0]; return `${b.color} was hit before ${rare}`; },
    make: (r) => { const cs = mix(r, COLORS), bag = mix(r, [2, 3, 5, 6, 8, 12].flatMap((n, i) => Array<string>(n).fill(cs[i]))); return { blocks: grid(r).map((b, i) => ({ ...b, color: bag[i] })) }; } },
];

/** A block whose parent is gone has parent null in the table, so a query that worked once still works on what is left. */
export function settle(law: Law, left: Block[]): Block[] {
  const here = new Set(left.map((b) => b.id)), n = Array(99).fill(0);
  return [...left].sort((a, b) => a.row - b.row).map((b) => ({ ...b, row: law.falls ? ++n[b.col] : b.row, ...(b.parent !== undefined ? { parent: b.parent !== null && here.has(b.parent) ? b.parent : null } : {}) }));
}
/** The wave each block is hit in, or a few words about why the result can't be used. Without a wave column every row is its own wave, in row order.
 *  A row without an id stands for every block it describes, so `select color ... group by color` hits whole colors. */
export function plan(res: Result, left: Block[]): Map<number, number> | string {
  const has = (c: string) => res.columns.includes(c), keys = has('id') ? ['id'] : ['color', 'col', 'row', 'hp'].filter(has); if (!keys.length) return 'Return id'; if (!res.rows.length) return 'No rows returned';
  const say = (x: Row | Block) => keys.map((c) => String((x as unknown as Row)[c])).join('|'), at = new Map<string, number[]>(), out = new Map<number, number>(), seen = new Set<string>(); left.forEach((b) => at.set(say(b), [...(at.get(say(b)) ?? []), b.id]));
  for (const x of res.rows) { const k = say(x), hit = at.get(k); if (!hit) continue; if (has('wave')) { const w = x.wave; if (w === null) return 'Some waves are null'; if (typeof w !== 'number' || !Number.isInteger(w)) return 'wave must be a whole number'; for (const id of hit) if (!out.has(id) || w < out.get(id)!) out.set(id, w); } else if (!seen.has(k)) { seen.add(k); hit.forEach((id) => out.set(id, seen.size)); } }
  return out.size ? out : 'No blocks match';
}
/** Blocks that a perk frees from every law. */
const isFree = (b: Block, perks: string[]) => (perks.includes('column') && b.col === 1) || (perks.includes('mint') && b.color === 'mint');
export const exposedNow = (law: Law, left: Block[], extra: Row[], perks: string[] = []): Block[] | undefined => { if (!law.exposed || !left.length) return law.exposed && []; const ok = new Set(law.exposed(left, extra).map((b) => b.id)); return left.filter((b) => ok.has(b.id) || isFree(b, perks)); };
export const waveCap = (perks: string[]) => WAVES + (perks.includes('waves') ? 4 : 0);
export function strike(law: Law, start: Block[], hits: Map<number, number>, extra: Row[] = [], perks: string[] = [], cap = waveCap(perks)): Strike {
  const has = (p: string) => perks.includes(p), order = [...new Set(hits.values())].sort((a, b) => a - b), waves: Wave[] = [], mem: Mem = {}, base = has('head') ? 1 : 0; let left = start, run = base, chain = 0, points = 0, note = '', again = new Set<number>(), spare = has('grace');
  // `more` are second chances and clean-up: they can break blocks, but missing with them never counts as a bounce.
  const wave = (n: number, own: Block[], more: Block[], all = false) => {
    const hit = [...own, ...more], bound = hit.filter((b) => !isFree(b, perks)), can = all ? bound : law.breaks ? law.breaks(left, bound, n, extra, mem) : (() => { const e = new Set(law.exposed!(left, extra).map((b) => b.id)); return bound.filter((b) => e.has(b.id)); })(), ok = new Set(can.map((b) => b.id));
    const gone = new Set(hit.filter((b) => ok.has(b.id) || isFree(b, perks)).map((b) => b.id)), bounced = hit.filter((b) => !gone.has(b.id)), counted = own.filter((b) => !gone.has(b.id));
    if (counted.length && !note) note = law.why(left, counted[0], n, extra, mem); const saved = counted.length > 0 && spare; if (saved) spare = false; const clean = !counted.length || saved;
    if (!counted.length && gone.size >= 5 && has('shock')) { const l = left.filter((b) => !gone.has(b.id)); if (l.length) gone.add(l.reduce((a, b) => (b.hp < a.hp ? b : a)).id); }
    run = !clean ? base : saved || gone.size < 2 ? Math.max(run, 1) : run + 1; /* a wave of one block keeps the combo but doesn't raise it */ chain = Math.max(chain, run - base); points += gone.size * (clean ? 10 * Math.max(1, run) : SLOPPY); left = settle(law, left.filter((b) => !gone.has(b.id)));
    waves.push({ n, hit: hit.map((b) => b.id), broke: [...gone], bounced: bounced.map((b) => b.id), left, combo: clean ? run : 0 }); again = has('second') ? new Set(counted.map((b) => b.id)) : new Set();
  };
  for (const n of order.slice(0, cap)) { const own = left.filter((b) => hits.get(b.id) === n), more = left.filter((b) => again.has(b.id)); if (own.length || more.length) wave(n, own, more); }
  const last = order.slice(0, cap).at(-1) ?? 0; if (left.some((b) => again.has(b.id))) wave(last + 1, [], left.filter((b) => again.has(b.id)));
  if (has('sweep') && left.length < start.length) { const e = new Set(exposedNow(law, left, extra, perks)?.map((b) => b.id)), can = left.filter((b) => !hits.has(b.id) && e.has(b.id)); if (can.length) wave(last + 2, [], can, true); }
  if (has('crumbs') && left.length > 0 && left.length <= 4 && left.length < start.length) wave(last + 3, [], left, true);
  return { waves, left, broke: start.length - left.length, chain, points, dropped: Math.max(0, order.length - cap), note };
}
export const boardSql = (law: Law, left: Block[], extra: Row[] = []) => tableSql('blocks', Object.fromEntries(law.columns.map((c) => [c, c === 'color' ? 'varchar' : 'integer'])), left as unknown as Row[]) + (law.table ? '; ' + tableSql(law.table.name, law.table.types, extra) : '');

// ---- levels ----
export type Show = 'plain' | 'color' | 'hp' | 'links';
export interface Level extends Law { cols: number; rows: number; goal: string; look: Show; hits: number; words: string[] }
/** One tutorial board. `spot` marks the text to change. After a miss, `chip` fills in the query that works. */
export interface Lesson { id: string; cols: number; rows: number; goal: string; look: Show; columns: string[]; falls: boolean; start: string; spot?: [string, number, number]; chip: string; one: string; done: string; hits: number; keep?: (b: Block) => boolean; miss: (start: Block[], k: Strike) => string; law: Law; blocks: (r: Rng) => Block[] }
const plain = (bs: Block[]) => bs.map((b) => ({ ...b, color: 'blue' })), any: Law = { ...LAWS[0], id: 'any', falls: false, exposed: (l) => l, why: () => '' };
/** The biggest is never at either end of a stack, so no stack starts out sorted. */
const unsorted = (r: Rng, cols: number, rows: number): Block[] => { for (;;) { const g = plain(grid(r, cols, rows)); if ([...Array(cols)].every((_, c) => { const hp = g.filter((b) => b.col === c + 1).map((b) => b.hp), m = Math.max(...hp); return hp[rows - 1] !== m && hp[0] !== m; })) return g; } };
export const LESSONS: Lesson[] = [
  { id: 'run', law: any, cols: 5, rows: 1, look: 'plain', columns: ['id'], falls: false, goal: 'Break all 5', start: 'select id\nfrom blocks', chip: 'select id from blocks', one: 'select id\nfrom blocks', done: '5 rows, 5 blocks', hits: 5, miss: (_s, k) => `${k.left.length} left`, blocks: (r) => plain(grid(r, 5, 1)) },
  { id: 'where', law: any, cols: 6, rows: 1, look: 'color', columns: ['id', 'color'], falls: false, goal: 'Break only red', start: "select id\nfrom blocks\nwhere color = ''", spot: ["= '", 3, 3], chip: "'red'", one: "select id\nfrom blocks\nwhere color = 'red'", done: '', hits: 6, keep: (b) => b.color !== 'red', miss: (s, k) => (s.some((b) => b.color !== 'red' && !k.left.some((x) => x.id === b.id)) ? 'Blue broke too' : 'Some red left'), blocks: (r) => { for (;;) { const cs = mix(r, ['red', 'red', 'red', 'blue', 'blue', 'blue']); if (cs.filter((c, i) => i && c !== cs[i - 1]).length >= 3) return grid(r, 6, 1).map((b, i) => ({ ...b, color: cs[i] })); } } },
  { id: 'order', law: LAWS[0], cols: 1, rows: 5, look: 'hp', columns: ['id', 'hp'], falls: true, goal: 'Biggest first', start: 'select id\nfrom blocks\norder by hp ', spot: ['hp ', 3, 3], chip: 'desc', one: 'select id\nfrom blocks\norder by hp desc', done: 'Hit in row order', hits: 5, miss: (s, k) => { const f = s.find((b) => b.id === k.waves[0]?.hit[0]), m = Math.max(...s.map((b) => b.hp)); return f && f.hp !== m ? `${f.hp} was hit before ${m}` : k.note || `${k.left.length} left`; }, blocks: (r) => unsorted(r, 1, 5) },
  { id: 'wave', law: any, cols: 6, rows: 1, look: 'plain', columns: ['id'], falls: false, goal: 'Break all 6 in 1 wave', start: 'select\n    id,\n    id as wave\nfrom blocks', spot: ['id as wave', 0, 2], chip: '1 as wave', one: 'select\n    id,\n    1 as wave\nfrom blocks', done: 'Same wave, hit together', hits: 1, miss: () => 'Only wave 1 was hit', blocks: (r) => plain(grid(r, 6, 1)).map((b, i) => ({ ...b, id: i + 1 })) },
  { id: 'stacks', law: LAWS[0], cols: 3, rows: 3, look: 'hp', columns: ['id', 'col', 'hp'], falls: true, goal: 'Biggest first, 3 waves', start: 'select\n    id,\n    row_number() over (order by hp desc) as wave\nfrom blocks', spot: ['over (', 6, 6], chip: 'partition by col', one: 'select\n    id,\n    row_number() over (partition by col order by hp desc) as wave\nfrom blocks', done: '', hits: 3, miss: (_s, k) => k.note || `${k.left.length} left after 3 waves`, blocks: (r) => unsorted(r, 3, 3) },
];
export const LEVELS: Level[] = [
  { ...LAWS[0], cols: 4, rows: 4, look: 'hp', goal: 'Biggest first, 4 waves', hits: 4, words: ['row_number()', 'desc'], secs: 60, make: (r) => ({ blocks: unsorted(r, 4, 4) }) },
  { ...LAWS[1], cols: 5, rows: 5, look: 'color', goal: 'Rarest color first, 5 waves', hits: 5, words: ['count(*)', 'with', 'dense_rank()'], secs: 90, make: (r) => { const cs = mix(r, COLORS), bag = mix(r, [2, 3, 4, 6, 10].flatMap((n, i) => Array<string>(n).fill(cs[i]))); return { blocks: grid(r, 5, 5).map((b, i) => ({ ...b, color: bag[i] })) }; } },
];

// ---- the run ----
export const BOARDS = LEVELS.length, FRESH = 250, BARE = 'select id\nfrom blocks';
export interface Log { broke: number; casts: number; full: boolean }
export interface Style { points: number; notes: number }
/** Everything that adds up to one cast's points. `before` is the score going in, so late bonuses can be added at any time. */
export interface Cast { sql: string; before: number; broke: number; chain: number; base: number; times: number; full: boolean; clear: boolean; note: string; earned: string[]; idle: string[]; fresh: string[]; tomorrow?: { broke: number; points: number; why: string }; style?: Style }
/** stage 'learn' is the tutorial: a miss puts the board back, and nothing scores. `taught`: this player came through it. */
export interface State { v: 6; seed: string; stage: 'learn' | 'play'; taught: boolean; n: number; casts: number; max: number; hits: number; size: number; left: Block[]; extra: Row[]; score: number; sql: string; phase: 'write' | 'over' | 'done'; log: Log[]; last?: Cast }
export const lessonOf = (s: State) => (s.stage === 'learn' ? LESSONS[s.n - 1] : undefined), levelOf = (s: State) => LEVELS[(s.stage === 'learn' ? 1 : s.n) - 1];
export const lawOf = (s: State): Law => { const l = lessonOf(s); return l ? { ...l.law, columns: l.columns, falls: l.falls } : levelOf(s); };
export function freshBoard(seed: string, n: number, day: 'today' | 'tomorrow' = 'today') { const lv = LEVELS[n - 1], d = lv.make(makeRng(`${seed}:board:${n}${day === 'today' ? '' : ':tomorrow'}`)), left = settle(lv, d.blocks); return { left, extra: d.extra ?? [], hits: lv.hits, size: left.length }; }
export const lessonBoard = (seed: string, n: number) => { const l = LESSONS[n - 1], left = l.blocks(makeRng(`${seed}:learn:${n}`)); return { left, extra: [] as Row[], hits: l.hits, size: left.length }; };
export const startOf = (s: State) => lessonOf(s)?.start ?? (s.taught && s.n === 1 ? 'select\n    id,\n    __ as wave\nfrom blocks' : BARE);
const open = (s: State, stage: State['stage'], n: number): State => { const t: State = { ...s, stage, n, casts: 0, max: CASTS, ...(stage === 'learn' ? lessonBoard(s.seed, n) : freshBoard(s.seed, n)), phase: 'write', last: undefined }; return { ...t, sql: startOf(t) }; };
export const newGame = (seed: string, learn = false): State => open({ v: 6, seed, stage: 'play', taught: learn, n: 1, casts: 0, max: CASTS, hits: 0, size: 0, left: [], extra: [], score: 0, sql: '', phase: 'write', log: [] }, learn ? 'learn' : 'play', 1);
export const skipLearning = (s: State): State => (s.stage === 'learn' ? open({ ...s, taught: false }, 'play', 1) : s);
export function restore(x: unknown): State | undefined { const s = x as State; return s?.v === 6 && typeof s.seed === 'string' && !!(s.stage === 'learn' ? LESSONS : LEVELS)[s.n - 1] && [s.left, s.extra, s.log].every(Array.isArray) && typeof s.sql === 'string' && (!s.last || Array.isArray(s.last.earned)) ? s : undefined; }
/** One try in the tutorial: either done, or the board comes back and a sentence says why. */
export function attempt(s: State, k: Strike): { state: State; say: string } { const l = lessonOf(s)!, kept = l.keep ? s.left.filter(l.keep) : [], won = k.left.length === kept.length && k.left.every((b) => kept.some((x) => x.id === b.id)), t = { ...s, casts: s.casts + 1 }; return won ? { state: { ...t, left: k.left, phase: 'over' }, say: l.done } : { state: t, say: l.miss(s.left, k) }; }
export const mainPoints = (c: Cast) => Math.round(c.base * multOf(c.earned) * c.times);
export const pointsOf = (c: Cast) => mainPoints(c) + c.fresh.length * FRESH + (c.tomorrow?.points ?? 0) + (c.style?.points ?? 0);
const tally = (s: State, last: Cast): State => ({ ...s, last, score: last.before + pointsOf(last) });
export function cast(s: State, k: Strike): State {
  if (s.phase !== 'write' || !k.broke) return s; /* a try that breaks nothing is free */ const casts = s.casts + 1, clear = !k.left.length, over = clear || casts >= s.max, full = clear && casts === 1;
  return tally({ ...s, casts, left: k.left, phase: over ? 'over' : 'write', log: over ? [...s.log, { broke: s.size - k.left.length, casts, full }] : s.log }, { sql: s.sql, before: s.score, broke: k.broke, chain: k.chain, base: k.points, times: clear ? s.max - casts + 1 : 1, full, clear, note: k.note, earned: [], idle: [], fresh: [] });
}
/** Techniques that did the work. `known` is what the player had already found in any game. */
export const credit = (s: State, v: { earned: string[]; idle: string[] }, known: string[]): State => (s.last ? tally(s, { ...s.last, ...v, fresh: v.earned.filter((t) => !known.includes(t)) }) : s);
/** The query that cleared today, run once on a full board it has never seen. */
export function replay(s: State, k: Strike | string): State {
  if (!s.last?.clear) return s; const broke = typeof k === 'string' ? 0 : k.broke, points = typeof k === 'string' ? 0 : Math.round(k.points * multOf(s.last.earned));
  return tally(s, { ...s.last, tomorrow: { broke, points, why: broke === s.size ? '' : whyNot(s.last.sql, k, !s.last.full) } });
}
function whyNot(sql: string, k: Strike | string, worn: boolean): string {
  const typed = [...new Set([...sql.matchAll(/'([^']*)'|\b(\d{2,})\b/g)].map((m) => m[1] ?? m[2]))].slice(0, 4), said = typed.length ? `${typed.join(', ')} only fit the first board. ` : '';
  return said + (typeof k === 'string' ? k : k.note || (worn ? 'A full board needs more waves' : `${k.left.length} left`));
}
/** What the one-shot would have paid on this board, before discovery, tomorrow and style. */
export const worth = (s: State, k: Strike) => Math.round(k.points * multOf(levelOf(s).uses) * s.max);
/** The first one-shot of a game and new techniques get the full show. */
export const grand = (s: State) => !!s.last && (s.last.fresh.length > 0 || (s.last.full && s.log.filter((l) => l.full).length <= 1));
const wordsIn = (sql: string) => (sql.replace(/--[^\n]*/g, '').match(/[\w']+/g) ?? []).length;
/** Clean SQLFluff style adds up to half of the cast again. Longer queries are harder to keep clean, so they pay more. */
export const styled = (s: State, notes: number): State => (s.last ? tally(s, { ...s.last, style: { notes, points: notes ? 0 : Math.round(mainPoints(s.last) * Math.min(0.5, Math.max(0, wordsIn(s.last.sql) - 4) / 80)) } }) : s);
export const next = (s: State): State => (s.phase !== 'over' ? s : s.stage === 'learn' ? (s.n < LESSONS.length ? open(s, 'learn', s.n + 1) : open(s, 'play', 1)) : s.n >= BOARDS ? { ...s, phase: 'done' } : open(s, 'play', s.n + 1));
export const progress = (s: State) => ({ round: s.n, rounds: s.stage === 'learn' ? LESSONS.length : BOARDS, score: s.score, secondsLeft: s.phase === 'done' ? 0 : s.stage === 'learn' ? (LESSONS.length - s.n + 1) * 12 : Math.max(5, LEVELS.slice(s.n - (s.phase === 'over' ? 0 : 1)).reduce((a, l) => a + l.secs, 0)) });
export function result(s: State) {
  const size = (i: number) => LEVELS[i].cols * LEVELS[i].rows, clear = s.log.filter((l, i) => l.broke === size(i)).length, one = s.log.filter((l) => l.full).length;
  return { score: s.score, won: clear === BOARDS, headline: `${clear} of ${BOARDS} boards cleared${one ? `, ${one} on the first try` : ''}.`, learned: s.log.map((l, i) => ({ concept: LEVELS[i].concept, label: LEVELS[i].label, clean: l.broke === size(i), ...(l.broke === size(i) ? {} : { tip: LEVELS[i].tip }) })), grid: s.log.map((l, i) => (l.full ? '█' : l.broke === size(i) ? '▓' : l.broke >= size(i) / 2 ? '▒' : '░')).join('') };
}
