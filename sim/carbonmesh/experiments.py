"""Every number in the proposal comes from here.

    python -m carbonmesh.experiments <name>     one experiment (see EXPERIMENTS)
    python -m carbonmesh.experiments all        everything, in order

Rules are tuned and agents trained on year one. All reported results use year two.
"""

import json
import os
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from dataclasses import replace
from itertools import pairwise
from pathlib import Path

import numpy as np

from . import learn
from .engine import simulate
from .fleet import make_fleet
from .grid import TEST, load
from .metrics import STRAINED
from .policies import FIXED, LEARNED, RULES

RESULTS = Path(__file__).resolve().parents[2] / "results"
AGENTS = RESULTS / "agents"
FLEETS = range(8)
FEWER = range(4)
WORKERS = max(1, (os.cpu_count() or 2) - 2)
GROWTH = (15, 30, 45, 60, 75, 90)
CHARGES = (0, 10, 30, 100)
# Four weeks each of summer, winter and spring in the held-out year.
SEASONS = tuple((load().index(d), 672) for d in
                ("2025-07-15T00:00", "2026-01-14T00:00", "2026-04-05T00:00"))


# -- measuring ---------------------------------------------------------------------------


def measure(spec: dict) -> dict:
    """Run one stretch of time and return sums that can be added across stretches."""
    grid = load()
    fleet = make_fleet(spec["fleet"], **spec.get("fleet_options", {}))
    rule = replace(RULES[spec["rule"]], **spec.get("rule_options", {}))
    agent = None
    if rule.learned:
        agent = learn.restore(agent_path(spec.get("agent", "base"), spec["fleet"]))
        agent.ignore = tuple(spec.get("ignore", ()))
        if "defector" in spec:
            who, action = spec["defector"]
            agent.q[who] = np.eye(len(learn.ACTIONS))[action]
    elif "defector" in spec:
        raise ValueError("express fixed rules as agents to test defection")
    start, hours = spec["span"]
    t = simulate(grid, fleet, rule, start, hours, agent=agent, **spec.get("options", {}))
    load_ = grid.demand[start : start + hours] + t.ai
    swing = np.abs(np.diff(t.ai, axis=0))
    return {
        "top": load_.max(0),
        "strain": np.maximum(load_ - STRAINED * grid.record, 0).sum(),
        "worst": swing.max(),
        "swing": swing.sum(),
        "hours": hours - 1,
        "co2": (t.ai * grid.carbon[start : start + hours]).sum(),
        "energy": t.ai.sum(),
        "late": t.late.sum(),
        "arrived": t.arrived.sum(),
        "bill": t.bill.sum(0),
        "flexible": t.flexible.sum(),
        "flexible_home": fleet.flexible_home * hours,
    }


def combine(parts: list[dict]) -> dict[str, float]:
    total = lambda k: sum(p[k] for p in parts)
    top = np.max([p["top"] for p in parts], axis=0)
    return {
        "added_peak_gw": float(np.maximum(top - load().record, 0).sum()),
        "strain_gwh": float(total("strain")),
        "worst_swing_gw": float(max(p["worst"] for p in parts)),
        "typical_swing_gw": float(total("swing") / total("hours")),
        "co2_kg_per_mwh": float(1000 * total("co2") / total("energy")),
        "late_percent": float(100 * total("late") / total("arrived")),
        "bill_per_mwh": float(total("bill").sum() / total("flexible")),
    }


def run_all(pool, cases: dict, spans, fleets) -> dict:
    """cases: name -> spec without fleet or span. Returns name -> metric -> value per fleet."""
    jobs = [(name, f, s | {"fleet": f, "span": span})
            for name, s in cases.items() for f in fleets for span in spans]
    out: dict = {}
    for (name, f, _), part in zip(jobs, pool.map(measure, [j[2] for j in jobs]), strict=True):
        out.setdefault(name, {}).setdefault(f, []).append(part)
    table = {}
    for name, by_fleet in out.items():
        rows = [combine(parts) for parts in by_fleet.values()]
        table[name] = {k: [r[k] for r in rows] for k in rows[0]}
    return table


def interval(values: list[float]) -> dict[str, float]:
    """Mean with a 95% bootstrap interval over fleets."""
    v = np.array(values)
    picks = np.random.default_rng(0).integers(0, len(v), (4000, len(v)))
    low, high = np.quantile(v[picks].mean(1), [0.025, 0.975])
    return {"mean": float(v.mean()), "low": float(low), "high": float(high)}


def summary(table: dict) -> dict:
    return {name: {k: interval(v) for k, v in m.items()} for name, m in table.items()}


