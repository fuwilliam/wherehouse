import { beforeAll, describe, expect, it } from 'vitest'; import { nodeDuck } from './duck.node'; import { readOnly, tableSql, type Duck } from './sql';
let db: Duck; beforeAll(async () => { db = await nodeDuck(); await db.exec(tableSql('blocks', { id: 'integer', col: 'integer', color: 'varchar', hp: 'integer' }, [{ id: 1, col: 1, color: "o'red", hp: 2 }, { id: 2, col: 1, color: 'blue', hp: 5 }, { id: 3, col: 2, color: 'blue', hp: null }])); });
describe('sql', () => {
  it('returns plain numbers for counts, sums, averages and windows, in order', async () => {
    expect((await db.query('select color, count(*) n, sum(hp) s, avg(hp) a from blocks group by color order by n desc;')).rows).toEqual([{ color: 'blue', n: 2, s: 5, a: 5 }, { color: "o'red", n: 1, s: 2, a: 2 }]);
    expect((await db.query('select id, row_number() over (partition by col order by color) r, sum(hp) over (order by id) t from blocks order by id')).rows).toEqual([{ id: 1, r: 2, t: 2 }, { id: 2, r: 1, t: 7 }, { id: 3, r: 1, t: 7 }]);
    expect((await db.query('select 1.5::decimal(4,2) d, true b')).rows).toEqual([{ d: 1.5, b: true }]);
  });
  it('allows ordinary queries, including forbidden words in strings and names', () => { for (const q of ["select 'drop; it' x", 'with a as (select 1) select * from a', 'select replace(color, \'a\', \'b\') from blocks -- drop', 'from blocks', 'select id as "set" from blocks']) expect(() => readOnly(q)).not.toThrow(); });
  it('blocks writes, chaining and outside data', () => { for (const q of ['', 'drop table blocks', 'select 1; drop table blocks', "select * from read_csv('x')", "select * from 'https://x/y.csv'", 'with a as (select 1) insert into blocks select 1', 'copy blocks to \'x\'', 'select * from range(1000000000)']) expect(() => readOnly(q), q).toThrow(); });
  it('gives a readable error', async () => { await expect(db.query('select nope from blocks')).rejects.toThrow(/nope/); });
});
