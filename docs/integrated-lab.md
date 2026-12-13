# Integrated simulation and comparison lab

Run the [API and web console](../README.md#running-the-project). Choose
**Integrated OS** to step through a schedule or **Compare & Learn** to compare
one policy at a time. Switching between these tabs preserves the workload.
Editing an input clears results calculated from the old values.

## Four experiments

| Preset | Action | Expected observation |
| --- | --- | --- |
| Shared device | Run and step through the first two ticks. | P1's page transfer overlaps P2's CPU work. P3 arrives at tick 2 and waits for a contiguous reservation. |
| Convoy effect | Compare CPU policies. | FCFS gives mean ready wait 17 ticks. SJF runs the two short jobs first and reduces the mean to 3. |
| Page reuse | Compare replacement policies, then replay LRU. | With two frames, references 1, 2, 1, 3, 1, 3 produce three LRU faults and four FIFO faults. Each fault occupies the device for two ticks. |
| Fragmentation | Compare placement policies. | Best fit puts P3 into the three-frame hole, leaving five contiguous frames for P4. Mean admission wait drops from 1.25 ticks under first fit to zero. |

The comparison tab aligns all traces on the same time scale. Grey means idle.
Choose a policy in the table to replay it in the integrated console. Answer
the quiz after each comparison to check your interpretation.

## Timing rules

- One CPU and one FIFO device can each work for one tick in parallel.
  The device handles both explicit I/O and demand paging. A snapshot at tick
  *t* describes the next interval [t, t+1). The final snapshot shows released RAM.
- At each boundary, complete device operations and the previous CPU burst.
  Add new arrivals in input order. Retry waiting jobs in order, allowing any
  job that fits to enter. A process keeps its contiguous reservation while blocked.
- FCFS follows ready-queue order. Round Robin appends an expired job after new
  admissions. SJF and SRTF use the current CPU burst. Priority is non-preemptive,
  with smaller numbers first. The existing scheduling policies break equal
  length or priority by original arrival then PID.
- Each job has its own page namespace and replacement state. An empty page list
  disables page accesses for that job. A missing page blocks the job immediately.
  Another ready job can run in the same tick. The page loads at device completion,
  and the original instruction retries without consuming an extra CPU tick.
- Turnaround equals CPU service plus ready wait, RAM admission wait and blocked
  time. Blocked time includes device queueing. Response measures time from
  arrival to the first productive CPU tick. Utilization includes initial idle time.

This educational model uses fixed frame reservations, local page replacement,
zero dispatch overhead and a single serial device. It models neither dirty-page
writeback nor relocation. The standalone modes support additional policies.

## API example

Send the same JSON body to either endpoint via the local API at port 8000.

- `POST /api/v1/integrated/simulate` returns tick snapshots, CPU history, per-process totals and metrics.
- `POST /api/v1/integrated/compare?dimension=pager` returns independent runs with a common input. Other dimensions are `scheduler` and `allocator`.

```json
{
  "memory": 2,
  "scheduler": "FCFS",
  "quantum": 2,
  "allocator": "First fit",
  "pager": "LRU",
  "fault_cost": 2,
  "processes": [
    {"pid": "P1", "arrival": 0, "frames": 2, "bursts": [6], "pages": [1, 2, 1, 3, 1, 3]}
  ]
}
```

The example returns 12 elapsed ticks, 50% CPU utilization and three faults.
Bursts alternate CPU and I/O durations and end with CPU. For example,
`[3, 4, 3]` consumes six CPU ticks, so it accepts six page references.
Requests support 1–10 unique jobs, up to 32 frames and a conservative budget
of 1,000 ticks (latest arrival plus all durations plus one fault per reference).
The API returns HTTP 422 for invalid workloads.
