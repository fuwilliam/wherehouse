// What the machines did this morning, what may be said about a query before it's loaded, and which queries there are to choose from.
// Everything here is kept in the saved game, so a reload changes nothing. All new fields are optional: old saves don't have them.
import type { Slip } from './judge'; import { RAIL } from './jobs'; import { isQuestion, trialOf } from './questions'; import { draftOf, fit, morningOf, openOf, payOf, type Preview, type State } from './engine';
/** One machine's turn. Names are who the slips are from. */
export interface Turn { machine: number; /** How many slips of its own kind were there, and how many of those it did. */ due: number; did: number; /** Slips of another kind it did as well. */ more: number; missed: string[]; /** Answers that weren't right. */ wrong: string[]; /** What the wrong answers cost. */ fine?: number; /** Why something in the result wasn't an answer. */ unsure?: string; back: number; made: number; /** Why it didn't run at all. */ stopped?: string; /** Another query was loaded since. */ changed?: true }
declare module './engine' {
  interface Entry { /** The money in the morning, before anything ran. */ start?: number; turns?: Turn[] }
  interface State { /** The last query you ran yourself that did something, for each machine. */ own?: string[]; /** What was in each machine before the query that's in it now. */ before?: string[] }
}
const usd = (n: number) => `${n < 0 ? '-' : ''}$${Math.abs(n).toLocaleString('en')}`, plus = (n: number) => `${n > 0 ? '+' : ''}${usd(n)}`, s2 = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`, list = (xs: string[]) => { const all = [...new Set(xs)]; return all.length > 3 ? `${all.slice(0, 2).join(', ')} and ${all.length - 2} more` : all.join(', ').replace(/, ([^,]*)$/, ' and $1'); };
export const MACHINES = [{ id: 'machine', name: 'machine', slip: 'order' }, { id: 'answers', name: 'answer machine', slip: 'question' }] as const;
/** The slips a machine is there for: orders for the first, questions for the second. */
export const isFor = (n: number) => (x: Slip) => (n ? isQuestion(x) : RAIL.includes(x.job));

// ---- the morning
/** Writes down the money a day starts with. Once something ran it's too late to know. */
export const begun = (s: State): State => (!s.day || s.today.start !== undefined || s.used || s.today.ran || s.today.asked || s.today.earned || s.today.tidied ? s : { ...s, today: { ...s.today, start: s.money } });
/** Adds what machine `n` just did. `before` is the day as it was, `why` is set if the query didn't run. */
export function noted(before: State, after: State, n: number, p?: Preview, why?: string): State {
  const due = openOf(before).filter(isFor(n)), did = due.filter((x) => after.done.includes(x.id)), who = (xs: Slip[]) => xs.map((x) => x.who), wrong = p ? openOf(before).filter((x) => p.asks.includes(x.id) && !after.done.includes(x.id)) : [];
  const odd = n ? p?.ruling.notes.find((x) => !p.asks.includes(x.slip)) : undefined, fine = p ? -(after.bill?.wrong ?? 0) : 0;
  const t: Turn = { machine: n, due: due.length, did: did.length, more: after.done.length - before.done.length - did.length, missed: who(due.filter((x) => !did.includes(x) && !wrong.includes(x))), wrong: who(wrong), ...(fine ? { fine } : {}), ...(odd ? { unsure: `${before.slips.find((x) => x.id === odd.slip)!.who}: ${odd.text}.` } : {}), back: p?.extra.length ?? 0, made: after.money - before.money, ...(why ? { stopped: why } : {}) };
  return { ...after, today: { ...after.today, turns: [...(after.today.turns ?? []), t] } };
}
/** Should the player look at it? Nobody expects the second machine to know every kind of question, so for that one only a wrong answer, or none at all, counts. */
export const failed = (t: Turn) => !!t.stopped || !!t.wrong.length || (t.machine ? !!t.due && !t.did : !!t.missed.length);
/** The first machine that needs another query and didn't get one yet. */
export const toFix = (s: State): Turn | undefined => (s.today.turns ?? []).find((t) => failed(t) && !t.changed && !!s.machines?.[t.machine]);
/** One turn in a line or two. */
export function said(t: Turn): string[] {
  const { name, slip } = MACHINES[t.machine]; if (t.stopped) return [`The ${name} stopped. ${t.stopped}`]; const all = t.due > 0 && t.did === t.due, verb = t.machine ? 'answered' : 'filled';
  return [`The ${name} ${t.due ? `${verb} ${all ? (t.due > 2 ? `all ${t.due}` : t.due > 1 ? 'both' : 'the only') : `${t.did} of ${t.due}`} ${slip}${t.due > 1 ? 's' : ''}` : `had no ${slip}s to ${t.machine ? 'answer' : 'fill'}`}${t.more ? `, did ${s2(t.more, 'other slip')}` : ''}${t.back ? ` and put ${s2(t.back, 'thing')} back` : ''}. ${plus(t.made)}`, ...(t.wrong.length ? [`Wrong answer for ${list(t.wrong)}.${t.fine ? ` That cost ${usd(t.fine)}, half of what ${t.wrong.length > 1 ? 'the slips pay' : 'the slip pays'}.` : ''}`] : []), ...(t.missed.length ? [`${t.machine ? 'No answer for' : 'It missed'} ${list(t.missed)}.`] : []), ...(t.unsure ? [t.unsure] : [])];
}

// ---- loading a query
/** What may be said about a query before it's loaded, going by this morning's slips. Trying is free, so for questions `trialOf` decides what gives nothing away. */
export function trialText(s: State, sql: string, p: Preview, n: number): string {
  if (n) { const t = trialOf(s, sql, p), odd = [...t.wrong, ...t.unsure][0]; return `${t.text}${odd ? ` ${odd.who}: ${odd.text}.` : ''}${t.asked ? ' A wrong answer costs half of what the slip pays.' : ''}`; }
  const all = openOf(morningOf(s)).filter(isFor(0)), back = p.extra.length, made = p.bill.total; if (!all.length) return "Nobody ordered anything this morning, so there's nothing to try it on.";
  return `This morning it would have filled ${all.filter((x) => p.ruling.done.includes(x.id)).length} of ${s2(all.length, 'order')}${back ? `, put ${s2(back, 'thing')} back` : ''} and ${made < 0 ? 'lost' : 'made'} ${usd(Math.abs(made))}.`;
}
/** A query the player can start from when a machine is loaded. `where` finishes the sentence "On the screen: ...". */
export interface Choice { key: 'in' | 'last' | 'before' | 'mine'; name: string; where: string; sql: string }
const same = (a: string, b: string) => a.replace(/\s+/g, ' ').trim() === b.replace(/\s+/g, ' ').trim();
/** The first one is what the machine opens with. `mine` is something that was typed for it and never loaded. */
export function choicesOf(s: State, n: number, mine = ''): Choice[] {
  const on = s.machines?.[n], all: Choice[] = [on ? { key: 'in', name: 'In the machine', where: "the query that's in the machine", sql: on } : (n ? s.draft2 : s.draft) ? { key: 'in', name: 'Was in the machine', where: 'the query that was in the machine', sql: draftOf(s, n) } : { key: 'in', name: n ? 'Your last query' : 'Best so far', where: n ? 'the last query you ran that reads questions' : 'your query that filled the most orders', sql: draftOf(s, n) }, { key: 'last', name: 'Your last query', where: `the last query you ran that ${n ? 'answered a question' : 'filled an order'}`, sql: s.own?.[n] ?? '' }, { key: 'before', name: 'The one before', where: 'the query that was in the machine before', sql: s.before?.[n] ?? '' }, { key: 'mine', name: 'Not loaded yet', where: "what you typed earlier and didn't load", sql: mine }];
  return all.filter((c, i) => c.sql.trim() && all.findIndex((d) => same(c.sql, d.sql)) === i);
}
/** Keeps a query the player ran, for the machines that could use it. */
export function remember(s: State, sql: string, done: number[]): State { const own = [0, 1].map((n) => (s.slips.some((x) => done.includes(x.id) && isFor(n)(x)) ? sql : s.own?.[n] ?? '')); return s.day && own.some((q, n) => q !== (s.own?.[n] ?? '')) ? { ...s, own } : s; }
/** Loads a query, and keeps the one it replaces. */
export function swap(s: State, sql: string, n: number): State {
  const old = s.machines?.[n] ?? '', t = fit(s, sql, n); if (same(old, sql)) return t; const before = [0, 1].map((i) => (i === n && old ? old : s.before?.[i] ?? ''));
  return { ...t, before, today: { ...t.today, ...(t.today.turns ? { turns: t.today.turns.map((x) => (x.machine === n ? { ...x, changed: true as const } : x)) } : {}) } };
}
/** Slips of this machine's kind that its last turn left, and that are still open. */
export const leftFor = (s: State, n: number): Slip[] => (s.phase === 'work' && s.today.turns?.some((t) => t.machine === n && failed(t)) ? openOf(s).filter(isFor(n)) : []);

// ---- money
/** What was spent today on upgrades and in the workshop. Unknown on a day that started before this was written down. */
export const spentOf = (s: State): number | undefined => (s.today.start === undefined ? undefined : s.today.start + s.today.earned - s.today.tidied - s.money);
/** Someone here pays with a tidy-up. */
export const prizeOf = (s: State): string | undefined => { const x = openOf(s).find((y) => y.reward); return x && `${x.who} pays ${usd(payOf(s, x))} and a tidy-up: the next time you sort a table it's free.`; };
