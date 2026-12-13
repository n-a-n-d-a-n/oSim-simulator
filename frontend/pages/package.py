"""Build the self-contained Python runtime for the GitHub Pages console."""
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import shutil
import time
from urllib.request import urlopen
from zipfile import ZipFile, ZIP_DEFLATED

frontend = Path(__file__).resolve().parents[1]
root = frontend.parent
runtime = frontend / "node_modules/pyodide"
version = json.loads((runtime / "package.json").read_text())["version"]
packages = json.loads((runtime / "pyodide-lock.json").read_text())["packages"]
dest = frontend / "dist/engine"
dest.mkdir(exist_ok=True, parents=True)

for name in ("pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm",
             "python_stdlib.zip", "pyodide-lock.json"):
    shutil.copyfile(runtime / name, dest / name)

# Fetch only locked wheels. Verify every download before publishing it.
wheels = {}


def include(name):
    key = name.lower().replace("_", "-")
    if key not in wheels:
        package = packages[key]
        wheels[key] = package
        for dep in package["depends"]:
            include(dep)


def fetch(package):
    filename = package["file_name"]
    url = f"https://cdn.jsdelivr.net/pyodide/v{version}/full/{filename}"
    target = dest / filename
    for attempt in range(3):
        try:
            with urlopen(url, timeout=60) as response:
                data = response.read()
            if hashlib.sha256(data).hexdigest() != package["sha256"]:
                raise ValueError(f"Integrity check failed for {filename}")
            target.write_bytes(data)
            return
        except OSError:
            if attempt == 2:
                raise
            time.sleep(2 ** attempt)


include("fastapi")
include("idna")
with ThreadPoolExecutor(max_workers=6) as pool:
    list(pool.map(fetch, wheels.values()))

# Include only the simulation code and its request/response models.
with ZipFile(dest / "osim.zip", "w", compression=ZIP_DEFLATED) as bundle:
    for folder in ("backend/sim_engine", "backend/app/schemas", "backend/app/api/v1"):
        for path in sorted((root / folder).rglob("*.py")):
            if path.name in ("live.py",) or path.parent.name == "v1" and path.name == "__init__.py":
                continue
            bundle.write(path, path.relative_to(root))
    # The normal router registry imports the host monitor, which stays local.
    for folder in ("backend", "backend/app", "backend/app/api", "backend/app/api/v1"):
        bundle.writestr(f"{folder}/__init__.py", "")
    bundle.write(frontend / "pages/bridge.py", "bridge.py")

shutil.copyfile(frontend / "pages/worker.mjs", dest / "worker.mjs")
