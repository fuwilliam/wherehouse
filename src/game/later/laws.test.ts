// The shelved laws and perks, so they still work when they're wanted.
import { beforeAll, describe, expect, it } from 'vitest'; import { makeRng } from '../../contract'; import { nodeDuck } from '../../duck.node'; import type { Duck } from '../../sql'; import { LAWS, SIZE, boardSql, plan, settle, strike, type Block, type Law } from './blocks'; import { LATER, PERKS } from './laws';
let db: Duck; beforeAll(async () => { db = await nodeDuck(); });
const deal = (law: Law, seed: string) => { const d = law.make(makeRng(`${seed}:${law.id}`)); return { left: settle(law, d.blocks), extra: d.extra ?? [] }; };
describe('later laws, on real DuckDB', () => { for (const law of LATER) it(`${law.id}: every known answer clears it, and simple queries don't`, async () => { for (let i = 0; i < 20; i++) { const d = deal(law, `l${i}`); await db.exec(boardSql(law, d.left, d.extra)); for (const q of [law.one, ...(law.others ?? [])]) expect(strike(law, d.left, plan(await db.query(q), d.left) as Map<number, number>, d.extra).left, q).toEqual([]); expect(strike(law, d.left, plan(await db.query(law.simple[0]), d.left) as Map<number, number>, d.extra).broke).toBeLessThan(SIZE); } }, 20000); });
describe('perks', () => {
  const law = LAWS[0], b = (id: number, col: number, row: number, hp: number, color = 'red'): Block => ({ id, col, row, hp, color }), left = [b(1, 1, 1, 50), b(2, 1, 2, 90), b(3, 2, 1, 20, 'mint'), b(4, 2, 2, 60), b(5, 3, 1, 30), b(6, 3, 2, 70)], play = (hits: [number, number][], ...perks: string[]) => strike(law, left, new Map(hits), [], perks);
  it('there are eleven', () => expect(PERKS).toHaveLength(11));
  it('every perk changes what one cast breaks, or what comes after it', () => {
    expect(play([[1, 1]]).broke).toBe(0); expect(play([[1, 1]], 'column').broke).toBe(1); expect(play([[3, 1]]).broke).toBe(0); expect(play([[3, 1]], 'mint').broke).toBe(1);
    expect(play([[1, 1], [2, 1]]).broke).toBe(1); expect(play([[1, 1], [2, 1]], 'second').broke).toBe(2); expect(play([[2, 1], [4, 1]]).broke).toBe(2); expect(play([[2, 1], [4, 1]], 'crumbs').broke).toBe(6); expect(play([[2, 1]], 'sweep').broke).toBe(4);
    const wide = Array.from({ length: 12 }, (_, i) => b(i + 1, 1 + (i % 6), 1 + Math.floor(i / 6), 90 - i)), five = new Map([1, 2, 3, 4, 5].map((i) => [i, 1] as [number, number])); expect(strike(law, wide, five).broke).toBe(5); expect(strike(law, wide, five, [], ['shock']).broke).toBe(6);
    const tall = Array.from({ length: 14 }, (_, i) => b(i + 1, 1, i + 1, 90 - i)), all = new Map(tall.map((x, i) => [x.id, i])); expect(strike(law, tall, all, [], ['waves']).broke).toBe(14);
    const trip: [number, number][] = [[2, 1], [4, 1], [1, 2], [3, 2], [5, 2], [6, 3]]; expect(play(trip, 'grace').points).toBeGreaterThan(play(trip).points); expect(play([[2, 1], [4, 1]], 'head').points).toBe(play([[2, 1], [4, 1]]).points * 2);
  });
});
