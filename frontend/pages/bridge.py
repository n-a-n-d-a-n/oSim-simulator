"""Call the same validated simulation functions in a single-threaded web worker."""
import json
from urllib.parse import urlsplit, parse_qs

from fastapi import HTTPException
from fastapi.encoders import jsonable_encoder
from pydantic import ValidationError

from backend.app.api.v1 import cpu, deadlock, integrated, memory, virtual_memory, workloads

POST = {
    "cpu/simulate": (cpu.CPUSimulateRequest, cpu.simulate_cpu),
    "memory/simulate": (memory.MemorySimulateRequest, memory.simulate_memory),
    "virtual-memory/simulate": (virtual_memory.VirtualMemorySimulateRequest, virtual_memory.simulate_virtual_memory),
    "deadlock/safety": (deadlock.DeadlockSafetyRequest, deadlock.evaluate_banker_safety),
    "deadlock/request": (deadlock.DeadlockResourceRequestInput, deadlock.evaluate_resource_request),
    "deadlock/detect": (deadlock.DeadlockDetectRequest, deadlock.detect_deadlock),
    "integrated/simulate": (integrated.Workload, integrated.simulate),
    "integrated/compare": (integrated.Workload, integrated.compare),
}
GET = {
    "workloads": (workloads.get_all_workloads, workloads.get_workload_by_id),
    "memory/workloads": (memory.list_memory_workloads, memory.get_memory_workload),
    "virtual-memory/workloads": (virtual_memory.list_virtual_memory_workloads, virtual_memory.get_virtual_memory_workload),
    "deadlock/workloads": (deadlock.list_deadlock_workloads, deadlock.get_deadlock_workload),
}


def dispatch(url, method, body):
    parsed = urlsplit(url)
    key = parsed.path.removeprefix("/api/v1/")
    if method == "GET":
        if key in GET:
            return GET[key][0]()
        base, _, preset = key.rpartition("/")
        if base in GET:
            return GET[base][1](preset)
    if method == "POST" and key in POST:
        model, handler = POST[key]
        data = model.model_validate_json(body)
        if key == "integrated/compare":
            dimension = parse_qs(parsed.query).get("dimension", ["scheduler"])[0]
            if dimension not in integrated.POLICIES:
                raise HTTPException(422, "Unknown policy dimension")
            return handler(data, dimension)
        return handler(data)
    raise HTTPException(404, "Unknown simulation endpoint")


def request(url, method, body):
    try:
        result = dispatch(url, method, body)
        return json.dumps([200, jsonable_encoder(result)], allow_nan=False)
    except ValidationError as exc:
        errors = [{"loc": ["body", *e["loc"]], "msg": e["msg"]} for e in exc.errors()]
        return json.dumps([422, {"detail": errors}])
    except HTTPException as exc:
        return json.dumps([exc.status_code, {"detail": exc.detail}])
