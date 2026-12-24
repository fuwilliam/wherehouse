// Which techniques did the work? Read DuckDB's own parse tree, neutralize one part at a time, run again. A part counts only if the truck earns less without it.
import type { Result, Duck } from '../sql'; import { plan, trip, type Box, type Law } from './engine';
export interface Tech { id: string; name: string; pay: number }
const T = (id: string, name: string, pay: number): Tech => ({ id, name, pay });
export const TECHS: Tech[] = [
  T('qualify', 'qualify', 0.25), T('cte', 'with', 0.25), T('group', 'group by', 0.5), T('having', 'having', 0.5), T('rank', 'row_number or rank', 0.5), T('window', 'sum over', 0.5), T('join', 'join', 0.5), T('semi', 'in or exists', 0.5), T('scalar', 'subquery', 0.5), T('setop', 'union', 0.5),
  T('neighbor', 'lag and lead', 0.75), T('running', 'running total', 0.75), T('filter', 'filter', 1), T('self', 'self join', 1), T('cross', 'cross join', 1), T('range', 'range join', 1), T('anti', 'anti join', 1), T('diston', 'distinct on', 1),
  T('list', 'list', 1.5), T('unnest', 'unnest', 1.5), T('islands', 'gaps and islands', 2), T('sets', 'grouping sets', 2), T('recursive', 'recursive with', 2), T('lateral', 'lateral join', 2), T('asof', 'asof join', 2),
];
export const TECH = Object.fromEntries(TECHS.map((t) => [t.id, t]));
export const PAIRS = [
  { a: 'rank', b: 'window', pay: 0.5 }, { a: 'group', b: 'rank', pay: 0.75 }, { a: 'group', b: 'having', pay: 0.5 }, { a: 'cross', b: 'running', pay: 1 }, { a: 'cross', b: 'rank', pay: 1 }, { a: 'islands', b: 'window', pay: 1 }, { a: 'islands', b: 'group', pay: 1 },
  { a: 'recursive', b: 'rank', pay: 1 }, { a: 'filter', b: 'having', pay: 1 }, { a: 'list', b: 'unnest', pay: 1 }, { a: 'self', b: 'rank', pay: 0.75 }, { a: 'running', b: 'range', pay: 1 }, { a: 'asof', b: 'rank', pay: 1 }, { a: 'lateral', b: 'rank', pay: 1 },
].map((p) => ({ ...p, name: `${TECH[p.a].name} + ${TECH[p.b].name}` }));
export const pairsOf = (ids: string[]) => PAIRS.filter((p) => ids.includes(p.a) && ids.includes(p.b));
export const multOf = (ids: string[]) => 1 + ids.reduce((a, i) => a + (TECH[i]?.pay ?? 0), 0) + pairsOf(ids).reduce((a, p) => a + p.pay, 0);

