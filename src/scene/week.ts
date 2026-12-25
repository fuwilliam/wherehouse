// Runs the week: loads the tables, asks the engine what a query does, and tells the room what to show.
import { duck, openDuck } from '../duck'; import type { Result } from '../sql'; import { lint, openFluff } from '../fluff'; import { probeWith, TECH } from '../game/techniques';
import { DAYS, automate, build, dueOf, morningOf, shopOpen, workshop, type Tool, buy, castOf, close, extras, floorOf, hintOf, left, growths, grow, rentNext, DESKS, backPrice, newWeek, newsOf, next, nextWeek, offers, openOf, payOf, play, preview, quote, readTidy, restore, slipsOf, tablesOf, textOf, tidy, tidyOffers, trackOf, truthOf, worthOf, rentOf, searchOf, LESSONS, SIZES, START, type Preview, type State } from '../shop/engine';
import { surprisesOf } from '../shop/surprises'; import { MACHINES, begun, choicesOf, failed, isFor, leftFor, noted, prizeOf, remember, said, spentOf, swap, toFix, trialText, type Choice } from '../shop/turns';
import { cell, wantOf, type Slip } from '../shop/judge'; import { JOB, RAIL } from '../shop/jobs'; import { explain, knownOf, loadedOf, schemaOf, showsOf } from '../shop/names'; import { TABLES, worldSql, type Table } from '../shop/world'; import { again, nudgeOf, reviewsOf } from '../shop/words'; import { answerFor, markOf } from '../shop/questions';
import { fields, letter, offer, perk, review, sheet, type Card, type Inside } from './cards'; import * as room from './room';
const KEY = 'wherehouse.week', $ = <E extends HTMLElement>(s: string) => document.querySelector<E>(s)!, ed = $<HTMLTextAreaElement>('textarea');
let s: State, busy = true, mode: 'sql' | 'next' | 'load' = 'sql', turn = 0, timer = 0, term: any, helped = 0, shown = 0, told = 0;
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as { week?: unknown; best?: number; played?: boolean; text?: { at: string; sql: string } }; } catch { return {}; } }, write = (x: object) => { try { localStorage.setItem(KEY, JSON.stringify({ ...read(), ...x })); } catch { /* private window: play without saving */ } };
/** The game that's waiting while someone looks at practice again. It's already saved, and practice never is. */
let away: { s: State; text: string } | undefined, /** Typed before a reload or before practice, put back once the day is open. */ waiting = '', /** The machine is typing. */ typing = false;
const save = () => { if (!away) write({ week: s }); }, seed = () => crypto.randomUUID().slice(0, 8), usd = (n: number) => `${n < 0 ? '-' : ''}$${Math.abs(n).toLocaleString('en')}`, plus = (n: number) => `${n < 0 ? '-' : n ? '+' : ''}$${Math.abs(n).toLocaleString('en')}`, s2 = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const say = (text: string, bad = false) => { term.say(text, bad); $('.sr').textContent = text; };

// ---- what's on the screen
const line = (a: string, b: string, width = 50) => ({ fixed: a.slice(0, width - b.length - 1).padEnd(width - b.length) + b }), row = (a: string, n: number) => line(a, plus(n));
function grid(r: Result, most = 14) { if (r.rows.length === most + 1) most++; const cs = r.columns, rows = r.rows.slice(0, most).map((x) => cs.map((c) => String(cell(x[c]) ?? 'null'))), w = cs.map((c, i) => Math.max(c.length, ...rows.map((x) => x[i].length))), out = (x: string[]) => x.map((v, i) => v.padEnd(w[i])).join('  ').trimEnd(); if (!r.rows.length) return [{ fixed: out(cs), head: 1 }, { fixed: 'No rows.' }]; return [{ fixed: out(cs), head: 1 }, ...rows.map((x) => ({ fixed: out(x) })), ...(r.rows.length > most ? [{ fixed: `${r.rows.length - most} more rows`, head: 1 }] : [])]; }
let line0 = 0;
/** Counts the cash up or down, moves coins in the jar and says how much it was. `now` only sets it. */
function money(to: number, now = false) { const from = shown, rent = s.day ? rentOf(s) : 0; shown = to; room.setMoney(to, rent, now || line0 !== rent); line0 = rent; if (to > from) room.moreMoney(6); if (to !== from && !now && s.day) { const d = $('.delta'); d.textContent = plus(to - from); d.className = `delta ${to > from ? 'up' : 'down'}`; void d.offsetWidth; d.classList.add('go'); } return room.tween(Math.min(700, 200 + Math.abs(to - from) * 4), (k: number) => { $('.cash').textContent = usd(Math.round(from + (to - from) * (1 - (1 - k) ** 3))); }); }
function header() { $('.day').textContent = s.day ? `${(s.week ?? 1) > 1 ? `Week ${s.week}, ` : ''}${DAYS[s.day]}` : `Practice ${s.step + 1} of ${LESSONS}`; const n = left(s); $('.left').textContent = s.day && s.phase === 'work' ? `${s2(n, 'query').replace('querys', 'queries')} left` : ''; $('.rent').textContent = !s.day || s.phase === 'lost' ? '' : s.phase === 'won' ? 'Rent paid' : `Rent ${usd(rentOf(s))}, due Friday`; $('.cash').hidden = !s.day; $('.skip').hidden = !!s.day; $('.skip').textContent = away ? 'Back to your game' : 'Skip practice'; fixButton(); $('.shut').hidden = !s.day || s.phase !== 'work' || mode === 'load'; $('.hint').hidden = s.phase !== 'work' && mode !== 'load'; $('.shop').hidden = !shopOpen(s); }

