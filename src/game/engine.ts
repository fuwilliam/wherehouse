// Wherehouse, the rules. The table is boxes on a warehouse floor. A query picks boxes, and Run loads them on a truck:
// one row after another, or at the same time when they share a number in a column called hour.
import { makeRng, type Rng } from '../contract'; import { tableSql, type Result, type Row } from '../sql'; import { TECH } from './techniques'; import { BLANK, clause, toBlank, type Edit } from './edit';
export interface Box { id: number; lane: number; level: number; color: string; weight: number; place: number } // place: a number someone wrote on the box, 0 if nobody did
/** Money. Every box pays, every truck and every hour of loading costs. */
export const PAY = 20, TRUCK = 50, HOUR = 5, NEW = 25, TRUCKS = 4, COLORS = ['red', 'blue', 'gold', 'mint', 'pink'];
export type Spot = [x: number, y: number];
export interface Law {
  id: string; one: string; others?: string[]; simple: string[]; uses: string[]; how: string; ideas: string[];
  /** Which of these boxes can go on, given what is already in the truck, one entry per hour. */
  fits: (truck: Box[][], step: Box[]) => Box[];
  why: (truck: Box[][], step: Box[], b: Box) => string;
  /** Boxes that must not ship today. One that's picked anyway goes back and wastes its lane's hour. */
  stay?: (b: Box) => boolean; stays?: string;
  /** Where a box lands, in truck cells. */
  spot: (truck: Box[][], step: Box[], b: Box, width: number) => Spot;
}
export interface Step { tried: Box[]; on: Box[]; back: Box[]; floor: Box[] }
export interface Trip { steps: Step[]; floor: Box[]; loaded: number; missed: number; note: string; worth: number } // steps: one per hour. missed: hours after the truck left

