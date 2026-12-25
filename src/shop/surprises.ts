// What goes wrong with the data from the second week on. Each surprise stays possible once it has shown up, so a query that handled everything last week has something new to learn.
// Some are dirt: what's written down is wrong and the truth isn't. The others are new rules for orders. Two new ones a week, until all have been seen.
import { makeRng, pick, type Rng } from '../contract'; import type { State } from './engine'; import { spoiledBy, surely } from './clean'; import { JOB, RAIL, plural, type Skill } from './jobs'; import { WORDS } from './plan'; import type { Slip } from './judge'; import { deep, int, mix, type Box, type Cast, type Hold, type Order, type Sale, type World } from './world';
export interface Surprise { id: string; /** What to tell the player the morning it matters, after the machines ran. */ news: string; /** A nudge for someone who's stuck. */ help: string; /** The slips it matters for. */ slips: number[] }
/** Surprises in the orders and the stock, and in the sales. */
export const IN_ORDERS = ['typed', 'cancelled', 'sticker', 'pair', 'broken', 'holds', 'changed'], IN_SALES = ['copied', 'named', 'tests', 'blank'], /** These belong to one slip each. */ MARKS = ['sticker', 'pair', 'changed'];
/** What today's surprises did. Kept in the saved game, because the tables are made from it. */
export interface Trouble { ids: string[]; /** The one that's new today. */ fresh?: string; /** Picks which sales are written down wrong. */ salt: number; broken: number[]; held: Hold[]; /** Orders in the table that no slip asks for anymore: cancelled ones and older versions. */ rows: Order[] }

// ---- which ones, on which day
/** The order in which they show up in this warehouse. Each week has one for the orders, and one for the sales as long as there are any. */
export function orderOf(base: string): string[] { const r = makeRng(`${base}:surprises`), a = mix(r, IN_ORDERS), b = mix(r, IN_SALES), out: string[] = []; for (let i = 0; a.length; i++) { const two = [a.shift()!, b.shift() ?? a.shift()].filter((x): x is string => !!x); out.push(...(i && r() < 0.5 ? two.reverse() : two)); } return out; }
/** Today's surprises. `had` are the ones from before this week. The same however often a week is played. */
export function plannedOn(base: string, week: number, day: number, had: string[]): { fresh?: string; ids: string[]; met: string[] } {
  if (week < 2 || !day) return { ids: [], met: had }; const r = makeRng(`${base}:surprises:${week}`), [a, b] = orderOf(base).filter((x) => !had.includes(x)), /* on Monday nobody asks about sales */ early = int(r, 1, 2), one = IN_SALES.includes(a) ? 2 : early, two = int(r, 3, 4);
  const fresh = day === one ? a : day === two ? b : undefined, before = [...had, ...(a && day > one ? [a] : []), ...(b && day > two ? [b] : [])], q = makeRng(`${base}:surprises:${week}:${day}`), n = fresh ? int(q, 0, 1) : before.length > 8 ? int(q, 2, 3) : int(q, 1, 2), ids = fresh ? [fresh] : [];
  for (const x of mix(q, day > 1 ? before : before.filter((y) => IN_ORDERS.includes(y)))) { if (ids.length >= n + (fresh ? 1 : 0)) break; /* the slips have to stay readable */ if (MARKS.includes(x) && ids.filter((y) => MARKS.includes(y)).length > 1) continue; ids.push(x); }
  return { fresh, ids, met: fresh ? [...before, fresh] : before };
}