// ---- paper
const needsBox = (x: Slip) => JOB[x.job].kind === 'Pick', payText = (x: Slip) => `${usd(payOf(s, x))}${x.reward ? ' + tidy-up' : ''}`;
function slipCard(x: Slip): Card { const l = x.args.lines, key = `slip${x.id}`; if (!RAIL.includes(x.job) || !l) return { key, kind: 'slip', draw: letter(x.who, textOf(x), payText(x), markOf(s, x)) }; const again = x.job === 'again'; return { key, kind: 'slip', draw: fields([['customer', x.who], ['item', again ? 'null' : l.map((o) => o.item).join(' + ')], ['qty', l.map((o) => o.qty).join(' + ')]], again ? 'Same as last time' : x.job === 'oldest' ? 'The oldest ones' : '', payText(x)) }; }
function rail(): Card[] {
  const slips = openOf(s).map(slipCard), papers: Card[] = schemaOf(s).filter((x) => x.table !== 'stock' && x.table !== 'orders').map((x) => ({ key: `table${x.table}`, kind: 'sheet', color: '#ece6d6', click: () => peek(x.table), draw: sheet(x.table, x.columns) })), o = slips.length + papers.length < 8 ? tidyOffers(s)[0] : undefined;
  return [...slips, ...papers, ...(o ? [{ key: 'tidy', kind: 'offer' as const, color: '#aecbd3', click: () => { if (busy || mode !== 'sql') return; ed.value = o.sql; ed.dispatchEvent(new Event('input')); ed.focus({ preventScroll: true }); }, draw: offer('Tidy up', `${o.tidy.how === 'partition' ? `A shelf for each ${o.tidy.by[0]}.` : `Sorted by ${o.tidy.by[0]}.`} Saves about ${usd(o.saving.week)} this week.`, o.sql, o.cost ? usd(-o.cost) : 'Free') }] : [])];
}
/** What's on the things and their labels today. A sticker stays on once the table has that column. */
function floor() { const need = new Set(slipsOf(s).flatMap((x) => showsOf(x).stock ?? [])), date = need.has('arrived') && !!schemaOf(s).find((x) => x.table === 'stock')?.columns.includes('arrived'), stickers = !!schemaOf(s).find((x) => x.table === 'stock')?.columns.includes('sticker'); return s.stock.map((b) => ({ ...b, twice: s.doubled.includes(b.tag), sticker: stickers ? b.sticker : undefined, date: date ? b.arrived : undefined })); }
const depth = () => SIZES[s.size ?? 0].deep, short = (d: string) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
/** Once a spot holds more than one thing, every shelf still has six spots: each is a crate with one kind of thing in it. */
function crates() {
  const kinds = new Map<string, State['stock']>(), all = floor(), looks = new Map(all.map((b) => [b.tag, b])), at = new Map<number, string>(), list: { tag: string; item: string; shelf: number; n: number; stickers?: [string | null, number][]; info?: Inside }[] = []; for (const b of s.stock) { const k = `${b.shelf} ${b.item}`; kinds.set(k, [...(kinds.get(k) ?? []), b]); }
  const spots = new Map([...kinds].map(([k, xs]) => [k, Math.ceil(xs.length / depth())])); for (const n of new Set(s.stock.map((b) => b.shelf))) for (;;) { const mine = [...spots].filter(([k]) => k.startsWith(`${n} `)), most = mine.reduce((a, b) => (b[1] > a[1] ? b : a)); if (most[1] < 2 || mine.reduce((a, x) => a + x[1], 0) <= 6) break; spots.set(most[0], most[1] - 1); }
  const stickers = all.some((b) => b.sticker !== undefined), dates = all.some((b) => b.date);
  for (const [k, xs] of [...kinds].sort((a, b) => a[1][0].shelf - b[1][0].shelf || a[1][0].item.localeCompare(b[1][0].item))) { const n = spots.get(k)!, sorted = [...xs].sort((a, b) => (stickers ? (a.sticker ?? '~').localeCompare(b.sticker ?? '~') : 0) || a.arrived.localeCompare(b.arrived));
    for (let i = 0; i < n; i++) {
      const mine = sorted.slice(Math.floor((i * xs.length) / n), Math.floor(((i + 1) * xs.length) / n)), tag = `${k} ${i}`, count = new Map<string | null, number>(), days = mine.map((b) => b.arrived).sort(), twice = mine.filter((b) => looks.get(b.tag)!.twice).length; mine.forEach((b) => { at.set(b.tag, tag); count.set(b.sticker, (count.get(b.sticker) ?? 0) + 1); });
      list.push({ tag, item: mine[0].item, shelf: mine[0].shelf, n: mine.length, stickers: stickers ? [...count] : undefined, info: dates || twice ? { twice, ...(dates ? { dates: days.length > 1 ? `${short(days[0])} to ${short(days.at(-1)!)}` : short(days[0]) } : {}) } : undefined });
    } }
  return { list, at };
}
/** What stands on the shelves: single things, or crates once a spot holds more than one. */
const shelf = (): object[] => (depth() < 2 ? floor() : crates().list);
/** The same tags, as whatever stands on the shelves for them. */
function show(good: number[], extra: number[]) { if (depth() < 2) return room.pick(good, extra); const at = crates().at, n = new Map<string, number>(), keys = (xs: number[]) => [...new Set(xs.flatMap((x) => at.get(x) ?? []))]; for (const x of new Set([...good, ...extra])) { const k = at.get(x); if (k) n.set(k, (n.get(k) ?? 0) + 1); } const g = keys(good); room.pick(g, keys(extra).filter((k) => !g.includes(k)), n); }
/** A few of each fly out of the crates, the rest go along unseen. */
function fly(boxes: { slip: number; tags: number[] }[], extra: number[]): [[number, number[]][], number[]] { if (depth() < 2) return [boxes.map((b) => [b.slip, b.tags]), extra]; const at = crates().at, few = boxes.map((b): [number, number[]] => [b.slip, b.tags.slice(0, 4)]), some = extra.slice(0, 4); room.unpack([...few.flatMap((x) => x[1]), ...some].flatMap((x) => (at.has(x) ? [[x, at.get(x)]] : [])), new Map(floor().map((b) => [b.tag, b.sticker]))); return [few, some]; }
const shakes = (tags: number[]) => { if (depth() < 2) return room.shake(tags); const at = crates().at; return room.shake([...new Set(tags.flatMap((x) => at.get(x) ?? []))]); };
const shelfNames = () => { const names: (string | undefined)[] = []; for (const x of floorOf(s)) if (x.table === 'stock') names[x.n - 1] = x.label; room.nameShelves(Array.from(names)); };
const shelvesNow = () => Math.max(1, ...s.stock.map((b) => b.shelf));
const signs = () => { const all = schemaOf(s); room.setSigns(all.find((x) => x.table === 'stock')?.columns ?? [], all.some((x) => x.table === 'orders'), peek); };
const load = async (m = s) => { const all = knownOf(m).map((x) => x.table); await duck.exec(TABLES.map((t) => `drop table if exists ${t}`).join('; ')); await duck.exec(worldSql(tablesOf(m), all, loadedOf(m))); };
const idle = () => term.idle(`Tables: ${knownOf(s).map((x) => x.table).join(', ')}`);
/** Clicking a sign or a list shows its first rows. */
async function peek(table: Table | string) { if (busy || mode === 'next') return; try { const r = await duck.query(`select * from ${table}`); term.show(grid(r, r.rows.length > 15 ? 5 : 14)); if (mode === 'sql') say(''); } catch { /* the table is being replaced */ } }

