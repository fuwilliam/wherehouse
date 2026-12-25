// The second machine. Every open question slip is a row in the table `questions`, and a result with a `slip` column answers them one by one.
// Everything about that is in here: the table, what counts as an answer, what the machine may say before it runs, the work that's left for the player, and the best query there is.
import { makeRng } from '../contract'; import type { Result } from '../sql'; import { JOB, RAIL } from './jobs'; import { cell, right as hits, wantOf, type Slip } from './judge'; import { salesStep } from './clean'; import { mix, type Question, type World } from './world'; import { morningOf, openOf, play, type Preview, type State } from './engine';

// ---- the table
/** The word in the `asks` column, by kind of slip. It's on the paper too. A kind that isn't here goes by its own name. */
export const ASKS: Record<string, string> = { count: 'sold', bought: 'spent', buyers: 'buyers', calls: 'calls', price: 'price', favorite: 'favorite', unshipped: 'unshipped', owes: 'owes', twice: 'doubles', quiet: 'quiet', kits: 'kits', passed: 'passed', streak: 'streak', complete: 'complete', supplied: 'supplied', net: 'net', cameback: 'returned', since: 'member', before: 'before', first: 'first', gap: 'gap', more: 'more', second: 'second', share: 'percent', above: 'above', settled: 'settled', jump: 'jump' };
export const asksOf = (job: string) => ASKS[job] ?? job, isQuestion = (x: Pick<Slip, 'job'>) => JOB[x.job].kind !== 'Pick';
/** The number on a question slip. Orders have two digits, these have three. It follows from the day and the slip, so it isn't saved and old saves have it too. */
export const numberOf = (s: Pick<State, 'day'>, x: Slip) => 100 * s.day + x.id;
/** Two machines: from then on the table is there and the papers have a number. */
export const answering = (s: Pick<State, 'machines'>) => (s.machines?.length ?? 0) > 1;
export const questionsOf = (s: State): Question[] => (!answering(s) || !s.day ? [] : openOf(s).filter(isQuestion).map((x) => { const a = x.args; return { id: x.id, slip: numberOf(s, x), customer: x.who, asks: asksOf(x.job), about: a.kit ?? a.door ?? a.supplier ?? a.item ?? a.customer ?? null, day: a.day ?? null, amount: a.amount ?? null }; }));
/** What to write on the paper next to the pay, by column. Undefined for orders, and while there's no such table. */
export const markOf = (s: State, x: Slip): [string, string][] | undefined => (answering(s) && s.day && isQuestion(x) ? [['slip', String(numberOf(s, x))], ['asks', asksOf(x.job)]] : undefined);

