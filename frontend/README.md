# OSim web console

The React and TypeScript console displays CPU schedules, memory allocations,
page replacements, deadlock analysis and live host telemetry.

## Local development

Start the FastAPI backend from the repository root using the
[backend setup instructions](../README.md#running-the-project). In a second
terminal, run the following from this directory with Node.js 24 LTS.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. Its development server forwards requests under
`/api` to `http://127.0.0.1:8000`. In the CPU scheduling view, load a preset,
run the simulation and step through its Gantt chart.

## Build and serve

`npm run lint` checks the source. `npm run build` type-checks it and writes
the static application to `dist/`. When hosting these files, route `/api`
on the same origin to FastAPI. Live observation reads the backend host's
process and hardware data. Restrict access to that API before sharing a
hosted instance.

## GitHub Pages build

Run these commands from `frontend` with Node.js 24 and Python 3.12.

```sh
npm ci
npm run build:pages
node pages/check.mjs
python -m http.server 4173 --bind 127.0.0.1 --directory dist
```

Open [the browser edition](http://localhost:4173/). A dedicated Web Worker
runs the Python engine with Pyodide. The worker calls the same Pydantic
models and simulation functions as the local API. It accepts custom inputs
and keeps the workload in the tab. The host monitor and HTTP server are
excluded from this build.

The build downloads Python wheels from the Pyodide release, verifies them
against the pinned runtime's SHA-256 hashes and serves them with the site.
The [browser workflow](../.github/workflows/pages.yml) builds and checks the
WebAssembly bundle with read-only permissions. It has no publishing step.
GitHub's separate branch-based Pages publisher is controlled in repository
settings. Disable it before merging if the repository should remain local-only.
