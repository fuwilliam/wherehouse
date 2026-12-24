import { beforeAll, expect, it } from 'vitest'; import { nodeDuck } from '../duck.node'; import type { Duck } from '../sql'; import { LEVELS, deal, floorSql } from './engine'; import { TECH, multOf, pairsOf, probe } from './techniques';
let db: Duck; beforeAll(async () => { db = await nodeDuck(); });
const [HEAVY, , KINDS] = LEVELS, judge = async (n: number, sql: string) => { const lv = LEVELS[n], floor = deal('tech', n + 1); await db.exec(floorSql(floor)); return probe(db, lv, floor, sql, lv.limit); };
const W = 'row_number() over (partition by lane order by weight desc) as hour';
/** [board, query, earned, idle] */
const CASES: [number, string, string, string][] = [
  [0, HEAVY.one, 'rank', ''], [0, HEAVY.simple[0], '', ''], [0, 'select id from boxes qualify weight = max(weight) over (partition by lane)', '', 'qualify window'], [2, KINDS.one, 'group', ''], [2, KINDS.others![0], 'cte rank window', ''],
  [0, `select b.id, ${W.replace(/lane|weight/g, 'b.$&')} from boxes as b cross join (select 1 as x) as z`, 'rank', 'cross'],
  [0, `with spare as (select id from boxes where weight > 5) select id, ${W} from boxes`, 'rank', 'cte:spare'], [0, `with unused as (select 1 as x) select b.id, ${W.replace(/lane|weight/g, 'b.$&')} from boxes as b cross join (select 1 as x) as z`, 'rank', 'cross cte:unused'],
  [0, `with same as (select * from boxes) select id, ${W} from same`, 'rank', ''],
  [0, `select id, ${W} from boxes qualify row_number() over (order by id) > 0`, 'rank', 'qualify'],
  [0, `select id, ${W} from boxes where id in (select id from boxes)`, 'rank', 'semi'],
  [0, 'select b.id, count(*) as hour from boxes as b inner join boxes as h on b.lane = h.lane and h.weight >= b.weight group by all', 'group self range', ''],
  [0, 'select b.id, (select count(*) from boxes as h where h.lane = b.lane and h.weight >= b.weight) as hour from boxes as b', 'scalar', ''],
  [0, 'select b.id, l.n as hour from boxes as b, lateral (select count(*) as n from boxes as h where h.lane = b.lane and h.weight >= b.weight) as l', 'lateral', ''],
  [0, 'select distinct on (lane) id from boxes order by lane, weight desc', '', 'diston'],
  [0, "with l as (select lane, list(id order by weight desc) as ids from boxes group by lane), u as (select unnest(ids) as id, generate_subscripts(ids, 1) as hour from l) select id, hour from u", 'cte group list unnest', ''],
  [0, 'select b.id from boxes as b where not exists (select 1 from boxes as h where h.lane = b.lane and h.weight > b.weight)', '', 'anti'],
  [0, 'select b.id from boxes as b left join boxes as h on h.lane = b.lane and h.weight > b.weight where h.id is null', 'range anti', ''],
  [2, 'with sizes as (select color, count(*) as n from boxes group by color) select b.id, dense_rank() over (order by s.n desc) as hour from boxes as b inner join sizes as s on b.color = s.color', 'cte group rank join', ''],
  [2, 'select id from boxes where color in (select color from boxes group by color having count(*) = 7)', 'group', 'having semi'],
];
it('counts a technique only when the cast needs it', async () => { const bad: string[] = []; for (const [n, sql, want, idle] of CASES) { const v = await judge(n, sql), got = v.earned.join(' '), sort = (s: string) => s.split(' ').filter(Boolean).sort().join(' '); if (sort(got) !== sort(want) || sort(v.idle.join(' ')) !== sort(idle)) bad.push(`${sql}\n   want [${want}] idle [${idle}], got [${got}] idle [${v.idle.join(' ')}]`); } expect(bad.join('\n')).toBe(''); }, 20000);
it('is quick enough to finish during the cascade', async () => { await judge(2, KINDS.others![0]); const t = performance.now(); await judge(2, KINDS.one); expect(performance.now() - t).toBeLessThan(600); });
it('rarer techniques and pairs pay more', () => { expect(TECH.recursive.pay).toBeGreaterThan(TECH.cte.pay); expect(pairsOf(['group', 'rank'])).toHaveLength(1); expect(multOf([])).toBe(1); expect(multOf(['group', 'rank'])).toBe(1 + 0.5 + 0.5 + 0.75); });
it('the one-shots earn exactly what each law says', async () => { for (let i = 0; i < LEVELS.length; i++) { const v = await judge(i, LEVELS[i].one); expect(v.earned.sort(), LEVELS[i].id).toEqual([...LEVELS[i].uses].sort()); expect(v.idle).toEqual([]); } });