// ---- judging
type Cell = ReturnType<typeof cell>; type Shape = 'number' | 'day' | 'word';
/** 420, '420', ' 420.0 ', '$1,420' and '42%' are numbers. In one column with words and days they come as text. */
export const numberIn = (c: Cell | undefined): number | undefined => (typeof c === 'number' ? c : typeof c === 'string' && /^\s*-?\$?(\d+|\d{1,3}(,\d{3})+)(\.\d*)?\s*%?\s*$/.test(c) ? +c.replace(/[$,%]/g, '') : undefined);
const shapeOf = (c: Cell): Shape | undefined => (c === null || c === undefined || (typeof c === 'string' && !c.trim()) ? undefined : numberIn(c) !== undefined ? 'number' : typeof c === 'string' && /^\d{4}-\d\d-\d\d$/.test(c) ? 'day' : 'word');
const plain = (c: Cell): string | number => numberIn(c) ?? String(c).trim().toLowerCase(), alike = (a: Cell, b: Cell) => { const x = plain(a), y = plain(b); return typeof x === 'number' && typeof y === 'number' ? Math.abs(x - y) < 0.005 : x === y; };
export interface Answers { done: number[]; /** Slips that got an answer, right or wrong. */ asks: number[]; /** Why an answer is wrong. Also for slips that aren't in `asks`: rows that could mean more than one thing. That's no answer, and it doesn't depend on what's right. */ notes: { slip: number; text: string }[]; /** Rows for other slips. */ rest: Result['rows'] }
/** Judges each slip on its own rows. Undefined if there's no `slip` column with the number of an open question in it. */
export function slipAnswers(slips: Slip[], w: World, r: Result): Answers | undefined {
  const col = r.columns.find((c) => c.toLowerCase() === 'slip'); if (!col || !w.questions?.length) return;
  const open = new Map(w.questions.map((q) => [q.slip, q])), others = r.columns.filter((c) => c !== col), out: Answers = { done: [], asks: [], notes: [], rest: [] }, mine = new Map<Question, Cell[][]>();
  for (const x of r.rows) { const q = open.get(numberIn(cell(x[col])) ?? NaN); if (q) mine.set(q, [...(mine.get(q) ?? []), others.map((c) => cell(x[c]))]); else out.rest.push(x); } if (!mine.size) return;
  // Columns that only repeat the question, like customer or about, are no answers.
  const echo = (i: number) => (['customer', 'asks', 'about', 'day', 'amount'] as const).some((f) => [...mine].every(([q, rows]) => rows.every((x) => (x[i] === null || q[f] === null ? x[i] === q[f] : alike(x[i], q[f]))))), cols = others.map((_, i) => i).filter((i) => !echo(i));
  for (const [q, rows] of mine) {
    const s = slips.find((x) => x.id === q.id); if (!s) continue; const want = wantOf(s, w); if (want.type === 'boxes') continue;
    const right = want.type === 'value' ? [want.is] : [...want.ids], shape = shapeOf(right[0] ?? null), filled = cols.filter((i) => rows.some((x) => shapeOf(x[i]))), fits = filled.filter((i) => rows.some((x) => shapeOf(x[i]) === shape)); if (!filled.length) continue; // null is no answer
    const named = (name?: string) => fits.find((i) => others[i].toLowerCase() === name), at = fits.length < 2 ? fits[0] : named('answer') ?? (want.type === 'list' ? named(want.key) : undefined);
    if (fits.length > 1 && at === undefined) { out.notes.push({ slip: s.id, text: `${fits.length} columns could be the answer. Call the right one answer` }); continue; }
    const got = at === undefined ? [] : rows.map((x) => x[at]).filter((c) => shapeOf(c)), kinds = got.filter((c, i) => got.findIndex((d) => alike(c, d)) === i);
    if (want.type === 'value' && kinds.length > 1) { out.notes.push({ slip: s.id, text: `${kinds.length} different answers` }); continue; }
    const ok = (c: Cell, x: Cell) => alike(c, x) || (want.type === 'value' && hits(want, numberIn(c) ?? c)), extra = kinds.filter((c) => !right.some((x) => ok(c, x))).length, missing = right.filter((x) => !kinds.some((c) => ok(c, x))).length; out.asks.push(s.id);
    if (!extra && !missing && (want.type === 'value' || kinds.length === got.length)) out.done.push(s.id); else out.notes.push({ slip: s.id, text: want.type === 'value' || at === undefined ? 'wrong answer' : missing || extra ? [missing && `${missing} missing`, extra && `${extra} too many`].filter(Boolean).join(', ') : 'some are listed twice' });
  }
  return out;
}

