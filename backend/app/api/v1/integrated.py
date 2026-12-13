"""Integrated kernel simulation and controlled policy comparisons."""
from typing import Annotated, Literal

from fastapi import APIRouter
from pydantic import BaseModel, ConfigDict, Field, model_validator

from backend.sim_engine.integrated import IntegratedSimulation, POLICIES

router = APIRouter(prefix="/integrated", tags=["Integrated OS"])
Duration = Annotated[int, Field(ge=1, le=100)]
Page = Annotated[int, Field(ge=0, le=999)]


class Process(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")
    pid: str = Field(pattern=r"^[A-Za-z][A-Za-z0-9_-]{0,11}$")
    arrival: int = Field(ge=0, le=100)
    frames: int = Field(ge=1, le=32)
    priority: int = Field(default=0, ge=0, le=99)
    bursts: list[Duration] = Field(min_length=1, max_length=15)
    pages: list[Page] = Field(default_factory=list, max_length=200)

    @model_validator(mode="after")
    def validate_trace(self):
        if len(self.bursts) % 2 == 0:
            raise ValueError(f"{self.pid}: alternate CPU and I/O durations, ending with CPU.")
        count = sum(self.bursts[::2])
        if self.pages and len(self.pages) != count:
            raise ValueError(f"{self.pid}: provide {count} page numbers or leave pages blank.")
        return self


class Workload(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")
    memory: int = Field(ge=1, le=32)
    scheduler: Literal["FCFS", "SJF", "SRTF", "RR", "Priority"] = "FCFS"
    allocator: Literal["First fit", "Best fit", "Worst fit"] = "First fit"
    pager: Literal["FIFO", "LRU", "Clock"] = "FIFO"
    quantum: int = Field(default=2, ge=1, le=50)
    fault_cost: int = Field(default=2, ge=1, le=10)
    processes: list[Process] = Field(min_length=1, max_length=10)

    @model_validator(mode="after")
    def validate_capacity(self):
        if len({job.pid for job in self.processes}) != len(self.processes):
            raise ValueError("Process IDs must be unique.")
        if any(job.frames > self.memory for job in self.processes):
            raise ValueError("Each process must fit in total memory.")
        bound = max(job.arrival for job in self.processes)
        bound += sum(sum(job.bursts) + len(job.pages) * self.fault_cost for job in self.processes)
        if bound > 1000:
            raise ValueError("Reduce bursts, arrivals or page latency to fit the 1,000 tick budget.")
        return self


@router.post("/simulate")
def simulate(workload: Workload):
    return IntegratedSimulation(**workload.model_dump()).run()


@router.post("/compare")
def compare(workload: Workload, dimension: Literal["scheduler", "allocator", "pager"] = "scheduler"):
    """Change one policy per run and keep the input order and all other controls fixed."""
    results = []
    for name in POLICIES[dimension]:
        config = workload.model_dump()
        config[dimension] = name
        result = IntegratedSimulation(**config).run(trace=False)
        results.append({"policy": name, "metrics": result["metrics"], "cpu": result["cpu"]})
    return results
