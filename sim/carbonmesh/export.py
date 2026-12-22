"""Write everything the web app needs as plain files, for hosting without a server.

    python -m carbonmesh.export
"""

import json
from concurrent.futures import ProcessPoolExecutor
from itertools import product
from pathlib import Path

from . import payload
from .experiments import EXPERIMENTS, RESULTS, WORKERS, write

OUT = Path(__file__).resolve().parents[2] / "web" / "public" / "data"
GROWTH = (30, 60, 90)


def _save(name: str, content: dict) -> int:
    path = OUT / f"{name}.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    return path.write_text(json.dumps(content, separators=(",", ":")))


def _run(case) -> int:
    scenario, rule, gw = case
    return _save(f"runs/{scenario}-{rule}-{gw}", payload.run(
        payload.RunRequest(scenario, rule, float(gw))
    ))


def _plan(job) -> int:
    scenario, key = job
    return _save(f"plans/{scenario}-{key}", payload.plan(payload.example(key, scenario)))


def main() -> None:
    cases = list(product(payload.SCENARIO, payload.STRATEGIES, GROWTH))
    jobs = list(product(payload.SCENARIO, [e["key"] for e in payload.EXAMPLES]))
    with ProcessPoolExecutor(WORKERS) as pool:
        size = sum(pool.map(_run, cases))
        list(pool.map(_plan, jobs))
    _save("meta", payload.meta())
    table = payload.build_policy()
    write("policy", table)
    _save("policy", table)
    found = [n for n in EXPERIMENTS if (RESULTS / f"{n}.json").exists()]
    for name in found:
        _save(f"results/{name}", json.loads((RESULTS / f"{name}.json").read_text()))
    print(f"{len(cases)} runs, {len(jobs)} plans ({size / 1e6:.1f} MB), results: {', '.join(found)}")


if __name__ == "__main__":
    main()
