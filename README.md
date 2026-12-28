# OSim · Interactive Operating System Simulator

<p align="center">
  <img alt="Python" src="https://img.shields.io/badge/Python-3776AB?style=for-the-badge&amp;logo=python&amp;logoColor=white" />
  <img alt="FastAPI" src="https://img.shields.io/badge/FastAPI-007E72?style=for-the-badge&amp;logo=fastapi&amp;logoColor=white" />
  <img alt="React" src="https://img.shields.io/badge/React-166689?style=for-the-badge&amp;logo=react&amp;logoColor=white" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&amp;logo=typescript&amp;logoColor=white" />
  <img alt="Pyodide" src="https://img.shields.io/badge/Pyodide-6646AA?style=for-the-badge" />
</p>

[![Verify OSim](https://github.com/n-a-n-d-a-n/oSim-simulator/actions/workflows/verify.yml/badge.svg?branch=main)](https://github.com/n-a-n-d-a-n/oSim-simulator/actions/workflows/verify.yml)

OSim lets you trace how a process moves between the CPU, memory and I/O. Edit a workload, step through it one tick at a time, then change one policy and compare the results. The same inputs always produce the same timeline.

[Browser edition](#local-browser-edition) · [Run locally with FastAPI](#running-the-project) · [Try an experiment](#try-an-experiment) · [Explore all seven phases](#project-guide) · [API reference](#api-reference) · [Tests](#verification)

![Integrated OS console showing CPU execution, device activity, memory reservations and process states on one timeline](docs/screenshots/integrated.png)

## Try an experiment

**Can a different page replacement policy make the same program finish sooner?**

1. Start the [local browser edition](#local-browser-edition) and open [Compare & Learn](http://127.0.0.1:4173/?tab=compare). If you already run [both development servers](#running-the-project), use [Compare & Learn on Vite](http://localhost:5173/?tab=compare).
2. Select **Page reuse** and click **Compare policies**. The process has two frames and accesses pages `1, 2, 1, 3, 1, 3`. Each fault costs two ticks.
3. Select the LRU row to replay it. At the first access to page 3, LRU evicts page 2. FIFO evicts page 1, which the process needs again immediately.

| Replacement policy | Page faults | CPU work | Elapsed time |
| --- | ---: | ---: | ---: |
| FIFO | 4 | 6 ticks | 14 ticks |
| LRU | 3 | 6 ticks | 12 ticks |
| Clock | 4 | 6 ticks | 14 ticks |

With just one process, the CPU sits idle during each transfer. Saving one fault saves exactly two ticks here. Try **Shared device** next to see how another process can use that idle time.

![Compare and Learn console with policy results, aligned execution traces and a quiz](docs/screenshots/compare.png)

### Three more presets

| Preset | What to look for |
| --- | --- |
| **Shared device** | Open **Integrated OS** and click **Run simulation**. At tick 0, P1 faults while P2 runs. At tick 2, P3 arrives and waits for contiguous memory. |
| **Convoy effect** | Compare CPU schedules. Running two short jobs before the long job lowers mean ready-queue wait from 17 ticks with FCFS to 3 with SJF. |
| **Fragmentation** | Compare placement policies. Best fit leaves a five-frame hole for P4, reducing mean memory admission wait from 1.25 ticks with first fit to zero. |

## Project guide

All seven phases are implemented. The standalone views isolate individual algorithms. The integrated lab combines scheduling, contiguous memory admission, paging and I/O in a single simulation.

| Phase | What you can do | Preview |
| --- | --- | --- |
| 1 · [CPU engine](docs/phase-1-report.md) | Run FCFS, SJF, SRTF, Round Robin and preemptive or non-preemptive Priority. Model context-switch costs and measure response, waiting and turnaround times. | [CLI demo](run_demo.py) |
| 2 · [Web console and API](docs/phase-2-report.md) | Edit jobs, play a Gantt chart, inspect the ready queue and match each scheduling decision to an event. | [CPU scheduling](docs/screenshots/cpu-scheduling.png) |
| 3 · [Contiguous allocation](docs/phase-3-report.md) | Compare First, Best, Worst and Next Fit. Watch blocks split and merge, then inspect the largest hole and external fragmentation. | [Memory map](docs/screenshots/memory-allocation.png) |
| 4 · [Virtual memory](docs/phase-4-report.md) | Translate byte addresses into pages and offsets. Trace hits, faults and evictions under FIFO, LRU, Optimal and Clock. | [Page table](docs/screenshots/virtual-memory.png) |
| 5 · [Deadlock and Banker's algorithm](docs/phase-5-report.md) | Find a safe sequence, evaluate a request with rollback, or detect deadlock from outstanding requests. Inspect resource-allocation and wait-for graphs. | [Deadlock analysis](docs/screenshots/deadlock-banker.png) |
| 6 · [Integrated OS](docs/integrated-lab.md#timing-rules) | Replay CPU and device activity together. Inspect frame ownership and separate ready time, memory admission wait and blocked time. | [Integrated timeline](docs/screenshots/integrated.png) |
| 7 · [Compare & Learn](docs/integrated-lab.md#four-experiments) | Keep the workload fixed, vary one policy, replay any result and answer four scored questions with explanations. | [Policy comparison](docs/screenshots/compare.png) |

The optional [Live System monitor](#optional-live-system-monitor) displays read-only measurements from the machine running the API. [View the monitor](docs/screenshots/live-monitoring.png)

### How the integrated model works

One CPU and one FIFO device can run in parallel. Explicit I/O and page transfers share the device. Each admitted process keeps its contiguous frame reservation while blocked and replaces pages only within that reservation.

| Comparison dimension | Available policies |
| --- | --- |
| `scheduler` | FCFS, SJF, SRTF, Round Robin, non-preemptive Priority |
| `allocator` | First fit, Best fit, Worst fit |
| `pager` | FIFO, LRU, Clock |

The model uses zero dispatch overhead. It accepts 1–10 processes, up to 32 frames and a conservative limit of 1,000 ticks. CPU and I/O bursts alternate and end with CPU. For example, `[3, 4, 3]` means six CPU ticks and four I/O ticks. Supply six page references for that example or leave the page list empty to skip paging.

See the [timing rules and JSON workload](docs/integrated-lab.md) for event ordering, tie-breaking and input validation.

## Running the Project

Use **Python 3.12** and **Node.js 24** to match CI. Clone the repository and open the project directory.

```sh
git clone https://github.com/n-a-n-d-a-n/oSim-simulator.git
cd oSim-simulator
```

### Local browser edition

Use this version to run simulations without starting FastAPI. From the repository root, build the console, check the engine and serve the files on your own computer.

```sh
cd frontend
npm ci
npm run build:pages
node pages/check.mjs
python -m http.server 4173 --bind 127.0.0.1 --directory dist
```

The build downloads the [Python runtime dependencies](frontend/README.md#github-pages-build). The check should print `Browser engine checks passed`. The `build:pages` command only creates local files.

Open [OSim](http://127.0.0.1:4173/) and [try the page replacement experiment](#try-an-experiment). Keep the terminal open while using the console. Press Ctrl+C to stop the file server.

A Web Worker runs the Python engine in your tab using Pyodide. For the HTTP API or the optional Live System monitor, use the two-terminal setup below.

### CPU demo with Python only

```sh
python run_demo.py
```

The demo uses the Python standard library. It runs the scheduling benchmarks, shows context-switch overhead and repeats SRTF ten times to check determinism. Use `python3` if your system uses that command.

#### Read the scheduling trace

The [first two benchmarks](run_demo.py) start the same three processes at tick 0. P1 needs 24 CPU ticks, while P2 and P3 need three each. Benchmark 6 repeats FCFS with a one-tick cost per switch.

| Run | Start ticks in execution order | Mean wait | Finish |
| --- | --- | ---: | ---: |
| 1 · FCFS | P1 at 0 → P2 at 24 → P3 at 27 | 17 ticks | 30 |
| 2 · SJF | P2 at 0 → P3 at 3 → P1 at 6 | 3 ticks | 30 |
| 6 · FCFS with switching | P1 at 0 → P2 at 25 → P3 at 29 | 18 ticks | 32 |

```mermaid
xychart-beta
    title "Mean waiting time for the same three processes"
    x-axis ["FCFS", "SJF", "FCFS with switches"]
    y-axis "Ticks" 0 --> 20
    bar [17, 3, 18]
```

Because all three arrive together and run without preemption, each start tick equals that process's wait. SJF cuts the mean wait by 14 ticks while P1 waits six ticks longer. The final check repeats SRTF ten times and prints `All 10 runs produced identical output: True` when every trace matches.

### Terminal 1 · Start the API

Choose the commands for your platform. Run them from the repository root.

**Windows PowerShell**

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --reload --port 8000
```

**Linux or macOS**

```sh
python3.12 -m venv .venv
source .venv/bin/activate
if [ "$(uname -s)" = "Linux" ]; then
  python -m pip install -r requirements.txt -c constraints-linux-py312.txt
else
  python -m pip install -r requirements.txt
fi
python -m uvicorn backend.app.main:app --reload --port 8000
```

Check the [health endpoint](http://127.0.0.1:8000/api/health) for `"status": "ok"`. Leave the server running.

### Terminal 2 · Start the web console

From the repository root, run the following commands.

```sh
cd frontend
npm ci
npm run dev
```

Open the address printed by Vite, normally [localhost:5173](http://localhost:5173/). The [Integrated OS](http://localhost:5173/?tab=integrated) and [Compare & Learn](http://localhost:5173/?tab=compare) links use this default port. If Vite selects another port, use the tabs in the console instead.

Vite forwards `/api` requests to `127.0.0.1:8000`. When serving a [production build](frontend/README.md#build-and-serve), route `/api` on the same origin to FastAPI.

### Optional Live System monitor

Host observation is **disabled by default**. All simulations work with it off. To inspect CPU, RAM and process data on a trusted local machine, stop the backend, set the variable in its terminal and restart the Uvicorn command above.

| Shell | Enable for this session | Disable again |
| --- | --- | --- |
| PowerShell | `$env:OSIM_ENABLE_LIVE = "1"` | `Remove-Item Env:OSIM_ENABLE_LIVE` |
| Bash or Zsh | `export OSIM_ENABLE_LIVE=1` | `unset OSIM_ENABLE_LIVE` |

Restart the backend after each change. The [Live System tab](http://localhost:5173/?tab=live) reads the **API host's** processes. Keep this feature off on publicly accessible servers. See the [monitor architecture](docs/live-system-architecture.md).

## API reference

Open [Swagger UI](http://127.0.0.1:8000/docs) locally to inspect schemas and send requests. To reproduce the page experiment, paste the [example JSON](docs/integrated-lab.md#api-example) into the comparison endpoint and set `dimension` to `pager`.

| Method | Path | Result |
| --- | --- | --- |
| GET | `/api/health` | Service health and version |
| POST | `/api/v1/cpu/simulate` | CPU schedule, timeline and process metrics |
| POST | `/api/v1/memory/simulate` | Allocation history and fragmentation metrics |
| POST | `/api/v1/virtual-memory/simulate` | Address translations and replacement history |
| POST | `/api/v1/deadlock/safety` | Banker's safety check and safe sequence |
| POST | `/api/v1/deadlock/request` | Resource request decision and resulting state |
| POST | `/api/v1/deadlock/detect` | Deadlock detection using outstanding requests |
| POST | `/api/v1/integrated/simulate` | Combined timeline and per-process totals |
| POST | `/api/v1/integrated/compare` | One run per policy. Set `dimension` to `scheduler` (default), `allocator` or `pager`. |
| GET | `/api/v1/live/status` | Monitor availability |
| GET | `/api/v1/live/snapshot` | Read-only telemetry, or HTTP 403 when disabled |

### Preset endpoints

| Module | GET all presets | GET one preset |
| --- | --- | --- |
| CPU | `/api/v1/workloads` | `/api/v1/workloads/{preset_id}` |
| Memory | `/api/v1/memory/workloads` | `/api/v1/memory/workloads/{preset_id}` |
| Virtual memory | `/api/v1/virtual-memory/workloads` | `/api/v1/virtual-memory/workloads/{preset_id}` |
| Deadlock | `/api/v1/deadlock/workloads` | `/api/v1/deadlock/workloads/{preset_id}` |

## Architecture

```mermaid
flowchart TD
    UI["React console"] --> Mode{"Execution mode"}
    Mode -->|Browser edition| Worker["Web Worker with Pyodide"]
    Mode -->|Local API| API["FastAPI"]
    Worker --> Engine["Python simulation engine"]
    API --> Engine
    Engine --> Results["Events, timelines and metrics"]
    API -->|Optional host observation| Live["Read-only psutil monitor"]
```

In the two-server setup, the [React and TypeScript console](frontend/src) sends workloads to [FastAPI](backend/app) for validation. The [Python simulation engine](backend/sim_engine) returns deterministic snapshots, events and metrics for playback. A separate [live agent](backend/live_agent) uses `psutil` for host observations. [Architecture tests](backend/tests/test_architecture_boundaries.py) check that the engine stays independent of web frameworks and host monitoring.

## Verification

The [Verify OSim workflow](.github/workflows/verify.yml) runs the Python tests and CLI demo in one job and checks the frontend in another. The Phase 7 baseline includes **174 passing Python tests**, including [integrated lab tests](backend/tests/test_integrated.py) for timing, page faults, validation and comparison consistency.

Run the backend checks from the repository root with the virtual environment active. In PowerShell, use `.\.venv\Scripts\python.exe` in place of `python`.

```sh
python -m pytest -q
python run_demo.py
```

Run the frontend checks from the repository root after installing the frontend dependencies.

```sh
cd frontend
npm run lint
npm run build
```