def write(name: str, payload: dict) -> None:
    RESULTS.mkdir(exist_ok=True)
    (RESULTS / f"{name}.json").write_text(json.dumps(payload, indent=1) + "\n")


# -- training ----------------------------------------------------------------------------


def agent_path(label: str, fleet: int) -> Path:
    return AGENTS / f"{label}-{fleet}.npz"


def _train(job) -> None:
    label, f, spec = job
    grid = load()
    agent, curve = learn.train(
        grid,
        make_fleet(f, **spec.get("fleet_options", {})),
        learn.training_blocks(grid, every=5),
        seed=f,
        rule=replace(LEARNED, **spec.get("rule_options", {})),
        ignore=tuple(spec.get("ignore", ())),
        **spec.get("options", {}),
    )
    AGENTS.mkdir(parents=True, exist_ok=True)
    learn.save(agent_path(label, f), agent, curve)


def train_missing(pool, cases: dict, fleets) -> None:
    jobs = [(label, f, s) for label, s in cases.items() for f in fleets
            if not agent_path(label, f).exists()]
    list(pool.map(_train, jobs))


# -- the experiments -----------------------------------------------------------------------


def best_fixed(pool, **fleet_options) -> tuple[dict, dict]:
    """The cheapest single setting on year one, and the bills of all twelve."""
    spans = [(a, 336) for a, _ in learn.training_blocks(load(), every=5)][::2]
    cases = {
        f"{s},{p}": {"rule": "fixed", "fleet_options": fleet_options,
                     "rule_options": {"sharpness": float(s), "pace": float(p)}}
        for s in learn.SHARPNESS for p in learn.PACE
    }
    table = summary(run_all(pool, cases, spans, FEWER))
    best = min(table, key=lambda k: table[k]["bill_per_mwh"]["mean"])
    s, p = map(float, best.split(","))
    return {"sharpness": s, "pace": p}, table


def tune(pool) -> None:
    """Pick the best single setting on year one, for the 'best fixed rule' competitor."""
    best, table = best_fixed(pool)
    s, p = best["sharpness"], best["pace"]
    write("tuning", {"best": best, "settings": table})
    if (s, p) != (FIXED.sharpness, FIXED.pace):
        print(f"NOTE: policies.FIXED should be sharpness={s}, pace={p}")


def base(pool) -> None:
    train_missing(pool, {"base": {}}, FLEETS)


def compare(pool) -> None:
    """E1: every policy over the whole held-out year."""
    base(pool)
    first, last = (load().index(d) for d in TEST)
    edges = np.linspace(first, last, 9).astype(int)
    spans = [(int(a), int(b - a)) for a, b in pairwise(edges)]
    table = run_all(pool, {k: {"rule": k} for k in RULES}, spans, FLEETS)
    # Paired differences: same fleet, same hours.
    paired = {
        other: {k: interval(list(100 * (np.array(table["learned"][k])
                                        / np.maximum(table[other][k], 1e-9) - 1)))
                for k in table[other] if k != "late_percent"}
        for other in RULES if other != "learned"
    }
    curves = [np.load(agent_path("base", f))["curve"].tolist() for f in FLEETS]
    write("compare", {"fleets": len(FLEETS), "period": TEST, "policies": summary(table),
                      "learned_vs_percent": paired, "learning_curves": curves})


def adoption(pool) -> None:
    """E2: what happens as more operators follow the same rule."""
    base(pool)
    levels = (0.0, 0.1, 0.25, 0.5, 0.75, 1.0)
    cases = {f"{r}|{a:g}": {"rule": r, "options": {"adoption": a}}
             for r in ("greenest", "calmest", "learned") for a in levels}
    write("adoption", {"levels": levels, "cases": summary(run_all(pool, cases, SEASONS, FLEETS))})


def growth(pool) -> None:
    """E3: more AI on the same grid. The fixed rule stays as tuned at 30 GW."""
    base(pool)
    train_missing(pool, {f"gw{g}": {"fleet_options": {"ai_gw": float(g)}}
                         for g in GROWTH if g != 30}, FEWER)
    cases = {
        f"{r}|{g}": {"rule": r, "fleet_options": {"ai_gw": float(g)},
                     "agent": "base" if g == 30 else f"gw{g}"}
        for r in ("none", "greenest", "calmest", "fixed", "learned") for g in GROWTH
    }
    write("growth", {"levels": GROWTH, "cases": summary(run_all(pool, cases, SEASONS, FEWER))})


