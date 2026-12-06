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