type Node = Record<string, any>; type Path = (string | number)[]; type Edit = (root: Node) => void;
export interface Found { id: string; edits: Edit[] }
const get = (r: any, p: Path) => p.reduce((a, k) => a[k], r), put = (r: any, p: Path, v: any) => { get(r, p.slice(0, -1))[p[p.length - 1]] = v; };
const RANK = /^(row_number|rank|dense_rank|ntile|percent_rank|cume_dist)$/, NEAR = /^(lag|lead|first|first_value|last_value|nth_value)$/, LIST = /^(list|array_agg|string_agg|group_concat|listagg)$/, AGG = /^(count|count_star|sum|min|max|avg|mean|median|any_value|arg_max|arg_min|max_by|min_by|bool_or|bool_and|product|mode|first|last|list|array_agg|string_agg|stddev|variance)$/;
/** Snippets of tree to swap in. Parsed once by DuckDB itself, so they always match this build. */
export interface Kit { one: Node; nul: Node; yes: Node; no: Node; first: Node; none: Node }
const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
const parse = async (db: Duck, sql: string): Promise<Node> => { const t = JSON.parse(String((await db.query(`select json_serialize_sql(${q(sql)}) as j`)).rows[0].j).replace(/"query_location":\d+/g, '"query_location":0')); /* 64-bit, which JSON.parse would round */ if (t.error) throw new Error(t.error_message ?? 'no tree'); return t; };
const unparse = async (db: Duck, tree: Node) => String((await db.query(`select json_deserialize_sql(${q(JSON.stringify(tree))}) as s`)).rows[0].s).replace(/'(?:[^']|'')*'|"([a-z_]\w*)"/gi, (m, name) => name ?? m); // DuckDB quotes names like "chain", which the read-only guard refuses
const kits = new WeakMap<Duck, Promise<Kit>>();
/** Loads what the check needs. In a browser this fetches one small DuckDB extension, so call it early. */
export function prepare(db: Duck): Promise<Kit> { let k = kits.get(db); if (!k) { k = (async () => { const a = (await parse(db, 'select 1, null, true, false')).statements[0].node.select_list, sub = async (n: number) => (await parse(db, `select * from (select * from t limit ${n}) as x`)).statements[0].node.from_table; return { one: a[0], nul: a[1], yes: a[2], no: a[3], first: await sub(1), none: await sub(0) }; })(); kits.set(db, k); k.catch(() => kits.delete(db)); } return k; }

