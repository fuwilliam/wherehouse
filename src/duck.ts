import * as duckdb from '@duckdb/duckdb-wasm'; import { CONFIG, SqlError, planOf, readOnly, toResult, type Duck } from './sql';
let booting: Promise<{ db: duckdb.AsyncDuckDB; con: duckdb.AsyncDuckDBConnection; worker: Worker }> | undefined, setup: string[] = [];
async function start() {
  const b = await duckdb.selectBundle(duckdb.getJsDelivrBundles()), url = URL.createObjectURL(new Blob([`importScripts("${b.mainWorker}");`], { type: 'text/javascript' }));
  const worker = new Worker(url), db = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), worker);
  let timer = 0; // a blocked or dropped download never settles by itself
  const failed = new Promise<never>((_, no) => { const stop = () => no(new SqlError('The database did not load. Check your connection and try again.')); timer = self.setTimeout(stop, 25000); worker.addEventListener('error', stop); });
  try { await Promise.race([db.instantiate(b.mainModule, b.pthreadWorker), failed]); } catch (e) { worker.terminate(); throw e; } finally { clearTimeout(timer); URL.revokeObjectURL(url); }
  await db.open(CONFIG as any);
  const con = await db.connect(); for (const s of setup) await con.query(s); return { db, con, worker };
}
/** Call early (it takes a second or two the first time). Safe to call repeatedly. */
export const openDuck = () => (booting ??= start().catch((e) => { booting = undefined; throw e; }));
export const duck: Duck = {
  async exec(sql) { const { con } = await openDuck(); await con.query(sql); setup = [...setup.slice(-20), sql]; },
  async query(sql) {
    const q = readOnly(sql), { con, worker } = await openDuck(); let timer = 0;
    const limit = new Promise<never>((_, no) => { timer = self.setTimeout(() => { worker.terminate(); booting = undefined; no(new SqlError('That query took too long. Check for a join that matches everything.')); }, 4000); });
    try { return toResult(await Promise.race([con.query(q), limit])); } catch (e) { throw e instanceof SqlError ? e : new SqlError(String((e as Error).message).replace(/^[\w ]*Error:\s*(?=\w+ Error)/, '')); } finally { clearTimeout(timer); }
  },
  async plan(sql) { const q = readOnly(sql), { con } = await openDuck(); try { return planOf(await con.query(`explain (format json) ${q}`)); } catch (e) { throw new SqlError(String((e as Error).message)); } },
};
