// node runtime/test_fluff.mjs: the bundled SQLFluff finds what it should, and tidy() output is clean.
import fs from 'node:fs'; import { createRequire } from 'node:module'; import { bootFluff } from './fluff.mjs';
const site = new URL('../', import.meta.url), t0 = Date.now();
const { loadPyodide } = await import(createRequire(new URL('package.json', site)).resolve('pyodide').replace(/pyodide\.js$/, 'pyodide.mjs'));
const log = console.log; console.log = () => {}; const f = await bootFluff({ loadPyodide, bundle: fs.readFileSync(new URL('public/fluff.zip', site)) }); console.log = log;
console.log(`ready in ${Date.now() - t0}ms`);
const clean = ['select id from blocks', `with ranked as (
    select
        id,
        row_number() over (partition by col order by color) as new_row
    from blocks
)

select
    id,
    new_row
from ranked
where new_row <= 3`, `select
    color,
    count(*) filter (where hp > 1) as n
from blocks
group by color
having count(*) >= 3`, `select b.id
from blocks as b
cross join powers as p
where b.hp <= p.power
qualify row_number() over (partition by b.col order by b.row) = 1`];
const messy = [["SELECT id FROM blocks", 'CP01'], ['select id,color from blocks', 'LT01'], ['select b.id from blocks b', 'AL01'], ['select count(*) from blocks', null], ['select id, count(*) n from blocks group by id', 'AL02'], ['with a as (select 1 as x)\n\nselect id from blocks', 'ST03'], ['select id from blocks where color = null', 'CV05'], ['select x.id from (select id from blocks) as x', 'ST05'], ['select b.id from blocks as b join powers as p on b.hp = p.power', 'AM05']];
let bad = 0; const fail = (...m) => { bad++; console.log('FAIL', ...m); };
for (const q of clean) { const t = Date.now(), v = f.lint(q); if (v.length) fail('should be clean:', q, JSON.stringify(v)); else console.log(`ok   clean, ${Date.now() - t}ms`); }
for (const [q, code] of messy) { const v = f.lint(q), t = Date.now(), fixed = f.tidy(q), after = f.lint(fixed); if (code && !v.some((x) => x.code === code)) fail(q, 'expected', code, JSON.stringify(v)); if (v.some((x) => !x.text || !x.line)) fail(q, 'incomplete note'); if (after.length > v.length) fail('tidy made it worse:', q, fixed); console.log(`     ${v.map((x) => x.code).join(' ') || 'none'} -> ${after.map((x) => x.code).join(' ') || 'clean'} (tidy ${Date.now() - t}ms)  ${JSON.stringify(fixed)}`); }
const broken = f.lint('select from where'); if (!broken.length) fail('broken SQL should not lint clean'); if (f.tidy('select from where') !== 'select from where') fail('tidy should leave broken SQL alone');
process.exit(bad ? 1 : 0);