// ---- the orders
/** Someone types an item by hand. */
const typedBy = (r: Rng, x: string) => pick(r, [x.toUpperCase(), x[0].toUpperCase() + x.slice(1), ` ${x}`, `${x} `, `${x[0].toUpperCase()}${x.slice(1)} `]);
/** Slips that ask for something in a new way. Returns the ones that have to be there in the morning, or nothing if it can't be done with these. */
export function mark(r: Rng, ids: string[], slips: Slip[], twins: Slip[], stock: Box[], k: number): Slip[] | undefined {
  const plain = mix(r, slips.filter((x) => x.job === 'order')), marked: Slip[] = [], of = (i: string) => stock.filter((b) => b.item === i);
  if (ids.includes('sticker')) {
    let done = false; for (const x of plain) { if (done || twins.includes(x)) continue; const [l] = x.args.lines!, all = of(l.item), ways = [all, [...all].sort((a, b) => a.tag - b.tag), [...all].sort((a, b) => (a.arrived < b.arrived ? -1 : 1))];
      for (const c of mix(r, [...new Set(all.flatMap((b) => b.sticker ?? []))])) { const n = all.filter((b) => b.sticker === c).length, qty = n > 2 ? n - 1 : n; if (qty < 2 || ways.some((xs) => xs.slice(0, qty).every((b) => b.sticker === c))) continue; x.args.lines = [{ item: l.item, qty, sticker: c }]; marked.push(x); done = true; break; } } if (!done) return;
  }
  if (ids.includes('pair')) { const x = plain.find((y) => !marked.includes(y)); if (!x) return; const [l] = x.args.lines!, twin = twins.includes(x), more = int(r, k, 2 * k), qty = 2 * (twin || of(l.item).length <= 2 * more + k ? k : more); x.args.lines = [{ item: l.item, qty, unit: 'pair' }]; marked.push(x); }
  if (ids.includes('changed')) { const x = plain.find((y) => !marked.includes(y)); if (!x) return; x.args.changed = true; marked.push(x); }
  if (ids.includes('typed')) { const own = mix(r, slips.filter((x) => RAIL.includes(x.job) && x.job !== 'again')); if (!own.length) return; own.forEach((x, i) => { if (i && r() < 0.4) return; x.args.lines = x.args.lines!.map((l) => ({ ...l, typed: typedBy(r, l.item) })); }); marked.push(own[0]); }
  return marked;
}
const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
/** A slip as rows in `orders`. `typed`: with the item as it was written down. */
export const rowsOf = (s: Slip, typed = false): Order[] => s.args.lines!.map((l) => ({ slip: s.args.slip!, customer: s.who, item: s.job === 'again' ? null : typed ? l.typed ?? l.item : l.item, qty: l.unit ? l.qty / 2 : l.qty, pay: s.pay, status: 'open', sticker: l.sticker ?? null, unit: l.unit ?? 'single', sent: clock(450 + ((s.args.slip! - 1) % 10) * 13 + (s.later ? 210 : 0) + (s.args.changed ? 95 : 0)) }));
/** The rest of the trouble, once it's clear who orders what. `need` is how many of each thing the orders take, `taken` are things another slip wants. */
export function cause(r: Rng, p: { fresh?: string; ids: string[] }, slips: Slip[], w: World, c: Cast, need: Map<string, number>, taken: Set<number>, strict: boolean): Trouble | undefined {
  const t: Trouble = { ids: p.ids, fresh: p.fresh, salt: 0, broken: [], held: [], rows: [] }, rail = slips.filter((x) => RAIL.includes(x.job)), here = rail.filter((x) => !x.later), free = mix(r, [...c.customers, ...c.newcomers].filter((x) => !rail.some((y) => y.who === x))), k = deep(w);
  // The ones a query would take first can't go out, whatever order it takes them in.
  for (const id of ['broken', 'holds']) if (p.ids.includes(id)) {
    if (!free.length) return; const out = (n: number) => t.broken.includes(n) || t.held.some((h) => h.tag === n), who = free.at(-1)!; let hit = false;
    for (const item of new Set(here.filter((x) => !x.args.lines![0].sticker).map((x) => x.args.lines![0].item))) {
      const all = w.stock.filter((b) => b.item === item && !out(b.tag)), first = [...new Set([[...all].sort((a, b) => (a.arrived < b.arrived ? -1 : 1))[0], [...all].sort((a, b) => a.tag - b.tag)[0], all[0]])], room = all.length - need.get(item)! - 1; if (room < 1 || taken.has(first[0].tag)) continue;
      const some = first.filter((b) => !taken.has(b.tag)).slice(0, room); if (some.length === first.length || !strict) hit = true; for (const b of some) if (id === 'broken') t.broken.push(b.tag); else t.held.push({ tag: b.tag, customer: who });
    } if (!hit) return;
  }
  const loose = (not: string[]) => mix(r, c.items.filter((i) => !not.includes(i) && w.stock.some((b) => b.item === i && !t.broken.includes(b.tag) && !t.held.some((h) => h.tag === b.tag)))), wanted = [...need.keys()];
  if (p.ids.includes('changed')) { const x = slips.find((y) => y.args.changed); if (!x) return; const [now] = rowsOf(x), since = (i: string) => w.stock.filter((b) => b.item === i && !t.broken.includes(b.tag) && !t.held.some((h) => h.tag === b.tag)).map((b) => b.arrived).sort()[0], /* something that has been here longer, so that it goes out too */ old = loose(wanted).find((i) => since(i) < since(x.args.lines![0].item)); if (!old) return; t.rows.push({ ...now, item: old, qty: int(r, 2, 3) * k, sticker: null, unit: 'single', sent: clock(400 + int(r, 0, 40)) }); }
  if (p.ids.includes('cancelled')) { const who = free[0], [item] = loose([...wanted, ...t.rows.map((o) => o.item!)]); if (!who || !item || (t.held.length && free.length < 2)) return; const slip = Math.max(...rail.map((x) => x.args.slip!)) + 1; t.rows.push({ slip, customer: who, item, qty: int(r, 2, 3) * k, pay: pick(r, rail).pay, status: 'cancelled', sticker: null, unit: 'single', sent: clock(450 + ((slip - 1) % 10) * 13) }); }
  return t;
}

