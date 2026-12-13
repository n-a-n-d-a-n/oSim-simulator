"""One discrete clock for scheduling, admission, private pages and a FIFO device."""
from collections import deque
from dataclasses import dataclass, field
from statistics import mean

from .core.process import ProcessSnapshot, ProcessState
from .cpu.fcfs import FCFSScheduler
from .cpu.priority import PriorityScheduler
from .cpu.round_robin import RoundRobinScheduler
from .cpu.sjf import SJFScheduler
from .cpu.srtf import SRTFScheduler
from .memory.best_fit import BestFitAllocator
from .memory.block import MemoryBlock
from .memory.first_fit import FirstFitAllocator
from .memory.worst_fit import WorstFitAllocator
from .virtual_memory.frame import PhysicalFrame
from .virtual_memory.replacement.clock import ClockReplacement
from .virtual_memory.replacement.fifo import FIFOReplacement
from .virtual_memory.replacement.lru import LRUReplacement

SCHEDULERS = {"FCFS": FCFSScheduler, "SJF": SJFScheduler, "SRTF": SRTFScheduler,
              "RR": RoundRobinScheduler, "Priority": PriorityScheduler}
ALLOCATORS = {"First fit": FirstFitAllocator, "Best fit": BestFitAllocator,
              "Worst fit": WorstFitAllocator}
PAGERS = {"FIFO": FIFOReplacement, "LRU": LRUReplacement, "Clock": ClockReplacement}
POLICIES = {"scheduler": SCHEDULERS, "allocator": ALLOCATORS, "pager": PAGERS}


@dataclass
class Job:
    pid: str
    arrival: int
    frames: int
    bursts: list[int]
    pages: list[int]
    priority: int
    state: str = "New"
    burst_index: int = 0
    progress: int = 0
    executed: int = 0
    faults: int = 0
    ready_wait: int = 0
    admission_wait: int = 0
    blocked: int = 0
    first_cpu: int | None = None
    finished: int | None = None
    pool: list[PhysicalFrame] = field(default_factory=list)

    def snapshot(self):
        # Schedule the current CPU burst, excluding later work beyond an I/O boundary.
        burst = self.bursts[self.burst_index]
        state = ProcessState.RUNNING if self.state == "Running" else ProcessState.READY
        return ProcessSnapshot(self.pid, self.arrival, burst, burst - self.progress,
                               self.priority, state)

    def metrics(self):
        return dict(pid=self.pid, cpu=self.executed, faults=self.faults,
                    ready=self.ready_wait, admission=self.admission_wait, blocked=self.blocked,
                    response=self.first_cpu - self.arrival, completion=self.finished,
                    turnaround=self.finished - self.arrival)


@dataclass
class Request:
    pid: str
    remaining: int
    page: int | None = None


