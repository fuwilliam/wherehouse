// The tables of one day: what's on the floor, and two weeks of paperwork. Every classic data problem is in here on purpose:
// things without a sticker, scans beeped twice, sales with two payments, days without sales, items typed by hand.
import { pick, type Rng } from '../contract'; import { tableSql, type Row } from '../sql';
export interface Box { tag: number; item: string; sticker: string | null; arrived: string; shelf: number; broken?: boolean; /** Put aside, see `holds`. */ held?: boolean }
export interface Order { slip: number; customer: string; item: string | null; qty: number; pay: number; status?: string; sticker?: string | null; unit?: string; sent?: string }
export interface Sale { receipt: number; customer: string; item: string; qty: number; price: number; sold: string }
export interface Shipment { receipt: number; shipped: string }
export interface Payment { receipt: number; amount: number }
export interface Scan { scan: number; tag: number; door: string; scanned: string }
export interface Call { customer: string; item: string }
export interface Price { item: string; price: number; since: string }
export interface Kit { kit: string; item: string; qty: number }
/** What was sent back, by receipt. */
export interface Return { receipt: number; qty: number }
export interface Supplier { item: string; supplier: string }
/** Things that are put aside for someone. */
export interface Hold { tag: number; customer: string }
export interface Member { customer: string; since: string }
/** One open slip that asks something. `id` is the slip's own, for the game. */
export interface Question { id: number; slip: number; customer: string; asks: string; about: string | null; day: string | null; amount: number | null }
export interface World { stock: Box[]; orders: Order[]; sales: Sale[]; shipments: Shipment[]; payments: Payment[]; scans: Scan[]; calls: Call[]; prices: Price[]; days: { day: string }[]; kits: Kit[]; suppliers: Supplier[]; returns: Return[]; members: Member[]; holds: Hold[]; questions: Question[] }
export type Table = keyof World;
/** How many things one spot on a shelf holds. It grows with the warehouse. */
export const deep = (w: World): number => (w as World & { deep?: number }).deep ?? 1;
/** Today's surprises, and all that have shown up so far. */
export const oddIn = (w: World): string[] => (w as World & { odd?: string[] }).odd ?? [], metIn = (w: World): string[] => (w as World & { met?: string[] }).met ?? [];
/** Can this go out at all? */
export const good = (b: Box) => !b.broken && !b.held;
/** Who and what this week is about. The same all week, so queries can be used again. */
export interface Cast { items: string[]; colors: string[]; customers: string[]; /** They order today but have no receipts. */ newcomers: string[]; kits: Kit[]; suppliers: Supplier[]; monday: string }

export const ITEMS = ['duck', 'gnome', 'boombox', 'camera', 'clock', 'plant'], COLORS = ['red', 'blue', 'green', 'white'], CUSTOMERS = ['Rosa', 'Hotel Miro', 'Kai', 'Studio Nine', 'Cafe Lux', 'Mrs Okafor', 'Blue Door', 'Old Mill School'], DOORS = ['A', 'B', 'C', 'D', 'E', 'F'];
const TYPES: Record<Table, Record<string, string>> = {
  stock: { tag: 'integer', item: 'varchar', sticker: 'varchar', arrived: 'date', shelf: 'integer', broken: 'boolean' }, orders: { slip: 'integer', customer: 'varchar', item: 'varchar', qty: 'integer', pay: 'integer', status: 'varchar', sticker: 'varchar', unit: 'varchar', sent: 'varchar' }, sales: { receipt: 'integer', customer: 'varchar', item: 'varchar', qty: 'integer', price: 'integer', sold: 'date' },
  shipments: { receipt: 'integer', shipped: 'date' }, payments: { receipt: 'integer', amount: 'integer' }, scans: { scan: 'integer', tag: 'integer', door: 'varchar', scanned: 'timestamp' }, calls: { customer: 'varchar', item: 'varchar' },
  prices: { item: 'varchar', price: 'integer', since: 'date' }, days: { day: 'date' }, kits: { kit: 'varchar', item: 'varchar', qty: 'integer' },
  suppliers: { item: 'varchar', supplier: 'varchar' }, returns: { receipt: 'integer', qty: 'integer' }, members: { customer: 'varchar', since: 'date' }, holds: { tag: 'integer', customer: 'varchar' },
  questions: { slip: 'integer', customer: 'varchar', asks: 'varchar', about: 'varchar', day: 'date', amount: 'integer' },
};
/** Columns that are only there from the day of their surprise on. */
const LATER: Record<string, string> = { 'stock.broken': 'broken', 'orders.status': 'cancelled', 'orders.sticker': 'sticker', 'orders.unit': 'pair', 'orders.sent': 'changed' };
export const columnsNow = (t: Table, met: string[] = []) => columnsOf(t).filter((c) => { const id = LATER[`${t}.${c}`]; return !id || met.includes(id); });
export const columnsOf = (t: Table) => Object.keys(TYPES[t] ?? {}), TABLES = Object.keys(TYPES) as Table[], either = (xs: string[]) => (xs.length < 2 ? xs.join() : `${xs.slice(0, -1).join(', ')} or ${xs.at(-1)}`);
/** `columns` leaves out what practice doesn't show yet. Without it, only what no surprise has brought so far is left out. */
export const worldSql = (w: World, tables: Table[], columns: Partial<Record<Table, string[]>> = {}) => tables.map((t) => tableSql(t, Object.fromEntries(Object.entries(TYPES[t]).filter(([c]) => (columns[t] ?? columnsNow(t, metIn(w))).includes(c))), (w[t] ?? []) as unknown as Row[])).join('; ');

