import { beforeAll, expect, it } from 'vitest'; import { nodeDuck } from '../duck.node'; import type { Duck } from '../sql'; import { ALL, BOTS, byJob, week } from './bots'; import { JOB, RAIL, everyFor } from './jobs'; import { explain, knownOf, loadedOf, schemaOf, showsOf } from './names'; import { TABLES, columnsNow, oddIn, worldSql, type World } from './world';
import { DESKS, close, dueOf, fit, newWeek, newsOf, next, nextWeek, preview, restore, slipsOf, tablesOf, truthOf, type State } from './engine'; import { IN_ORDERS, IN_SALES, orderOf, plannedOn, surprisesOf } from './surprises';
let db: Duck; beforeAll(async () => { db = await nodeDuck(); });
const does = async (s: State, sql: string) => { await new Promise((ok) => setTimeout(ok)); return preview(s, sql, await db.plan(sql), await db.query(sql)); }, rail = (s: State) => slipsOf(s).filter((x) => RAIL.includes(x.job));
const won = (s: State, size = 0, desks = 0): State => nextWeek({ ...s, phase: 'won', money: 9999, size, desks: DESKS.slice(0, desks).map((d) => d.id) });
/** What the game has loaded that day, for someone with a machine. */
const open = (s: State) => db.exec([...TABLES.map((t) => `drop table if exists ${t}`), worldSql(tablesOf(s), knownOf(s).map((x) => x.table), loadedOf(s))].join('; '));
const clears = async (s: State, sql: string) => { const p = await does(s, sql); return rail(s).every((x) => p.ruling.done.includes(x.id)) && !p.extra.length; };
for (const [name, size] of [['one thing in a spot', 0], ['crates', 1]] as const) it(`every slip can be done, and a new surprise breaks the best query: ${name}`, async () => {
  const bad: string[] = [], met: Record<string, number> = {}, first = { n: 0, broke: 0 }, dropped: string[] = []; let mornings = 0, hidden = 0;
  for (let i = 0; i < 12; i++) { let s: State = { ...newWeek(`u${size}${i}`), machines: ['select 1'] }; for (let w = 2; w <= 7; w++) { s = won(s, size ? Math.min(4, 1 + ((i + w) % 4)) : 0, i % 4);
    for (let d = 1; d <= 5; d++) {
      const at = `${i} ${w} ${d} ${s.trouble?.ids}`, had = s.met!, fresh = s.trouble?.fresh, plan = plannedOn(s.seed.split(/[~+]/)[0], w, d, s.monday!.met!); mornings++; (s.trouble?.ids ?? []).forEach((x) => { met[x] = (met[x] ?? 0) + 1; }); if (plan.ids.length !== (s.trouble?.ids.length ?? 0)) dropped.push(at); await open(s);
      if (!(await clears(s, everyFor(had)))) bad.push(`${at} the best query misses something`);
      if (fresh) { first.n++; const before = had.filter((x) => x !== fresh); let broke: boolean; if (!surprisesOf(s).some((x) => x.id === fresh)) hidden++;
        if (IN_ORDERS.includes(fresh)) broke = !(await clears(s, everyFor(before))); else { broke = false; const t = tablesOf(s), old = { ...t, odd: oddIn(t).filter((x) => x !== fresh) } as World; for (const [job, qs] of byJob(slipsOf(s).filter((x) => x.args.dirt?.includes(fresh)))) { const p = await does(s, JOB[job].clever(qs.map((q) => q.args), old)); if (!qs.every((q) => p.ruling.done.includes(q.id))) broke = true; } }
        if (broke) first.broke++; else bad.push(`${at} the old query still works`); }
      const all = { ...s, rush: true }; await open(all); if (!(await clears(all, everyFor(had)))) bad.push(`${at} the best query misses a late one`);
      for (const [job, qs] of byJob(slipsOf(all))) { for (const narrow of [false, true]) { const c = await does(all, JOB[job].clever(qs.map((q) => q.args), tablesOf(all), narrow)); if (!qs.every((q) => c.ruling.done.includes(q.id)) || c.extra.length) bad.push(`${at} ${job} clever`); }
        for (const q of qs) { const b = await does(all, JOB[q.job].basic(q.args)); if (!b.ruling.done.length || b.extra.length || (!RAIL.includes(q.job) && !b.ruling.done.includes(q.id))) bad.push(`${at} ${q.job} basic ${JOB[q.job].basic(q.args)}`); for (const x of JOB[q.job].wrong(q.args)) if ((await does(all, x)).ruling.done.includes(q.id)) bad.push(`${at} ${q.job} accepts ${x}`); } }
      for (const n of newsOf(s)) if (n.text.length > 100 || /undefined|null/.test(n.text)) bad.push(`${at} ${n.text}`);
      for (const q of s.slips) for (const [t, cs] of Object.entries(showsOf(q))) for (const c of cs) if (!schemaOf(s).find((x) => x.table === t)?.columns.includes(c) && c !== 'arrived') bad.push(`${at} ${t}.${c} isn't there`);
      s = next(close(s));
    } } }
  console.log(name, 'mornings', mornings, JSON.stringify(met), 'first mornings', first.n, 'broke', first.broke, 'nothing to say', hidden, 'too much at once', dropped.length); expect([...new Set(bad)].slice(0, 15).join('\n')).toBe(''); expect(Object.keys(met).sort()).toEqual([...IN_ORDERS, ...IN_SALES].sort()); expect(dropped.length).toBeLessThan(mornings * 0.03);
}, 600000);