class IntegratedSimulation:
    def __init__(self, processes, memory, scheduler, allocator, pager, quantum, fault_cost):
        self.jobs = {spec["pid"]: Job(**spec) for spec in processes}
        self.blocks = [MemoryBlock(0, memory)]
        self.allocator = ALLOCATORS[allocator]()
        self.pagers = {pid: PAGERS[pager]() for pid in self.jobs}
        self.scheduler = (RoundRobinScheduler(quantum) if scheduler == "RR"
                          else SCHEDULERS[scheduler]())
        self.fault_cost = fault_cost
        self.tick = 0
        self.used_slice = 0
        self.running = None
        self.ready = []
        self.pending = []
        self.device = deque()
        self.events = []

    def enqueue(self, job):
        job.state = "Ready"
        self.ready.append(job.pid)

    def block(self, job, duration, page=None):
        job.state = "Paging" if page is not None else "I/O"
        self.device.append(Request(job.pid, duration, page))
        self.running = None

    def complete_io(self):
        if not self.device or self.device[0].remaining:
            return
        request = self.device.popleft()
        job = self.jobs[request.pid]
        if request.page is not None:
            pager = self.pagers[job.pid]
            frame = next((f for f in job.pool if not f.is_occupied), None)
            if frame is None:
                victim, _ = pager.select_victim(job.pool, self.tick, [])
                frame = job.pool[victim]
                self.events.append(f"{job.pid} evicted page {frame.page_number} ({pager.name})")
            frame.load_page(request.page, self.tick)
            pager.on_page_loaded(frame, self.tick)
            self.events.append(f"{job.pid} loaded page {request.page}")
        else:
            self.events.append(f"{job.pid} completed I/O")
        self.enqueue(job)

    def finish_burst(self):
        if self.running is None:
            return
        job = self.jobs[self.running]
        if job.progress != job.bursts[job.burst_index]:
            return
        if job.burst_index + 1 < len(job.bursts):
            duration = job.bursts[job.burst_index + 1]
            job.burst_index += 2
            job.progress = 0
            self.block(job, duration)
            self.events.append(f"{job.pid} requested {duration} ticks of I/O")
        else:
            job.finished = self.tick
            job.state = "Done"
            self.running = None
            self.allocator.deallocate(self.blocks, job.pid, self.tick)
            job.pool.clear()
            self.events.append(f"{job.pid} finished and released {job.frames} frames")

    def admit(self):
        for job in self.jobs.values():
            if job.arrival == self.tick:
                job.state = "Memory"
                self.pending.append(job.pid)
                self.events.append(f"{job.pid} arrived")
        for pid in self.pending.copy():
            job = self.jobs[pid]
            result = self.allocator.allocate(self.blocks, pid, job.frames, 0, self.tick)
            if result.success:
                self.pending.remove(pid)
                job.pool = [PhysicalFrame(i) for i in range(job.frames)]
                self.enqueue(job)
                self.events.append(f"{pid} reserved {job.frames} frames at {result.allocated_start_address}")
            elif job.arrival == self.tick:
                self.events.append(f"{pid} waiting for {job.frames} contiguous frames")

    def dispatch(self):
        candidates = {pid: job.snapshot() for pid, job in self.jobs.items()
                      if job.state in ("Running", "Ready")}
        if self.running:
            preempt, _ = self.scheduler.should_preempt(
                self.running, self.ready, self.tick, candidates, self.used_slice)
            if preempt:
                self.events.append(f"{self.running} preempted")
                self.enqueue(self.jobs[self.running])
                self.running = None
            elif isinstance(self.scheduler, RoundRobinScheduler) and self.used_slice >= self.scheduler.time_quantum:
                self.used_slice = 0

        # Fault detection costs no CPU tick. Another ready job can run immediately.
        while self.running or self.ready:
            if self.running is None:
                if isinstance(self.scheduler, FCFSScheduler):
                    # Wake-ups and admissions join the tail in readiness order.
                    self.running = self.ready[0]
                else:
                    self.running = self.scheduler.select_next(self.ready, None, self.tick, candidates)
                self.ready.remove(self.running)
                self.used_slice = 0
            job = self.jobs[self.running]
            if job.pages:
                page = job.pages[job.executed]
                frame = next((f for f in job.pool if f.page_number == page), None)
                if frame is None:
                    job.faults += 1
                    self.block(job, self.fault_cost, page)
                    self.events.append(f"{job.pid} fault on page {page}")
                    continue
                self.pagers[job.pid].on_page_hit(frame, self.tick)
            job.state = "Running"
            if job.first_cpu is None:
                job.first_cpu = self.tick
            break

    def snapshot(self):
        frames = []
        for block in self.blocks:
            if block.is_free:
                frames.extend([None] * block.size)
            else:
                frames.extend(dict(pid=block.owner_id, page=f.page_number)
                              for f in self.jobs[block.owner_id].pool)
        return dict(tick=self.tick, cpu=self.running, ready=self.ready.copy(),
                    states={p: j.state for p, j in self.jobs.items()},
                    device=[vars(req).copy() for req in self.device],
                    frames=frames, events=self.events.copy())

    def advance(self):
        for job in self.jobs.values():
            if job.state == "Ready":
                job.ready_wait += 1
            elif job.state == "Memory":
                job.admission_wait += 1
            elif job.state in ("Paging", "I/O"):
                job.blocked += 1
        if self.running:
            job = self.jobs[self.running]
            job.executed += 1
            job.progress += 1
            self.used_slice += 1
        if self.device:
            self.device[0].remaining -= 1
        self.tick += 1

    def run(self, trace=True):
        timeline = []
        cpu = []
        io_busy = 0
        while True:
            self.events = []
            self.complete_io()
            self.finish_burst()
            self.admit()
            self.dispatch()
            if trace:
                timeline.append(self.snapshot())
            if all(job.finished is not None for job in self.jobs.values()):
                break
            cpu.append(self.running)
            io_busy += bool(self.device)
            self.advance()

        rows = [job.metrics() for job in self.jobs.values()]
        metrics = dict(ticks=self.tick, faults=sum(row["faults"] for row in rows),
                       utilization=round(100 * sum(row["cpu"] for row in rows) / self.tick, 2),
                       io_utilization=round(100 * io_busy / self.tick, 2))
        for key in ("ready", "admission", "blocked", "turnaround", "response"):
            metrics[key] = round(mean(row[key] for row in rows), 2)
        return dict(metrics=metrics, processes=rows, cpu=cpu, timeline=timeline)
