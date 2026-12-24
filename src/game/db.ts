// One shared DuckDB, one query at a time, so a preview never sees a half-swapped floor.
import { duck } from '../duck'; import type { Result } from '../sql'; import { signal } from '@preact/signals'; import { COLORS, floorSql, plan, type Box, type Law } from './engine'; import { prepare, probe, type Verdict } from './techniques';
let chain: Promise<unknown> = Promise.resolve(), loaded = '';
const serial = <T,>(f: () => Promise<T>): Promise<T> => { const p = chain.then(f, f); chain = p.catch(() => {}); return p; };
export interface Run { sql: string; result: Result; plan: Map<number, number> | string }
async function load(floor: Box[]) { const sql = floorSql(floor); if (sql !== loaded) { loaded = ''; await duck.exec(sql); loaded = sql; } }
/** `stale` lets a preview give up its turn when the player has typed on. */
export const run = (floor: Box[], sql: string, stale?: () => boolean): Promise<Run | undefined> => serial(async () => { if (stale?.()) return; await load(floor); const result = await duck.query(sql); return { sql, result, plan: plan(result, floor) }; });
/** Technique checks need DuckDB's json extension. It is downloaded here first, outside DuckDB, because DuckDB stops answering while it fetches one. */
export const counting = signal<'loading' | 'ready' | 'off'>('loading');
export async function warm() {
  if (counting.value === 'ready') return; counting.value = 'loading'; const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 20000);
  try { const v = (await serial(() => duck.query('select library_version as v, (select platform from pragma_platform()) as p from pragma_version()'))).rows[0], r = await fetch(`https://extensions.duckdb.org/${v.v}/${v.p}/json.duckdb_extension.wasm`, { signal: stop.signal }); if (!r.ok) throw new Error(String(r.status)); await r.arrayBuffer(); await serial(() => prepare(duck)); counting.value = 'ready'; }
  catch { counting.value = 'off'; } finally { clearTimeout(timer); }
}
/** Which techniques the truck needed, or nothing if that can't be checked right now. Never waits for a download. */
export const judge = (law: Law, floor: Box[], limit: number, sql: string): Promise<Verdict | undefined> => (counting.value !== 'ready' ? Promise.resolve(undefined) : serial(async () => { try { await load(floor); return await probe(duck, law, floor, sql, limit); } catch { return; } }));
/** DuckDB's own message, or a shorter one for the mistakes people make most. */
export function friendly(e: unknown): string {
  const raw = String((e as Error).message ?? e), line = raw.split('\n')[0].replace(/^(\w+ )*Error:\s*/i, '').replace(/^(\w+ )*Error:\s*/i, '').trim();
  const col = raw.match(/Referenced column "([^"]+)" not found/), table = raw.match(/Table with name (\w+) does not exist/), near = raw.match(/syntax error at or near "([^"]+)"/);
  if (/WHERE clause cannot contain window/i.test(raw)) return 'where runs before window functions. Use qualify, or put the window in a with first.'; if (/WHERE clause cannot contain aggregates/i.test(raw)) return 'where runs before grouping. Filter groups with having.';
  if (/must appear in the GROUP BY/i.test(raw)) return `${raw.match(/column "([^"]+)"/)?.[1] ?? 'That column'} isn't in the group by, so it needs an aggregate such as count or max.`;
  if (col) return [...COLORS, 'brown'].includes(col[1].toLowerCase()) ? `Text needs single quotes: '${col[1]}'.` : `There is no column called ${col[1]} here.`;
  if (table) return `There is no table called ${table[1]}.`; if (near) return `Something is off near "${near[1]}".`; if (/syntax error at end/i.test(raw)) return 'The query stops too early.';
  return line.length > 160 ? line.slice(0, 160) + '...' : line;
}