// ---- the sales
/** The sales the way they were written down today. */
export function messy(sales: Sale[], ids: string[], seed: string, c: Cast, days: string[]): Sale[] {
  const has = (x: string) => ids.includes(x); if (!IN_SALES.some(has) || !sales.length) return sales; let out: Sale[] = sales, r = makeRng(seed); const on = (x: string) => has(x) && !!(r = makeRng(`${seed}:${x}`)); /* each one on its own, whatever else is wrong today */
  if (on('blank')) out = out.map((s) => (s.qty === 1 && r() < 0.7 ? { ...s, qty: null as unknown as number } : s));
  if (on('named')) out = out.map((s) => (r() < 0.35 ? { ...s, customer: pick(r, [s.customer.toUpperCase(), s.customer.toLowerCase(), `${s.customer} `, ` ${s.customer}`]) } : s));
  if (on('copied')) out = out.flatMap((s) => (r() < 0.25 ? [s, s] : [s]));
  if (on('tests')) out = [...out, ...Array.from({ length: int(r, 3, 5) }, (_, i) => ({ receipt: i + 1, customer: 'test', item: pick(r, c.items), qty: int(r, 1, 4), price: pick(r, sales).price, sold: pick(r, days) }))].sort((a, b) => (a.sold < b.sold ? -1 : a.sold > b.sold ? 1 : 0));
  return out;
}
/** Is the answer on these sales another one than the right one? A sum in SQL skips a sale without a qty. */
export function wrongOn(x: Slip, w: World, as: World): boolean {
  const dirty = { ...as, sales: as.sales.filter((s) => s.qty !== null) }, a = JOB[x.job].want(w, x.args), b = JOB[x.job].want(dirty, x.args); if (x.job === 'owes' && a.type === 'value') return a.is !== dirty.sales.filter((s) => s.customer === x.args.customer).reduce((n, s) => n + s.qty * s.price - w.payments.filter((p) => p.receipt === s.receipt).reduce((m, p) => m + p.amount, 0), 0);
  if (a.type === 'value' && b.type === 'value') return a.is !== b.is; if (a.type !== 'list' || b.type !== 'list') return false; return a.ids.size !== b.ids.size || (a.key === 'receipt' && dirty.sales.some((s, i) => a.ids.has(s.receipt) && dirty.sales[i - 1]?.receipt === s.receipt)) || [...a.ids].some((i) => !b.ids.has(i));
}
/** Would one of the usual mistakes happen to be right on these sales? */
export function lucky(x: Slip, w: World, dirty: World): boolean {
  const a = x.args, sum = (xs: number[]) => xs.reduce((n, y) => n + y, 0), mine = dirty.sales.filter((s) => (!a.customer || s.customer === a.customer) && (!a.item || s.item === a.item)), all = dirty.sales, total = (xs: Sale[]) => sum(xs.map((s) => s.qty * s.price)); if (x.job === 'again') return !!mine.length && mine[0].item === a.lines![0].item; const want = JOB[x.job].want(w, a), same = (xs: Sale[]) => want.type === 'list' && new Set(xs.map((s) => s.receipt)).size === want.ids.size && xs.every((s) => want.ids.has(s.receipt)), real = all.filter((s) => s.qty !== null), mean = total(real) / real.length; if (x.job === 'above') return same(mine) || same(mine.filter((s) => s.qty * s.price > mean)); if (want.type !== 'value') return false;
  const days = (xs: Sale[]) => (Date.parse(xs.at(-1)!.sold) - Date.parse(xs[0].sold)) / 864e5, late = mine.filter((s) => s.sold >= (a.day ?? '')), best = (f: (s: Sale) => string) => { const n = new Map<string, number>(); all.forEach((s) => n.set(f(s), (n.get(f(s)) ?? 0) + (x.job === 'jump' ? s.qty * s.price : s.qty))); return [...n].sort((p, q) => q[1] - p[1])[0][0]; }, joined = (s: Sale) => w.members.find((m) => m.customer === s.customer)?.since ?? '';
  const ways: Record<string, () => (string | number)[]> = { count: () => [mine.length, sum(all.map((s) => s.qty))], bought: () => [sum(mine.map((s) => s.price)), total(all)], buyers: () => [mine.length], favorite: () => (mine.length === 1 ? [mine[0].item] : []), owes: () => [total(mine)], passed: () => [mine[0]?.sold, mine.at(-1)!.sold], streak: () => [all.length, new Set(all.map((s) => s.sold)).size], net: () => [total(mine)], since: () => [total(mine)], supplied: () => [total(all)], kits: () => [sum(all.map((s) => s.qty)), w.kits.length], cameback: () => { const n = new Map<string, number>(); all.forEach((s) => n.set(s.item, (n.get(s.item) ?? 0) + s.qty)); return [[...n].sort((x, y) => y[1] - x[1])[0][0]]; },
    first: () => [mine.at(-1)!.item, /* one or two things, and a list of them would do */ ...(new Set(mine.map((s) => s.item)).size < 3 ? mine.map((s) => s.item) : [])], gap: () => [new Set(mine.map((s) => s.sold)).size, days(all)], more: () => [sum(late.map((s) => s.qty)), 2 * late.length - mine.length], second: () => [best((s) => s.item)], share: () => [total(mine), Math.round((100 * mine.length) / all.length)], settled: () => [mine.length, new Set(mine.filter((s) => w.payments.some((p) => p.receipt === s.receipt)).map((s) => s.receipt)).size], jump: () => [best((s) => s.sold), all.at(-1)!.sold], before: () => [sum(all.map((s) => s.qty)), all.filter((s) => s.sold < joined(s)).length] };
  return mine.length ? (ways[x.job]?.() ?? []).includes(want.is) : false;
}
/** A question about sales for a day that has none, so that the new mistake can't go unseen. Rather one that doesn't come up this week. */
export const questionFor = (r: Rng, id: string, not: string[], today: string[]): string => mix(r, ['count', 'bought', 'favorite', 'buyers'].filter((j) => surely(id, j) && /* never two questions with an item for an answer, two guesses would do for both */ !(j === 'favorite' && today.some((x) => WORDS.includes(x))))).sort((a, b) => Number(not.includes(a)) - Number(not.includes(b)))[0];