def retune(pool) -> None:
    """E3b: a fair fight as AI grows. The fixed rule is tuned again at each level."""
    settings, cases = {}, {}
    for g in (60, 90):
        settings[g], _ = best_fixed(pool, ai_gw=float(g))
        cases[f"fixed|{g}"] = {"rule": "fixed", "fleet_options": {"ai_gw": float(g)},
                               "rule_options": settings[g]}
    write("retune", {"settings": settings,
                     "cases": summary(run_all(pool, cases, SEASONS, FEWER))})


def parts(pool) -> None:
    """E4: remove one piece of CarbonMesh at a time."""
    base(pool)
    cases = {
        "no_crowd_memory": {"rule_options": {"crowd_memory": False}},
        "blind_to_crowd": {"ignore": ["crowd"]},
        "blind_to_temptation": {"ignore": ["temptation"]},
        "blind_to_time": {"ignore": ["time"]},
    }
    train_missing(pool, cases, FEWER)
    runs = {"full": {"rule": "learned"}} | {
        k: s | {"rule": "learned", "agent": k} for k, s in cases.items()
    }
    write("parts", {"cases": summary(run_all(pool, runs, SEASONS, FEWER))})


def assumptions(pool) -> None:
    """E5: do the conclusions survive different assumptions?"""
    base(pool)
    worlds = {
        "default": {},
        "gentle_scarcity": {"options": {"steepness": 6.0}},
        "harsh_scarcity": {"options": {"steepness": 24.0}},
        "less_flexible": {"fleet_options": {"pausable": 0.15, "portable": 0.15}},
        "more_flexible": {"fleet_options": {"pausable": 0.35, "portable": 0.35}},
    }
    train_missing(pool, {k: s for k, s in worlds.items() if k != "default"}, FEWER)
    cases = {
        f"{r}|{w}": s | {"rule": r, "agent": "base" if w == "default" else w}
        for r in ("none", "greenest", "calmest", "fixed", "learned") for w, s in worlds.items()
    }
    write("assumptions", {"worlds": list(worlds),
                          "cases": summary(run_all(pool, cases, SEASONS, FEWER))})


def charge(pool) -> None:
    """E6: what a grid operator could do. Learners are retrained under each swing charge."""
    base(pool)
    train_missing(pool, {f"charge{c}": {"options": {"swing_cost": float(c)}}
                         for c in CHARGES if c != 10}, FEWER)
    cases = {str(c): {"rule": "learned", "agent": "base" if c == 10 else f"charge{c}",
                      "options": {"swing_cost": float(c)}} for c in CHARGES}
    write("charge", {"levels": CHARGES, "cases": summary(run_all(pool, cases, SEASONS, FEWER))})


def quitting(pool) -> None:
    """E7: can one operator cut its own bill by abandoning what everyone else does?"""
    base(pool)
    actions = learn.ACTIONS
    who = (0, 4, 8, 14, 23)  # from the largest operator to the smallest
    gentle = actions.index((1, 0))
    cuts = learn.restore(agent_path("base", 0)).cuts
    shape = (24, learn.STATES, len(actions))
    for f in range(2):
        q = np.zeros(shape)
        q[:, :, gentle] = 1
        learn.save(agent_path("gentle", f), learn.Agent(q, cuts), np.zeros(1))
    jobs = [
        {"rule": "learned", "agent": a, "fleet": f, "span": span}
        | ({} if d is None else {"defector": d})
        for a in ("gentle", "base") for f in range(2) for span in SEASONS
        for d in [None, *((n, x) for n in who for x in range(len(actions)))]
    ]
    bills: dict = {}
    for j, m in zip(jobs, pool.map(measure, jobs, chunksize=4), strict=True):
        key = (j["agent"], j["fleet"], j.get("defector"))
        bills[key] = bills.get(key, 0) + m["bill"]
    out = {}
    for a in ("gentle", "base"):
        gains, table = [], {}
        for f in range(2):
            for n in who:
                stay = bills[a, f, None][n]
                change = [float(100 * (bills[a, f, (n, x)][n] / stay - 1))
                          for x in range(len(actions))]
                gains.append(-min(change))
                table[f"{f}|{n}"] = change
        out["gentle_rule" if a == "gentle" else "learned"] = {
            "gains_percent": gains, "bill_change_percent": table, **interval(gains)
        }
    write("quitting", out)


EXPERIMENTS = {f.__name__: f for f in
               (tune, base, compare, adoption, growth, retune, parts, assumptions, charge, quitting)}


def main() -> None:
    names = sys.argv[1:] or ["all"]
    names = list(EXPERIMENTS) if names == ["all"] else names
    with ProcessPoolExecutor(WORKERS) as pool:
        for name in names:
            began = time.time()
            EXPERIMENTS[name](pool)
            print(f"{name}: {time.time() - began:.0f}s", flush=True)


if __name__ == "__main__":
    main()
