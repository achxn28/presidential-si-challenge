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
from .engine import Simulation, simulate
from .fleet import make_fleet
from .grid import KEYS, TEST, load
from .metrics import STRAINED
from .planner import EXAMPLES, Job, Moment, make_plans
from .policies import FIXED, LEARNED, RULES

RESULTS = Path(__file__).resolve().parents[2] / "results"
AGENTS = RESULTS / "agents"
FLEETS = range(8)
FEWER = range(4)
WORKERS = max(1, (os.cpu_count() or 2) - 2)
GROWTH = (15, 30, 45, 60, 75, 90)
RAMP_LIMIT = 0.12  # share of capacity per hour, picked on year one by `limit`
LIMITS = (1.0, 0.12, 0.08, 0.05)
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
    if rule.learned or rule.crowd == "predict":
        agent = learn.restore(agent_path(spec.get("agent", "base"), spec["fleet"]))
        agent.ignore = tuple(spec.get("ignore", ()))
        if "defector" in spec:
            who, action = spec["defector"]
            agent.q[who] = np.eye(len(learn.ACTIONS))[action]
    elif "defector" in spec:
        raise ValueError("express fixed rules as agents to test defection")
    start, hours = spec["span"]
    t = simulate(grid, fleet, rule, start, hours, agent=agent,
                 crowd=agent and agent.crowd, **spec.get("options", {}))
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


def regional(parts: list[dict]) -> np.ndarray:
    """How far each region went past its record, GW."""
    return np.maximum(np.max([p["top"] for p in parts], axis=0) - load().record, 0)


def run_all(pool, cases: dict, spans, fleets) -> dict:
    """cases: name -> spec without fleet or span. Returns name -> metric -> value per fleet."""
    return tabulate(run_parts(pool, cases, spans, fleets))


def run_parts(pool, cases: dict, spans, fleets) -> dict:
    jobs = [(name, f, s | {"fleet": f, "span": span})
            for name, s in cases.items() for f in fleets for span in spans]
    out: dict = {}
    for (name, f, _), part in zip(jobs, pool.map(measure, [j[2] for j in jobs]), strict=True):
        out.setdefault(name, {}).setdefault(f, []).append(part)
    return out


def tabulate(out: dict) -> dict:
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


