// Where each table and column can be read in the room, and what to say when a query uses a name that isn't there.
import { whatNext } from './mistakes';
import { JOB } from './jobs'; import type { Slip } from './judge'; import { TABLES, columnsOf, either, type Table } from './world'; import { castOf, learnedOf, shownOf, twistsOf, type State } from './engine'; import { answering } from './questions';
/** The thing that stands for the table, and where each column is written on it. */
export const PLACES: Record<Table, { place: string; columns: Record<string, string> }> = {
  stock: { place: 'the things on the shelves', columns: { tag: 'number on the tag', item: 'label under each thing', sticker: 'round sticker on the thing, or none', arrived: 'date on the tag', shelf: 'number painted on the shelf' } },
  orders: { place: 'the order slips on the counter', columns: { slip: 'number in the corner of the slip', customer: 'name on the slip', item: 'what they want', qty: 'how many', pay: 'dollars on the slip' } },
  sales: { place: 'the receipt book', columns: { receipt: 'number on the receipt', customer: 'name on the receipt', item: 'what was sold', qty: 'how many', price: 'price for one', sold: 'date on the receipt' } },
  shipments: { place: 'the list by the van', columns: { receipt: 'receipt number', shipped: 'date it left' } },
  payments: { place: 'the list by the cash drawer', columns: { receipt: 'receipt number', amount: 'dollars paid' } },
  scans: { place: 'the printout from the door scanners', columns: { scan: 'line number', tag: 'number on the tag', door: 'letter over the door', scanned: 'date and time' } },
  calls: { place: 'the notes by the phone', columns: { customer: 'who called', item: 'what they called about' } },
  prices: { place: 'the price board', columns: { item: 'name', price: 'dollars', since: 'date the price started' } },
  days: { place: 'the wall calendar', columns: { day: 'one square' } },
  kits: { place: 'the packing list on the wall', columns: { kit: 'name of the kit', item: 'what goes in', qty: 'how many of it' } },
  suppliers: { place: 'the phone list of suppliers', columns: { item: 'what they make', supplier: 'who it comes from' } },
  returns: { place: 'the list at the returns desk', columns: { receipt: 'receipt number', qty: 'how many came back' } },
  members: { place: 'the member cards', columns: { customer: 'name on the card', since: 'the day they joined' } },
  questions: { place: 'the slips that ask something', columns: { slip: 'number in the corner of the slip', customer: 'name on the slip', asks: 'word next to the dollars', about: 'what or who it asks about', day: 'the day it asks about', amount: 'the dollars it asks about' } },
};
/** What has to be readable for this slip. */
export const showsOf = (x: Slip): Partial<Record<Table, string[]>> => JOB[x.job].shows;
/** The tables and columns that are loaded, in order. Practice starts with fewer columns, and `arrived` shows up on the first day someone asks for the oldest. */
export const schemaOf = (s: State): { table: Table; place: string; columns: string[] }[] => shownOf(s).map((table) => ({ table, place: PLACES[table].place, columns: table !== 'stock' ? columnsOf(table) : s.day ? columnsOf(table).filter((c) => c !== 'arrived' || twistsOf(s.seed).some((x, d) => d <= s.day && x.includes('oldest')) || (s.week ?? 1) > 1 || !!s.tries) : ['tag', 'item', ...(s.step ? ['sticker'] : []), 'shelf'] }));
/** The tables that can be used. With a machine that's also `sales`, for whoever wants the same as last time, and what its query reads, and with two everything this week's questions were about so far, even on days nobody asks about them. */
export const knownOf = (s: State): ReturnType<typeof schemaOf> => { const all = schemaOf(s), own = s.machines?.length ? TABLES.filter((t) => !all.some((x) => x.table === t) && (t === 'sales' || learnedOf(s).includes(t) || s.machines!.some((q) => new RegExp(`\\b(from|join)\\s+${t}\\b|,\\s*${t}\\b`, 'i').test(q)))) : []; return [...all, ...own.map((table) => ({ table, place: PLACES[table].place, columns: columnsOf(table) }))]; };
/** For `worldSql`. */
export const loadedOf = (s: State): Partial<Record<Table, string[]>> => Object.fromEntries(knownOf(s).map((x) => [x.table, x.columns]));

/** DuckDB's message as what to do next, with the names that do exist. */
export function explain(s: State, sql: string, message: string): string {
  const all = knownOf(s), c = castOf(s); return whatNext(sql, message, all.map((t) => ({ ...t, later: columnsOf(t.table).filter((c) => !t.columns.includes(c)) })), TABLES.filter((t) => !all.some((x) => x.table === t) && (t !== 'questions' || answering(s))), [...c.items, ...c.colors, ...c.customers]);
}