// ---- the day
/** What's different about today and still matters: everything with a slip that isn't done yet. */
const twistsNow = () => { const here = openOf(s); return newsOf(s).filter((x) => (['oldest', 'again'].includes(x.twist) ? here.some((y) => y.job === x.twist) : x.twist !== 'same' || here.filter((y) => y.job === 'order').some((y, i, all) => all.some((z, k) => k > i && z.args.lines![0].item === y.args.lines![0].item)))); };
/** The same as text, new trouble in the data first. It's also why a machine failed. What's different about the orders doesn't matter to the answer machine. */
const reasons = (n = 0) => [...new Set([...surprisesOf(s).map((x) => x.news), ...(n ? [] : twistsNow().filter((x) => x.twist !== 'later').map((x) => x.text))])];
async function openDay(how: 'open' | 'now') {
  leaveShop(); s = begun(s); mode = 'sql'; busy = true; helped = 0; ed.readOnly = false; ed.value = ''; ed.dispatchEvent(new Event('input')); header(); say(''); term.ready(0); term.show(null); void money(s.money); signs(); void room.setHour(0); await load();
  await Promise.all([room.place(shelf(), shelvesNow(), how), room.setBoxes(openOf(s).filter(needsBox).map((x) => ({ id: x.id, who: x.who }))), room.setRail(rail())]);
  shelfNames(); idle(); for (const n of [0, 1]) if (s.phase === 'work') await runMachine(n); if (s.phase === 'closed') { save(); return closeDay(); }
  const auto = (s.today.turns ?? []).flatMap(said), fix = toFix(s), news = [...reasons(), ...(newsOf(s).some((x) => x.twist === 'later') ? ['More orders come in after your second query.'] : []), ...[prizeOf(s) ?? []].flat()]; const grew = s.day === 1 && s.grew?.week === (s.week ?? 1) - 1 ? s.grew.id : ''; if (grew === 'deep') news.unshift('The shelves hold twice as much now. The number on a crate is how many are in it.'); else if (grew) news.unshift(DESKS.find((d) => d.id === grew)!.news); if (s.day > 1 || (s.week ?? 1) > 1) news.push(`Searching a shelf costs ${usd(searchOf(s))} today.`); const p = backPrice(SIZES[s.size ?? 0]); if (s.day === 1) news.push(`Putting back things nobody asked for costs ${usd(p.each)} each. After the first ${p.cheap} from one query it's ${usd(p.pile)} each.`); term.show(s.day ? [DAYS[s.day], ...auto, ...(fix ? [`Click "${fixName(fix.machine)}" to change its query.`] : []), ...news, ...(s.day === 1 && (s.week ?? 1) < 2 ? [`Fill the slips. You get ${left(s)} queries a day, and searching a shelf costs ${usd(searchOf(s))}.`, 'One query that fills 2 slips pays a bonus.'] : [])] : [practice()]); ed.readOnly = false; busy = false; header(); if (waiting && !ed.value) { ed.value = waiting; /* no input event, that would clear the screen */ ed.setSelectionRange(waiting.length, waiting.length); term.ready(1); } waiting = ''; ed.focus({ preventScroll: true }); save();
}
/** Shows a saved game as it was left. */
async function resume(how: 'open' | 'now') { if (s.phase === 'work') return openDay(how); leaveShop(); busy = true; term.show(null); say(''); signs(); await room.place(shelf(), shelvesNow(), how); shelfNames(); return s.phase === 'closed' ? closeDay() : finish(); }
const practice = () => ['A new customer wants everything you have. Get it all from stock.', 'Now everything on shelf 1. The shelf numbers are on the left, and in the shelf column of stock.', 'Now only some of it. Look at the round stickers, their color is in the sticker column.', 'They want 2. You have more than 2, so add limit 2.', 'Three orders. One query can fill more than one.'][s.step] ?? '';
/** `where item = 'bombox'` finds nothing. Is there something that's spelled nearly like it? */
function meant(sql: string): string | undefined { const known = [...castOf(s).items, ...castOf(s).colors, ...castOf(s).customers], far = (a: string, b: string) => { let row = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const now = [i]; for (let j = 1; j <= b.length; j++) now[j] = Math.min(row[j] + 1, now[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = now; } return row[b.length]; }; for (const [, w] of sql.matchAll(/'([^'%]{3,})'/g)) if (!known.includes(w)) { const k = known.find((x) => far(w.toLowerCase(), x.toLowerCase()) <= (x.length > 5 ? 2 : 1)); if (k) return k; } return undefined; }
/** Someone wants the same as last time, and this could be it. The preview doesn't say whether it's the right thing, or trying every item would find out. */
function guess(p: Preview): Slip | undefined { const x = openOf(s).find((y) => y.job === 'again'), items = new Set(s.stock.filter((b) => p.ruling.sent.includes(b.tag)).map((b) => b.item)); return x && items.size === 1 && p.ruling.sent.length >= x.args.lines![0].qty && p.boxes.every((b) => b.slip === x.id) ? x : undefined; }
/** The things are listed, but not which ones: only a tag says that. */
const tagless = (p: Preview, sql: string, r?: Result) => !!r?.rows.length && p.look && p.found.reads.includes('stock') && openOf(s).some(needsBox) && r.columns.some((c) => /^(item|sticker|arrived|shelf)$/i.test(c)) && !r.columns.some((c) => /^tag$/i.test(c)) && !/\b(group\s+by|distinct|count|sum|min|max|avg)\b/i.test(sql) ? ' Select tag too to fill a box.' : '';
function describe(p: Preview, sql = '', r?: Result): string {
  const rows = r?.rows.length ?? 1;
  const spelled = rows ? undefined : meant(sql); if (spelled) return `Nothing found. Did you mean '${spelled}'?`;
  const maybe = guess(p); if (maybe && rows) return `Could be for ${maybe.who}. What they bought last is in sales.`;
  const ships = p.boxes.filter((b) => b.ships), cost = -p.bill.search - p.bill.returns, costs = cost ? ` Costs ${usd(cost)}.` : '';
  if (p.asks.length) { const who = p.asks.map((id) => s.slips.find((x) => x.id === id)!.who); const not = p.ruling.notes.find((n) => !p.asks.includes(n.slip)); return `${p.asks.length > 2 ? `Answers for ${p.asks.length} slips` : `An answer for ${[...new Set(who)].join(' and ')}`}.${not ? ` None for ${s.slips.find((x) => x.id === not.slip)!.who}: ${not.text}.` : ''}${costs}`; }
  if (ships.length) { const who = ships.length < 3 ? ships.map((b) => b.who).join(' and ') : `${ships.length} slips`, extra = p.extra.length, net = p.bill.total, bonus = p.bill.together, back = extra ? ` ${extra} extra to put back${p.bill.returns ? ` for ${usd(-p.bill.returns)}` : ''}${ships.length > 1 ? ', so no bonus' : ''}.` : ''; const free = ships.some((b) => s.slips.find((x) => x.id === b.slip)?.reward); return `Fills ${who}.${back}${s.day ? ` ${net < 0 ? 'Loses' : 'Earns'} ${usd(Math.abs(net))}${bonus ? `, ${usd(bonus)} of it for ${ships.length} at once` : ''}${free ? ', and a free tidy-up' : ''}.` : ''}`; }
  if (p.look) return `${cost ? `Only a look.${costs}` : 'Only a look. Free.'}${tagless(p, sql, r)}`; const near = p.boxes.find((b) => b.missing && b.tags.length); return near ? `${near.who} needs ${near.missing} more.${near.tags.some((x) => s.doubled.includes(x)) ? ' One of these is in stock two times.' : ''}` : p.ruling.notes[0]?.text ? `Not right yet: ${p.ruling.notes[0].text}.` : `Nobody asked for this.${costs}`;
}
async function ask(sql: string, m = s, auto = false) { const r = await duck.query(sql), plan = await duck.plan(sql); return { r, p: preview(m, sql, plan, r, auto) }; }
ed.addEventListener('input', () => { clearTimeout(timer); const me = ++turn; if (mode === 'next') return; timer = self.setTimeout(async () => {
  if (mode === 'load') { if (busy) return; const text = await trial(ed.value).catch(() => ''); if (me === turn && !busy && mode === 'load') { say(text); term.ready(1); } return; }
  if (busy) return; const sql = ed.value, calm = () => { room.pick([], []); term.ready(0); }; if (!sql.trim()) { calm(); say(''); return; }
  const t = readTidy(sql); if (t) { calm(); if (typeof t === 'string') return say(''); const q = quote(s, t); if (typeof q === 'string') return say(q); say(q.moves.length ? (q.cost ? `Moves ${s2(q.moves.length, 'thing')}. Costs ${usd(q.cost)}.${t.table === 'stock' && q.shelves > shelvesNow() ? ` Uses ${q.shelves} shelves, not ${shelvesNow()}, so searching everything costs more.` : ''}` : 'Free.') : 'Already tidy.'); term.ready(q.moves.length); return; }
  try { const { r, p } = await ask(sql); if (me !== turn || busy) return; const ships = p.boxes.filter((b) => b.ships).length || guess(p); if (guess(p)) show(p.ruling.sent, []); else show(p.boxes.flatMap((b) => b.tags), p.extra.filter((x) => !p.boxes.some((b) => b.tags.includes(x)))); if (/\borders\b/i.test(sql) && p.look) room.swayAll('slip'); say(describe(p, sql, r)); term.ready(ships || p.asks.length || p.look); } catch { if (me === turn && !busy) { calm(); say(''); } }
}, 170); });
ed.addEventListener('keydown', (e) => { room.wakeSound(); if (e.key !== 'Enter') return; if (mode === 'next' || e.metaKey || e.ctrlKey) { e.preventDefault(); if (e.metaKey || e.ctrlKey) term.learn(); void run(); } });

// Typing works wherever you clicked last.
addEventListener('keydown', (e) => { if (document.activeElement === document.body && !e.altKey && (e.key.length === 1 || e.key === 'Enter' || e.key === 'Backspace')) { ed.focus({ preventScroll: true }); if (e.key === 'Enter' && (mode === 'next' || e.metaKey || e.ctrlKey)) { e.preventDefault(); void run(); } } });

async function doTidy(t: ReturnType<typeof readTidy>) { if (typeof t === 'string') return say(t, true); if (!t) return; const q = quote(s, t); if (typeof q === 'string') return say(q, true); if (!q.moves.length) return say('Already tidy.'); const n = tidy(s, t); if (typeof n === 'string') return say(n, true); busy = true; s = n; save(); void money(s.money); room.redo('tidy', { done: 'DONE' }); room.sound('stamp', 0.5); if (t.table === 'stock') { room.nameShelves([]); await room.place(shelf(), shelvesNow(), 'tidy'); shelfNames(); } else room.sway(`table${t.table}`); await load(); ed.value = ''; ed.dispatchEvent(new Event('input')); await room.setRail(rail()); header(); term.show(null); say(`Searches by ${t.by[0]} cost less now.`); busy = false; }
/** What's wrong with it, and where. */
function broken(sql: string, e: Error) { const m = e.message, l = /LINE (\d+): ?([\s\S]*?)\n( *)\^/.exec(m); say(explain(s, sql, m), true); if (l) { const n = +l[1], start = sql.split('\n').slice(0, n - 1).join('\n').length + (n > 1 ? 1 : 0), row = sql.split('\n')[n - 1] ?? '', shown = l[2].startsWith('...') ? l[2].slice(3) : l[2], off = l[3].length - `LINE ${n}: `.length - (l[2].startsWith('...') ? 3 : 0) + (l[2].startsWith('...') ? Math.max(0, row.indexOf(shown.replace(/\.\.\.$/, ''))) : 0), at = start + Math.max(0, off), word = /^[\w.]+|^./.exec(sql.slice(at))?.[0] ?? ''; if (word) term.mark(at, at + word.length); } room.sound('click', 0.4); }
/** The shelves a query searches light up, the lists it reads move. */
async function searchFor(p: Preview) { for (const id of new Set(p.found.searched.map((x) => x.split(':')[0]))) if (id !== 'stock') room.sway(`table${id}`); await room.sweep(p.found.searched.filter((x) => x.startsWith('stock:')).map((x) => +x.split(':')[1])); }
/** Packs and sends off what a query found. `settle` moves on to what's true afterwards. A machine is quick about it, that's every morning. */
async function deliver(p: Preview, settle: () => Promise<void>, quick = false) {
  const before = s, ships = p.boxes.filter((b) => b.ships); let flown = new Map<number, number[]>(); if (ships.length) { const [out, some] = fly(ships, p.extra); flown = new Map(out); await room.pack(out, some); } else await shakes(p.ruling.sent); await settle();
  const stamp = async (id: number) => { const b = ships.find((x) => x.slip === id); if (b) await room.ship(id, flown.get(id) ?? b.tags); room.redo(`slip${id}`, { done: s.slips.find((x) => x.id === id)?.reward ? 'DONE' : 'PAID' }); room.sound('stamp', 0.55, -1); return b; };
  if (quick) await Promise.all(p.ruling.done.map((id, i) => room.wait(i * 160).then(() => stamp(id)))); else for (const id of p.ruling.done) await room.wait((await stamp(id)) ? 120 : 380);
  if (s.money > before.money) room.sound('coins', 0.85, 1); void money(s.money); await room.sendOff(ships.map((b) => b.slip)); if (depth() > 1) { room.repack(); await room.place(shelf(), shelvesNow(), 'tidy'); } return ships;
}
/** The papers, boxes and shelves as they are now. */
const settled = () => Promise.all([room.setBoxes(openOf(s).filter(needsBox).map((x) => ({ id: x.id, who: x.who }))), room.setRail(rail()), room.place(shelf(), shelvesNow(), 'tidy')]);
async function run() {
  unsure(); if (busy) return; clearTimeout(timer); turn++; term.press('RUN'); setTimeout(() => term.release('RUN'), 160); if (mode === 'next') return void advance(); if (mode === 'load') return void fill(); if (inShop) { leaveShop(); void room.setRail(rail()); } const sql = ed.value; if (!sql.trim()) return; const t = readTidy(sql); room.pick([], []); term.ready(0); if (t) return doTidy(t);
  busy = true; let r: Result, p: Preview; try { ({ r, p } = await ask(sql)); } catch (e) { busy = false; broken(sql, e as Error); return; }
  const before = s, after = play(s, sql, p), nothing = !s.day && !p.ruling.done.length; term.show(null); say(p.found.searched.length ? `Searching ${s2(p.found.searched.length, 'shelf').replace('shelfs', 'shelves')}` : '');
  // Which techniques did real work, and is it clean? Asked while the boxes fly, with today's tables still there.
  const bonus = after.day > 1 && p.ruling.done.length ? Promise.race([Promise.all([probeWith(duck, worthOf(before), sql).then((v) => v.earned.map((id) => TECH[id]?.name ?? id), () => []), lint(sql).then((v) => !v.length, () => false)]), room.wait(4500).then(() => [[], false] as [string[], boolean])]) : Promise.resolve([[], false] as [string[], boolean]);
  await searchFor(p);
  if (p.look || nothing) { s = nothing && !p.look ? s : after; void money(s.money); save(); if (nothing && !p.look) { await shakes(p.ruling.sent); say(describe(p), true); } else { const n = p.found.searched.length; term.show(grid(r)); say(s.day && p.found.cost ? `Searched ${n} ${n === 1 ? 'shelf' : 'shelves'} for ${usd(p.found.cost)}.${tagless(p, sql, r)}` : ''); } busy = false; if (!p.look) ed.focus({ preventScroll: true }); return; }
  say(''); const won = p.ruling.done.some((id) => before.slips.find((x) => x.id === id)?.reward) ? 'Your next tidy-up is free, for example alter table stock cluster by (item).' : ''; const ships = await deliver(p, async () => { const [fresh, clean] = await bonus; s = remember(extras(after, { fresh, clean: clean && p.found.reads.length > 0 }), sql, p.ruling.done); save(); }), lines = s.bill?.lines ?? [], wrong = p.ruling.notes.filter((n) => p.asks.includes(n.slip)).map((n) => { const x = s.slips.find((y) => y.id === n.slip)!; return `${x.who}: ${n.text === 'wrong answer' ? "that's not it" : n.text}. ${nudgeOf(x)}`; }), told2 = p.ruling.done.filter((id) => p.asks.includes(id)).flatMap((id) => { const w = wantOf(before.slips.find((x) => x.id === id)!, truthOf(before)); return w.type === 'value' ? [`The answer was ${typeof w.is === 'number' ? w.is.toLocaleString('en') : w.is}.`] : []; }).join(' '), short = p.boxes.filter((b) => !b.ships && b.missing && b.tags.length).map((b) => `${b.who} needed ${b.missing} more`);
  if (s.day && wrong.length && !p.ruling.done.length) term.show(grid(r, 6)); else if (s.day) term.show([...(lines.length > 1 ? [row('Total', s.bill!.total)] : []), ...lines.map((l) => (l.amount === undefined ? line(l.text, '') : row(l.text, l.amount)))]); else term.show([p.extra.length ? `Done, with ${s2(p.extra.length, 'thing')} nobody asked for. From Monday, putting one back costs $3.` : 'Done.']);
  const came = slipsOf(s).filter((x) => !slipsOf(before).some((y) => y.id === x.id)); header(); void room.setHour(Math.min(1, s.used / 5));
  if (s.phase === 'closed') { await room.wait(s.day ? 900 : p.extra.length ? 3600 : 700); if (!s.day) { s = next(s); return s.day && away ? comeBack() : openDay('open'); } mode = 'next'; ed.readOnly = true; ed.value = ''; say([wrong[0] ?? told2, won, openOf(s).length ? 'No queries left today. RUN to close.' : 'All done for today. RUN to close.'].filter(Boolean).join(' ')); term.ready(1); busy = false; return; }
  await room.wait(350); await load(); if (ships.length || p.ruling.done.length) { ed.value = ''; } await settled(); shelfNames(); signs(); idle();
  const hint = s.day && s.day < 3 && told !== s.day ? hintOf(s) : undefined; if (hint) told = s.day; say(wrong[0] ? wrong[0] : told2 || won || came.length ? [told2, won, came.length ? (came.length === 1 ? `${came[0].who} just came in.` : `${came.length} more just came in.`) : '', ...newsOf(s).filter((n) => came.some((x) => x.job === n.twist)).map((n) => n.text)].filter(Boolean).join(' ') : hint ? hint.text : short[0] ? `${short[0]}.` : '', !!wrong[0]); busy = false; ed.focus({ preventScroll: true });
}

// ---- the workshop
let inShop = false, typed = '', evenings: Card[] = [], /** Which machine is open, and whether that was from the morning screen. */ open = 0, direct = false;
/** A machine types its query and runs it before you start. What it did goes into the saved day. */
async function runMachine(n: number) {
  const sql = dueOf(s, n); if (!sql) return; typing = true; ed.readOnly = true; ed.value = sql; ed.setSelectionRange(0, 0); term.show(null); say(`The ${MACHINES[n].name} is running your query.`); await room.wait(n ? 300 : 500); term.press('RUN'); setTimeout(() => term.release('RUN'), 160);
  const before = s, done = () => { ed.value = ''; typing = false; say(''); }; let p: Preview; try { ({ p } = await ask(sql, s, true)); } catch (e) { s = noted(before, automate(s, undefined, n), n, undefined, explain(s, sql, (e as Error).message)); save(); return done(); }
  const turned = async () => { s = noted(before, automate(before, p, n), n, p); save(); }; await searchFor(p); if (p.look) { await turned(); void money(s.money); } else await deliver(p, turned, true);
  await Promise.all([load(), settled()]); shelfNames(); header(); done();
}
const fixName = (n: number) => `Fix the ${MACHINES[n].name}`;
function fixButton() { const t = mode === 'load' ? undefined : toFix(s); $('.fix').hidden = !t || !shopOpen(s); if (t) $('.fix').textContent = fixName(t.machine); }
const machineNo = (id: Tool['id']) => MACHINES.findIndex((m) => m.id === id);
function toolCard(t: Tool & { owned: number }): Card {
  const no = machineNo(t.id), full = t.owned >= t.most, on = !!s.machines?.[no], mine = no >= 0 && t.owned > 0, last = s.today.turns?.find((x) => x.machine === no && failed(x) && !x.changed);
  return { key: `tool${t.id}`, kind: 'perk', color: '#aecbd3', click: mine ? () => void openMachine(no) : full ? undefined : () => void builds(t.id), done: full && !mine ? 'YOURS' : undefined, draw: mine ? perk(t.name, !on ? 'It has no query yet. Click to load one.' : last ? 'It needs a better query. Click to change it.' : 'Runs your query every morning. Click to change it.', on ? 'On' : 'Off') : perk(t.name, t.text, usd(-t.cost), t.most > 1 && !full ? `${t.owned} of ${t.most}` : '') };
}
const tools = () => room.setRail(workshop(s).map(toolCard));
/** What to do in the workshop, which depends on what's left to buy. */
function shopText() { const all = workshop(s), sale = all.filter((t) => t.owned < t.most), own = all.some((t) => t.owned && machineNo(t.id) >= 0), change = own ? ' Click a machine to change its query.' : ''; return !sale.length ? `You have everything that's for sale.${change}` : sale.some((t) => t.cost <= s.money) ? `Click something to buy it. It stays.${change}` : `The cheapest thing costs ${usd(Math.min(...sale.map((t) => t.cost)))}. You have ${usd(s.money)}.${change}`; }
function leaveShop() { if (!inShop) return; inShop = false; $('.shop').textContent = 'Workshop'; if (mode === 'load') { keepEdit(); mode = s.phase === 'work' ? 'sql' : 'next'; ed.readOnly = mode === 'next'; ed.value = typed; ed.dispatchEvent(new Event('input')); header(); } }
/** What hung on the rail before the workshop did. */
const backToWork = async () => { await room.setRail(s.phase === 'work' ? rail() : evenings); if (s.phase === 'work') term.show(null); else summary(); };
/** The workshop takes the place of the papers on the rail, and gives it back. */
async function toggleShop() {
  if (busy || !shopOpen(s)) return; busy = true;
  if (inShop) { const loaded = mode === 'load'; leaveShop(); say(''); if (loaded) { await load(); idle(); } await backToWork(); }
  else { inShop = true; direct = false; $('.shop').textContent = 'Back'; await tools(); say(shopText()); }
  busy = false; ed.focus({ preventScroll: true });
}
async function builds(id: Tool['id']) {
  if (busy) return; const n = build(s, id); if (n === s) return say(`You have ${usd(s.money)}.`, true); busy = true; s = n; save(); room.sound('stamp', 0.6); void money(s.money); await tools(); busy = false; if (machineNo(id) >= 0) return openMachine(machineNo(id)); say(id === 'crew' ? `Stock gets sorted by ${s.layouts.stock!.by.join(' and ')} tonight.` : `Searching a shelf costs ${usd(searchOf(s))} now.`);
}
/** The queries to choose from, what was typed over each of them, and which one is on the screen. */
let choices: Choice[] = [], edits = new Map<string, string>(), chosen: Choice | undefined; const unloaded: string[] = [];
const changed = () => ed.value.trim() !== (chosen?.sql.trim() ?? '');
/** Leaving without loading doesn't throw the text away: next time there's a card for it. */
function keepEdit() { if (ed.value.trim() && changed()) unloaded[open] = ed.value; }
/** The queries, and the lists this machine can read. The things and the orders are in the room anyway. */
function loadRail() { const cards = choices.map((c): Card => ({ key: `query${c.key}`, kind: 'perk', color: '#aecbd3', click: () => choose(c), draw: offer(c.name, c.key === chosen?.key ? 'On the screen.' : 'Click to see it.', (edits.get(c.key) ?? c.sql).replace(/\s+/g, ' ').slice(0, 44).trim(), '') })), m = morningOf(s), today = schemaOf(m), lists = [...today, ...(open ? knownOf(m).filter((x) => !today.some((y) => y.table === x.table)) : [])].sort((a, b) => Number(b.table === 'questions') - Number(a.table === 'questions')); return room.setRail([...cards, ...(lists.filter((x) => x.table !== 'stock' && x.table !== 'orders' && (open || x.table !== 'questions')).map((x): Card => ({ key: `table${x.table}`, kind: 'sheet', color: '#ece6d6', click: () => peek(x.table), draw: sheet(x.table, x.columns) })))].slice(0, 8)); }
/** Puts another query on the screen. What was typed over the first one comes back with it. */
function choose(c: Choice) { if (busy || mode !== 'load' || c.key === chosen?.key) return; if (chosen) edits.set(chosen.key, ed.value); else if (ed.value.trim()) { const mine: Choice = { key: 'mine', name: 'Not loaded yet', where: 'what you typed', sql: ed.value }; choices = [...choices.filter((x) => x.key !== 'mine' && x !== c), c, mine]; } chosen = c; put(edits.get(c.key) ?? c.sql); void loadRail(); }
const put = (sql: string) => { ed.value = sql; ed.setSelectionRange(sql.length, sql.length); ed.dispatchEvent(new Event('input')); ed.focus({ preventScroll: true }); };
/** Why this machine failed this morning, if it did. */
function whyOf(n: number): string[] { const t = s.today.turns?.find((x) => x.machine === n); return t && failed(t) ? [...(t.stopped ? [`It stopped this morning. ${t.stopped}`] : said(t).slice(1)), ...reasons(n)] : []; }
/** What the answer machine needs. Shown until it has a query, and by Hint. */
const HOW = ['An answer is a row with the slip number and the answer.', "In questions, slip is the number on the paper, asks is the kind of question, and about is who or what it's about."];
/** Writing a machine's query. It's tried on this morning, as it was before anything went out. */
async function openMachine(n: number) { if (busy || mode === 'load') return; busy = true; open = n; typed = mode === 'sql' ? ed.value : ''; mode = 'load'; header(); ed.readOnly = false; choices = choicesOf(s, n, unloaded[n]); chosen = choices.find((c) => c.key === 'in'); edits = new Map(); await Promise.all([load(morningOf(s)), loadRail()]); busy = false; put(chosen?.sql ?? ''); const why = whyOf(n); term.show(n && !why.length && !s.machines?.[n] ? HOW : why); }
/** One click from the morning screen to the query that failed. */
function fixIt() { const t = toFix(s); if (busy || mode === 'load' || !t || !shopOpen(s)) return; direct = !inShop; inShop = true; $('.shop').textContent = 'Back'; void openMachine(t.machine); }
/** How this query would have done this morning, and which query it is. */
async function trial(sql: string): Promise<string> {
  if (!sql.trim()) return `Write a query for the ${MACHINES[open].name}. RUN with nothing here ${s.machines?.[open] ? 'switches it off' : 'leaves it off'}.`; if (readTidy(sql)) return 'The machine only runs queries.'; const which = changed() ? (chosen ? 'Changed, not loaded yet.' : '') : `On the screen: ${chosen!.where}.`, m = morningOf(s), p = await ask(sql, m, true).then((x) => x.p, () => undefined);
  /* The one rule: a machine has one turn a day. Said before the fix is loaded, not only after. */ const load = leftFor(s, open).length ? "RUN loads it for tomorrow. Then you can run it yourself on what's left today, which takes one of your queries." : 'RUN to load it for tomorrow.';
  return [which, p ? `${trialText(s, sql, p, open)} ${load}` : ''].filter(Boolean).join('\n');
}
/** A machine has one turn a day, in the morning. What it left today you can still do yourself: the query you loaded is on the screen, and running it takes one of your queries. */
async function fill() {
  if (busy) return; busy = true; const sql = ed.value, n = open; if (sql.trim()) { if (readTidy(sql)) { busy = false; return say('The machine only runs queries.', true); } try { await ask(sql, morningOf(s), true); } catch (e) { busy = false; return broken(sql, e as Error); } }
  s = swap(s, sql, n); save(); unloaded[n] = ''; const yours = !!sql.trim() && !typed.trim() && leftFor(s, n).length > 0; if (yours) typed = sql.trim(); mode = s.phase === 'work' ? 'sql' : 'next'; ed.readOnly = mode === 'next'; ed.value = typed; ed.dispatchEvent(new Event('input')); clearTimeout(timer); header(); room.sound('stamp', 0.6); await load(); idle(); if (direct) { inShop = false; $('.shop').textContent = 'Workshop'; await backToWork(); } else await tools(); term.ready(yours || mode === 'next'); say(!sql.trim() ? `The ${MACHINES[n].name} is off.` : `Loaded. It runs every morning from tomorrow.${yours ? ` RUN to use it now on what's left today. That takes one of your queries.` : ''}`); busy = false;
}

// ---- between days
let evening = false;
async function advance() { if (busy) return; if (s.phase === 'won' || s.phase === 'lost') { s = nextWeek(s); evening = false; return openDay('open'); } if (s.phase === 'closed' && !evening) return closeDay(); evening = false; busy = true; bought = new Set(); s = next(s); save(); if (s.phase === 'won' || s.phase === 'lost') return finish(); return openDay('open'); }
let bought = new Set<string>();
const shop = (): Card[] => offers(s).map((o) => ({ key: `perk${o.id}`, kind: 'perk', color: '#aecbd3', click: () => purchase(o.id), draw: perk(o.name, o.text, usd(-o.cost)) }));
async function purchase(id: string) { if (busy || bought.has(id)) return; const n = buy(s, id); if (n === s) return say(`You have ${usd(s.money)}.`, true); s = n; bought.add(id); save(); room.redo(`perk${id}`, { done: 'YOURS', click: undefined }); room.sound('stamp', 0.55); void money(s.money); summary(); }
function summary() { const t = s.today, spent = spentOf(s), turns = (t.turns ?? []).filter((x) => x.made), fix = toFix(s); term.show([DAYS[s.day], ...(t.start === undefined ? [] : [line('This morning', usd(t.start))]), row(`${s2(t.done.length, 'slip')} filled`, t.earned), ...(turns.length ? turns.map((x) => line(`  of that, by the ${MACHINES[x.machine].name}`, plus(x.made))) : t.auto ? [line('  of that, by the machine', plus(t.auto))] : []), ...(t.tidied ? [row('Tidying', -t.tidied)] : []), ...(spent ? [row('Bought', -spent)] : []), line('You have', usd(s.money)), line('Rent on Friday', usd(rentOf(s))), ...(t.missed ? [line(`${s2(t.missed, 'slip')} missed`, t.lost ? `worth ${usd(t.lost)}` : '')] : [])]); say([fix ? `Click "${fixName(fix.machine)}" before tomorrow.` : '', s.day < 5 ? (offers(s).some((o) => o.cost <= s.money) ? 'Click an upgrade, look in the workshop, or RUN for tomorrow.' : 'RUN for tomorrow.') : 'RUN to pay the rent.'].filter(Boolean).join(' ')); term.ready(1); }
async function closeDay() { leaveShop(); busy = true; evening = true; if (s.phase === 'work') s = close(s); save(); mode = 'next'; ed.readOnly = true; ed.value = ''; ed.dispatchEvent(new Event('input')); room.pick([], []); header(); void room.setHour(1); room.sound('slide', 0.4); await Promise.all([room.setBoxes([]), room.setRail(evenings = [...reviewsOf(s).slice(0, 3).map((v): Card => ({ key: `review${v.slip}`, kind: 'review', draw: review(v.who, v.stars, v.text) })), ...shop()])]); summary(); busy = false; ed.focus({ preventScroll: true }); }
/** After the rent: one way to grow, or stay as you are for another week. */
const growCards = (): Card[] => growths(s).map((g) => ({ key: `grow${g.id}`, kind: 'offer', color: '#aecbd3', click: () => void buildOn(g.id), draw: perk(g.name, g.text, usd(-g.cost), `Rent ${usd(g.rent)}`) }));
async function buildOn(id: string) { if (busy) return; const n = grow(s, id); if (n === s) return s.grew?.week === (s.week ?? 1) ? undefined : say(`You have ${usd(s.money)}.`, true); const others = growths(s).filter((g) => g.id !== id); s = n; save(); room.redo(`grow${id}`, { done: 'YOURS', click: undefined }); for (const g of others) room.redo(`grow${g.id}`, { done: 'LATER', click: undefined }); room.sound('stamp', 0.6); room.sound('coins', 0.6); void money(s.money); ledger(); say(`Rent will be ${usd(rentNext(s))}. RUN for week ${(s.week ?? 1) + 1}.`); }
/** The week in a few lines, up to date after growing. */
function ledger() { const had = s.monday?.money ?? START, spent = had + s.log.reduce((a, e) => a + e.earned - e.tidied, 0) - rentOf(s) - s.money; term.show([s.phase === 'won' ? `Week ${s.week ?? 1} done. The rent is paid.` : "You couldn't pay the rent.", line('Monday morning', usd(had)), ...s.log.map((e) => row(DAYS[e.day], e.earned - e.tidied)), ...(spent ? [row('Upgrades', -spent)] : []), row('Rent', -rentOf(s)), line('You have', usd(s.money))]); }
async function finish() {
  leaveShop();
  mode = 'next'; ed.readOnly = true; header(); $('.left').textContent = ''; const won = s.phase === 'won', w = s.week ?? 1, best = Math.max(read().best ?? 0, won ? w : 0); if (won) { write({ best }); room.sound('coins', 1); } else room.sound('stamp', 0.6); void money(s.money); await Promise.all([room.setRail(won ? growCards() : []), room.setBoxes([])]);
  ledger(); const g = won ? growths(s) : [], go = `RUN for week ${w + 1}.`;
  say(won ? `${again(s)} Next week's rent is ${usd(rentNext(s))}. ${g.some((x) => x.cost <= s.money) ? `Click one card to grow, or ${go}` : g.length ? `Growing costs ${usd(g[0].cost)}. ${go}` : go}` : `${again(s)} RUN to try week ${w} again, with everything as it was on Monday.`); term.ready(1); busy = false; ed.focus({ preventScroll: true });
}

// ---- small buttons
/** First what to look at, then the catch, then one way to do it. Another slip starts from the beginning. */
let hinted = 0;
async function hint() {
  if (mode === 'load' && !busy) { const why = whyOf(open), help = [...surprisesOf(s).map((x) => x.help), ...(open ? [] : twistsNow().flatMap((x) => x.help ?? []))]; return term.show([...(open || why.length ? why : reasons()), ...help].concat(open ? HOW : why.length || help.length ? [] : [`The ${MACHINES[open].name} is for ${MACHINES[open].slip}s. Click a list to see what's in it.`])); }
  if (busy || mode !== 'sql') return; const x = openOf(s)[0]; if (!x) return; if (hinted !== x.id) { hinted = x.id; helped = 0; } const known = new Map<string, string[]>(schemaOf(s).map((t) => [t.table, t.columns])), shows = Object.entries(showsOf(x)).map(([t, cs]) => `${t} has ${cs!.filter((c) => known.get(t)?.includes(c)).join(', ')}.`), catchy = nudgeOf(x);
  const news = newsOf(s).flatMap((n) => (n.help && (['oldest', 'again'].includes(n.twist) ? n.twist === x.job : RAIL.includes(x.job)) ? [n.help] : [])).slice(0, 2), steps = [() => { term.show([`${x.who}: ${textOf(x)}`, ...shows, ...news]); say(catchy ? 'Hint again for what to watch out for.' : 'Hint again to see one way to do it.'); }, ...(catchy ? [() => { term.show([`${x.who}: ${textOf(x)}`, catchy]); say('Hint again to see one way to do it.'); }] : []), () => { term.show([`One way, for ${x.who}:`, JOB[x.job].basic(x.args)]); say(''); }]; steps[helped++ % steps.length](); ed.focus({ preventScroll: true });
}
const start = () => { if (busy) return; evening = false; away = undefined; waiting = ''; s = newWeek(seed()); void openDay('open'); };
/** Practice again. The game waits, and a reload also goes back to it. */
function learn() { if (busy) return; unsure(); const text = textNow(); leaveShop(); if (s.day) { save(); away = { s, text }; } evening = false; s = newWeek(seed(), true); shown = 0; void openDay('open'); }
function comeBack() { if (!away) return; leaveShop(); ({ s, text: waiting } = away); away = undefined; evening = false; shown = s.money; void money(s.money, true); return resume('open'); }
/** What the player typed and hasn't run. */
const textNow = () => (away ? away.text : waiting || (typing || !s?.day || s.phase !== 'work' ? '' : mode === 'load' ? typed : ed.value)), dayKey = (x: State) => `${x.seed} ${x.day}`;
addEventListener('pagehide', () => { if (s) write({ text: { at: dayKey(away?.s ?? s), sql: textNow() } }); });
/** Losing a game takes a click in the middle of the screen, far from the button that asks. Typing, or a click anywhere else, means no. */
let asked = 0; const unsure = () => { $('.sure').hidden = true; };
function sure(e: MouseEvent) { if (busy) return; const x = away?.s ?? s; if (!x.day || (x.day < 2 && !x.used && x.phase === 'work' && (x.week ?? 1) < 2)) return start(); $('#sure').textContent = `Start over from week 1? This warehouse is in week ${x.week ?? 1} with ${usd(x.money)}. It will be gone, with everything you bought.`; $('.sure').hidden = false; asked = performance.now(); if (!e.detail) setTimeout(() => $('.keep').focus()); }
async function boot() {
  try { await Promise.all(['500 42px "DM Mono"', '700 42px "DM Mono"', '800 60px "Bricolage Grotesque"', '700 60px "Bricolage Grotesque"', '500 60px "Bricolage Grotesque"'].map((f) => document.fonts.load(f))); term = await room.openRoom(); room.setRun(run); room.onResize(() => { signs(); });
    // A button never keeps the keyboard. The spaces in a query would press it again, and that once threw away a saved game.
    $('nav').addEventListener('click', () => ed.focus({ preventScroll: true }));
    $('.hint').onclick = hint; $('.skip').onclick = () => { if (busy) return; if (away) void comeBack(); else start(); }; $('.shut').onclick = () => { if (!busy && mode === 'sql') void closeDay(); }; $('.week').onclick = sure; $('.learn').onclick = learn; $('.fix').onclick = fixIt;
    const back = () => { unsure(); ed.focus({ preventScroll: true }); }; $('.keep').onclick = back; $('.lose').onclick = () => { if (performance.now() - asked < 600) return; back(); start(); }; addEventListener('keydown', (e) => { if (!$('.sure').hidden && (e.key === 'Escape' || (e.key.length === 1 && e.key !== ' ') || document.activeElement === ed && !/^(Shift|Meta|Control|Alt|Tab)/.test(e.key))) back(); }, true); addEventListener('pointerdown', (e) => { if (!(e.target as Element).closest?.('.sure, .week')) unsure(); }, true);
    $('.shop').onclick = () => void toggleShop(); $('.mute').onclick = () => { const m = $('.mute').textContent === 'Sound off'; room.mute(m); $('.mute').textContent = m ? 'Sound on' : 'Sound off'; };
    await openDuck(); const old = read(), had = restore(old.week); s = had ?? newWeek(seed(), true); if (old.text?.at === dayKey(s)) waiting = old.text.sql; shown = s.money; header(); void money(shown, true); await resume(s.phase === 'work' ? 'open' : 'now'); document.body.classList.add('ready'); void openFluff().catch(() => {});
  } catch (e) { document.body.classList.add('up'); $('.fail').textContent = `The game didn't load. ${(e as Error).message}`; $('.fail').hidden = false; }
}
if (import.meta.env.DEV || location.search.includes('test')) Object.assign(window, { wherehouse: { state: () => s, set: async (x: State) => { s = x; away = undefined; evening = false; await openDay('now'); }, at: room.at, cost: room.frameCost, jar: room.jarLevel, job: (id: string) => JOB[id], answer: answerFor, busy: () => busy, mode: () => mode } });
void boot();
