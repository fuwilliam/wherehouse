// Which kinds of slips come in on which day, from the second week on. A seed carries what was asked before, so a week can always be made again from its seed alone.
// The first week, and weeks from saves that don't have that in their seed, are still made by `planWeek` in engine.ts.
import { pick, type Rng } from '../contract'; import { JOB, RAIL } from './jobs'; import { mix } from './world';
/** `last` is last week by day, from 1, `older` everything before that, latest first. `fresh` is a desk that's new this week. */
export interface Past { fresh?: string; last: string[][]; older: string[] }
export type Plan = [job: string, howMany: number][];
interface Desk { id: string; jobs: [string, string] }
/** `abc~3.1|returns/net,count/combo,price/.../.../.../owes,quiet+returns`: the new desk, last week's five days, and the rest. */
export const writePast = (p: Past): string => `|${[p.fresh ?? '', ...[1, 2, 3, 4, 5].map((d) => (p.last[d] ?? []).join(',')), p.older.join(',')].join('/')}`;
export function readPast(seed: string): Past | undefined { const m = /\|([^+]*)/.exec(seed); if (!m) return; const [fresh, ...xs] = m[1].split('/'), kinds = (x?: string) => (x ?? '').split(',').filter((j) => JOB[j]); return { fresh: fresh || undefined, last: [[], ...[0, 1, 2, 3, 4].map((d) => kinds(xs[d]))], older: kinds(xs[5]) }; }
/** What next week should know, after a week with this plan. */
export function pastOf(plan: Plan[], before: Past | undefined, fresh?: string): Past { const last = [[], ...plan.slice(1).map((d) => d.map(([j]) => j).filter((j) => !RAIL.includes(j)))], now = last.flat(), older = [...(before?.last.flat() ?? []), ...(before?.older ?? [])]; return { fresh, last, older: [...new Set(older)].filter((j) => !now.includes(j)) }; }

const EASY = ['count', 'bought', 'buyers', 'price', 'calls', 'first', 'gap', 'more'], PICKS = ['except', 'combo', 'color', 'newest'], HARD = ['favorite', 'unshipped', 'owes', 'twice', 'door', 'quiet', 'kits', 'second', 'share', 'above', 'settled'], TOP = ['passed', 'streak', 'complete', 'jump'];
/** Tables a day may use besides `stock` and `orders`. */ const TABLES = [0, 2, 1, 2, 2, 2];
/** `twists` are the kinds on the rail that day, `orders` how many papers are on it. Never the same kind on the same weekday as last week, and nothing from last week as long as there's something else. What wasn't asked for the longest goes first. */
export function planNext(r: Rng, twists: string[][], orders: number[], desks: Desk[], past: Past): Plan[] {
  const extra = desks.flatMap((d) => d.jobs), hard = [...HARD, ...extra], fresh = desks.find((d) => d.id === past.fresh), had = past.last.flat(), free = (j: string) => !!fresh?.jobs.includes(j);
  const slots = [[], [PICKS, EASY, fresh?.jobs ?? hard], [PICKS, EASY], [EASY, hard], [[...PICKS, 'door', ...EASY], hard], [hard, TOP]];
  const fits = (days: string[][], ease: number) => { const all = days.flat(); return new Set(all).size === all.length && (!fresh || fresh.jobs.every((j) => all.includes(j))) && /* a desk is never quiet for two weeks */ (ease > 0 || desks.every((d) => d.jobs.some((j) => all.includes(j) || (d !== fresh && had.includes(j))))) && days.every((d, n) => d.filter((j) => JOB[j].kind === 'Pick').length < 2 && /* two lists of the same thing can't be told apart */ (ease > 1 || d.filter((j) => LISTS.includes(j)).length < 2) && /* and two answers from the same few items are often the same one */ (ease > 1 || d.filter((j) => WORDS.includes(j)).length < 2) && new Set([...d.flatMap((j) => JOB[j].tables), ...(twists[n].includes('again') ? ['sales'] : [])].filter((t) => t !== 'stock' && t !== 'orders')).size <= TABLES[n]); };
  const price = (days: string[][]) => days.flat().reduce((a, j) => { const at = past.older.indexOf(j); return a + (had.includes(j) && !free(j) ? 100 : at < 0 ? 0 : 4 * (1 - at / past.older.length)); }, 0);
  // What has to come goes in first: both kinds of a new desk, one of them on Monday, and one of every desk that was quiet last week. If no week fits, the rules give way one at a time, so there's always an answer.
  const quiet = desks.filter((d) => d !== fresh && !d.jobs.some((j) => had.includes(j)));
  // A desk with only one question asks it on Monday again if its first week is played again.
  const asks = fresh?.jobs.filter((j) => JOB[j].kind !== 'Pick') ?? [], other = asks.filter((j) => !past.last[1]?.includes(j)), first = other.length ? other : asks;
  for (let ease = 0; ease < 4; ease++) { let best: string[][] | undefined, cost = Infinity, found = 0; for (let t = 0; t < 3000 && found < 60; t++) {
    const days: (string | undefined)[][] = slots.map((xs) => xs.map(() => undefined)), used = new Set<string>(), put = (d: number, k: number, j: string) => { days[d][k] = j; used.add(j); return ease > 2 || !past.last[d]?.includes(j); }, one = first.length ? pick(r, first) : undefined, must = [...(fresh ? fresh.jobs.filter((j) => j !== one) : []), ...(ease ? [] : quiet.map((d) => pick(r, d.jobs)))], places = mix(r, [[3, 1], [4, 1], [5, 0]]);
    if (one) put(1, 2, one); if (!must.every((j, i) => put(places[i][0], places[i][1], j))) continue;
    const full = slots.every((xs, d) => xs.every((x, k) => { if (days[d][k]) return true; const not = x.filter((j) => !used.has(j) && (ease > 2 || !past.last[d]?.includes(j))), rested = not.filter((j) => !had.includes(j)), from = rested.length && t < 2000 ? rested : not; return from.length > 0 && (put(d, k, pick(r, from)), true); }));
    if (!full || !fits(days as string[][], ease)) continue; found++; const c = price(days as string[][]); if (c < cost) { best = days as string[][]; cost = c; } }
    if (best) return best.map((d, n): Plan => { const own = twists[n].filter((x) => x === 'oldest' || x === 'again'); return [...(n ? [['order', orders[n] - own.length - (twists[n].includes('same') ? 1 : 0)] as Plan[0]] : []), ...own.map((x): Plan[0] => [x, 1]), ...d.map((x): Plan[0] => [x, 1])]; }); }
  throw new Error('No plan for next week');
}
export const LISTS = ['unshipped', 'above'], /** Their answer is an item. */ WORDS = ['favorite', 'first', 'second', 'cameback'];
