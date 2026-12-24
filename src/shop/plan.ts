// Which kinds of slips come in on which day, from the second week on. A seed carries what was asked before, so a week can always be made again from its seed alone.
// The first week, and weeks from saves that don't have that in their seed, are still made by `planWeek` in engine.ts.
import { pick, type Rng } from '../contract'; import { JOB, RAIL } from './jobs';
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
  const fits = (days: string[][]) => { const all = days.flat(); return new Set(all).size === all.length && (!fresh || fresh.jobs.every((j) => all.includes(j))) && /* a desk is never quiet for two weeks */ desks.every((d) => d.jobs.some((j) => all.includes(j) || (d !== fresh && had.includes(j)))) && days.every((d, n) => d.filter((j) => JOB[j].kind === 'Pick').length < 2 && /* two lists of the same thing can't be told apart */ d.filter((j) => LISTS.includes(j)).length < 2 && /* and two answers from the same few items are often the same one */ d.filter((j) => WORDS.includes(j)).length < 2 && new Set([...d.flatMap((j) => JOB[j].tables), ...(twists[n].includes('again') ? ['sales'] : [])].filter((t) => t !== 'stock' && t !== 'orders')).size <= TABLES[n]); };
  const price = (days: string[][]) => days.flat().reduce((a, j) => { const at = past.older.indexOf(j); return a + (had.includes(j) && !free(j) ? 100 : at < 0 ? 0 : 4 * (1 - at / past.older.length)); }, 0);
  for (let more = 1; ; more *= 4) { let best: string[][] | undefined, cost = Infinity, found = 0; for (let t = 0; t < 1500 * more && found < 60; t++) { const days = slots.map((xs, d) => xs.map((x) => { const not = x.filter((j) => !past.last[d]?.includes(j)), rested = not.filter((j) => !had.includes(j) || free(j)); return pick(r, rested.length && t < 1000 * more ? rested : not); })); if (!fits(days)) continue; found++; const c = price(days); if (c < cost) { best = days; cost = c; } }
    if (best) return best.map((d, n): Plan => { const own = twists[n].filter((x) => x === 'oldest' || x === 'again'); return [...(n ? [['order', orders[n] - own.length - (twists[n].includes('same') ? 1 : 0)] as Plan[0]] : []), ...own.map((x): Plan[0] => [x, 1]), ...d.map((x): Plan[0] => [x, 1])]; }); }
}
const LISTS = ['unshipped', 'above'], WORDS = ['favorite', 'first', 'second', 'cameback'];