def best_fixed(pool, **spec) -> tuple[dict, dict]:
    """The cheapest single setting on year one, and the bills of all twelve."""
    spans = [(a, 336) for a, _ in learn.training_blocks(load(), every=5)][::2]
    cases = {
        f"{s},{p}": {"rule": "fixed"} | spec | {
            "rule_options": spec.get("rule_options", {}) | {"sharpness": float(s),
                                                            "pace": float(p)}}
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
    limited = {"options": {"ramp_limit": RAMP_LIMIT}}
    train_missing(pool, {"gw30limited": limited}, FLEETS)
    cases = {k: {"rule": k} for k in RULES}
    cases["limited"] = {"rule": "learned", "agent": "gw30limited"} | limited
    first, last = (load().index(d) for d in TEST)
    edges = np.linspace(first, last, 9).astype(int)
    spans = [(int(a), int(b - a)) for a, b in pairwise(edges)]
    table = run_all(pool, cases, spans, FLEETS)
    # Paired differences: same fleet, same hours.
    paired = {
        ours: {other: {k: interval(list(100 * (np.array(table[ours][k])
                                               / np.maximum(table[other][k], 1e-9) - 1)))
                       for k in table[other] if k != "late_percent"}
               for other in cases if other != ours}
        for ours in ("learned", "limited")
    }
    curves = [np.load(agent_path("base", f))["curve"].tolist() for f in FLEETS]
    write("compare", {"fleets": len(FLEETS), "period": TEST, "policies": summary(table),
                      "change_percent": paired, "learning_curves": curves})


def adoption(pool) -> None:
    """E2: what happens as more operators follow the same rule."""
    base(pool)
    levels = (0.0, 0.1, 0.25, 0.5, 0.75, 1.0)
    cases = {f"{r}|{a:g}": {"rule": r, "options": {"adoption": a}}
             for r in ("greenest", "calmest", "learned") for a in levels}
    write("adoption", {"levels": levels, "cases": summary(run_all(pool, cases, SEASONS, FLEETS))})


def growth(pool) -> None:
    """E3: more AI on the same grid. `fixed` stays as tuned at 30 GW, `retuned` does not."""
    base(pool)
    size = {g: {"fleet_options": {"ai_gw": float(g)}} for g in GROWTH}
    limited = {"options": {"ramp_limit": RAMP_LIMIT}}
    train_missing(pool, {f"gw{g}": size[g] for g in GROWTH if g != 30}
                  | {f"gw{g}limited": size[g] | limited for g in GROWTH}, FEWER)
    settings = {g: best_fixed(pool, **size[g])[0] for g in GROWTH}
    cases = {}
    for g in GROWTH:
        for r in ("none", "greenest", "calmest", "fixed", "shared"):
            cases[f"{r}|{g}"] = {"rule": r} | size[g]
        cases[f"retuned|{g}"] = {"rule": "fixed", "rule_options": settings[g]} | size[g]
        cases[f"learned|{g}"] = {"rule": "learned", "agent": trained_at(g)} | size[g]
        cases[f"limited|{g}"] = {"rule": "learned", "agent": f"gw{g}limited"} | size[g] | limited
    found = run_parts(pool, cases, SEASONS, FEWER)
    table = tabulate(found)
    write("growth", {
        "levels": GROWTH, "retuned_settings": settings, "ramp_limit": RAMP_LIMIT,
        "cases": summary(table), "room": room(table),
        "past_record_gw": {k: np.mean([regional(p) for p in v.values()], 0).round(2).tolist()
                           for k, v in found.items()},
    })


def trained_at(gw: int) -> str:
    return "base" if gw == 30 else f"gw{gw}"


def room(table: dict) -> dict:
    """How much AI causes no more trouble than 30 GW does when nobody shifts work?"""
    out: dict = {}
    for metric in ("strain_gwh", "added_peak_gw"):
        budget = table["none|30"][metric]
        for r in dict.fromkeys(k.split("|")[0] for k in table):
            levels = np.array([table[f"{r}|{g}"][metric] for g in GROWTH]).T  # [fleet, level]
            fits = [float(np.interp(b, y, GROWTH)) for b, y in zip(budget, levels, strict=True)]
            out.setdefault(metric, {})[r] = interval(fits)
    return out


def _live_through_growth(spec: dict) -> dict:
    """One fleet lives through the held-out year while its load grows from 30 to 90 GW."""
    grid, fleet = load(), make_fleet(spec["fleet"], ai_gw=30.0)
    rule = replace(RULES[spec["rule"]], **spec.get("rule_options", {}))
    options = spec.get("options", {})
    start, stop = (grid.index(x) for x in TEST)
    weeks = (stop - start) // 168
    agent = None
    if rule.learned:
        agent = learn.restore(agent_path(spec["agent"], spec["fleet"]))
    if spec.get("learning"):
        learner = learn.Learner(grid, fleet, agent, rule, spec["fleet"], **options)
        sim, step = learner, learner.step
    else:
        sim = Simulation(grid, fleet, rule, agent=agent, crowd=agent and agent.crowd, **options)
        step = sim.step
    frozen = agent.crowd.weights.copy() if spec.get("frozen") else None
    ai, bill, flexible = [], [], []
    for i, t in enumerate(range(start, start + weeks * 168)):
        if i and i % 168 == 0:
            sim.grow(3 ** (1 / (weeks - 1)))
        if frozen is not None:
            sim.crowd.weights = frozen
        hour = step(t)
        ai.append((hour["firm"] + hour["run"]).sum(0))
        bill.append(hour["bill"].sum())
        flexible.append(hour["run"].sum())
    ai, bill, flexible = np.array(ai), np.array(bill), np.array(flexible)
    total = grid.demand[start : start + len(ai)] + ai
    months = [slice(a * 672, (a + 1) * 672) for a in range(len(ai) // 672)]
    return {
        "added_peak_gw": float(np.maximum(total.max(0) - grid.record, 0).sum()),
        "strain_gwh": float(np.maximum(total - STRAINED * grid.record, 0).sum()),
        "worst_swing_gw": float(np.abs(np.diff(ai, axis=0)).max()),
        "bill_per_mwh": float(bill.sum() / flexible.sum()),
        "monthly": [float(bill[m].sum() / flexible[m].sum()) for m in months],
        "gw": [float(ai[m].sum(1).mean()) for m in months],
    }


def keeping_up(pool) -> None:
    """E3b: AI load triples during one unseen year. Who copes without being retuned?"""
    base(pool)
    limited = {"options": {"ramp_limit": RAMP_LIMIT}}
    train_missing(pool, {"gw30limited": limited}, FEWER)
    cases = {
        "learned": {"rule": "learned", "agent": "base", "learning": True},
        "limited": {"rule": "learned", "agent": "gw30limited", "learning": True} | limited,
        "asleep": {"rule": "learned", "agent": "base", "frozen": True},
        "shared": {"rule": "shared"},
    } | {r: {"rule": r} for r in ("none", "greenest", "calmest", "fixed")} | {
        f"setting {s:g},{p:g}": {"rule": "fixed",
                                 "rule_options": {"sharpness": float(s), "pace": float(p)}}
        for s in learn.SHARPNESS for p in learn.PACE
    }
    jobs = [(name, s | {"fleet": f}) for name, s in cases.items() for f in FEWER]
    out: dict = {}
    for (name, _), row in zip(jobs, pool.map(_live_through_growth, [j[1] for j in jobs]),
                              strict=True):
        out.setdefault(name, []).append(row)
    cost = lambda name: np.mean([row["bill_per_mwh"] for row in out[name]])
    best = min((k for k in out if k.startswith("setting")), key=cost)
    out["hindsight"] = out[best]
    keep = {k: v for k, v in out.items() if not k.startswith("setting")}
    write("keeping_up", {
        "hindsight_setting": best.removeprefix("setting "),
        "gw": np.mean([row["gw"] for row in out["none"]], 0).tolist(),
        "monthly": {k: np.mean([row["monthly"] for row in v], 0).tolist()
                    for k, v in keep.items()},
        "cases": {k: {m: interval([row[m] for row in v]) for m in
                      ("added_peak_gw", "strain_gwh", "worst_swing_gw", "bill_per_mwh")}
                  for k, v in keep.items()},
    })


def _forecast_error(spec: dict) -> np.ndarray:
    """Mean absolute error in GW by method and hours ahead, [3, 24]."""
    grid, fleet = load(), make_fleet(spec["fleet"], ai_gw=float(spec["gw"]))
    agent = learn.restore(agent_path(trained_at(spec["gw"]), spec["fleet"]))
    t = simulate(grid, fleet, LEARNED, *spec["span"], agent=agent, crowd=agent.crowd)
    out = np.zeros((3, 24))
    for lead in range(24):
        real = t.surprise[lead:]
        for i, guess in enumerate((0, t.remembered[: len(real), lead],
                                   t.expected[: len(real), lead])):
            out[i, lead] = np.abs(real - guess).mean()
    return out


def forecast(pool) -> None:
    """E4: does the crowd forecast predict real demand better than simpler guesses?"""
    levels = (30, 90)
    base(pool)
    train_missing(pool, {"gw90": {"fleet_options": {"ai_gw": 90.0}}}, FEWER)
    jobs = [{"gw": g, "fleet": f, "span": s} for g in levels for f in FEWER for s in SEASONS]
    errors = np.array(list(pool.map(_forecast_error, jobs)))
    errors = errors.reshape(len(levels), len(FEWER), len(SEASONS), 3, 24).mean(2)
    write("forecast", {"levels": levels, "methods": {
        name: {str(g): {"by_lead": errors[i, :, m].mean(0).tolist(),
                        "average": interval(errors[i, :, m].mean(1).tolist())}
               for i, g in enumerate(levels)}
        for m, name in enumerate(("public", "remembered", "predicted"))
    }})


def parts(pool) -> None:
    """E5: remove one piece of CarbonMesh at a time."""
    base(pool)
    pieces = {
        "ignore_crowd": {"rule_options": {"crowd": "ignore"}},
        "remember_crowd": {"rule_options": {"crowd": "remember"}},
        "blind_to_crowd": {"ignore": ["crowd"]},
        "blind_to_temptation": {"ignore": ["temptation"]},
        "blind_to_time": {"ignore": ["time"]},
    }
    big = {"fleet_options": {"ai_gw": 90.0}}
    train_missing(pool, pieces | {"gw90": big} | {
        f"gw90{k}": pieces[k] | big for k in ("ignore_crowd", "remember_crowd")}, FEWER)
    runs = {"full|30": {"rule": "learned"}, "full|90": {"rule": "learned", "agent": "gw90"} | big}
    runs |= {f"{k}|30": s | {"rule": "learned", "agent": k} for k, s in pieces.items()}
    runs |= {f"{k}|90": pieces[k] | big | {"rule": "learned", "agent": f"gw90{k}"}
             for k in ("ignore_crowd", "remember_crowd")}
    # The opposite cut: keep the forecast, replace private learning with one tuned rule.
    settings = {}
    for g, agent, spec in ((30, "base", {}), (90, "gw90", big)):
        rule = {"rule": "fixed", "agent": agent, "rule_options": {"crowd": "predict"}} | spec
        settings[g], _ = best_fixed(pool, **rule)
        runs[f"one_rule|{g}"] = rule | {"rule_options": settings[g] | {"crowd": "predict"}}
    write("parts", {"one_rule_settings": settings,
                    "cases": summary(run_all(pool, runs, SEASONS, FEWER))})


def assumptions(pool) -> None:
    """E6: do the conclusions survive different assumptions?"""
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


def limit(pool) -> None:
    """E7: what a grid operator could do. Companies retrain under each limit on ramping."""
    base(pool)
    levels = (30, 90)
    spec = {(g, x): {"fleet_options": {"ai_gw": float(g)}, "options": {"ramp_limit": x}}
            for g in levels for x in LIMITS}
    label = lambda g, x: (trained_at(g) if x == 1 else f"gw{g}limited" if x == RAMP_LIMIT
                          else f"gw{g}limit{x}")
    train_missing(pool, {label(*k): s for k, s in spec.items()}, FEWER)
    cases = {f"{x}|{g}": s | {"rule": "learned", "agent": label(g, x)}
             for (g, x), s in spec.items()}
    year_one = [(a, 336) for a, _ in learn.training_blocks(load(), every=5)][::2]
    first = summary(run_all(pool, cases, year_one, FEWER))
    pick = min(LIMITS, key=lambda x: first[f"{x}|90"]["bill_per_mwh"]["mean"])
    if pick != RAMP_LIMIT:
        print(f"NOTE: year one prefers a ramp limit of {pick}")
    write("limit", {"levels": LIMITS, "picked_on_year_one": pick,
                    "cases": summary(run_all(pool, cases, SEASONS, FEWER))})


def quitting(pool) -> None:
    """E8: can one operator cut its own bill by abandoning what everyone else does?"""
    base(pool)
    actions = learn.ACTIONS
    who = (0, 4, 8, 14, 23)  # from the largest operator to the smallest
    gentle = actions.index((1, 0))
    for f in range(2):
        agent = learn.restore(agent_path("base", f))
        agent.q = np.zeros_like(agent.q)
        agent.q[:, :, gentle] = 1
        learn.save(agent_path("gentle", f), agent, np.zeros(1))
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


def _plan_jobs(spec: dict) -> list[dict]:
    """Plan every example job every eight hours of one unseen week."""
    grid, fleet = load(), make_fleet(spec["fleet"])
    agent = learn.restore(agent_path("base", spec["fleet"]))
    trace = simulate(grid, fleet, LEARNED, spec["start"], 192, agent=agent, crowd=agent.crowd)
    out = []
    for i in range(0, 168, 8):
        t = spec["start"] + i
        real = grid.demand[t : t + 24] + trace.ai[i : i + 24]
        now = Moment(t, trace.expected[i], fleet.home.sum(0), real)
        for e in EXAMPLES:
            sites = tuple(sorted(KEYS.index(k) for k in e["sites"]))
            job = Job(KEYS.index(e["home"]), sites, e["energy_gwh"], e["site_limit_gw"],
                      e["deadline"])
            plans = make_plans(job, now, agent, fleet.home.sum(1))["plans"]
            out.append({"job": e["key"]} | {
                f"{k}_{m}": p[m] for k, p in plans.items() for m in ("real_cost", "strain_mwh")})
    return out


def planning(pool) -> None:
    """E9: is the job planner's advice any good? Judged by what really happened."""
    base(pool)
    first, last = (load().index(d) for d in TEST)
    weeks = np.linspace(first, last - 200, 24).astype(int)
    specs = [{"fleet": f, "start": int(w)} for f in FEWER for w in weeks]
    rows = [r for part in pool.map(_plan_jobs, specs) for r in part]
    out = {}
    for name in ("all", *(e["key"] for e in EXAMPLES)):
        mine = [r for r in rows if name in ("all", r["job"])]
        col = lambda k, mine=mine: np.array([r[k] for r in mine])
        ours = col("learned_real_cost")
        out[name] = {"jobs": len(mine)} | {
            other: {
                "cost": float(col(f"{other}_real_cost").mean()),
                "strain_mwh": float(col(f"{other}_strain_mwh").mean()),
                "learned_cheaper_percent": float(100 * (ours < col(f"{other}_real_cost") - 0.01).mean()),
                "learned_dearer_percent": float(100 * (ours > col(f"{other}_real_cost") + 0.01).mean()),
            } for other in ("now", "greenest", "learned")
        }
    write("planning", out)


EXPERIMENTS = {f.__name__: f for f in
               (tune, base, compare, adoption, growth, keeping_up, forecast, parts, assumptions,
                limit, quitting, planning)}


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
