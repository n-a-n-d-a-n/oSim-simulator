"""End-to-end invariants for shared CPU, RAM and device time."""
import pytest
from fastapi.testclient import TestClient
from backend.app.main import app

client = TestClient(app)
URL = "/api/v1/integrated"


def job(pid, bursts, frames=1, arrival=0, pages=None):
    return dict(pid=pid, arrival=arrival, frames=frames, bursts=bursts, pages=pages or [])


def run(*jobs, **options):
    response = client.post(URL + "/simulate", json={"memory": 4, "processes": jobs, **options})
    assert response.status_code == 200, response.text
    return response.json()


def test_device_overlap_admission_and_release():
    result = run(job("A", [1, 2, 1], 2), job("B", [3], 2), job("C", [1], 1))
    assert result["cpu"] == ["A", "B", "B", "B", "A", "C"]
    ticks = result["timeline"]
    assert ticks[1]["states"] == {"A": "I/O", "B": "Running", "C": "Memory"}
    assert ticks[1]["device"][0]["remaining"] == 2
    assert ticks[4]["frames"][2]["pid"] == "C"
    assert ticks[-1]["frames"] == [None] * 4
    assert result["processes"][2]["admission"] == 4


def test_serial_page_ins_are_private_and_use_the_device():
    result = run(job("A", [2], pages=[0, 0]), job("B", [1], pages=[0]))
    assert result["cpu"] == [None, None, "A", "A", "B"]
    assert result["metrics"]["faults"] == 2
    assert result["metrics"]["io_utilization"] == 80
    assert result["timeline"][2]["frames"][0]["page"] == 0
    assert result["timeline"][2]["frames"][1]["page"] is None


@pytest.mark.parametrize("dimension, count", [("scheduler", 5), ("allocator", 3), ("pager", 3)])
def test_comparison_matches_independent_runs(dimension, count):
    jobs = [job("P", [3, 2, 3], 2, pages=[1, 2, 1, 3, 1, 3]), job("Q", [2], arrival=1)]
    payload = {"memory": 4, "processes": jobs}
    response = client.post(URL + "/compare", params={"dimension": dimension}, json=payload)
    rows = response.json()
    assert len(rows) == count
    for row in rows:
        result = run(*jobs, **{dimension: row["policy"]})
        assert row["metrics"] == result["metrics"]
        assert row["cpu"] == result["cpu"]
        for proc in result["processes"]:
            assert proc["turnaround"] == sum(proc[k] for k in ("cpu", "ready", "blocked", "admission"))
    if dimension == "pager":
        assert {r["policy"]: r["metrics"]["faults"] for r in rows} == {"FIFO": 4, "LRU": 3, "Clock": 4}


def test_preemption_and_idle_time():
    jobs = [job("A", [4], arrival=1), job("B", [1], arrival=2)]
    assert run(*jobs, scheduler="SRTF")["cpu"] == [None, "A", "B", "A", "A", "A"]
    assert run(*jobs, scheduler="RR", quantum=2)["cpu"] == [None, "A", "A", "B", "A", "A"]


@pytest.mark.parametrize("jobs", [
    [], [job("A", [0])], [job("A", [2, 1])], [job("A", [1], frames=5)],
    [job("A", [1]), job("A", [1])], [job("A", [2], pages=[1])],
    [job("A", [100] * 11)],
])
def test_invalid_inputs(jobs):
    response = client.post(URL + "/simulate", json={"memory": 4, "processes": jobs})
    assert response.status_code == 422
