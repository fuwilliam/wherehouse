# Wherehouse

A browser game where you run a warehouse. Fill orders with SQL and make rent by Friday.

## Run it

```bash
python3 runtime/build.py   # bundles SQLFluff
npm install
npm run dev                # http://localhost:4330
```

## Test it

```bash
npm test
node runtime/test_fluff.mjs
```

Built with [three.js](https://threejs.org), [Rapier](https://rapier.rs), [DuckDB-Wasm](https://github.com/duckdb/duckdb-wasm), [SQLFluff](https://github.com/sqlfluff/sqlfluff) on [Pyodide](https://pyodide.org), [Astro](https://astro.build) and [Preact](https://preactjs.com).

The key sounds are recordings of NovelKeys Cream switches from [kbsim](https://github.com/tplai/kbsim) by Thomas Lai, MIT licensed, made a little warmer. See [the license](public/scene/s/LICENSE-kbsim.txt).
