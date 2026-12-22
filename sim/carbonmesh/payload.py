"""Everything the web app receives, built in one place.

The API and the static export both call these functions, so a hosted page with no server shows
exactly the same numbers as a live run.
"""

import json
from dataclasses import dataclass
from functools import lru_cache

import numpy as np

from . import learn
from .engine import simulate
from .experiments import AGENTS, GROWTH, RESULTS, agent_path, trained_at
from .fleet import make_fleet
from .grid import KEYS, REGIONS, SCENARIOS, TEST, TRAIN, load
from .metrics import STRAINED, summarize
from .planner import Job, Moment, make_plans
from .policies import LIMITED, RULES

FLEET = 0  # the web app always shows the same 24 companies
FEATURED = (0, 4, 14)  # a large, a medium and a small operator
FLEXIBLE = (0.3, 0.5, 0.7)
LEAD = 6  # hours ahead at which the web app shows the crowd forecast
SCENARIO = {s.key: s for s in SCENARIOS}
STRATEGIES = RULES | {LIMITED.key: LIMITED}


@dataclass(frozen=True)
class RunRequest:
    scenario: str = "winter"
    rule: str = "calmest"
    ai_gw: float = 30.0
    adoption: float = 1.0
    flexible: float = 0.5


def _round(x, digits=2):
    return np.round(np.asarray(x, float), digits).tolist()


def _fleet(request: RunRequest):
    half = request.flexible / 2
    return make_fleet(FLEET, ai_gw=request.ai_gw, pausable=half, portable=half)


def _agent(request: RunRequest):
    """The tables trained at the closest level of AI growth."""
    level = min(GROWTH, key=lambda g: abs(g - request.ai_gw))
    limited = f"gw{level}limited" if request.rule == LIMITED.key else trained_at(level)
    return learn.restore(agent_path(limited, FLEET))


@lru_cache(maxsize=32)
def _trace(request: RunRequest):
    grid, scenario, rule = load(), SCENARIO[request.scenario], STRATEGIES[request.rule]
    agent = _agent(request) if rule.learned else None
    return simulate(
        grid, _fleet(request), rule, grid.index(scenario.start), scenario.hours, detail=True,
        adoption=request.adoption, agent=agent, crowd=agent and agent.crowd,
    )


@lru_cache(maxsize=128)
def run(request: RunRequest) -> dict:
    grid, scenario, fleet = load(), SCENARIO[request.scenario], _fleet(request)
    t = _trace(request)
    span = slice(t.start, t.start + scenario.hours)
    flows = [
        [[int(o), int(r), round(float(m[o, r]), 2)] for o, r in zip(*np.nonzero(m > 0.04))]
        for m in t.moved
    ]
    return {
        "request": request.__dict__,
        "time": grid.time[span].astype(int).tolist(),
        "others": _round(grid.demand[span]),
        "forecast": _round(grid.forecast[span]),
        "carbon": _round(1000 * grid.carbon[span], 0),
        "ai": _round(t.ai),
        "firm": _round(t.firm),
        # What was expected for each hour, six hours before it.
        "crowd": _round(np.vstack([t.expected[0, :LEAD], t.expected[:-LEAD, LEAD]])),
        "surprise": _round(t.surprise),
        "capacity": _round(fleet.capacity.sum(0)),
        "flows": flows,
        "waiting": _round(t.waiting, 1),
        "metrics": {k: round(v, 3) for k, v in summarize(grid, t).items()},
        "operators": [
            {
                "id": n,
                "load": _round(t.operator_load[:, n], 3),
                "action": t.choice[:, n].tolist(),
                "situation": t.situation[:, n].tolist(),
            }
            for n in FEATURED
        ],
    }


def meta() -> dict:
    fleet = make_fleet(FLEET)
    return {
        "regions": [
            {"key": r.key, "name": r.name, "operator": r.operator, "states": r.states,
             "record": round(float(load().record[i]), 1), "ai_share": r.ai_share}
            for i, r in enumerate(REGIONS)
        ],
        "rules": [{"key": r.key, "name": r.name, "summary": r.summary} for r in STRATEGIES.values()],
        "scenarios": [s.__dict__ for s in SCENARIOS],
        "limits": {"ai_gw": GROWTH, "flexible": FLEXIBLE, "strained": STRAINED, "lead": LEAD},
        "defaults": RunRequest().__dict__,
        "periods": {"train": TRAIN, "test": TEST},
        "examples": EXAMPLES,
        "example_hour": EXAMPLE_HOUR,
        "operators": [
            {"id": n, "average_gw": round(float(fleet.home[n].sum()), 2),
             "sites": [KEYS[i] for i in np.flatnonzero(fleet.sites[n])],
             "capacity": _round(fleet.capacity[n], 3)}
            for n in range(fleet.operators)
        ],
    }


