"""Bundle SQLFluff for the browser: python runtime/build.py"""
import re, subprocess, sys, tempfile, zipfile
from pathlib import Path
HERE = Path(__file__).parent; OUT = HERE.parent / "public"
# SQLFluff with only the dialects DuckDB builds on.
NOT_NEEDED = re.compile(r"^sqlfluff/dialects/dialect_(?!ansi|postgres|duckdb)|^pygments/(lexers|styles|formatters)/(?!__init__|_mapping)|(^|/)tests?/|RECORD$|\.pyi$|\.so$")
with tempfile.TemporaryDirectory() as tmp:
    subprocess.run([sys.executable, "-m", "pip", "download", "-q", "--disable-pip-version-check", "--no-deps", "--only-binary=:all:", "--platform", "any", "--python-version", "3.12", "--implementation", "py", "--abi", "none", "-d", tmp, "-r", str(HERE / "requirements.txt")], check=True)
    with zipfile.ZipFile(OUT / "fluff.zip.new", "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for w in sorted(Path(tmp).glob("*.whl")):
            with zipfile.ZipFile(w) as src:
                for n in src.namelist():
                    if not n.endswith("/") and not NOT_NEEDED.search(n): z.writestr(n, src.read(n))
        z.write(HERE / "fluff.py", "fluff.py")
(OUT / "fluff.zip.new").replace(OUT / "fluff.zip")
print(f"fluff.zip {(OUT / 'fluff.zip').stat().st_size / 1e6:.1f} MB")
