// Browser check: a mouse click on Run must play the whole loading, and a click on the floor must skip it.
// PLAYWRIGHT=/path/to/node_modules/playwright-core/index.mjs node src/game/mouse.check.mjs [url]   (needs Chrome and a running dev server)
const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright-core'), url = process.argv[2] ?? 'http://localhost:4330/';
const b = await chromium.launch({ channel: 'chrome', headless: true }); let bad = 0; const ok = (name, yes, info) => { if (!yes) bad++; console.log(yes ? 'ok  ' : 'FAIL', name, info); };
async function load(skip) {
  const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage(); p.setDefaultTimeout(25000); await p.goto(url); await p.click('text=Skip tutorial'); await p.locator('.gb textarea').fill('select *, row_number() over (partition by lane order by weight desc) as hour from boxes'); await p.waitForFunction(() => document.querySelectorAll('.gb-cell.live').length === 16);
  await p.evaluate(() => { window.seen = new Set(); new MutationObserver(() => window.seen.add(document.querySelectorAll('.gb-cell.aboard').length)).observe(document.querySelector('.gb'), { subtree: true, childList: true, attributes: true }); });
  const t = Date.now(); await p.click('.gb-go'); if (skip) for (let i = 0; i < 14 && !(await p.$('.gb-over')); i++) { await p.waitForTimeout(120); await p.mouse.click(300, 300); } await p.waitForSelector('.gb-over'); const r = { ms: Date.now() - t, steps: await p.evaluate(() => [4, 8, 12, 16].filter((n) => window.seen.has(n)).length) }; await p.close(); return r;
}
const full = await load(false), short = await load(true); ok('all four steps play after a mouse click', full.steps === 4 && full.ms > 2500, JSON.stringify(full)); ok('clicking the floor skips ahead', short.ms < full.ms * 0.6, JSON.stringify(short)); await b.close(); process.exit(bad ? 1 : 0);
