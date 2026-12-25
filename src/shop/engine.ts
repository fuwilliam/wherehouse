// Wherehouse, the shop. Slips come in, a query fulfills them, they pay, and rent is due Friday.
// Nothing in here talks to DuckDB or draws anything. The caller loads `tablesOf(s)`, gets the plan and the rows, and hands
// them to `preview`. `play` with the same preview does it.
import { makeRng, pick, type Rng } from '../contract'; import type { PlanNode, Result } from '../sql'; import { JOB, LUCKY, RAIL, many, plural, type Args, type Job } from './jobs'; import { rule, wantOf, type Packed, type Ruling, type Slip } from './judge'; import { pastOf, planNext, readPast, writePast } from './plan'; import { surely } from './clean'; import { IN_SALES, MARKS, cause, dirtFor, lucky, mark, messy, plannedOn, questionFor, rowsOf, surprisesOf, wrongOn, type Trouble } from './surprises'; import { cast, deep, delivery, good, int, mix, paperOn, papers, plus, scansOf, type Box, type Cast, type Order, type Papers, type Table, type World } from './world'; import { PER, SEARCH, planTidy, putAway, readTidy, search, shelvesOf, type Layouts, type Search, type Shelf, type Tidy, type TidyPlan } from './shelves'; import { WRONG, answering, handJobs, handPay, isQuestion, questionsOf } from './questions';
export const DAYS = ['Practice', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
/** Money. A query costs a few dollars per shelf it searches, see shelves.ts. Things nobody ordered have to be put back. */
export const START = 40, RENT = 550, RETURN = 3, /** Each one after the first few from the same query. */ PILE = 35, CART = 6, /** Things on the shelves each morning. */ STOCK = [12, 18, 18, 24, 24, 30], RUNS = 5, NEW = 25, PAY = [0, 45, 60, 90, 130], TOGETHER = [0, 0, 0.25, 0.5, 0.75], /** What the Bulk deal adds to that. */ BULK = 0.25;
/** The warehouse grows in steps. `deep` is how many things one spot holds. Everything that costs or pays money goes up by `pay`. */
export const SIZES = [{ deep: 1, pay: 1, }, { deep: 2, pay: 1.6 }, { deep: 4, pay: 2.5 }, { deep: 8, pay: 4 }, { deep: 16, pay: 6.4 }], /** Rent goes up a little every week you stay. */ CREEP = 0.08;
/** Other ways to grow. Each brings a new table and two new kinds of slips. */
export interface Desk { id: Table; name: string; text: string; news: string; jobs: [string, string] }
export const DESKS: Desk[] = [
  { id: 'returns', name: 'Returns desk', text: 'A new table, returns, and slips about what came back.', news: 'The returns desk is open. What came back is in returns.', jobs: ['net', 'cameback'] },
  { id: 'suppliers', name: 'More suppliers', text: 'A new table, suppliers, and slips about who made what.', news: 'You have new suppliers. Who makes what is in suppliers.', jobs: ['from', 'supplied'] },
  { id: 'members', name: 'Member cards', text: 'A new table, members, and slips about when people joined.', news: 'Customers have member cards now. When they joined is in members.', jobs: ['since', 'before'] },
];
/** What the first, second, third step costs, whichever way you grow. A new desk raises the rent by `DESK`. */
export const STEPS = [150, 500, 1200, 2500, 4500, 7000, 10000], DESK = 1.12, /** How much of what you made last week the next rent is, at least. */ SHARE = 0.8;
const desksOf = (s: Pick<State, 'desks'>) => s.desks ?? [];
const five = (x: number) => Math.round(x / 5) * 5, sizeOf = (s: State) => SIZES[s.size ?? 0];
const least = (s: State) => RENT * sizeOf(s).pay * DESK ** desksOf(s).length * (1 + CREEP) ** ((s.week ?? 1) - 1);
export const rentOf = (s: State) => s.rent ?? five(least(s));
/** The rent for the week after this one. It follows what you made, so it stays worth working for. */
export const rentNext = (s: State) => { const n = s.size ?? 0, grew = s.grew?.week === (s.week ?? 1) ? s.grew.id : undefined, up = grew === 'deep' ? SIZES[n].pay / SIZES[n - 1].pay : grew ? DESK : 1, made = s.log.reduce((a, e) => a + e.earned, 0); return five(Math.max(least({ ...s, week: (s.week ?? 1) + 1 }), made * SHARE * up)); };
/** What searching one shelf costs today. */
export const searchOf = (s: State) => (s.day ? Math.max(1, Math.round(SEARCH[s.day] * sizeOf(s).pay * (1 - 0.2 * s.perks.filter((p) => p === 'lift').length))) : 0);
export interface Perk { id: string; name: string; text: string; cost: number }
export const PERKS: Perk[] = [
  { id: 'late', name: 'Open late', text: 'One more query a day', cost: 80 }, { id: 'bulk', name: 'Bulk deal', text: 'Another 25% when one query fills 2 slips or more', cost: 60 },
  { id: 'driver', name: 'Friendly driver', text: 'Putting back the first 6 extras each day is free', cost: 30 }, { id: 'jar', name: 'Tip jar', text: '$8 extra per slip', cost: 60 }, { id: 'early', name: 'Early start', text: 'The first query of the day pays 50% more', cost: 60 },
  { id: 'books', name: 'Bookkeeper', text: 'Slips that ask a question pay 25% more', cost: 50 }, { id: 'forklift', name: 'Forklift', text: 'Slips that need a box pay 25% more', cost: 50 }, { id: 'memory', name: 'Good memory', text: "A query that fills 3 slips doesn't count as one of your queries", cost: 70 },
];
export const PERK = Object.fromEntries(PERKS.map((p) => [p.id, p]));
/** What the workshop sells, day and night. All of it stays. The sorter and the lane are kept in `perks`, a machine in `machines`. */
export interface Tool { id: 'machine' | 'answers' | 'crew' | 'lift'; name: string; text: string; cost: number; /** It costs this much of the week's rent instead. */ share?: number; /** How often you can buy it. */ most: number }
export const TOOLS: Tool[] = [
  { id: 'machine', name: 'Machine', text: 'Runs a query you wrote every morning. More people send slips.', cost: 100, most: 1 },
  { id: 'answers', name: 'Answer machine', text: 'Runs a second query every morning, for slips that ask a question.', cost: 200, share: 0.35, most: 1 },
  { id: 'crew', name: 'Auto sorter', text: 'Tidies stock every night, the way you last did.', cost: 90, most: 1 },
  { id: 'lift', name: 'Forklift lane', text: 'Searching a shelf costs 20% less.', cost: 80, most: 3 },
];

// ---- the week
type Plan = [job: string, howMany: number][];
/** Orders on the rail each day, and how many of all of them come in late. */
export const ORDERS = [0, 2, 2, 3, 3, 4], LATE = [0, 0, 0, 1, 1, 2], /** Tables a day may use besides `stock` and `orders`. */ TABLES = [0, 0, 1, 2, 2, 2];
/** What else comes in each day. No kind comes twice in a week, and a day never needs many tables. Later weeks are planned in plan.ts, this one is for the first week and for saves from before that. */
export function planWeek(r: Rng, twists: Twist[][], later = false, desks: Desk[] = []): Plan[] {
  const newest = desks.at(-1), extra = desks.flatMap((d) => d.jobs), tables = [0, newest ? 2 : 0, ...TABLES.slice(2)];
  const easy = ['count', 'bought', 'buyers', 'price', 'calls'], picks = ['except', 'combo'], hard = ['favorite', 'unshipped', 'owes', 'twice', 'door', 'quiet', 'kits', ...extra], top = ['passed', 'streak', 'complete'];
  for (;;) { const from = [[], [newest?.jobs ?? (later ? [...picks, 'color'] : ['color'])], [picks, easy], [easy, hard], [[...picks, 'door', ...easy], hard], [hard, top]], days = from.map((xs) => xs.map((x) => pick(r, x))), all = days.flat(); if (new Set(all).size < all.length || (newest && !newest.jobs.every((j) => all.includes(j))) || !desks.every((d) => d.jobs.some((j) => all.includes(j)))) continue;
    if (days.some((d) => d.filter((j) => JOB[j].kind === 'Pick').length > 1)) continue; if (days.every((d, n) => new Set([...d.flatMap((k) => JOB[k].tables), ...(twists[n].includes('again') ? ['sales'] : [])].filter((x) => x !== 'stock' && x !== 'orders')).size <= tables[n])) return days.map((d, n) => { const own = twists[n].filter((x) => x === 'oldest' || x === 'again') as string[]; return [...(n ? [['order', ORDERS[n] - own.length - (twists[n].includes('same') ? 1 : 0)] as Plan[0]] : []), ...own.map((x): Plan[0] => [x, 1]), ...d.map((x): Plan[0] => [x, 1])]; }); }
}
/** What's different about the orders today, so yesterday's query doesn't do it anymore. */
export type Twist = 'oldest' | 'again' | 'same' | 'doubled';
/** One new thing a day from Tuesday on, in another order every week. Friday brings an earlier one back. */
export function twistsOf(seed: string): Twist[][] { const r = makeRng(`${seed}:twists`), first = pick(r, ['oldest', 'doubled'] as Twist[]), rest = mix(r, (['oldest', 'again', 'same', 'doubled'] as Twist[]).filter((x) => x !== first)); return [[], [], [first], [rest[0]], [rest[1]], [rest[2], pick(r, [first, rest[0], rest[1]])]]; }
const orderLines = (slips: Slip[], typed = false): Order[] => slips.filter((s) => RAIL.includes(s.job)).flatMap((s) => rowsOf(s, typed));
/** Whatever the picks are done in, there's enough left for the others, and always more of a thing than were ordered. */
function enough(w: World, slips: Slip[]): boolean {
  const claims: Set<number>[] = [], need = new Map<string, number>();
  for (const s of slips) { const x = wantOf(s, w); if (x.type !== 'boxes') continue; if (s.args.lines) s.args.lines.forEach((l) => need.set(l.item, (need.get(l.item) ?? 0) + l.qty)); else claims.push(x.ids!); }
  const all = claims.flatMap((c) => [...c]), taken = new Set(all), item = new Map(w.stock.map((b) => [b.tag, b.item])); if (all.length > taken.size) return false;
  // The orders can't take everything another slip asks for, or it could never be done.
  if (!claims.every((c) => { const kinds = [...new Set([...c].map((x) => item.get(x)!))]; return c.size > kinds.reduce((a, i) => a + (need.get(i) ?? 0), 0) || kinds.some((i) => !need.has(i)); })) return false;
  if (!slips.every((s) => s.args.lines?.every((l) => !l.sticker || w.stock.filter((b) => b.item === l.item && b.sticker === l.sticker && good(b) && !taken.has(b.tag)).length >= l.qty) ?? true)) return false;
  return [...need].every(([item, n]) => { const have = w.stock.filter((b) => b.item === item && good(b)); return have.length > n && have.filter((b) => !taken.has(b.tag)).length >= n; });
}
interface Week { cast: Cast; papers: Papers; plan: Plan[] }
const weeks = new Map<string, Week>(), PAPER = new Set<Table>(['sales', 'shipments', 'payments', 'prices', 'calls', 'days', 'kits', 'suppliers', 'returns', 'members']);
const bare = (p: Papers, c: Cast, today: string): World => ({ stock: [], orders: [], scans: [], holds: [], kits: c.kits, suppliers: c.suppliers, questions: [], ...paperOn(p, today) });
/** A few different questions of one kind that are fair to ask, or fewer if there aren't that many. */
function ask(r: Rng, job: string, n: number, w: World, c: Cast, taken: Args[] = [], strict = false): Args[] { const j = JOB[job], out: Args[] = [], texts = new Set(taken.map(j.text)), said = new Set<unknown>(), /* asked and refused before, so there's no need to look again */ no = new Set<string>(), value = (a: Args) => { const x = j.want(w, a); return x.type === 'value' ? x.is : a; }; for (let t = 0; t < 80 && out.length < n; t++) { const a = j.make(r, w, c, [...taken, ...out]); const text = j.text(a); if (texts.has(text) || no.has(text)) continue; if (j.fair(w, a) && !(strict && LUCKY[job]?.(w, a)) && !said.has(value(a))) { texts.add(text); said.add(value(a)); out.push(a); } else no.add(text); } return out; }
/** How many customers can say "the same as last time" and mean different things. */
const lasts = (w: World, c: Cast) => new Set(c.customers.flatMap((x) => { const a = JOB.again.make(() => 0, w, { ...c, customers: [x] }, []); return JOB.again.fair(w, a) ? [a.lines![0].item] : []; })).size;
/** Can every question have an answer that no other one has? */
const apart = ([xs, ...rest]: (string | number)[][], used: (string | number)[] = []): boolean => !xs || xs.some((x) => !used.includes(x) && apart(rest, [...used, x]));
/** The people, the paper and the kinds of slips for a week. Written again until every question about the paper has a fair version on its day. */
export function weekOf(seed: string): Week {
  const had = weeks.get(seed); if (had) return had; const [key, ...ids] = seed.split('+'), [base, no] = key.split('~'), nth = parseInt(no ?? '1') - 1, first = cast(makeRng(`${base}:week`)), c = { ...first, monday: plus(first.monday, 7 * nth) }, twists = twistsOf(seed), past = readPast(seed), desks = ids.map((id) => DESKS.find((d) => d.id === id)!), plan = past ? planNext(makeRng(`${seed}:plan`), twists, ORDERS, desks, past) : planWeek(makeRng(`${seed}:plan`), twists, nth > 0, desks), onPaper = (j: string) => JOB[j].tables.every((t) => PAPER.has(t));
  // One check for each kind of slip and one for each day. Whatever failed last is looked at first next time: the same week comes out, sooner.
  const on = (p: Papers, n: number) => bare(p, c, plus(c.monday, n - 1)), checks = plan.flatMap((day, n) => (!n ? [] : [...day.filter(([j]) => !RAIL.includes(j) && onPaper(j)).map(([j, k]) => (p: Papers) => ask(makeRng(`${seed}:try:${n}:${j}`), j, k, on(p, n), c, [], !!past).length >= k), (p: Papers) => !twists[n].includes('again') || lasts(on(p, n), c) >= 2, ...(past ? [(p: Papers) => apart(day.map(([j]) => j).filter(onPaper).map((j) => ask(makeRng(`${seed}:try:${n}:${j}`), j, 5, on(p, n), c, [], true).map((a) => JOB[j].want(on(p, n), a)).flatMap((x) => (x.type === 'value' ? [x.is] : []))).filter((xs) => xs.length))] : [])]));
  for (let t = 0; t < 3000; t++) { const p = papers(makeRng(`${seed}:paper:${t}`), c, 401 + 60 * nth), no = checks.findIndex((f) => !f(p)); if (no > 0) checks.unshift(...checks.splice(no, 1)); if (no < 0) { const w = { cast: c, papers: p, plan }; if (weeks.size > 40) weeks.clear(); weeks.set(seed, w); return w; } }
  throw new Error(`No fair week for ${seed}`);
}
const baseOf = (s: State) => s.seed.split(/[~+]/)[0];
/** The auto sorter files everything the way it was last tidied. */
function crewed(s: State, stock: Box[], k: number): Box[] { const l = s.layouts.stock; if (!l || !s.perks.includes('crew')) return stock; const p = planTidy({ stock, deep: k } as unknown as World, s.layouts, { table: 'stock', how: l.how, by: l.by }); if (typeof p === 'string') return stock; const at = new Map(p.to.flatMap((xs, n) => xs.map((i) => [i, n + 1] as const))); return stock.map((b, i) => ({ ...b, shelf: at.get(i)! })).sort((a, b) => a.shelf - b.shelf); }
/** Opens the shop: a delivery, and slips that can all be done whatever comes first, with no usual mistake right by luck. */
function morning(s: State): State {
  const { cast: c, papers: p, plan } = weekOf(s.seed), { deep: k0, pay: up } = sizeOf(s), n = s.day, today = plus(c.monday, n - 1), twists = twistsOf(s.seed)[n], jobs = handJobs(s, plan[n].flatMap(([j, k]) => Array<string>(k).fill(j))), planned = plannedOn(baseOf(s), s.week ?? 1, n, s.monday?.met ?? []), extra = extraFor(s, planned, jobs, plan), kinds = [...new Set(jobs)].sort((a, b) => Number(b === 'again') - Number(a === 'again'));
  let odd = planned; jobs.push(...extra); kinds.push(...extra.filter((x) => !kinds.includes(x)));
  for (let t = 0; t < 1500; t++) {
    if (odd.ids.length > 1 && t && t % 400 === 0) odd = { ...odd, ids: odd.ids.slice(0, -1) }; /* too much at once for this day */
    if (t === 400 && planned.fresh && IN_SALES.includes(planned.fresh) && !extra.some((j) => j !== 'order')) { const q = questionFor(makeRng(`${s.seed}:question:${n}`), planned.fresh, [...plan.flat().map(([j]) => j), ...jobs], jobs); if (!jobs.includes(q)) { extra.push(q); jobs.push(q); kinds.push(q); } } /* today's own questions may never touch a sale that's written down wrong */
    if (t === 1200 && odd.ids.length) odd = { ids: [], met: odd.met.filter((x) => x !== odd.fresh) }; /* better a plain day than none */
    if (t === 1350) { const own = plan[n].flatMap(([j, k]) => Array<string>(k).fill(j)); jobs.splice(0, jobs.length, ...own); kinds.splice(0, kinds.length, ...kinds.filter((j) => own.includes(j))); } /* and without the extra work by hand */
    const r = makeRng(`${s.seed}:day:${n}:${t}`), kept = t < 300 ? s.stock : mix(r, s.stock).slice(5 * k0).sort((a, b) => a.shelf - b.shelf), /* hardly anything sold: a few old things make room */ fresh = delivery(r, c, today, kept, STOCK[n] * k0, s.nextBox, [0, 3, 3, 4, 4, 5][n] + Number(extra.includes('order')), twists.includes('again') ? JOB.again.make(r, bare(p, c, today), c, []).lines![0].item : undefined, k0), stock = crewed(s, putAway(kept, mix(r, fresh), s.layouts.stock, k0), k0), w = { stock, orders: [], holds: [], kits: c.kits, suppliers: c.suppliers, scans: scansOf(baseOf(s), stock, makeRng), questions: [], ...paperOn(p, today), deep: k0 } as World, slips: Slip[] = [], names = mix(r, c.customers), /* with a machine there's time for more questions, unless there aren't enough fair ones today */ more = !!s.machines?.length && t < 300; let ok = true;
    // Everyone on the rail is someone else and wants something else, so a name is enough to tell the boxes apart.
    let room = spare(s, odd.ids, kinds, jobs); const rail: Args[] = [], busy = new Set<string>(), slipNo = () => n * 10 + 41 + rail.length;
    for (const id of kinds) { const all = Math.max(1, jobs.filter((j) => j === id).length), j = JOB[id], onRail = RAIL.includes(id), k = all + (more && room > 0 && !extra.includes(id) && !onRail && j.kind !== 'Pick' && j.most > all ? 1 : 0); room -= k - all; const qs = onRail ? [] : ask(r, id, k, w, c, [], !!readPast(s.seed));
      if (onRail) for (let i = 0; i < k; i++) { let a: Args | undefined; for (let u = 0; u < 30 && !a; u++) { const x = j.make(r, w, c, rail); if (j.fair(w, x) && stock.filter((b) => b.item === x.lines![0].item).length > x.lines![0].qty && !rail.some((y) => y.lines!.some((l) => l.item === x.lines![0].item)) && !(x.customer && busy.has(x.customer))) a = x; } if (!a) break; a.slip = slipNo(); rail.push(a); qs.push(a); }
      if (qs.length < k) { ok = false; break; }
      for (const args of qs) { const free = [...names, ...c.newcomers].filter((x) => !busy.has(x)), who = args.customer && onRail ? args.customer : onRail ? pick(r, free) : names[slips.length % names.length]; if (onRail) busy.add(who); slips.push({ id: slips.length + 1, job: id, who, pay: Math.round((PAY[j.level] * up * (0.9 + r() * 0.2)) / 5) * 5, args }); } }
    if (!ok) continue; const plain = slips.filter((x) => x.job === 'order'), someone = [...names, ...c.newcomers].find((x) => !busy.has(x));
    // Two customers want the same thing.
    let twins: Slip[] = []; if (twists.includes('same')) { if (!someone) continue; const have = (x: Slip) => stock.filter((y) => y.item === x.args.lines![0].item).length, [a] = [...plain].sort((x, y) => have(y) - have(x)), b: Slip = { ...a, id: slips.length + 1, who: someone, args: { slip: slipNo(), lines: [{ item: a.args.lines![0].item, qty: 2 * k0 }] } }; twins = [a, b]; slips.push(b); }
    // Some things are written down two times: for everything that's ordered, the ones a quick query would take first.
    const doubled: number[] = []; if (twists.includes('doubled')) for (const x of slips) if (RAIL.includes(x.job)) { x.args.doubled = true; for (const l of x.args.lines!) { const all = stock.filter((b) => b.item === l.item); for (const b of [all[0], [...all].sort((p, q) => p.tag - q.tag)[0], [...all].sort((p, q) => (p.arrived < q.arrived ? -1 : 1))[0]]) if (!doubled.includes(b.tag)) doubled.push(b.tag); } }
    const r2 = makeRng(`${s.seed}:odd:${n}:${t}`), marked = mark(r2, odd.ids, slips, twins, stock, k0); if (!marked) continue;
    w.orders = orderLines(slips);
    // One catchy but not too hard slip on Tuesday pays with a tidy-up instead of money.
    const prize = n === 2 ? slips.find((x) => JOB[x.job].kind === 'Pick' && JOB[x.job].level === 2 && !RAIL.includes(x.job)) : undefined; if (prize) { prize.reward = 'tidy'; prize.pay = five(prize.pay * 0.4); } handPay(s, slips, 0.4);
    // What one slip asks for shouldn't happen to be exactly what some orders ask for.
    if (slips.some((x) => { const a = wantOf(x, w); return a.type === 'boxes' && !RAIL.includes(x.job) && rule(slips, w, { columns: ['tag'], rows: [...a.ids!].map((tag) => ({ tag })) }).done.join() !== String(x.id); })) continue;
    if (!enough(w, slips)) continue;
    // A number without a name on it has to belong to one question only.
    const said = slips.flatMap((x) => { const a = wantOf(x, w); return a.type === 'value' ? [a.is] : []; }); if (new Set(said).size < said.length) continue;
    // From Wednesday on, some orders come in during the day.
    mix(r, slips.filter((x) => RAIL.includes(x.job) && !twins.includes(x) && !marked.includes(x))).slice(0, LATE[n]).forEach((x) => { x.later = 2; }); const order = (x: Slip) => Number(!!x.later) * 100 + jobs.indexOf(x.job); slips.sort((a, b) => order(a) - order(b)).forEach((x, i) => { x.id = i + 1; });
    const trouble = odd.ids.length ? surprise(s, odd, slips, w, c, r2, t) : undefined; if (odd.ids.length && !trouble) continue;
    return { ...s, stock, fresh: fresh.map((b) => b.tag), nextBox: s.nextBox + fresh.length, slips, doubled, rush: false, trouble, met: odd.met };
  }
  throw new Error(`No fair day ${n} for ${s.seed}`);
}
/** How many more questions fit on the rail next to today's papers, once the orders are packed. */
const spare = (s: State, odd: string[], kinds: string[], jobs: string[]) => ((s.week ?? 1) < 2 ? 9 : 8 - jobs.filter((j) => !RAIL.includes(j)).length - new Set(kinds.flatMap((j) => JOB[j].tables).filter((t) => t !== 'stock' && t !== 'orders')).size - (answering(s) ? 1 : 0) - odd.filter((x) => x === 'holds' || x === 'cancelled').length);
/** Slips that have to be there for today's surprises: enough plain orders, and a question about sales if something new is wrong with them. */
function extraFor(s: State, odd: ReturnType<typeof plannedOn>, jobs: string[], plan: Plan[]): string[] {
  const marks = odd.ids.filter((x) => MARKS.includes(x)).length, plain = jobs.filter((j) => j === 'order').length, id = odd.fresh && IN_SALES.includes(odd.fresh) ? odd.fresh : undefined, q = id && !jobs.some((j) => surely(id, j)) ? questionFor(makeRng(`${s.seed}:question:${s.day}`), id, plan.flat().map(([j]) => j), jobs) : undefined;
  return [...(marks > plain ? ['order'] : []), ...(q ? [q] : [])];
}
/** Puts today's surprises into the tables, and checks that every slip can still be done and that they can't be missed. */
function surprise(s: State, odd: ReturnType<typeof plannedOn>, slips: Slip[], w: World, c: Cast, r: Rng, t: number): Trouble | undefined {
  const need = new Map<string, number>(), taken = new Set<number>(), claims: Slip[] = []; for (const x of slips) { if (x.args.lines && RAIL.includes(x.job)) x.args.lines.forEach((l) => need.set(l.item, (need.get(l.item) ?? 0) + l.qty)); else { const a = wantOf(x, w); if (a.type === 'boxes') { claims.push(x); a.ids!.forEach((i) => taken.add(i)); } } }
  const out = cause(r, odd, slips, w, c, need, taken, t < 400); if (!out) return; const bad = new Set(out.broken), held = new Set(out.held.map((h) => h.tag)); w.stock = w.stock.map((b) => ({ ...b, broken: bad.has(b.tag), held: held.has(b.tag) }));
  for (const x of slips) if (RAIL.includes(x.job)) { const mine = w.stock.filter((b) => b.item === x.args.lines![0].item); if (mine.some((b) => b.broken)) x.args.broken = true; if (mine.some((b) => b.held)) x.args.held = true; if (x.job === 'oldest' && !JOB.oldest.fair(w, x.args)) return; }
  if (!enough(w, slips) || claims.some((x) => rule(slips, w, { columns: ['tag'], rows: [...(wantOf(x, w) as { ids: Set<number> }).ids].map((tag) => ({ tag })) }).done.join() !== String(x.id))) return;
  const wrong = slips.filter((x) => { const d = dirtFor(x, odd.ids); if (d.length) x.args.dirt = d; return d.length; }), about = wrong.filter((x) => !RAIL.includes(x.job) && surely(odd.fresh ?? '', x.job));
  for (let u = 0; u < 40; u++) { const salt = t * 100 + u, dirty = { ...w, sales: messy(w.sales, odd.ids, saltOf(s, salt), c, w.days.map((d) => d.day)) }; if (slips.some((x) => (x.args.dirt || /* the usual mistake looks at everyone's sales */ ['kits', 'above', 'cameback', 'gap'].includes(x.job)) && lucky(x, w, dirty)) || (odd.fresh && IN_SALES.includes(odd.fresh) && !about.some((x) => wrongOn(x, w, { ...w, sales: messy(w.sales, [odd.fresh!], saltOf(s, salt), c, w.days.map((d) => d.day)) })))) continue; return { ...out, salt }; } return;
}
const saltOf = (s: State, salt: number) => `${s.seed}:${s.day}:${salt}`;
/** Practice on a small floor: everything, one filter, one order by hand, and then three orders at once, which is when `orders` starts to help. */
export const LESSONS = 5;
function lesson(s: State): State {
  const r = makeRng(`${s.seed}:practice:${s.step}`), { cast: c } = weekOf(s.seed), three = c.items.slice(0, 3), [a] = three, each = [2, 4, 2, 4, 4][s.step], kinds = mix(r, three.flatMap((i) => Array<string>(each).fill(i))), reds = new Set(mix(r, kinds.map((_, i) => i)).slice(0, 3)), stock = putAway([], kinds.map((item, i) => ({ tag: 11 + i, item, sticker: reds.has(i) ? 'red' : 'blue', arrived: plus(c.monday, -i - 1), shelf: 0 })));
  const slip = (id: number, job: string, pay: number, args: Args): Slip => ({ id, job, who: c.customers[(s.step + id - 1) % 5], pay, args }), slips = s.step === 0 ? [slip(1, 'everything', 5, {})] : s.step === 1 ? [slip(1, 'shelf', 5, { shelf: 1 })] : s.step === 2 ? [slip(1, 'color', 10, { color: 'red' })] : s.step === 3 ? [slip(1, 'order', 10, { lines: [{ item: a, qty: 2 }], slip: 41 })] : three.map((item, i) => slip(i + 1, 'order', 5, { lines: [{ item, qty: 3 - (i % 2) }], slip: 42 + i }));
  return { ...s, stock, fresh: [], slips, doubled: [] };
}

// ---- the run
export interface Entry { day: number; done: { job: string; who: string; pay: number; sql: string }[]; missed: number; /** What the missed slips would have paid. */ lost: number; returned: number; /** What putting things back cost. */ back: number; /** Extra things that went to a slip's customer first. */ extra: Record<number, number>; best: number; runs: number; earned: number; searched: number; tidied: number; /** The machine had its turn today, or came too late for it. */ ran?: true; /** The same for the second machine, the one for questions. */ asked?: true; /** What the machines made. */ auto?: number }
/** What one query did, line by line, for the receipt. */
export interface Line { kind: 'slip' | 'bonus' | 'search' | 'back' | 'asked' | 'wrong'; text: string; /** Missing for a question that hasn't been checked yet. */ amount?: number }
export interface Bill { /** The receipt, line by line. The amounts add up to `total`. */ lines: Line[]; slips: number; together: number; perks: number; returns: number; /** For wrong answers from a machine. */ wrong?: number; search: number; fresh: number; style: number; total: number }
/** What you get back if you can't pay the rent. */
export type Monday = Pick<State, 'money' | 'perks' | 'machines' | 'stock' | 'layouts' | 'nextBox' | 'vouchers' | 'found' | 'met'>;
export interface State { v: 1; /** `abc`, then `abc~2` for the second week, and `abc~2.1` if that one is played again. */ seed: string; week?: number; /** Which of SIZES. */ size?: number; /** Desks from DESKS, oldest first. */ desks?: Table[]; /** The last step and the week it was bought in. One a week. */ grew?: { id: string; week: number }; /** This week's rent, if it isn't the usual one. */ rent?: number; tries?: number; monday?: Monday; day: number; step: number; phase: 'work' | 'closed' | 'won' | 'lost'; money: number; runs: number; used: number; free: number; done: number[]; perks: string[]; /** The query in each machine, '' if it's switched off. */ machines?: string[]; /** What was in the machine last, for when a week is played again without it. */ draft?: string; /** The same for the second machine. */ draft2?: string; slips: Slip[]; /** Tags that are in `stock` two times. */ doubled: number[]; /** What today's surprises did to the tables, see surprises.ts. */ trouble?: Trouble; /** Every surprise that has shown up so far, oldest first. */ met?: string[]; /** Everything that was coming today is here. */ rush: boolean; /** Tables that were in a query so far. */ seen: Table[]; stock: Box[]; gone: Box[]; fresh: number[]; nextBox: number; layouts: Layouts; vouchers: number; sql: string; last: string; found: string[]; today: Entry; log: Entry[]; bill?: Bill }
const entry = (day: number): Entry => ({ day, done: [], missed: 0, lost: 0, returned: 0, back: 0, extra: {}, best: 0, runs: 0, earned: 0, searched: 0, tidied: 0 });
const has = (s: State, p: string) => s.perks.includes(p);
/** The slips that are here. Some come in later in the day. */
export const slipsOf = (s: State): Slip[] => s.slips.filter((x) => !x.later || s.rush || s.used >= x.later), openOf = (s: State): Slip[] => slipsOf(s).filter((x) => !s.done.includes(x.id)), jobOf = (x: Slip): Job => JOB[x.job], textOf = (x: Slip) => JOB[x.job].text(x.args), castOf = (s: State) => weekOf(s.seed).cast;
/** The tables as they are now: boxes that went out are gone, and so are orders that were filled. */
export function tablesOf(s: State): World { const w = truthOf(s), t = s.trouble; return { ...w, ...(s.doubled.length ? { stock: w.stock.flatMap((b) => (s.doubled.includes(b.tag) ? [b, b] : [b])) } : {}), ...(t?.ids.includes('typed') ? { orders: [...oldRows(s), ...orderLines(openOf(s), true)] } : {}), ...(t ? { sales: messy(w.sales, t.ids, saltOf(s, t.salt), castOf(s), w.days.map((d) => d.day)) } : {}) }; }
/** Orders that nobody waits for anymore, but that are still in the table. */
const oldRows = (s: State): Order[] => (s.trouble?.rows ?? []).filter((o) => o.status === 'cancelled' || openOf(s).some((x) => x.args.slip === o.slip));
/** What is really there, whatever was written down. */
export function truthOf(s: State): World { const w = weekOf(s.seed), t = s.trouble, bad = new Set(t?.broken), held = new Set(t?.held.map((h) => h.tag)); return { stock: s.stock.map((b) => ({ ...b, broken: bad.has(b.tag), held: held.has(b.tag) })), orders: [...oldRows(s), ...orderLines(openOf(s))], holds: t?.held ?? [], questions: questionsOf(s), kits: w.cast.kits, suppliers: w.cast.suppliers, scans: scansOf(baseOf(s), [...s.stock, ...s.gone], makeRng), ...paperOn(w.papers, dateOf(s)), deep: sizeOf(s).deep, odd: t?.ids ?? [], met: s.met ?? [] } as World; }
/** What to tell the player in the morning: what's different about today. */
export function newsOf(s: State): { /** Or the id of a surprise. */ twist: string; text: string; /** A nudge for someone who's stuck. */ help?: string; /** Only for these slips. */ slips?: number[] }[] {
  if (!s.day) return []; const rail = s.slips.filter((x) => RAIL.includes(x.job)), plain = rail.filter((x) => x.job === 'order'), pair = plain.flatMap((a) => plain.filter((b) => b.id > a.id && b.args.lines![0].item === a.args.lines![0].item).map((b) => [a, b]))[0];
  const text: Record<Twist, string> = { oldest: 'Someone wants the things that have been here the longest. The date is in the arrived column.', again: `${s.slips.find((x) => x.job === 'again')?.who} wants the same as last time. What they bought is in sales.`, same: pair ? `${pair[0].who} and ${pair[1].who} both want ${plural(pair[0].args.lines![0].item)}. They can't get the same ones.` : '', doubled: 'The scanner beeped twice this morning. Some things are in stock two times.' };
  const help: Record<Twist, string> = { oldest: 'order by arrived puts the oldest first.', again: 'In sales, order by sold desc puts the last one first.', same: pair ? `They want ${pair[0].args.lines![0].qty + pair[1].args.lines![0].qty} together, so one query can get enough for both.` : '', doubled: 'select distinct * from stock lists each thing once.' };
  return [...surprisesOf(s).map((x) => ({ twist: x.id, text: x.news, help: x.help, slips: x.slips })), ...twistsOf(s.seed)[s.day].map((x) => ({ twist: x, text: text[x], help: help[x] })), ...(s.slips.some((x) => x.later) ? [{ twist: 'later' as const, text: 'More orders come in after your second query.' }] : [])];
}
/** With two machines: every table that's been asked about this week, so a query can keep what it learned on Monday. */
export const learnedOf = (s: State): Table[] => (s.day && answering(s) ? [...new Set(weekOf(s.seed).plan.slice(1, s.day + 1).flatMap((d) => d.flatMap(([j]) => JOB[j].tables)))] : []);
/** Only the tables today's slips need. */
export const shownOf = (s: State): Table[] => { const all: Table[] = ['stock', 'orders', 'sales', 'payments', 'shipments', 'prices', 'calls', 'scans', 'kits', 'days', 'suppliers', 'returns', 'members', 'holds'], need = new Set(s.slips.flatMap((x) => JOB[x.job].tables)); if (!s.day && s.step < LESSONS - 1) need.delete('orders'); else need.add('orders'); if (s.trouble?.held.length) need.add('holds'); if (s.day && answering(s)) { all.push('questions'); need.add('questions'); } return all.filter((t) => need.has(t)); };
export const newWeek = (seed: string, learn = false): State => (learn ? lesson : morning)({ v: 1, seed, day: learn ? 0 : 1, step: 0, phase: 'work', money: learn ? 0 : START, runs: RUNS, used: 0, free: 0, done: [], perks: [], slips: [], doubled: [], rush: false, seen: [], stock: [], gone: [], fresh: [], nextBox: 101 + 10 * int(makeRng(`${seed}:ids`), 0, 40), layouts: {}, vouchers: 0, sql: '', last: '', found: [], today: entry(learn ? 0 : 1), log: [] });
export function restore(x: unknown): State | undefined { const s = x as State; return s?.v === 1 && typeof s.seed === 'string' && s.day >= 0 && s.day <= 5 && [s.done, s.stock, s.slips, s.perks, s.log].every(Array.isArray) ? s : undefined; }

/** What a slip pays right now, with the upgrades that touch it. */
export const payOf = (s: State, x: Slip) => { const k = JOB[x.job].kind; return Math.round(x.pay * (1 + (k !== 'Pick' && has(s, 'books') ? 0.25 : 0) + (k === 'Pick' && has(s, 'forklift') ? 0.25 : 0))) + (has(s, 'jar') ? Math.round(8 * sizeOf(s).pay) : 0); };
/** A slip in a few words, for one line on the receipt. */
export const briefOf = (x: Slip) => (x.args.lines && RAIL.includes(x.job) ? x.args.lines.map((l) => many(l.qty, l.item)).join(', ') : { shelf: `shelf ${x.args.shelf}`, color: `${x.args.color} ones`, combo: 'stickers', except: plural(x.args.item ?? ''), door: `door ${x.args.door}`, count: 'sales count', bought: 'total spent', buyers: 'buyers', calls: 'calls', price: 'old price', favorite: 'favorite', unshipped: 'not shipped', owes: 'still owed', twice: 'doubles', quiet: 'quiet days', kits: 'kit count', passed: 'the day', streak: 'best streak', complete: 'full kits', from: `${x.args.color}, ${x.args.supplier}`, supplied: 'sold in dollars', net: 'minus returns', cameback: 'came back most', since: 'as a member', before: 'before joining', first: 'first buy', gap: 'days between', more: 'more sold', second: 'second best', share: 'share of sales', above: 'above average', settled: 'paid in full', jump: 'biggest jump', newest: 'the newest' }[x.job] ?? 'everything');
/** How many things go back at $3, and what each one after that costs. */
export const backPrice = ({ deep: k, pay }: { deep: number; pay: number } = SIZES[0]) => ({ cheap: CART * k, each: RETURN, pile: Math.round((PILE * pay) / k ** 0.33) });
/** What it costs to put this many things back. */
export const backCost = (n: number, size: { deep: number; pay: number } = SIZES[0]) => { const p = backPrice(size); return Math.min(p.cheap, Math.max(0, n)) * p.each + Math.max(0, n - p.cheap) * p.pile; };
/** One line, or two if the pile got big enough to cost more. */
function backLines(all: number, paid: number, size: { deep: number; pay: number }): Line[] { const p = backPrice(size), more = Math.max(0, paid - p.cheap); return [{ kind: 'back', text: `Put ${many(all - more, 'thing')} back`, amount: -backCost(paid - more, size) || 0 }, ...(more ? [{ kind: 'back' as const, text: `Put ${more} more back at $${p.pile}`, amount: -more * p.pile }] : [])]; }
function bill(s: State, r: Ruling, found: Search, auto = false): Bill {
  const base = r.done.reduce((a, id) => a + payOf(s, slipsOf(s).find((x) => x.id === id)!), 0), n = r.done.length, rate = r.returned.length ? 0 : TOGETHER[Math.min(4, n)] + (has(s, 'bulk') && n > 1 ? BULK : 0), free = has(s, 'driver') ? Math.max(0, 6 - s.today.returned) : 0;
  const b = { slips: base, together: Math.round(base * rate), perks: has(s, 'early') && !s.used && !auto ? Math.round(base * 0.5) : 0, returns: s.day ? -backCost(r.returned.length - free, sizeOf(s)) || 0 : 0, search: -found.cost || 0, fresh: 0, style: 0 }, missed = auto ? r.asks.filter((id) => !r.done.includes(id)).map((id) => s.slips.find((x) => x.id === id)!) : [], fine = (x: Slip) => Math.round(payOf(s, x) * WRONG), wrong = missed.reduce((a, x) => a - fine(x), 0), back = r.returned.length, shelves = found.searched.length;
  const lines: Line[] = [...r.done.map((id): Line => { const x = s.slips.find((y) => y.id === id)!; return { kind: 'slip', text: x.reward ? `${x.who} + tidy-up` : `${x.who}, ${briefOf(x)}`, amount: payOf(s, x) }; }), ...(b.together ? [{ kind: 'bonus' as const, text: `${n} slips at once`, amount: b.together }] : []), ...(b.perks ? [{ kind: 'bonus' as const, text: 'Early start', amount: b.perks }] : []), ...missed.map((x): Line => ({ kind: 'wrong', text: `Wrong answer for ${x.who}, ${briefOf(x)}`, amount: -fine(x) })), ...(shelves && s.day ? [{ kind: 'search' as const, text: `Searched ${shelves} ${shelves === 1 ? 'shelf' : 'shelves'} at $${searchOf(s)}`, amount: b.search }] : []), ...(back && s.day ? backLines(back, back - free, sizeOf(s)) : [])];
  return { ...b, ...(wrong ? { wrong } : {}), lines, total: b.slips + b.together + b.perks + b.returns + b.search + wrong };
}
/** What this query would do, without doing it. */
export const judge = (s: State, r: Result): Ruling => rule(openOf(s), truthOf(s), r);
/** What to show before a query is run. `play(s, sql, p)` does it. For a question it says which one, not whether the answer is right, and the bill leaves the pay out. */
export interface Preview { ruling: Ruling; found: Search; bill: Bill; boxes: Packed[]; /** Tags that go out, tags that come back. */ good: number[]; extra: number[]; asks: number[]; look: boolean }
export function preview(s: State, sql: string, plan: PlanNode, r: Result, auto = false): Preview {
  const found = look(s, sql, plan), j = judge(s, r), /* reading a whole table isn't an answer */ whole = /^\s*select\s+\*\s+from\s+\w+\s*(limit\s+\d+\s*)?;?\s*$/i.test(sql), ruling: Ruling = whole && j.asks.length && !j.done.length ? { ...j, asks: [], notes: [], why: undefined, look: true } : whole ? { ...j, why: undefined } : j, asks = ruling.asks, b = bill(s, asks.length ? { ...ruling, done: [], asks: [] } : ruling, found, auto); if (asks.length) b.lines.unshift({ kind: 'asked', text: asks.length === 1 ? `Answer for ${s.slips.find((y) => y.id === asks[0])!.who}` : `Answer for ${asks.length} slips` });
  return { ruling, found, bill: b, boxes: ruling.boxes, good: ruling.boxes.filter((b) => b.ships).flatMap((b) => b.tags), extra: ruling.returned, asks, look: ruling.look };
}
function apply(s: State, r: Ruling, b: Bill, found: Search, sql: string, auto: boolean): State {
  const slips = slipsOf(s).filter((x) => r.done.includes(x.id)), out = new Set(r.boxes.filter((b) => b.ships).flatMap((b) => b.tags)), spare = has(s, 'memory') && r.done.length >= 3 && !auto ? 1 : 0;
  const t: State = { ...s, money: s.money + b.total, bill: b, done: [...s.done, ...r.done], stock: s.stock.filter((x) => !out.has(x.tag)), gone: [...s.gone, ...s.stock.filter((x) => out.has(x.tag))], vouchers: s.vouchers + slips.filter((x) => x.reward === 'tidy').length, last: sql, used: s.used + (auto ? 0 : 1), free: s.free + spare, today: { ...s.today, earned: s.today.earned + b.total, returned: s.today.returned + r.returned.length, back: s.today.back - b.returns, extra: { ...s.today.extra, ...Object.fromEntries(r.boxes.filter((x) => x.ships && x.extra.length).map((x) => [x.slip, x.extra.length])) }, best: Math.max(s.today.best, b.total), searched: s.today.searched + found.searched.length, runs: s.today.runs + 1, done: [...s.today.done, ...slips.map((x) => ({ job: x.job, who: x.who, pay: payOf(s, x), sql }))] } };
  if (!openOf(t).length) t.rush = true; return !openOf(t).length || (t.day > 0 && left(t) <= 0) ? close(t) : t;
}
export const left = (s: State) => (s.day ? s.runs + (has(s, 'late') ? 1 : 0) + s.free - s.used : Infinity);
/** Runs a query for real. A look costs the search and no try. In practice a query that doesn't fulfill anything changes nothing. */
export function play(s: State, sql: string, { ruling: r, found }: Pick<Preview, 'ruling' | 'found'>, auto = false): State {
  if (s.phase !== 'work') return s; const b = bill(s, r, found, auto), seen = [...new Set([...s.seen, ...found.reads])]; if (!s.day && !r.done.length) return { ...s, last: sql, seen }; if (r.look) return { ...s, last: sql, seen, money: s.money + b.total, bill: b, today: { ...s.today, earned: s.today.earned + b.total, searched: s.today.searched + found.searched.length } }; return apply({ ...s, seen }, r, b, found, sql, auto);
}

// ---- the workshop
/** Opens on the first evening. */
export const shopOpen = (s: State) => s.day > 0 && (s.phase === 'work' || s.phase === 'closed') && (s.day > 1 || (s.week ?? 1) > 1 || !!s.tries || s.phase === 'closed');
const ownedOf = (s: State, id: Tool['id']) => (id === 'machine' ? Math.min(1, s.machines?.length ?? 0) : id === 'answers' ? Math.max(0, (s.machines?.length ?? 0) - 1) : s.perks.filter((p) => p === id).length);
export const workshop = (s: State): (Tool & { owned: number })[] => TOOLS.filter((t) => t.id !== 'answers' || (!!s.machines?.length && (s.week ?? 1) > 1)).map((t) => ({ ...t, cost: five(t.share ? rentOf(s) * t.share : t.cost * sizeOf(s).pay), owned: ownedOf(s, t.id) }));
/** Machine 0 packs orders, machine 1 answers questions. Each has one turn a morning, 0 first. */
const turn = (n: number): Partial<Entry> => (n ? { asked: true } : { ran: true }), hadTurn = (s: State, n: number) => (n ? s.today.asked : s.today.ran);
/** Buys one step. A machine starts empty, and a sorter that was never shown how sorts by item. */
export function build(s: State, id: Tool['id']): State {
  const t = workshop(s).find((x) => x.id === id); if (!t || !shopOpen(s) || t.owned >= t.most || s.money < t.cost) return s; const n = { ...s, money: s.money - t.cost };
  return id === 'machine' || id === 'answers' ? { ...n, machines: [...(s.machines ?? []), ''], today: { ...s.today, ...turn(id === 'machine' ? 0 : 1) } } : { ...n, perks: [...s.perks, id], layouts: id === 'crew' && !s.layouts.stock ? { ...s.layouts, stock: { how: 'cluster', by: ['item'] } } : s.layouts };
}
/** Puts a query in the machine. It runs from tomorrow on. An empty one switches it off. */
export const fit = (s: State, sql: string, n = 0): State => ({ ...s, machines: (s.machines?.length ? s.machines : ['']).map((q, i) => (i === n ? sql.trim() : q)), draft: n ? s.draft : sql.trim() || s.draft, ...(n ? { draft2: sql.trim() || s.draft2 } : {}), today: { ...s.today, ...turn(n) } });
/** The query the machine still has to run this morning. The second one stays off when nobody asks anything. */
export const dueOf = (s: State, n = 0): string | undefined => (s.phase === 'work' && s.day && !s.used && !hadTurn(s, n) && (!n || openOf(s).some(isQuestion)) ? s.machines?.[n] || undefined : undefined);
/** The machine's turn. Without a preview the query didn't run, and nothing happens. It never counts as one of your queries. */
export function automate(s: State, p?: Preview, which = 0): State { const ran: State = { ...s, today: { ...s.today, ...turn(which) } }; if (!p) return ran; const n = play(ran, dueOf(s, which)!, p, true); return { ...n, last: s.last, today: { ...n.today, auto: (s.today.auto ?? 0) + n.money - s.money } }; }
/** The day as it was before anything went out, to try a machine's query on. */
export const morningOf = (s: State): State => ({ ...s, phase: 'work', used: 0, done: [], gone: [], rush: false, stock: [...s.stock, ...s.gone].sort((a, b) => a.shelf - b.shelf || a.tag - b.tag), today: entry(s.day) });
/** What to start from when a machine is loaded: what's in it, or the query that filled the most orders so far this week. */
export function draftOf(s: State, which = 0): string { if (which) return s.machines?.[which] || s.draft2 || [...s.log, s.today].flatMap((e) => e.done).filter((d) => /\bquestions\b/i.test(d.sql)).at(-1)?.sql || ''; const n = new Map<string, number>(); for (const e of [...s.log, s.today]) for (const d of e.done) if (RAIL.includes(d.job)) n.set(d.sql, (n.get(d.sql) ?? 0) + 1); return s.machines?.[0] || s.draft || [...n].reverse().sort((a, b) => b[1] - a[1])[0]?.[0] || ''; }
/** Points at the `orders` table when it starts to help: one order was filled by hand, more are waiting, and it was never used. */
export function hintOf(s: State): { table: Table; text: string; sql: string } | undefined { const waiting = openOf(s).filter((x) => RAIL.includes(x.job)).length; return s.phase === 'work' && waiting > 0 && !s.seen.includes('orders') && (s.day ? s.log.some((e) => e.done.some((d) => RAIL.includes(d.job))) || s.today.done.some((d) => RAIL.includes(d.job)) : s.step === LESSONS - 1) ? { table: 'orders', text: 'Order slips are also rows in a table called orders. Looking at it is free.', sql: 'select * from orders' } : undefined; }
/** Closes early, or because the day is over. */
export const close = (s: State): State => (s.phase !== 'work' ? s : { ...s, phase: 'closed', today: { ...s.today, missed: openOf(s).length, lost: openOf(s).reduce((a, x) => a + payOf(s, x), 0) } });
/** Which shelves a query would search, and what that costs. The same before running and after. */
export const look = (s: State, sql: string, plan: PlanNode): Search => search(plan, sql, tablesOf(s), filed(s), searchOf(s));
/** Sales written down twice or made up have moved the rows. They stay on the shelves the real ones were filed on. */
function filed(s: State): Layouts { const l = s.layouts.sales; if (!l?.order || !s.trouble?.ids.some((x) => IN_SALES.includes(x))) return s.layouts; const real = truthOf(s).sales, at = new Map<number, number[]>(); tablesOf(s).sales.forEach((x, i) => at.set(x.receipt, [...(at.get(x.receipt) ?? []), i])); return { ...s.layouts, sales: { ...l, order: l.order.flatMap((i) => at.get(real[i]?.receipt) ?? []) } }; }
/** The shelves of today's tables. */
export const floorOf = (s: State): Shelf[] => shelvesOf(truthOf(s), s.layouts, shownOf(s).filter((t) => PER[t]));
/** What tidying would move and cost, or why it can't be done. */
export const quote = (s: State, t: Tidy): TidyPlan | string => { const p = planTidy(truthOf(s), s.layouts, t); return typeof p === 'string' ? p : { ...p, cost: s.vouchers || !s.day ? 0 : Math.round(p.cost * sizeOf(s).pay) }; };
/** `alter table stock cluster by (item)`. It takes no try, only money, or a free tidy-up if a slip paid one. */
export function tidy(s: State, t: Tidy): State | string {
  const p = quote(s, t); if (typeof p === 'string') return p; if (p.cost > s.money) return `That costs $${p.cost}. You have $${s.money}.`; const at = new Map(p.to.flatMap((xs, k) => xs.map((i) => [i, k + 1] as const)));
  return { ...s, money: s.money - p.cost, vouchers: s.vouchers - (s.vouchers && p.moves.length ? 1 : 0), layouts: { ...s.layouts, [t.table]: p.layout }, stock: t.table === 'stock' ? s.stock.map((b, i) => ({ ...b, shelf: at.get(i)! })).sort((a, b) => a.shelf - b.shelf) : s.stock, today: { ...s.today, tidied: s.today.tidied + p.cost } };
}
export { readTidy };
/** Three upgrades to choose from after a day, never one you have. */
export const offers = (s: State): Perk[] => (s.phase === 'closed' && s.day > 0 && s.day < 5 ? mix(makeRng(`${s.seed}:offer:${s.day}`), PERKS).filter((p) => !s.perks.includes(p.id)).slice(0, 3).map((p) => ({ ...p, cost: five(p.cost * sizeOf(s).pay), text: p.text.replace('$8', `$${Math.round(8 * sizeOf(s).pay)}`) })) : []);
export const buy = (s: State, id: string): State => { const p = offers(s).find((x) => x.id === id); return p && s.money >= p.cost ? { ...s, money: s.money - p.cost, perks: [...s.perks, id] } : s; };
/** The next slip in practice, the next morning, or the rent. */
export function next(s: State): State {
  if (s.phase !== 'closed') return s; const clear = { used: 0, free: 0, done: [], gone: [], slips: [], sql: '', bill: undefined };
  if (!s.day) return s.step < LESSONS - 1 ? lesson({ ...s, ...clear, step: s.step + 1, phase: 'work', today: entry(0) }) : { ...newWeek(s.seed) };
  const log = [...s.log, s.today]; if (s.day === 5) return { ...s, log, rent: rentOf(s), money: s.money - rentOf(s), phase: s.money >= rentOf(s) ? 'won' : 'lost' }; return morning({ ...s, ...clear, stock: whole(s), log, day: s.day + 1, phase: 'work', today: entry(s.day + 1) });
}
const keep = (s: State): Monday => ({ money: s.money, perks: s.perks, machines: s.machines ?? [], stock: s.stock, layouts: s.layouts, nextBox: s.nextBox, vouchers: s.vouchers, found: s.found, met: s.met ?? [] });
/** Broken things are taken away at night. */
const whole = (s: State) => (s.trouble?.broken.length ? s.stock.filter((b) => !s.trouble!.broken.includes(b.tag)) : s.stock);
/** Up to three ways to grow, right after paying the rent. One a week. */
export interface Growth { id: string; name: string; text: string; cost: number; rent: number }
export function growths(s: State): Growth[] {
  const size = s.size ?? 0, week = s.week ?? 1, desks = desksOf(s), cost = STEPS[Math.min(STEPS.length - 1, size + desks.length)]; if (s.phase !== 'won' || s.grew?.week === week) return [];
  const all = [...mix(makeRng(`${s.seed}:grow`), DESKS.filter((d) => !desks.includes(d.id))).slice(0, 2), ...(SIZES[size + 1] ? [{ id: 'deep', name: 'Deeper shelves', text: 'Twice the stock, bigger orders, better pay.' }] : [])]; return all.map(({ id, name, text }) => ({ id, name, text, cost, rent: rentNext(add(s, id)) }));
}
const add = (s: State, id: string): State => ({ ...s, grew: { id, week: s.week ?? 1 }, ...(id === 'deep' ? { size: (s.size ?? 0) + 1 } : { desks: [...desksOf(s), id as Table] }) });
export const grow = (s: State, id: string): State => { const g = growths(s).find((x) => x.id === id); return g && s.money >= g.cost ? { ...add(s, id), money: s.money - g.cost } : s; };
/** The next week in the same warehouse. If the rent wasn't paid, the same week again with everything as it was on Monday, but other slips. */
export function nextWeek(s: State): State {
  if (s.phase !== 'won' && s.phase !== 'lost') return s; const won = s.phase === 'won', week = (s.week ?? 1) + (won ? 1 : 0), tries = won ? 0 : (s.tries ?? 0) + 1, r = makeRng(`${s.seed}:weekend`), k = sizeOf(s).deep;
  const from: Monday = won ? { ...keep(s), /* The weekend's customers take what was left over, down to a few of each. */ stock: mix(r, whole(s)).slice(0, 8 * k).sort((a, b) => a.shelf - b.shelf || a.tag - b.tag) } : s.monday ?? { ...keep(newWeek(baseOf(s))), stock: [], money: START };
  return morning({ ...s, machines: [], met: [], ...from, /* a better query stays, even if the week is played again */ ...(from.machines?.length && s.machines?.length ? { machines: from.machines.map((q, i) => s.machines![i] ?? q) } : {}), seed: `${baseOf(s)}~${week}${tries ? `.${tries}` : ''}${/* what was asked before, so it isn't asked again right away */ writePast(pastOf(weekOf(s.seed).plan, readPast(s.seed), s.grew?.week === week - 1 ? desksOf(s).find((d) => d === s.grew!.id) : undefined))}${desksOf(s).map((d) => `+${d}`).join('')}`, week, rent: won ? rentNext(s) : rentOf(s), tries, monday: from, day: 1, step: 0, phase: 'work', used: 0, free: 0, done: [], gone: [], fresh: [], slips: [], doubled: [], rush: false, sql: '', last: '', bill: undefined, today: entry(1), log: [] });
}
export const skipPractice = (s: State): State => (s.day ? s : newWeek(s.seed));
export const dateOf = (s: State) => plus(castOf(s).monday, Math.max(0, s.day - 1));
/** What a result is worth to `probeWith`, before the cost of searching. */
export const worthOf = (s: State) => (r: Result): number => { const b = bill(s, judge(s, r), { searched: [], skipped: [], cost: 0, reads: [] }); return b.slips ? Math.max(0, b.total) : 0; };
/** Is the rent within reach? What's needed a day from here, and what's still on the counter today. */
export interface Track { rent: number; money: number; days: number; perDay: number; made: number; open: number; ahead: boolean; text: string }
export function trackOf(s: State): Track { const days = s.day ? 6 - s.day : 5, before = s.money - s.today.earned + s.today.tidied, perDay = Math.max(0, Math.ceil((rentOf(s) - before) / days)), made = s.today.earned - s.today.tidied, open = openOf(s).reduce((a, x) => a + payOf(s, x), 0), ahead = made >= perDay; return { rent: rentOf(s), money: s.money, days, perDay, made, open, ahead, text: s.money >= rentOf(s) ? 'You have the rent.' : ahead ? `$${made} today. You needed $${perDay}.` : `$${perDay - made} more today keeps you on track for rent.` }; }
/** What a tidy-up would save on searching: today's slips under both layouts, and a bit less each day after, because new things arrive unsorted. */
export interface Saving { today: number; week: number; pays: boolean }
const fields = (x: Slip): [Table, string, unknown[]][] => { const a = x.args; return RAIL.includes(x.job) ? [['stock', 'item', a.lines!.map((l) => l.item)]] : ({ color: [['stock', 'sticker', [a.color]]], combo: [['stock', 'item', [a.item, a.item2]]], except: [['stock', 'item', [a.item]]], count: [['sales', 'item', [a.item]]], more: [['sales', 'item', [a.item]]], buyers: [['sales', 'item', [a.item]]], price: [['prices', 'item', [a.item]]], twice: [['scans', 'door', [a.door]]] } as Record<string, [Table, string, unknown[]][]>)[x.job] ?? (a.customer ? [['sales', 'customer', [a.customer]]] : []); };
function searching(s: State, t: Table): number { const shelves = shelvesOf(truthOf(s), s.layouts, [t]), groups = new Map<string, [string, unknown[]]>(); for (const x of openOf(s)) for (const [table, col, values] of fields(x)) if (table === t) { const k = RAIL.includes(x.job) ? 'rail' : x.job, had = groups.get(k); groups.set(k, [col, [...(had?.[1] ?? []), ...values]]); } const vague = openOf(s).some((x) => x.job === 'again'); /* its item has to be looked up, so that query searches everything */ return [...groups].reduce((a, [k, [col, values]]) => a + (s.layouts[t] && !(k === 'rail' && vague) ? shelves.filter((f) => values.some((v) => (f.min[col] ?? '') <= (v as string) && (f.max[col] ?? '') >= (v as string))).length : shelves.length), 0) * searchOf(s.day ? s : { ...s, day: 1 }); }
export function savingOf(s: State, t: Tidy): Saving { const q = quote(s, t), after = tidy({ ...s, money: 1e6 }, t); if (typeof q === 'string' || typeof after === 'string') return { today: 0, week: 0, pays: false }; const today = searching(s, t.table) - searching(after, t.table), week = Math.round(today * (1 + 0.6 * Math.max(0, 5 - s.day))); return { today, week, pays: week > q.cost * 1.25 }; }
/** Tidy-ups worth offering: only those that save more than they cost in the days that are left, best first. */
export interface TidyOffer { sql: string; tidy: Tidy; cost: number; saving: Saving }
export function tidyOffers(s: State): TidyOffer[] { if (!s.day || s.phase !== 'work') return []; const list: [Table, string, Tidy['how']][] = [['stock', 'item', 'cluster'], ['stock', 'item', 'partition'], ['stock', 'sticker', 'cluster'], ['sales', 'customer', 'cluster'], ['sales', 'item', 'cluster']]; return list.flatMap(([table, by, how]) => { const t: Tidy = { table, how, by: [by] }, q = quote(s, t), saving = savingOf(s, t); return typeof q === 'string' || !q.moves.length || !saving.pays || q.cost > s.money ? [] : /* one item per shelf is better than sorted by item */ s.layouts[table]?.how === 'partition' && how === 'cluster' && s.layouts[table]!.by[0] === by ? [] : [{ sql: `alter table ${table} ${how} by (${by})`, tidy: t, cost: q.cost, saving }]; }).sort((a, b) => b.saving.week - b.cost - (a.saving.week - a.cost)); }
/** Two small bonuses: the first time a technique did real work, and a query SQLFluff has nothing to say about. From Tuesday on. */
export function extras(s: State, b: { fresh?: string[]; clean?: boolean }): State { if ((s.day < 2 && (s.week ?? 1) < 2) || !s.bill || !s.bill.slips) return s; const fresh = (b.fresh ?? []).filter((t) => !s.found.includes(t)), f = fresh.length * NEW, c = b.clean && !s.bill.style && s.bill.total > 0 ? 5 : 0; return { ...s, found: [...s.found, ...fresh], money: s.money + f + c, bill: { ...s.bill, lines: [...s.bill.lines, ...fresh.map((x) => ({ kind: 'bonus' as const, text: `New: ${x}`, amount: NEW })), ...(c ? [{ kind: 'bonus' as const, text: 'Clean SQL', amount: c }] : [])], fresh: s.bill.fresh + f, style: s.bill.style + c, total: s.bill.total + f + c }, today: { ...s.today, earned: s.today.earned + f + c, best: Math.max(s.today.best, s.bill.total + f + c) } }; }