@lru_cache(maxsize=1)
def policy() -> dict:
    """The stored policy table, or a fresh one if none has been written yet."""
    stored = RESULTS / "policy.json"
    return json.loads(stored.read_text()) if stored.exists() else build_policy()


def build_policy() -> dict:
    """What the featured operators learned, and how often each situation came up."""
    grid, fleet = load(), make_fleet(FLEET)
    agent = learn.restore(agent_path("base", FLEET))
    # Twelve weeks spread over the held-out year.
    first, last = (grid.index(x) for x in TEST)
    counts = np.zeros((fleet.operators, learn.STATES), int)
    for start in np.linspace(first, last - 168, 12).astype(int):
        t = simulate(grid, fleet, RULES["learned"], int(start), 168, agent=agent, detail=True,
                     warmup=48)
        for n in range(fleet.operators):
            counts[n] += np.bincount(t.situation[:, n], minlength=learn.STATES)
    return {
        "shape": learn.SHAPE,
        "features": learn.FEATURES,
        "cuts": {k: _round(v, 4) for k, v in agent.cuts.items()},
        "sharpness": learn.SHARPNESS.tolist(),
        "pace": learn.PACE.tolist(),
        "operators": [
            {"id": n, "best": agent.q[n].argmax(1).tolist(),
             "value": _round(100 * agent.q[n] * (1 - learn.DISCOUNT), 2),
             "share": _round(counts[n] / counts[n].sum(), 4)}
            for n in FEATURED
        ],
    }


@dataclass(frozen=True)
class PlanRequest:
    scenario: str = "winter"
    hour: int = 41  # hours into the week
    home: str = "ERCO"
    sites: tuple[str, ...] = ("ERCO", "SWPP", "MISO", "PJM")
    energy_gwh: float = 6.0
    site_limit_gw: float = 0.5
    deadline: int = 24
    ai_gw: float = 30.0


EXAMPLES = (
    {"key": "training", "name": "Train a model", "home": "ERCO",
     "sites": ("ERCO", "SWPP", "MISO", "PJM"),
     "energy_gwh": 6.0, "site_limit_gw": 0.5, "deadline": 24},
    {"key": "nightly", "name": "Nightly batch", "home": "PJM", "sites": ("PJM", "NYIS", "ISNE"),
     "energy_gwh": 1.0, "site_limit_gw": 0.2, "deadline": 12},
    {"key": "urgent", "name": "Urgent job", "home": "BPAT", "sites": ("BPAT", "CISO"),
     "energy_gwh": 0.4, "site_limit_gw": 0.2, "deadline": 4},
)
EXAMPLE_HOUR = {"winter": 41, "summer": 85, "spring": 41}  # hours into each week


def example(key: str, scenario: str) -> PlanRequest:
    job = next(dict(e) for e in EXAMPLES if e["key"] == key)
    return PlanRequest(scenario, EXAMPLE_HOUR[scenario],
                       **{k: v for k, v in job.items() if k not in ("key", "name")})


def plan(request: PlanRequest) -> dict:
    """Advice for one job, given what the public knew at that hour."""
    world = RunRequest(request.scenario, "learned", request.ai_gw)
    grid, t, fleet, i = load(), _trace(world), _fleet(world), request.hour
    now = Moment(
        t=t.start + i, crowd=t.expected[i], average_ai=fleet.home.sum(0),
        real_load=grid.demand[t.start + i : t.start + i + 24] + t.ai[i : i + 24],
    )
    job = Job(
        KEYS.index(request.home),
        tuple(sorted({KEYS.index(k) for k in (request.home, *request.sites)})),
        request.energy_gwh, request.site_limit_gw, request.deadline,
    )
    if not job.fits:
        raise ValueError(
            f"{job.energy_gwh:g} GWh cannot finish in {job.deadline} hours at one site drawing "
            f"{job.site_limit_gw:g} GW. Allow more power, more time or less work."
        )
    advice = make_plans(job, now, _agent(world), fleet.home.sum(1))
    for key in ("expected_share", "public_share", "real_share", "crowd"):
        advice[key] = _round(advice[key], 3)
    for p in advice["plans"].values():
        p |= {k: round(v, 2) for k, v in p.items() if isinstance(v, float)}
        p["gw"] = _round(p["gw"], 3)
    return {
        "request": request.__dict__,
        "time": grid.time[now.t : now.t + 24].astype(int).tolist(),
    } | advice


def ready() -> bool:
    return AGENTS.exists() and agent_path("base", FLEET).exists()