// ---- the machine
/** A wrong answer from the machine costs this much of what the slip pays. By hand it only costs the query. */
export const WRONG = 0.5;
/** What may be said about a query before it's loaded. `right`, `wrong` and `made` only count what the player can't use anymore: slips that are already filled, or all of them once the day is closed. */
export interface Trial { /** Questions there were this morning. */ all: number; /** How many of them get an answer, right or wrong. */ asked: number; /** How many of them are known by now. */ known: number; right: number; wrong: { who: string; text: string }[]; /** Rows that don't count as an answer, and why. Safe to show at any time. */ unsure: { who: string; text: string }[]; /** Only when the day is closed. */ made?: number; text: string }
/** `s` is the state as it is now, `p` what `preview(morningOf(s), sql, plan, rows, true)` said. Don't show anything else from `p`: its ruling knows the right answers of slips that are still open. */
export function trialOf(s: State, sql: string, p: Preview): Trial {
  const m = morningOf(s), all = openOf(m).filter(isQuestion), over = s.phase !== 'work', known = all.filter((x) => over || s.done.includes(x.id)), r = p.ruling, asked = all.filter((x) => r.asks.includes(x.id)), right = known.filter((x) => r.done.includes(x.id)).length, say = (xs: Slip[]) => xs.flatMap((x) => r.notes.filter((n) => n.slip === x.id).map((n) => ({ who: x.who, text: n.text })));
  const wrong = say(known.filter((x) => r.asks.includes(x.id))), unsure = say(all.filter((x) => !r.asks.includes(x.id))), made = over ? play(m, sql, p, true).money - m.money : undefined, usd = (n: number) => `$${Math.abs(n).toLocaleString('en')}`, some = `${all.length} question${all.length === 1 ? '' : 's'}`;
  const text = !all.length ? 'There were no questions this morning.' : made !== undefined ? `This morning it would have answered ${right} of ${some}${wrong.length ? `, got ${wrong.length} wrong` : ''} and ${made < 0 ? 'lost' : 'made'} ${usd(made)}.` : `It has an answer for ${asked.length} of this morning's ${some}.${known.length ? ` Of the ${known.length} already filled, it gets ${right} right.` : ''}`;
  return { all: all.length, asked: asked.length, known: known.length, right, wrong, unsure, ...(made === undefined ? {} : { made }), text };
}

// ---- what's left to do by hand
/** Slips no table lists, so no machine can fill them. They pay more once there are two machines. */
export const HAND = ['door', 'from', 'except', 'combo', 'newest'], HANDPAY = 1.5;
const byHand = (job: string) => JOB[job].kind === 'Pick' && !RAIL.includes(job);
/** Adds work for the player to the kinds of slips of a day, from tables that are out anyway: two on Monday and Tuesday, one later in the week, when late orders come in too. */
export function handJobs(s: State, jobs: string[]): string[] { if (!answering(s)) return jobs; const out = new Set(['stock', 'orders', ...jobs.flatMap((j) => JOB[j].tables)]), more = mix(makeRng(`${s.seed}:hand:${s.day}`), HAND.filter((j) => !jobs.includes(j) && /* in a deep warehouse something always has that sticker and was at that door */ !(j === 'door' && jobs.includes('color')) && JOB[j].tables.every((t) => out.has(t)))); return [...jobs, ...more.slice(0, Math.max(0, (s.day < 3 ? 2 : 1) - jobs.filter(byHand).length))]; }
/** Those slips pay money, and more of it. */
export function handPay(s: State, slips: Slip[], prize?: number): void { if (answering(s)) for (const x of slips) if (HAND.includes(x.job)) { x.pay = Math.round(((x.reward ? x.pay / (prize ?? 1) : x.pay) * HANDPAY) / 5) * 5; delete x.reward; } }