export function mix<T>(r: Rng, xs: readonly T[]): T[] { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export const int = (r: Rng, from: number, to: number) => from + Math.floor(r() * (to - from + 1));
export const plus = (day: string, n: number) => new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10);
export const nice = (day: string) => new Date(day).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
const supply = (r: Rng, items: string[]): Supplier[] => { const who = mix(r, ['Northside', 'Harbor Goods', 'Bell Brothers', 'Tilly']); return mix(r, items).map((item, i) => ({ item, supplier: who[i % 3] })); };
export function cast(r: Rng): Cast {
  const items = mix(r, ITEMS).slice(0, 6), names = ['garden', 'party', 'office', 'beach', 'holiday'], people = mix(r, CUSTOMERS), parts = mix(r, items);
  return { items, colors: COLORS, customers: people.slice(0, 5), newcomers: people.slice(5), kits: names.flatMap((kit, k) => [0, 1, ...(r() < 0.5 ? [2] : [])].map((j) => ({ kit, item: parts[(k * 2 + j) % 6], qty: j ? int(r, 1, 3) : 2 }))), monday: plus('2026-03-02', 7 * int(r, 0, 30)), suppliers: supply(r, items) };
}
/** Two weeks of paper before Monday, and then what each day of the week adds. */
export interface Papers { prices: Price[]; sales: Sale[]; shipments: Shipment[]; payments: Payment[]; calls: (Call & { on: string })[]; days: { day: string }[]; returns: Return[]; members: Member[] }
export function papers(r: Rng, c: Cast, receipt = 401): Papers {
  const at = (n: number) => plus(c.monday, n), all = Array.from({ length: 18 }, (_, i) => at(i - 14)), quiet = new Set(mix(r, all.slice(1, 12)).slice(0, int(r, 2, 4))), open = all.filter((d) => !quiet.has(d));
  const prices: Price[] = c.items.flatMap((item) => { let price = int(r, 3, 12) * 5; return [at(-40), at(-int(r, 8, 12)), at(-int(r, 2, 6))].map((since) => { const p = { item, price, since }; price += (r() < 0.7 ? 1 : -1) * 5 * int(r, 1, 2); if (price < 5) price = 25; return p; }); }), cost = (item: string, d: string) => prices.filter((p) => p.item === item && p.since <= d).at(-1)!.price;
  const old = open.filter((d) => d < c.monday), when = [...old, ...Array.from({ length: 34 - old.length }, () => pick(r, old)), ...open.filter((d) => d >= c.monday).flatMap((d) => Array<string>(int(r, 2, 4)).fill(d))].sort();
  const sales: Sale[] = when.map((sold, i) => { const item = pick(r, c.items); return { receipt: receipt + i, customer: pick(r, c.customers), item, qty: int(r, 1, 4), price: cost(item, sold), sold }; }), payments: Payment[] = [];
  const shipments: Shipment[] = sales.flatMap((s) => (r() < 0.24 ? [] : Array.from({ length: r() < 0.25 ? 2 : 1 }, (_, k) => ({ receipt: s.receipt, shipped: plus(s.sold, k) }))));
  sales.forEach((s) => { const total = s.qty * s.price, how = r(), parts = how < 0.3 ? [] : how < 0.62 ? [total] : [Math.floor(total / 2), Math.floor(total / 4)]; parts.filter((x) => x > 0).forEach((amount) => payments.push({ receipt: s.receipt, amount })); });
  const calls = Array.from({ length: 34 }, (_, i) => { const item = pick(r, c.items), how = r(); return { customer: pick(r, c.customers), on: at(i < 26 ? -1 : Math.floor((i - 26) / 2)), item: how < 0.4 ? item : how < 0.6 ? item[0].toUpperCase() + item.slice(1) : how < 0.8 ? `${item} ` : item.toUpperCase() }; });
  const returns = sales.flatMap((s) => (r() < 0.28 ? [{ receipt: s.receipt, qty: int(r, 1, s.qty) }] : [])), members = c.customers.map((customer) => ({ customer, since: at(-int(r, 3, 11)) }));
  return { prices, sales, shipments, payments, calls, days: all.map((day) => ({ day })), returns, members };
}
/** Everything written down before this morning. */
export function paperOn(p: Papers, today: string): Pick<World, 'sales' | 'shipments' | 'payments' | 'prices' | 'calls' | 'days' | 'returns' | 'members'> {
  const sales = p.sales.filter((s) => s.sold < today), ids = new Set(sales.map((s) => s.receipt)); return { sales, prices: p.prices, shipments: p.shipments.filter((s) => ids.has(s.receipt) && s.shipped <= today), payments: p.payments.filter((x) => ids.has(x.receipt)), calls: p.calls.filter((x) => x.on < today).map(({ on: _on, ...x }) => x), days: p.days.filter((d) => d.day < today), returns: p.returns.filter((x) => ids.has(x.receipt)), members: p.members };
}
/** New things up to `total`. The `hot` kinds get enough to order from, starting with `first`, and no kind gets more than fits on one shelf. They have no shelf yet. */
export function delivery(r: Rng, c: Cast, today: string, stock: Box[], total: number, from: number, hot: number, first?: string, k = 1): Box[] {
  const n = new Map(c.items.map((i) => [i, stock.filter((b) => b.item === i).length])), luck = new Map(c.items.map((i) => [i, n.get(i)! + r() * 2 + (i === first ? 99 : 0)])), popular = [...c.items].sort((a, b) => luck.get(b)! - luck.get(a)!).slice(0, hot), kinds: string[] = [], add = (i: string) => { kinds.push(i); n.set(i, n.get(i)! + 1); }, room = () => total - stock.length - kinds.length;
  for (const i of popular) for (const enough = (4 + (r() < 0.6 ? 1 : 0)) * k; n.get(i)! < enough && room() > 0; ) add(i); while (room() > 0) add(pick(r, c.items.filter((i) => n.get(i)! < 6 * k)));
  // The first stock came in over two months, later things in the last days. No two on the same day, so "the oldest" is never a tie.
  const taken = new Set(stock.map((b) => b.arrived)), dates = Array.from({ length: 90 * k }, (_, i) => plus(today, -i - 1)).filter((d) => !taken.has(d)), when = stock.length ? dates.slice(0, kinds.length) : mix(r, dates.slice(0, 60 * k)); return mix(r, kinds).map((item, i) => ({ tag: from + i, item, sticker: r() < 0.14 ? null : pick(r, c.colors), arrived: when[i], shelf: 0 }));
}
/** Every box passed one to three doors on its way in, and about one scan in five beeped twice. */
export function scansOf(seed: string, boxes: Box[], make: (s: string) => Rng): Scan[] {
  return boxes.flatMap((b) => { const r = make(`${seed}:scan:${b.tag}`); let at = Date.parse(b.arrived) + 8 * 36e5 + (b.tag % 53) * 6e4, id = b.tag * 10; return Array.from({ length: int(r, 1, 3) }, () => { at += int(r, 60, 900) * 6e4; const s = { tag: b.tag, door: pick(r, DOORS), scanned: new Date(at).toISOString().slice(0, 19).replace('T', ' ') }; return Array.from({ length: r() < 0.2 ? 2 : 1 }, () => ({ scan: id++, ...s })); }).flat(); }).sort((a, b) => (a.scanned < b.scanned ? -1 : a.scanned > b.scanned ? 1 : a.scan - b.scan));
}