// ---- what to say about them
/** The surprises in today's data that matter for a slip. */
export function surprisesOf(s: State): Surprise[] {
  const t = s.trouble; if (!t) return []; const rail = s.slips.filter((x) => RAIL.includes(x.job)), is = (f: (x: Slip) => unknown) => s.slips.filter(f), one = (x?: Slip) => x?.args.lines?.[0], colored = is((x) => one(x)?.sticker), paired = is((x) => one(x)?.unit), changed = is((x) => x.args.changed), off = t.rows.find((o) => o.status === 'cancelled'), first = (id: string, now: string, later: string) => (t.fresh === id ? now : later);
  const say: Record<string, [news: string, help: string, slips: Slip[]]> = {
    typed: ['Some orders were typed by hand, with capitals or extra spaces.', "lower(trim(item)) turns ' DUCK' into 'duck'.", is((x) => one(x)?.typed)],
    cancelled: [`${off?.customer} cancelled. That order is still in orders, its status is cancelled.`, "where status <> 'cancelled' leaves out orders that were cancelled.", rail],
    sticker: [`${colored[0]?.who} only wants ${one(colored[0])?.sticker} ${plural(one(colored[0])?.item ?? '')}. ${first('sticker', 'Orders have a sticker column now.', 'See sticker in orders.')}`, 'A sticker of null in orders means any color will do.', colored],
    pair: [`${paired[0]?.who} counts in pairs. ${first('pair', 'Orders have a unit column now, and a pair is 2 things.', 'See unit in orders.')}`, "case when unit = 'pair' then 2 * qty else qty end counts the things.", paired],
    broken: [`Some things are broken and can't go out. ${first('broken', 'Stock has a broken column now.', 'See broken in stock.')}`, 'where not broken leaves them out.', is((x) => x.args.broken)],
    holds: ["Some things are put aside and can't go out today. Their tags are in holds.", 'where tag not in (select holds.tag from holds) leaves them out.', is((x) => x.args.held)],
    changed: [`${changed[0]?.who} sent a new order. The old one is still in orders, with an earlier time in sent.`, 'Only the last row of each slip counts. sent says when it came in.', changed],
    copied: ['Some sales are written down twice, with the same receipt.', 'select distinct * from sales lists each sale once.', []], named: ['Some customer names in sales were typed by hand, with capitals or extra spaces.', 'lower(trim(customer)) makes them all the same.', []],
    tests: ["Someone tried out the cash register. Sales to the customer test aren't real.", "where customer <> 'test' leaves them out.", []], blank: ['Some sales have no qty. That always means one piece.', 'coalesce(qty, 1) turns null into 1.', []],
  };
  return t.ids.map((id) => ({ id, news: say[id][0], help: say[id][1], slips: (IN_SALES.includes(id) ? is((x) => x.args.dirt?.includes(id)) : say[id][2]).map((x) => x.id) })).filter((x) => x.slips.length);
}
/** What someone has to know to put them right. */
export const FIXES: Record<string, Skill> = { copied: 'distinct', named: 'text', tests: 'where', blank: 'null', typed: 'text' };
/** For a slip about sales: which of today's mistakes it has to deal with. */
export const dirtFor = (x: Slip, ids: string[]) => spoiledBy(x.job, ids.filter((i) => IN_SALES.includes(i)));
