// DuckDB for tests: same engine, same rules as the browser.
import { createRequire } from 'node:module'; import path from 'node:path'; import { CONFIG, SqlError, planOf, readOnly, toResult, type Duck } from './sql.ts';
export async function nodeDuck(): Promise<Duck> {
  const req = createRequire(import.meta.url), dist = path.dirname(req.resolve('@duckdb/duckdb-wasm')), d = req(path.join(dist, 'duckdb-node-blocking.cjs'));
  const db = await d.createDuckDB({ mvp: { mainModule: path.join(dist, 'duckdb-mvp.wasm'), mainWorker: '' }, eh: { mainModule: path.join(dist, 'duckdb-eh.wasm'), mainWorker: '' } }, new d.VoidLogger(), d.NODE_RUNTIME);
  await db.instantiate(() => {}); db.open(CONFIG); const con = db.connect();
  return { async exec(sql) { con.query(sql); }, async query(sql) { const q = readOnly(sql); try { return toResult(con.query(q)); } catch (e) { throw new SqlError(String((e as Error).message)); } }, async plan(sql) { const q = readOnly(sql); try { return planOf(con.query(`explain (format json) ${q}`)); } catch (e) { throw new SqlError(String((e as Error).message)); } } };
}
