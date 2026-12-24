// Shared by the browser worker and the tests.
export async function bootFluff({ loadPyodide, options = {}, bundle }) {
  const py = await loadPyodide({ ...options, env: { HOME: '/home/pyodide' } });
  const [zip] = await Promise.all([bundle, py.loadPackage(['regex', 'pyyaml', 'jinja2', 'markupsafe', 'click', 'tqdm', 'sqlite3', 'ssl'], { messageCallback() {} })]);
  py.unpackArchive(new Uint8Array(zip), 'zip', { extractDir: py.runPython('import site; site.getsitepackages()[0]') });
  py.runPython('import os\nif not hasattr(os, "geteuid"): os.geteuid = os.getuid'); // platformdirs expects it
  const m = py.pyimport('fluff'); m.lint('select 1'); // first call is the slow one
  return { lint: (sql) => m.lint(sql).toJs({ dict_converter: Object.fromEntries }), tidy: (sql) => m.tidy(sql) };
}
