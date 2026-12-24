/** Shared by the browser and Node versions of DuckDB, so tests judge queries exactly as the game does. */
export type Row = Record<string, string | number | boolean | null>;
export interface Result { columns: string[]; rows: Row[] }
export class SqlError extends Error {}
/** One read-only statement. Returns it without the trailing semicolon, or throws a message fit for players. */
export function readOnly(sql: string): string {
  const bare = sql.replace(/'(?:[^']|'')*'|"(?:[^"]|"")*"|--[^\n]*|\/\*[\s\S]*?\*\//g, (m) => (m[0] === "'" || m[0] === '"' ? '""' : ' ')).trim().replace(/;\s*$/, '');
  if (!bare) throw new SqlError('Write a query first.');
  if (bare.includes(';')) throw new SqlError('One query at a time, please.');
  if (!/^\(*\s*(select|with|from)\b/i.test(bare)) throw new SqlError('Start with select or with.');
  if (/\b(insert|update|delete|drop|create|alter|attach|copy|install|load|pragma|export|import|set)\b(?!\s*\()/i.test(bare)) throw new SqlError('Queries can only read the tables.');
  if (/\b(read_\w+|glob|range|generate_series)\s*\(|(?<!\bdistinct\s+)\bfrom\s+""/i.test(bare)) throw new SqlError('Only use the tables on screen.');
  return sql.trim().replace(/;\s*$/, '');
}
export function toResult(table: any): Result {
  const columns: string[] = table.schema.fields.map((f: any) => f.name);
  const plain = (v: any): any => (typeof v === 'bigint' ? Number(v) : v === undefined ? null : v !== null && typeof v === 'object' ? String(v) : v);
  return { columns, rows: table.toArray().map((r: any) => Object.fromEntries(columns.map((c) => [c, plain(r[c])]))) };
}
const lit = (v: Row[string]) => (v === null ? 'null' : typeof v === 'string' ? `'${v.replace(/'/g, "''")}'` : String(v));
/** create statement for a small table; `types` like {id: 'integer', color: 'varchar'} keeps empty tables valid. */
export function tableSql(name: string, types: Record<string, string>, rows: Row[]): string {
  const cols = Object.keys(types), head = `create or replace table ${name} (${cols.map((c) => `${c} ${types[c]}`).join(', ')})`;
  return rows.length ? `${head}; insert into ${name} values ${rows.map((r) => `(${cols.map((c) => lit(r[c] ?? null)).join(', ')})`).join(', ')}` : head;
}
export const CONFIG = { query: { castBigIntToDouble: true, castDecimalToDouble: true, castTimestampToDate: false } };
export interface Duck { /** Runs trusted setup SQL. */ exec(sql: string): Promise<void>; /** Runs a player's query: read-only, with a time limit. */ query(sql: string): Promise<Result>; /** DuckDB's plan for a player's query, without running it. */ plan(sql: string): Promise<PlanNode> }
/** One step of a plan, as `explain (format json)` prints it. */
export interface PlanNode { name: string; children?: PlanNode[]; extra_info?: Record<string, string | string[]> }
export const planOf = (table: any): PlanNode => JSON.parse(String(table.toArray()[0].explain_value))[0];
