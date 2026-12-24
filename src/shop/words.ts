// What people say about the day, and what the end of the week says. Everything here has to be true for what just happened.
import { makeRng, pick } from '../contract'; import { JOB, RAIL, many } from './jobs'; import type { Slip } from './judge'; import { slipsOf, type State } from './engine'; import { mix } from './world';
const usd = (n: number) => `$${n.toLocaleString('en')}`;
export interface Review { who: string; stars: number; text: string; slip: number }
const goods = (x: Slip) => (x.args.lines ?? []).map((l) => many(l.qty, l.item)).join(' and ');
const GOOD: Record<string, (x: Slip) => string[]> = {
  order: (x) => [`I ordered ${goods(x)} and got ${goods(x)}. Unheard of.`, `Got my ${goods(x)}. My husband says we didn't need them.`, `Ordered ${goods(x)}. All in one piece.`, `${goods(x)}, on time. I had my angry voice ready.`, `The box said ${goods(x)} and so did the inside.`, `Got ${goods(x)}. My neighbor wants to know where from.`],
  again: (x) => [`I said "same as last time" and they sent ${goods(x)}. They remembered. I didn't.`, `Got ${goods(x)} again. No regrets.`, `Same as last time: ${goods(x)}. I'm not good at change.`],
  Pick: () => ['Got exactly what I asked for. I checked twice.', 'Everything I asked for, and nothing else in the van.', 'Fast. I was still in my bathrobe.', 'I counted them. Then my son counted them. All there.', 'Took them ten minutes. I took longer to write the slip.'],
  Count: () => ['I asked a question and got a number. Lovely.', "They counted so I didn't have to.", 'Got my answer. Won the bet.', 'I had guessed. I was way off.', 'Asked before lunch, knew before dessert.'],
  Bill: () => ["The amount was right. I was hoping it wasn't.", 'Right to the dollar. My accountant sends his love.', 'I argued with this number for an hour and lost.', 'I added it up myself and got the same. Took me all night.', 'Printed it out and put it on the fridge.'],
  Find: () => ['They found it. I had already blamed my brother.', 'I asked and they just knew. Weird feeling.', 'They had the answer the same day. I had been at it for a week.'],
  'Clean up': () => ['No more doubles on the list. I had started to trust them.', 'The list is shorter now and I like it better.'],
  Pack: () => ['Asked about the kits. They knew their kits.', 'Good answer about the kits. I still have no garden.'],
};
const BAD: Record<string, (x: Slip) => string[]> = {
  order: (x) => [`Ordered ${goods(x)}. Got a nice view of an empty porch.`, `Still waiting for ${goods(x)}. I've started describing them to visitors.`],
  again: () => ['I said "same as last time". Last time something came.', "Asked for the same as last time. They asked what that was. I don't know either."],
  Pick: () => ["I cleared out the whole garage for this. It's a very clean garage now.", 'Nothing came. The dog sat at the door all day.'],
  Count: () => ["I asked how many. They said they'd get back to me.", 'Never got my answer. I\'ve been telling people "a few".'],
  Bill: () => ['Nobody could tell me the amount.', "I asked for one number. I'd have taken a rough one."],
  Find: () => ["They didn't find it. I didn't either, but I'm not a warehouse.", 'Asked on the phone. Still on hold.'],
  'Clean up': () => ['Everything is on the list two times. Everything is on the list two times.', 'The scanner still counts everything twice.'],
  Pack: () => ['Asked about the kits. It went quiet.', 'Nobody could tell me about the kits. I packed my own. It was wrong.'],
};
const keyOf = (x: Slip) => (x.job === 'again' ? 'again' : RAIL.includes(x.job) ? 'order' : JOB[x.job].kind);
/** Up to three reviews for a closed day, from the people on its slips. Unhappy ones first, but always a happy one if there was one. */
export function reviewsOf(s: State): Review[] {
  const r = makeRng(`${s.seed}:reviews:${s.day}`), used = new Set<string>(), nth = ((s.week ?? 1) - 1) * 5 + s.day, /* starts somewhere else every day, so the same line doesn't come back tomorrow */ say = (xs: string[]) => { const at = nth % xs.length, t = [...xs.slice(at), ...xs.slice(0, at)].find((x) => !used.has(x)) ?? xs[at]; used.add(t); return t; };
  const all = mix(r, slipsOf(s)).map((x) => ({ x, done: s.done.includes(x.id), extra: s.done.includes(x.id) ? s.today.extra[x.id] ?? 0 : 0 })).map((o) => ({ ...o, stars: !o.done ? pick(r, [1, 1, 2]) : o.extra > 6 ? 2 : o.extra ? 3 : 5 })).sort((a, b) => a.stars - b.stars);
  const people = new Set<string>(), one = all.filter(({ x }) => { const first = !people.has(x.who); people.add(x.who); return first; }), happy = one.filter((o) => o.stars === 5), sad = one.filter((o) => o.stars < 5);
  return [...sad.slice(0, happy.length ? 2 : 3), ...happy].slice(0, 3).map(({ x, done, extra, stars }) => ({ who: x.who, slip: x.id, stars, text: !done ? say(BAD[keyOf(x)](x)) : extra ? `Got what I asked for, plus ${extra === 1 ? "one thing I didn't. The driver took it back." : `${extra} things I didn't. The driver took them back.`}` : say(GOOD[keyOf(x)](x)) })).filter((v, i, all) => all.findIndex((u) => u.text === v.text) === i);
}
/** What to look at after a wrong answer. It points at the trap in the data, not at the query. */
const NUDGE: Record<string, string> = {
  count: 'One sale can be for several pieces, see qty.', bought: 'One sale can be for several pieces, see qty.', buyers: 'Some customers bought it more than once.', calls: 'Some were typed with capitals or extra spaces.', price: 'Take the last price that started on or before that day.', favorite: 'Count pieces, not sales, see qty.',
  unshipped: 'Look for receipts that are not in shipments.', owes: 'A receipt can have two payments, or none. A join then counts the sale twice, or loses it.', twice: 'The same tag at the same door and time is a double. The lowest scan stays.', quiet: 'Start from days and look for what is not in sales.', kits: 'The part you have the least of decides how many kits.', passed: 'Add the sales up day by day and take the first day over it.', streak: 'Two sales on one day are still one day.', complete: 'They need enough of every part in the kit.',
  net: 'Most sales have nothing in returns. An inner join loses those, a left join gives them null.', cameback: 'returns only has receipts. What was on them is in sales.', supplied: 'One sale can be for several pieces, see qty.', since: 'Leave out what they bought before the day in since.', before: 'Some of them bought more than one thing before they joined.', from: 'stock has the items, suppliers says who makes them.', again: 'Find their last sale first, then that item in stock.', except: 'A sticker that is null is not the same as another color, and <> skips it.', door: 'One thing can be scanned at several doors. Only its last scan counts.',
};
export const nudgeOf = (x: Slip): string => NUDGE[x.job] ?? '';
/** One true reason to play another week. */
export function again(s: State): string {
  const sum = (f: (e: State['log'][0]) => number) => s.log.reduce((a, e) => a + f(e), 0), lost = sum((e) => e.lost), missed = sum((e) => e.missed), back = sum((e) => e.back), returned = sum((e) => e.returned), shelves = sum((e) => e.searched), best = Math.max(0, ...s.log.map((e) => e.best)), short = -s.money, slips = `${missed} ${missed === 1 ? 'slip' : 'slips'}`;
  if (s.phase === 'lost') return back >= short ? `You were ${usd(short)} short. Putting ${returned} things back cost ${usd(back)}.` : lost >= short ? `You were ${usd(short)} short. The ${slips} you missed paid ${usd(lost)}.` : `You were ${usd(short)} short.`;
  if (missed) return `You missed ${slips} this week, worth ${usd(lost)}.`; if (!Object.keys(s.layouts).length && shelves) return `You searched ${shelves} shelves this week and never tidied one.`; return `Your best query made ${usd(best)}.`;
}
