import { bootFluff } from '../runtime/fluff.mjs'; const PYODIDE_VERSION = '0.27.7'; // newer ones may lack packages SQLFluff needs
let ready: Promise<any> | undefined; const cdn = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;
onmessage = async ({ data: { id, fn, sql, base } }) => {
  try {
    ready ??= (async () => { const { loadPyodide } = await import(/* @vite-ignore */ `${cdn}pyodide.mjs`); return bootFluff({ loadPyodide, options: { indexURL: cdn }, bundle: fetch(`${base}fluff.zip`).then((r) => { if (!r.ok) throw new Error('SQLFluff did not load'); return r.arrayBuffer(); }) } as any); })();
    const f = await ready; postMessage({ id, result: fn === 'open' ? true : f[fn](sql) });
  } catch (e) { if (fn === 'open') ready = undefined; postMessage({ id, error: String((e as Error).message) }); }
};