export function mix<T>(r: Rng, xs: readonly T[]): T[] { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const some = (r: Rng, n: number, from: number, to: number) => mix(r, Array.from({ length: to - from + 1 }, (_, i) => from + i)).slice(0, n);
/** Boxes in stacks. Same weight and color unless the board is about them. */
const stack = (r: Rng, lanes: number, high: number): Box[] => { const id = some(r, lanes * high, 10, 99); return id.map((x, i) => ({ id: x, lane: 1 + Math.floor(i / high), level: 1 + (i % high), color: 'blue', weight: 20, place: 0 })); };
/** Different weights, and no lane already sorted. */
const weighed = (r: Rng, lanes: number, high: number): Box[] => { for (;;) { const w = some(r, lanes * high, 11, 98), g = stack(r, lanes, high).map((b, i) => ({ ...b, weight: w[i] })); if (Array.from({ length: lanes }, (_, l) => g.filter((b) => b.lane === l + 1).map((b) => b.weight)).every((ws) => { const m = ws.indexOf(Math.max(...ws)); return m > 0 && m < high - 1 || high < 3; })) return g; } };
export const settle = (floor: Box[]): Box[] => { const n: Record<number, number> = {}; return [...floor].sort((a, b) => a.level - b.level).map((b) => ({ ...b, level: (n[b.lane] = (n[b.lane] ?? 0) + 1) })); };

const under = (truck: Box[][], lane: number) => truck.flat().filter((b) => b.lane === lane), laneSpot: Law['spot'] = (truck, step, b) => [b.lane - 1, under(truck, b.lane).length + step.filter((x) => x.lane === b.lane).indexOf(b)];
const none = { others: [], simple: [], uses: [], how: '', ideas: [] };
/** Anything goes on. */
const ANY: Law = { ...none, id: 'any', one: 'select *\nfrom boxes', fits: (_t, step) => step, why: () => '', spot: laneSpot };
/** Every lane fills its own stack in the truck, one box per hour, and a heavy box crushes a lighter one below it. */
export const LANES: Law = {
  id: 'lanes', uses: ['rank'], one: 'select\n    *,\n    row_number() over (partition by lane order by weight desc) as hour\nfrom boxes', simple: ['select *\nfrom boxes\norder by weight desc'], others: ['select b.id, count(*) as hour from boxes as b inner join boxes as h on b.lane = h.lane and h.weight >= b.weight group by b.id'],
  how: '`partition by lane` starts a new count in every lane. `order by weight desc` starts at the heaviest.', ideas: ['`order by weight desc` puts the heaviest first', 'Run it again for the next truck'],
  fits: (truck, step) => { const used = new Set<number>(); return step.filter((b) => { const top = under(truck, b.lane).at(-1); if (used.has(b.lane) || (top && top.weight < b.weight)) return false; used.add(b.lane); return true; }); },
  why: (truck, _step, b) => { const top = under(truck, b.lane).at(-1); return top && top.weight < b.weight ? `${b.weight} kg would crush ${top.weight} kg` : 'One box per lane per hour'; }, spot: laneSpot,
};
/** Each hour loads one pallet: one color, and never wider than the pallet below it. */
export const PALLETS: Law = {
  id: 'pallets', uses: ['group'], one: 'select color\nfrom boxes\ngroup by color\norder by count(*) desc', simple: ['red', 'blue', 'gold', 'mint', 'pink'].map((c) => `select color\nfrom boxes\nwhere color = '${c}'`), others: ['with sizes as (select id, color, count(*) over (partition by color) as n from boxes) select id, dense_rank() over (order by n desc) as hour from sizes'],
  how: '`group by color` returns one row per color, and a row with a color picks every box of that color. `order by count(*) desc` puts the widest pallet first.',
  ideas: ['`select color` picks whole colors, one pallet per row', '`group by color` returns every color once', '`order by count(*) desc` puts the widest first'],
  fits: (truck, step) => (new Set(step.map((b) => b.color)).size > 1 || step.length > (truck.filter((t) => t.length).at(-1)?.length ?? Infinity) ? [] : step),
  why: (truck, step) => { const last = truck.filter((t) => t.length).at(-1); return new Set(step.map((b) => b.color)).size > 1 ? 'One color per pallet' : `${step.length} ${step[0].color} won't fit on ${last?.length} ${last?.[0].color}`; },
  spot: (truck, step, b, width) => [(width - step.length) / 2 + step.indexOf(b), truck.filter((t) => t.length).length],
};

/** When each box is loaded, or a few words about why the result can't be used. A row without an id picks every box it describes. */
export function plan(res: Result, floor: Box[]): Map<number, number> | string {
  const has = (c: string) => res.columns.includes(c), keys = has('id') ? ['id'] : ['color', 'lane', 'weight'].filter(has); if (!keys.length) return 'No boxes in the result'; if (!res.rows.length) return 'No rows';
  const say = (x: Row | Box) => keys.map((c) => String((x as unknown as Row)[c])).join('|'), at = new Map<string, number[]>(), out = new Map<number, number>(), seen = new Set<string>(); floor.forEach((b) => at.set(say(b), [...(at.get(say(b)) ?? []), b.id]));
  for (const x of res.rows) { const k = say(x), hit = at.get(k); if (!hit) continue; if (has('hour')) { const w = x.hour; if (w === null) return 'Some boxes have no hour'; if (typeof w !== 'number' || !Number.isInteger(w)) return 'hour must be a whole number'; for (const id of hit) if (!out.has(id) || w < out.get(id)!) out.set(id, w); } else if (!seen.has(k)) { seen.add(k); hit.forEach((id) => out.set(id, seen.size)); } }
  return out.size ? out : 'No rows';
}
/** One truck. It leaves after `limit` hours. Whatever doesn't fit stays on the floor. */
export function trip(law: Law, start: Box[], when: Map<number, number>, limit: number): Trip {
  const order = [...new Set(when.values())].sort((a, b) => a - b), truck: Box[][] = [], steps: Step[] = [], ids = [...when.keys()]; let floor = start, note = '';
  for (const n of order.slice(0, limit)) { const at = new Map(floor.map((b) => [b.id, b])), tried = ids.filter((id) => when.get(id) === n).map((id) => at.get(id)!).filter(Boolean); if (!tried.length) continue; const on = law.fits(truck, law.stay ? tried.filter((b) => !law.stay!(b)) : tried), back = tried.filter((b) => !on.includes(b)); if (back.length && !note) note = law.stay?.(back[0]) ? law.stays! : law.why(on.length ? [...truck, on] : truck, tried, back[0]); truck.push(on); floor = settle(floor.filter((b) => !on.includes(b))); steps.push({ tried, on, back, floor }); }
  const loaded = start.length - floor.length; return { steps, floor, loaded, missed: Math.max(0, order.length - limit), note, worth: loaded && loaded * PAY - steps.length * HOUR };
}
export const floorSql = (floor: Box[]) => tableSql('boxes', { id: 'integer', lane: 'integer', color: 'varchar', weight: 'integer', place: 'integer' }, floor as unknown as Row[]);

// ---- boards ----
export type Show = 'plain' | 'color' | 'weight' | 'both' | 'place';
export interface Shape { story: string; lanes: number; high: number; width: number; tall: number; show: Show; goal: string; columns: string[]; limit: number } // width, tall: the truck, in boxes
/** The next bit of the query, offered after a miss. It leaves a blank for the player to fill in. */
export interface Piece { label: string; edit: (sql: string) => Edit }
/** One small board that teaches one thing. Nothing is paid here, and a miss puts the boxes back. `tip` appears after the first miss and stays. */
export interface Lesson extends Shape { law: Law; ghost?: string; one: string; piece: (sql: string) => Piece; tip?: string; timed?: boolean; stay?: (b: Box) => boolean; miss: (k: Trip) => string; deal: (r: Rng) => Box[] }
export interface Level extends Shape, Law { words: string[]; deal: (r: Rng) => Box[] }
/** A day is a few small boards, if it brings something new, and then the full floor. The tutorial is a day without one. */
export interface Day { name: string; small: Lesson[]; main?: Level }

const PLAIN = 'select *\nfrom boxes', usable = (sql: string) => (/\bfrom\s+boxes\b/i.test(sql) ? sql.trim().replace(/;$/, '') : PLAIN);
/** Puts an hour column into the select list, or swaps the one that's there. */
export function hourBy(sql: string, what: string): Edit {
  let q = usable(sql); if (!/^\s*select\b/i.test(q)) q = `select *\n${q}`; const old = /\bas\s+hour\b/i.exec(q), text = `${what} as hour`;
  if (old) { let i = old.index - 1, deep = 0; for (; i > 0; i--) { const c = q[i]; if (c === ')') deep++; else if (c === '(') deep--; else if (!deep && (c === ',' || /select$/i.test(q.slice(0, i)))) break; } const keep = q.slice(0, q[i] === ',' ? i + 1 : i); q = `${keep} ${text}${q.slice(old.index + old[0].length)}`; }
  else { const i = q.search(/\s+from\b/i); q = `${q.slice(0, i)}, ${text}${q.slice(i)}`; }
  return toBlank(q, 0);
}
const NUMBER = `row_number() over (order by ${BLANK})`, number: Piece = { label: 'row_number()', edit: (q) => hourBy(q, NUMBER) };
const boxes = { width: 3, tall: 2, lanes: 3, high: 2 }, left = (k: Trip, limit = 0) => `${k.floor.length} left${k.missed ? `, the truck left after ${limit} hour${limit === 1 ? '' : 's'}` : ''}`;
export const TUTORIAL: Lesson[] = [
  { ...boxes, law: ANY, show: 'plain', story: "The warehouse app crashed. The data warehouse didn't.", goal: 'Load everything', columns: [], limit: 99, ghost: 'select * from boxes', one: PLAIN, piece: () => ({ label: 'from boxes', edit: () => toBlank(`select ${BLANK} from boxes`, 0) }), miss: left, deal: (r) => stack(r, 3, 2) },
  { ...boxes, law: ANY, show: 'color', story: 'A customer only wants the red ones.', goal: 'Load the red boxes', columns: ['color'], limit: 99, one: "select *\nfrom boxes\nwhere color = 'red'", piece: () => ({ label: 'where color =', edit: () => clause(PLAIN, `where color = '${BLANK}'`) }), stay: (b) => b.color !== 'red', miss: (k) => (k.steps.some((s) => s.on.some((b) => b.color !== 'red')) ? 'Blue got on' : `${k.floor.filter((b) => b.color === 'red').length} left`), deal: (r) => { const cs = mix(r, ['red', 'red', 'red', 'blue', 'blue', 'blue']); return stack(r, 3, 2).map((b, i) => ({ ...b, color: cs[i] })); } },
  { law: LANES, lanes: 1, high: 4, width: 1, tall: 4, show: 'weight', story: 'Yesterday someone put a fridge on top of a TV.', goal: 'Heaviest first', columns: ['weight'], limit: 99, one: 'select *\nfrom boxes\norder by weight desc', piece: (q) => (/order by weight\s*;?\s*$/i.test(q) ? { label: 'desc', edit: () => toBlank(`${q.trim().replace(/;$/, '')} desc`, 999) } : { label: 'order by', edit: () => toBlank(`${PLAIN}\norder by ${BLANK}`, 0) }), miss: (k) => k.note || left(k), deal: (r) => weighed(r, 1, 4) },
];
/** Loading at the same time: one shared number, then a number per lane, then making the numbers, then restarting them in every lane. */
export const TOGETHER: Lesson[] = [
  { law: LANES, lanes: 4, high: 1, width: 4, tall: 1, show: 'plain', story: 'Tuesday. Help arrived, one person per lane.', goal: 'Load all 4 in hour 1', columns: [], limit: 1, one: 'select\n    *,\n    1 as hour\nfrom boxes', tip: 'Boxes with the same `hour` load together.', piece: () => ({ label: 'as hour', edit: (q) => hourBy(q, BLANK) }), miss: (k) => left(k, 1), deal: (r) => stack(r, 4, 1) },
  { law: LANES, lanes: 2, high: 3, width: 2, tall: 3, show: 'place', story: 'Someone wrote numbers on these.', goal: 'Load both lanes by number', columns: ['lane', 'place'], limit: 3, one: 'select\n    *,\n    place as hour\nfrom boxes', tip: 'The number on the box is in the column `place`.', piece: () => ({ label: 'as hour', edit: (q) => hourBy(q, BLANK) }), miss: (k) => left(k, 3), deal: (r) => { const p = [...mix(r, [1, 2, 3]), ...mix(r, [1, 2, 3])]; return stack(r, 2, 3).map((b, i) => ({ ...b, place: p[i], weight: 90 - p[i] * 20 })); } },
  { law: LANES, lanes: 1, high: 4, width: 1, tall: 4, show: 'weight', story: 'Nobody wrote numbers on these.', goal: 'Number them, heaviest in hour 1', columns: ['weight'], limit: 99, timed: true, one: 'select\n    *,\n    row_number() over (order by weight desc) as hour\nfrom boxes', tip: '`row_number()` counts 1, 2, 3 in the order you give it.', piece: () => number, miss: (k) => k.note || left(k), deal: (r) => weighed(r, 1, 4) },
  { law: LANES, lanes: 3, high: 3, width: 3, tall: 3, show: 'weight', story: 'Three people, and only one of them is loading.', goal: 'Heaviest first, all lanes at once', columns: ['lane', 'weight'], limit: 3, one: LANES.one, tip: '`partition by lane` starts a new count in every lane.', piece: (q) => (/over\s*\(/i.test(q) && !/partition\s+by/i.test(q) ? { label: 'partition by', edit: () => toBlank(q.replace(/over\s*\(\s*/i, `over (partition by ${BLANK} `), 0) } : number), miss: (k) => k.note || left(k, 3), deal: (r) => weighed(r, 3, 3) },
];
const MONDAY: Level = { ...LANES, lanes: 4, high: 4, width: 4, tall: 4, show: 'weight', story: 'Monday. The app is still down.', goal: 'Heaviest first', columns: ['lane', 'weight'], limit: 6, words: ['order by', 'desc'], deal: (r) => weighed(r, 4, 4) };
/** Three dry boxes and two wet ones per lane. The lightest is always dry, so counting the wet ones too makes the truck leave without it. */
const WET: Level = { ...LANES, id: 'wet', lanes: 4, high: 5, width: 4, tall: 3, show: 'both', story: 'Tuesday. It rained on the red boxes.', goal: 'Heaviest first, leave the red ones', columns: ['lane', 'weight', 'color'], limit: 4, words: ['where', 'order by', 'desc', 'row_number()', 'partition by'], stay: (b) => b.color === 'red', stays: 'Red boxes stay here',
  one: "select\n    *,\n    row_number() over (partition by lane order by weight desc) as hour\nfrom boxes\nwhere color <> 'red'", simple: ["select *\nfrom boxes\nwhere color <> 'red'\norder by weight desc"], others: ["select b.id, count(*) as hour from boxes as b inner join boxes as h on b.lane = h.lane and h.weight >= b.weight where b.color = 'brown' and h.color = 'brown' group by b.id"],
  how: '`where` drops the red boxes before `row_number()` starts counting.', ideas: ["`where color <> 'red'` leaves the red ones out", '`row_number() over (partition by lane ...)` loads every lane at once', 'Both fit in one query, with `where` after `from boxes`'],
  deal: (r) => { const g = weighed(r, 4, 5), wet = new Set<Box>(); for (let l = 1; l <= 4; l++) mix(r, g.filter((b) => b.lane === l).sort((a, b) => b.weight - a.weight).slice(0, 4)).slice(0, 2).forEach((b) => wet.add(b)); return g.map((b) => ({ ...b, color: wet.has(b) ? 'red' : 'brown' })); } };
/** Rules that work but aren't in the week yet. */
export const LATER: Level[] = [{ ...PALLETS, lanes: 5, high: 4, width: 7, tall: 5, show: 'color', story: 'Everything goes on pallets.', goal: 'Widest pallet first', columns: ['color'], limit: 6, words: ['where', 'group by', 'order by', 'count(*)', 'desc'], deal: (r) => { const cs = mix(r, COLORS), bag = mix(r, [7, 5, 4, 3, 1].flatMap((n, i) => Array<string>(n).fill(cs[i]))); return stack(r, 5, 4).map((b, i) => ({ ...b, color: bag[i] })); } }];
export const DAYS: Day[] = [{ name: 'Tutorial', small: TUTORIAL }, { name: 'Monday', small: [], main: MONDAY }, { name: 'Tuesday', small: TOGETHER, main: WET }];
export const BOARDS = DAYS.length - 1, LEVELS: Level[] = [...DAYS.flatMap((d) => d.main ?? []), ...LATER];

// ---- the run ----
export interface Log { loaded: number; size: number; trucks: number; time: number; stars: number; used: string[] }
export interface Bonus { boxes: number; money: number; why: string }
/** Where the player is: day `n` (0 is the tutorial), small board `part`, or the full floor when `part` is past the last one. `sent` trucks have left, `time` is hours spent loading. */
export interface State { v: 8; seed: string; n: number; part: number; sent: number; time: number; size: number; floor: Box[]; before: number; score: number; sql: string; prev: string; phase: 'write' | 'over' | 'done'; log: Log[]; used: string[]; idle: string[]; fresh: string[]; tomorrow?: Bonus; style?: { notes: number; money: number }; last?: string }
export const lessonOf = (s: State): Lesson | undefined => DAYS[s.n]?.small[s.part], levelOf = (s: State): Level => LEVELS[Math.max(1, s.n) - 1] ?? LEVELS[0], lawOf = (s: State): Law => lessonOf(s)?.law ?? levelOf(s), shapeOf = (s: State): Shape => lessonOf(s) ?? levelOf(s);
export const deal = (seed: string, n: number, day = '') => settle(LEVELS[n - 1].deal(makeRng(`${seed}:board:${n}${day}`))), smallDeal = (seed: string, n: number, part: number) => settle(DAYS[n].small[part].deal(makeRng(`${seed}:small:${n}:${part}`)));
/** Boxes that still have to go. */
export const waiting = (s: State): Box[] => { const l = lawOf(s); return l.stay ? s.floor.filter((b) => !l.stay!(b)) : s.floor; };
const open = (s: State, n: number, part: number): State => { const floor = DAYS[n].small[part] ? smallDeal(s.seed, n, part) : deal(s.seed, n), o = { ...s, n, part, floor, size: floor.length, sent: 0, time: 0, before: s.score, sql: '', phase: 'write', used: [], idle: [], fresh: [], tomorrow: undefined, style: undefined, last: undefined } as State; return { ...o, size: waiting(o).length }; };
export const newGame = (seed: string, learn = false): State => open({ v: 8, seed, n: 1, part: 0, sent: 0, time: 0, size: 0, floor: [], before: 0, score: 0, sql: '', prev: '', phase: 'write', log: [], used: [], idle: [], fresh: [] }, learn ? 0 : 1, 0);
/** Straight to the full floor of the day, or to Monday from the tutorial. */
export const skipSmall = (s: State): State => (!lessonOf(s) ? s : s.n ? open(s, s.n, DAYS[s.n].small.length) : open(s, 1, 0));
export function restore(x: unknown): State | undefined { const s = x as State; return s?.v === 8 && typeof s.seed === 'string' && !!DAYS[s.n] && (!!DAYS[s.n].small[s.part] || (s.n > 0 && s.part === DAYS[s.n].small.length)) && [s.floor, s.log, s.used, s.idle, s.fresh].every(Array.isArray) && typeof s.sql === 'string' && typeof s.prev === 'string' ? s : undefined; }
/** One truck on a small board: either right, or the boxes come back off and a few words say why. */
export function attempt(s: State, k: Trip): { state: State; miss: string } { const l = lessonOf(s)!, keep = l.stay ? s.floor.filter(l.stay).length : 0, ok = k.floor.length === keep && (!l.stay || k.floor.every(l.stay)); return ok ? { state: { ...s, floor: k.floor, phase: 'over', prev: s.sql }, miss: '' } : { state: { ...s, prev: s.sql }, miss: l.miss(k) }; }

export interface Receipt { boxes: number; trucks: number; hours: number; fresh: number; style: number; total: number }
/** Today's money. What the night made comes on top, see `tomorrow`. */
export function receipt(s: State): Receipt { const got = s.size - waiting(s).length, r = { boxes: got * PAY, trucks: -s.sent * TRUCK, hours: -s.time * HOUR, fresh: s.fresh.length * NEW, style: s.style?.money ?? 0 }; return { ...r, total: Object.values(r).reduce((a, x) => a + x, 0) }; }
const tally = (s: State): State => ({ ...s, score: s.before + receipt(s).total + (s.tomorrow?.money ?? 0) });
/** A truck with nothing on it never leaves, so it costs nothing. */
export function send(s: State, k: Trip): State { if (s.phase !== 'write' || !k.loaded) return s; const sent = s.sent + 1, t = { ...s, sent, time: s.time + k.steps.length, floor: k.floor, last: s.sql, prev: s.sql }; return tally({ ...t, phase: !waiting(t).length || sent >= TRUCKS ? 'over' : 'write' }); }
/** Techniques that did real work. `known` was found in earlier games. New ones pay from Tuesday on. */
export const credit = (s: State, v: { earned: string[]; idle: string[] }, known: string[]): State => tally({ ...s, used: [...new Set([...s.used, ...v.earned])], idle: v.idle, fresh: s.n > 1 ? [...new Set([...s.fresh, ...v.earned.filter((t) => !known.includes(t))])] : s.fresh });
/** From Tuesday on, the day's last query runs again overnight, with one truck, on boxes it has never seen. */
export const nightly = (s: State) => s.phase === 'over' && s.n > 1 && !lessonOf(s) && !!s.last && !s.tomorrow;
export function tomorrow(s: State, k: Trip | string): State { if (typeof k === 'string') return tally({ ...s, tomorrow: { boxes: 0, money: 0, why: k } }); const typed = [...new Set([...(s.last ?? '').matchAll(/'([^']*)'|\b(\d{2,})\b/g)].map((m) => m[1] ?? m[2]))].slice(0, 3); return tally({ ...s, tomorrow: { boxes: k.loaded, money: k.loaded ? k.worth - TRUCK : 0, why: k.loaded < s.size ? (typed.length ? `Only looked for ${typed.join(', ')}` : k.note) : '' } }); }
const words = (sql: string) => (sql.replace(/--[^\n]*/g, '').match(/[\w']+/g) ?? []).length;
export const styled = (s: State, notes: number): State => (s.n > 1 && s.last ? tally({ ...s, style: { notes, money: notes ? 0 : Math.min(40, words(s.last) * 2) } }) : s);
/** One customer per day, going by what really happened: how many trucks it took, or how much never left. */
const REVIEWS: Record<'one' | 'two' | 'three' | 'four' | 'half' | 'few', [stars: number, texts: string[]]> = {
  one: [5, ['Came a day early.', 'I was still putting my card away.', 'Driver was gone before I found my shoes.', 'Ordered at noon. It was noon.', 'My last shop built a lakehouse. It flooded.']],
  two: [4, ['Good. Would buy another couch.', 'On time. Nothing to complain about, sadly.', 'The second truck had my stuff.', 'Here by dinner.', 'Well packed. The cat got the box.']],
  three: [3, ['Two trucks went past. The third one was mine.', 'It came. Eventually.', 'I had lunch while waiting. Then dinner.', 'My neighbor got theirs first. She told me.', 'Worth the wait, says my husband.']],
  four: [2, ['Came on the last truck of the day.', 'I had already bought another one.', 'It arrived. So did winter.', 'Fourth truck. I counted.', 'The driver and I are both tired.']],
  half: [2, ['Got half my order.', "The shelf came. The screws didn't.", 'Left join, left out my lamp.', 'Left shoe is great.', "It's a table with two legs."]],
  few: [1, ['I got a box. One.', 'The truck was mostly air.', 'I now sit on the packaging.', 'The tracking page is still loading. So am I.', 'I made the lamp myself.']],
};
export function review(s: State): { stars: number; text: string } { const got = 1 - waiting(s).length / s.size, how = got === 1 ? (['one', 'two', 'three', 'four'] as const)[Math.min(4, s.sent) - 1] : got >= 0.5 ? 'half' : 'few', [stars, texts] = REVIEWS[how]; return { stars, text: mix(makeRng(`${s.seed}:review:${how}`), texts)[(s.n - 1) % 5] }; }
/** What the best single truck would have made today. */
export const best = (s: State, k: Trip) => s.size * PAY - TRUCK - k.steps.length * HOUR;
export const next = (s: State): State => { if (s.phase !== 'over') return s; const l = DAYS[s.n].small.length; if (s.part < l) return s.part + 1 < l || s.n ? open(s, s.n, s.part + 1) : open(s, 1, 0); const t = { ...s, log: [...s.log, { loaded: s.size - waiting(s).length, size: s.size, trucks: s.sent, time: s.time, stars: review(s).stars, used: s.used }] }; return s.n >= BOARDS ? { ...t, phase: 'done' } : open(t, s.n + 1, 0); };
export const progress = (s: State) => ({ round: s.n, rounds: BOARDS, score: s.score });
/** One true reason to go again: the day that went worst, and that one truck was enough. */
export function again(log: Log[]): string { const short = log.findIndex((l) => l.loaded < l.size); if (short >= 0) { const l = log[short], n = l.size - l.loaded; return `${DAYS[short + 1].name} left ${n} box${n === 1 ? '' : 'es'} behind. All ${l.size} fit in 1 truck.`; } const most = Math.max(...log.map((l) => l.trucks)), i = log.findIndex((l) => l.trucks === most); return most > 1 ? `${DAYS[i + 1].name} took ${most} trucks. It can be done in 1.` : 'Every day went out in 1 truck.'; }
export function result(s: State) {
  const all = s.log.every((l) => l.loaded === l.size), stars = s.log.reduce((a, l) => a + l.stars, 0) / s.log.length, saved = s.log.reduce((a, l) => a + Math.max(0, l.loaded - l.time), 0), used = [...new Set(s.log.flatMap((l) => l.used))], good = all && stars >= 4;
  return { score: s.score, won: good, headline: `${+stars.toFixed(1)} star${stars === 1 ? '' : 's'}, ${saved} hour${saved === 1 ? '' : 's'} saved. The app is back up. ${good ? 'Nobody wants it.' : "Everyone's relieved."}`, again: again(s.log), learned: used.map((t) => ({ concept: t, label: TECH[t].name })), grid: s.log.map((l) => (l.loaded < l.size ? '░' : l.trucks === 1 ? '█' : '▓')).join('') };
}