// ---- the best query there is
/** Every branch reads sales through this step, so whatever is wrong with the data gets fixed in one place. */
export const cleanFor = (met: string[] = []) => salesStep(met, ['receipt', 'customer', 'item', 'qty', 'price', 'sold']), CLEAN = cleanFor();
const join = (on: string) => `inner join cleaned on questions.about = cleaned.${on}`, text = (x: string) => `cast(${x} as varchar) as answer`;
/** Steps a branch needs besides `cleaned`. */
const STEPS: Record<string, string> = {
  paid: 'select\n        receipt,\n        sum(amount) as amount\n    from payments\n    group by receipt',
  pieces: 'select\n        item,\n        sum(qty) as n\n    from cleaned\n    group by item',
  bought: 'select\n        customer,\n        item,\n        sum(qty) as n\n    from cleaned\n    group by customer, item',
  running: 'select\n        customer,\n        sold,\n        sum(qty * price) over (partition by customer order by sold) as total\n    from cleaned',
  sale_days: 'select distinct sold\n    from cleaned',
  islands: 'select sold - cast(row_number() over (order by sold) as integer) as island\n    from sale_days',
  runs: 'select count(*) as n\n    from islands\n    group by island',
  came_back: 'select cleaned.item\n    from returns\n    inner join cleaned on returns.receipt = cleaned.receipt\n    group by cleaned.item\n    order by sum(returns.qty) desc\n    limit 1',
  early: 'select sum(cleaned.qty) as n\n    from cleaned\n    inner join members on cleaned.customer = members.customer\n    where cleaned.sold < members.since',
  settled: 'select\n        cleaned.receipt,\n        cleaned.customer\n    from cleaned\n    inner join payments on cleaned.receipt = payments.receipt\n    group by cleaned.receipt, cleaned.customer, cleaned.qty, cleaned.price\n    having sum(payments.amount) >= cleaned.qty * cleaned.price',
  shares: 'select\n        customer,\n        sum(qty * price) as spent,\n        sum(sum(qty * price)) over () as total\n    from cleaned\n    group by customer',
  ranked: 'select\n        item,\n        rank() over (order by sum(qty) desc) as place\n    from cleaned\n    group by item',
  per_day: 'select\n        sold,\n        sum(qty * price) as total\n    from cleaned\n    group by sold',
  jumps: 'select\n        sold,\n        total - lag(total) over (order by sold) as up\n    from per_day',
};
/** One branch per kind of slip: what it selects next to the slip number, and the rest of it. `where` is added in between. */
const BRANCHES: Record<string, { get: string; from: string; and?: string; end?: string; steps?: string[] }> = {
  count: { get: text('sum(cleaned.qty)'), from: join('item'), end: 'group by questions.slip' },
  bought: { get: text('sum(cleaned.qty * cleaned.price)'), from: join('customer'), end: 'group by questions.slip' },
  buyers: { get: text('count(distinct cleaned.customer)'), from: join('item'), end: 'group by questions.slip' },
  calls: { get: text('count(*)'), from: 'inner join calls on questions.about = lower(trim(calls.item))', end: 'group by questions.slip' },
  price: { get: text('prices.price'), from: 'inner join prices on questions.about = prices.item', and: 'prices.since <= questions.day', end: 'qualify row_number() over (partition by questions.slip order by prices.since desc) = 1' },
  favorite: { get: 'cleaned.item as answer', from: join('customer'), end: 'group by questions.slip, cleaned.item\nqualify row_number() over (partition by questions.slip order by sum(cleaned.qty) desc) = 1' },
  unshipped: { get: text('cleaned.receipt'), from: `${join('customer')}\nleft join shipments on cleaned.receipt = shipments.receipt`, and: 'shipments.receipt is null' },
  owes: { get: text('sum(cleaned.qty * cleaned.price - coalesce(paid.amount, 0))'), from: `${join('customer')}\nleft join paid on cleaned.receipt = paid.receipt`, end: 'group by questions.slip', steps: ['paid'] },
  twice: { get: text('scans.scan'), from: 'inner join scans on questions.about = scans.door', end: 'qualify row_number() over (partition by questions.slip, scans.tag, scans.scanned order by scans.scan) > 1' },
  quiet: { get: text('days.day'), from: 'cross join days\nleft join cleaned on days.day = cleaned.sold', and: 'cleaned.sold is null' },
  kits: { get: text('min(coalesce(pieces.n, 0) // kits.qty)'), from: 'inner join kits on questions.about = kits.kit\nleft join pieces on kits.item = pieces.item', end: 'group by questions.slip', steps: ['pieces'] },
  passed: { get: text('min(running.sold)'), from: 'inner join running on questions.about = running.customer', and: 'running.total > questions.amount', end: 'group by questions.slip', steps: ['running'] },
  streak: { get: text('max(runs.n)'), from: 'cross join runs', end: 'group by questions.slip', steps: ['sale_days', 'islands', 'runs'] },
  complete: { get: 'kits.kit as answer', from: 'cross join kits\nleft join bought on questions.about = bought.customer and kits.item = bought.item', end: 'group by questions.slip, kits.kit\nhaving bool_and(coalesce(bought.n, 0) >= kits.qty)', steps: ['bought'] },
  supplied: { get: text('sum(cleaned.qty * cleaned.price)'), from: 'inner join suppliers on questions.about = suppliers.supplier\ninner join cleaned on suppliers.item = cleaned.item', end: 'group by questions.slip' },
  net: { get: text('sum((cleaned.qty - coalesce(returns.qty, 0)) * cleaned.price)'), from: `${join('customer')}\nleft join returns on cleaned.receipt = returns.receipt`, end: 'group by questions.slip' },
  cameback: { get: 'came_back.item as answer', from: 'cross join came_back', steps: ['came_back'] },
  since: { get: text('sum(cleaned.qty * cleaned.price)'), from: `${join('customer')}\ninner join members on cleaned.customer = members.customer`, and: 'cleaned.sold >= members.since', end: 'group by questions.slip' },
  before: { get: text('early.n'), from: 'cross join early', steps: ['early'] },
  first: { get: 'cleaned.item as answer', from: join('customer'), end: 'qualify row_number() over (partition by questions.slip order by cleaned.sold) = 1' },
  gap: { get: text('max(cleaned.sold) - min(cleaned.sold)'), from: join('customer'), end: 'group by questions.slip' },
  more: { get: text('sum(case when cleaned.sold >= questions.day then cleaned.qty else -cleaned.qty end)'), from: join('item'), end: 'group by questions.slip' },
  second: { get: 'ranked.item as answer', from: 'cross join ranked', and: 'ranked.place = 2', steps: ['ranked'] },
  share: { get: text('cast(round(100.0 * shares.spent / shares.total) as integer)'), from: 'inner join shares on questions.about = shares.customer', steps: ['shares'] },
  above: { get: text('cleaned.receipt'), from: join('customer'), end: 'qualify cleaned.qty * cleaned.price > avg(cleaned.qty * cleaned.price) over (partition by questions.slip)' },
  settled: { get: text('count(*)'), from: 'inner join settled on questions.about = settled.customer', end: 'group by questions.slip', steps: ['settled'] },
  jump: { get: text('jumps.sold'), from: 'cross join jumps', and: 'jumps.up is not null', end: 'qualify row_number() over (partition by questions.slip order by jumps.up desc) = 1', steps: ['per_day', 'jumps'] },
};
/** The kinds this can answer. */
export const ANSWERS = Object.keys(BRANCHES);
/** Clean names are in small letters, so what they're compared to has to be too. */
const lowered = (sql: string) => sql.replace(/questions\.about = (\w+)\.customer/g, 'lower(questions.about) = $1.customer').replace(/= members\.customer/g, '= lower(members.customer)');
/** The best query for a machine that knows these kinds: one branch each, joined with `union all`. '' if there are none. `clean` is `cleanFor(s.met)` for someone who knows every surprise so far. */
export function answerFor(kinds: string[], clean = CLEAN): string {
  const mine = ANSWERS.filter((k) => kinds.includes(k)); if (!mine.length) return ''; const need = new Set(mine.flatMap((k) => BRANCHES[k].steps ?? [])), body = mine.map((k) => { const { get, from, and, end } = BRANCHES[k], asks = `questions.asks = '${ASKS[k]}'`; return `select\n    questions.slip,\n    ${get}\nfrom questions\n${from}\nwhere ${asks}${and ? ` and ${and}` : ''}${end ? `\n${end}` : ''}`; }), steps = Object.keys(STEPS).filter((k) => need.has(k)).map((k) => [k, STEPS[k]]);
  const small = clean.includes('lower(trim(customer))') ? lowered : (x: string) => x, all = [...(/\bcleaned\b/.test([...body, ...steps.map((x) => x[1])].join(' ')) ? [['cleaned', clean]] : []), ...steps]; return small(`${all.length ? `with ${all.map(([k, q]) => `${k} as (\n    ${q}\n)`).join(',\n\n')}\n\n` : ''}${body.join('\n\nunion all\n\n')}`);
}
/** The kinds a query already has a branch for, going by the words it compares `asks` to. */
export const kindsIn = (sql: string): string[] => ANSWERS.filter((k) => new RegExp(`'${ASKS[k]}'`, 'i').test(sql));