const clone = <V,>(v: V): V => JSON.parse(JSON.stringify(v));
const some = (n: any, f: (x: Node) => boolean): boolean => (Array.isArray(n) ? n.some((x) => some(x, f)) : !!n && typeof n === 'object' && (f(n) || Object.values(n).some((x) => some(x, f))));
export function find(root: Node, kit: Kit): Found[] {
  const out: Found[] = [], add = (id: string, ...edits: Edit[]) => out.push({ id, edits });
  const swap = (p: Path, v: Node): Edit => (r) => put(r, p, { ...clone(v), alias: get(r, p).alias ?? '' });
  const wrap = (p: Path, how: Node): Edit => (r) => { const was = get(r, p), w = clone(how); w.alias = was.alias || was.table_name; w.subquery.node.from_table = was; put(r, p, w); };
  // An aggregate inside this select, not counting nested selects or windows.
  const aggs = (n: any, p: Path): Path[] => (Array.isArray(n) ? n.flatMap((x, i) => aggs(x, [...p, i])) : !n || typeof n !== 'object' || n.class === 'SUBQUERY' || n.class === 'WINDOW' ? [] : n.class === 'FUNCTION' && AGG.test(n.function_name) ? [p] : Object.entries(n).flatMap(([k, v]) => aggs(v, [...p, k])));
  const walk = (n: any, p: Path, up: { where?: Path; qualify?: Path; not?: boolean; minus?: boolean; loop?: boolean; anti?: boolean }): void => {
    if (Array.isArray(n)) return n.forEach((x, i) => walk(x, [...p, i], up)); if (!n || typeof n !== 'object') return; let next = { ...up, not: false, minus: false };
    if (n.type === 'SELECT_NODE') {
      next = { ...next, qualify: undefined, anti: some(n.where_clause, (x) => x.type === 'OPERATOR_IS_NULL') };
      if (n.qualify) add('qualify', (r) => put(r, [...p, 'qualify'], null)); if (n.having) add('having', (r) => put(r, [...p, 'having'], null));
      const keys: Node[] = n.group_expressions ?? [], found = [...aggs(n.select_list, [...p, 'select_list']), ...aggs(n.having, [...p, 'having']), ...aggs(n.modifiers, [...p, 'modifiers'])], byAll = n.aggregate_handling === 'FORCE_AGGREGATES';
      if ((keys.length || byAll) && found.length && !keys.some((k) => k.class === 'COLUMN_REF' && k.column_names.at(-1) === 'id')) add('group', ...[kit.one, kit.nul].map((c): Edit => (r) => found.forEach((f) => swap(f, c)(r))));
      if ((n.group_sets ?? []).length > 1) add('sets', (r) => { get(r, p).group_sets = [n.group_sets[0]]; });
      (n.modifiers ?? []).forEach((m: Node, i: number) => { if (m.type === 'DISTINCT_MODIFIER' && m.distinct_on_targets?.length) add('diston', (r) => { get(r, p).modifiers.splice(i, 1); }); });
    }
    if (n.type === 'SET_OPERATION_NODE') add('setop', ...['left', 'right'].map((side): Edit => (r) => { const was = get(r, p); put(r, p, { ...was[side], cte_map: was.cte_map?.map?.length ? was.cte_map : was[side].cte_map }); }));
    if (n.type === 'RECURSIVE_CTE_NODE') { add('recursive', (r) => put(r, p, get(r, p).left)); next.loop = true; }
    (n.cte_map?.map ?? []).forEach((c: Node, i: number) => { const at = [...p, 'cte_map', 'map', i, 'value', 'query', 'node'], node = c.value.query.node; if (node.type === 'RECURSIVE_CTE_NODE' || !some(root, (x) => x.type === 'BASE_TABLE' && x.table_name === c.key)) return;
      // A step that only renames or passes rows along does no work.
      const works = node.type !== 'SELECT_NODE' || !!node.where_clause || !!node.having || !!node.qualify || !!node.group_expressions?.length || node.from_table?.type === 'JOIN' || !!node.modifiers?.length || some(node.select_list, (x) => x.class === 'WINDOW' || x.class === 'SUBQUERY' || (x.class === 'FUNCTION' && !(x.is_operator && !some(x.children, (y) => y.class === 'FUNCTION'))));
      if (works) add('cte', (r) => { const w = clone(kit.none).subquery.node; w.from_table = { ...clone(kit.none), alias: 'x', subquery: { ...clone(kit.none).subquery, node: get(r, at) } }; const lim = clone(kit.none.subquery.node.modifiers); put(r, at, { ...w, modifiers: lim }); }); });
    if (n.type === 'JOIN') {
      const R = n.right, same = n.left.type === 'BASE_TABLE' && R.type === 'BASE_TABLE' && n.left.table_name === R.table_name, col = (x: any) => (x?.class === 'COLUMN_REF' ? x.column_names.at(-1) : undefined), c = n.condition;
      if (n.ref_type === 'ASOF') add('asof', (r) => { get(r, p).ref_type = 'REGULAR'; });
      else if (n.ref_type === 'CROSS' || !c && !n.using_columns?.length) { if (R.type === 'SUBQUERY' && some(R.subquery, (x) => x.class === 'COLUMN_REF' && x.column_names.length > 1 && outer(n.left).includes(x.column_names[0]))) add('lateral', wrap([...p, 'right'], kit.none), (r) => { const s = get(r, [...p, 'right']).subquery.node; if (!s.where_clause) throw new Error('nothing to undo'); s.where_clause = null; }); else if (!up.loop) add(same ? 'self' : 'cross', wrap([...p, 'right'], kit.first)); }
      else if (!up.loop && !(same && c?.type === 'COMPARE_EQUAL' && col(c.left) === 'id' && col(c.right) === 'id')) { const range = some(c, (x) => /^COMPARE_(LESS|GREATER|BETWEEN|NOTEQUAL)/.test(x.type ?? '')), id = n.join_type === 'ANTI' || (n.join_type === 'LEFT' && next.anti) ? 'anti' : n.join_type === 'SEMI' ? 'semi' : same ? 'self' : range ? 'range' : 'join'; add(id, c ? (r) => { get(r, p).condition = clone(kit.yes); } : wrap([...p, 'right'], kit.first)); if (same && range) add('range', (r) => { get(r, p).condition = clone(kit.yes); }); }
    }
    if (n.class === 'OPERATOR' && n.type === 'OPERATOR_NOT') next.not = true;
    if (n.class === 'SUBQUERY') { if (n.subquery_type === 'SCALAR') add('scalar', swap(p, kit.nul), swap(p, kit.one)); else add(up.not || n.comparison_type === 'COMPARE_NOTEQUAL' ? 'anti' : 'semi', swap(p, kit.yes), swap(p, kit.no)); }
    if (n.class === 'FUNCTION' && n.function_name === '-' && n.children?.length === 2 && some(n.children, (x) => x.class === 'COLUMN_REF') && n.children.some((x: Node) => x.class === 'COLUMN_REF')) next.minus = true;
    if (n.class === 'WINDOW') { const f = String(n.function_name), id = up.minus && RANK.test(f) ? 'islands' : RANK.test(f) ? 'rank' : NEAR.test(f) ? 'neighbor' : n.orders?.length ? 'running' : 'window'; if (up.qualify) add(id, (r) => put(r, up.qualify!, null)); else add(id, swap(p, kit.one), swap(p, kit.nul)); if (n.filter_expr) add('filter', (r) => { get(r, p).filter_expr = null; }); }
    if (n.class === 'FUNCTION') { if (n.filter) add('filter', (r) => { get(r, p).filter = null; }); if (n.function_name === 'unnest') add('unnest', swap(p, kit.one), swap(p, kit.nul)); if (LIST.test(n.function_name)) add('list', swap(p, kit.nul)); }
    for (const [k, v] of Object.entries(n)) walk(v, [...p, k], k === 'qualify' ? { ...next, qualify: [...p, 'qualify'] } : next);
  };
  const outer = (t: Node): string[] => (t.type === 'JOIN' ? [...outer(t.left), ...outer(t.right)] : [t.alias || t.table_name]);
  walk(root.statements[0].node, ['statements', 0, 'node'], {}); return out;
}
export interface Verdict { earned: string[]; idle: string[] } // idle: technique ids, or `cte:name` for a step nothing reads
export const idleName = (id: string) => (id.startsWith('cte:') ? `with ${id.slice(4)} (unused)` : TECH[id]?.name ?? id);
const reads = (n: any, name: string) => some(n, (x) => x.type === 'BASE_TABLE' && x.table_name === name);
const unread = (root: Node): string[] => { const out: string[] = [], names: string[] = []; some(root, (x) => { x.cte_map?.map?.forEach((c: Node) => names.push(c.key)); return false; }); for (const n of names) if (!reads(root, n)) out.push(n); return out; };
/** The board must already be loaded. A part whose every neutral version fails to run can't be judged, so it doesn't count. */
export const probe = (db: Duck, law: Law, floor: Box[], sql: string, limit: number): Promise<Verdict> => probeWith(db, (r) => { const p = plan(r, floor); return typeof p === 'string' ? 0 : trip(law, floor, p, limit).worth; }, sql);
/** The same for any game: `score` says what a result is worth, 0 for nothing. */
export async function probeWith(db: Duck, score: (r: Result) => number, sql: string): Promise<Verdict> {
  const kit = await prepare(db), tree = await parse(db, sql.trim().replace(/;$/, '')), found = find(tree, kit), earned = new Set<string>(), idle = new Set<string>(); let runs = 0;
  const points = async (s: string) => score(await db.query(s)), base = await points(sql); const unused = unread(tree).map((n) => `cte:${n}`); if (!base) return { earned: [], idle: [] };
  for (const f of found) { if (earned.has(f.id)) continue; let ran = 0, less = 0;
    for (const e of f.edits) { if (++runs > 48) break; try { const t = clone(tree); e(t); const n = await points(await unparse(db, t)); ran++; if (n < base) less++; else break; } catch { /* this version can't run, so it says nothing */ } }
    if (ran && ran === less) { earned.add(f.id); idle.delete(f.id); } else idle.add(f.id); }
  return { earned: TECHS.filter((t) => earned.has(t.id)).map((t) => t.id), idle: [...idle, ...unused] };
}
