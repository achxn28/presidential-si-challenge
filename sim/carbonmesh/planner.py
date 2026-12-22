"""Plan one job for one company: when and where should this work run?

The planner stands at a chosen hour of a replayed week. It sees what a company would have seen
then: public forecasts, yesterday's power mix and the crowd forecast. Afterwards each plan is
checked against what really happened, which no plan was allowed to use.
"""

from dataclasses import dataclass

import numpy as np

from . import learn
from .engine import CARBON_PRICE, MOVE_COST, Observation, slot_costs
from .fleet import HORIZON
from .grid import KEYS, load, price
from .metrics import STRAINED
from .policies import LEARNED


@dataclass(frozen=True)
class Job:
    home: int  # region where the work is now
    sites: tuple[int, ...]  # every region where it may run, home included
    energy_gwh: float
    site_limit_gw: float  # most power the job may draw at one site
    deadline: int  # hours from now

    @property
    def fits(self) -> bool:
        return self.energy_gwh <= self.site_limit_gw * self.deadline + 1e-9


@dataclass(frozen=True)
class Moment:
    """The public world at one hour, plus the 24 hours that followed."""

    t: int  # index into the dataset
    crowd: np.ndarray  # [tau, r], crowd forecast made at this hour
    average_ai: np.ndarray  # [r], AI load every grid already plans for
    real_load: np.ndarray  # [tau, r], demand that followed, AI included


# Three jobs a company might really have. Regions are named by their EIA keys.
EXAMPLES = (
    {"key": "training", "name": "Train a model", "home": "ERCO",
     "sites": ("ERCO", "SWPP", "MISO", "PJM"),
     "energy_gwh": 6.0, "site_limit_gw": 0.5, "deadline": 24},
    {"key": "nightly", "name": "Nightly batch", "home": "PJM", "sites": ("PJM", "NYIS", "ISNE"),
     "energy_gwh": 1.0, "site_limit_gw": 0.2, "deadline": 12},
    {"key": "urgent", "name": "Urgent job", "home": "BPAT", "sites": ("BPAT", "CISO"),
     "energy_gwh": 0.4, "site_limit_gw": 0.2, "deadline": 4},
)


def _spread(weight: np.ndarray, limit: float, energy: float) -> np.ndarray:
    """Share energy in proportion to `weight`, never above `limit` in any slot."""
    plan = np.zeros_like(weight)
    open_ = weight > 0
    for _ in range(weight.size):
        left = energy - plan.sum()
        if left <= 1e-9 or not open_.any():
            break
        share = np.where(open_, weight, 0)
        plan = np.minimum(plan + left * share / share.sum(), limit)
        open_ &= plan < limit - 1e-12
    return plan


def _fill(order: np.ndarray, allowed: np.ndarray, limit: float, energy: float) -> np.ndarray:
    """Fill the lowest-ranked slots completely, one after another."""
    plan = np.zeros(order.size)
    for i in np.argsort(np.where(allowed, order, np.inf), axis=None, kind="stable"):
        if energy <= 1e-9:
            break
        plan[i] = min(limit, energy)
        energy -= plan[i]
    return plan.reshape(order.shape)


def make_plans(job: Job, now: Moment, agent: learn.Agent, average_gw: np.ndarray) -> dict:
    """Three ways to run the job, each with its forecast and its real outcome.

    `average_gw` holds the size of each trained company. The job borrows the strategy of the
    company closest to it in size.
    """
    grid, t = load(), now.t
    public = grid.forecast[t : t + HORIZON] + now.average_ai
    expected = public + now.crowd
    carbon = grid.carbon[t - HORIZON : t]
    away = np.arange(len(KEYS)) != job.home
    cost = slot_costs(LEARNED, expected, carbon, grid.record, 12.0) + MOVE_COST * away

    allowed = np.zeros_like(cost, bool)
    allowed[: job.deadline, list(job.sites)] = True
    company = int(np.abs(average_gw - job.energy_gwh / HORIZON).argmin())
    best = np.unravel_index(np.where(allowed, cost, np.inf).argmin(), cost.shape)
    seen = Observation(
        home_cost=np.full(len(average_gw), cost[0, job.home]),
        best_cost=np.full(len(average_gw), cost[best]),
        best_crowd=np.full(len(average_gw), now.crowd[best] / grid.record[best[1]]),
        hour_utc=int(grid.time[t] // 3600 % 24),
    )
    situation = agent.situation(seen)
    _, sharpness, _ = agent.decide(situation)
    pull = np.where(allowed, np.exp(-sharpness[company] / 30 * (cost - cost[best])), 0)

    slot = np.arange(HORIZON)[:, None] + HORIZON * away
    plans = {
        "now": _fill(np.broadcast_to(slot, cost.shape), allowed & ~away,
                     job.site_limit_gw, job.energy_gwh),
        "greenest": _fill(carbon, allowed, job.site_limit_gw, job.energy_gwh),
        "learned": _spread(pull, job.site_limit_gw, job.energy_gwh),
    }
    judged = {k: _judge(k, p, job, now, expected, carbon) for k, p in plans.items()}
    # Shifting has to look worth it. On a calm day the best advice is to get on with the job.
    run_now = judged["now"]["forecast_cost"] <= judged["learned"]["forecast_cost"]
    if run_now:
        judged["learned"] = judged["now"] | {"key": "learned"}
    return {
        "run_now": run_now,
        "company": company,
        "sharpness": float(sharpness[company]),
        "expected_share": expected / grid.record,
        "public_share": public / grid.record,
        "crowd": now.crowd,
        "real_share": now.real_load / grid.record,
        "plans": judged,
    }


def _judge(key, plan, job: Job, now: Moment, expected, carbon) -> dict:
    grid, span = load(), slice(now.t, now.t + HORIZON)
    moved = plan.sum() - plan[:, job.home].sum()

    def cost(load_, carbon_):
        paid = price((load_ + plan) / grid.record) + CARBON_PRICE * carbon_
        return float(((plan * paid).sum() + MOVE_COST * moved) / plan.sum())

    line = STRAINED * grid.record
    strain = np.maximum(now.real_load + plan - line, 0) - np.maximum(now.real_load - line, 0)
    used = np.argwhere(plan > 0.01 * plan.max())
    return {
        "key": key,
        "gw": plan,
        "forecast_cost": cost(expected, carbon),
        "real_cost": cost(now.real_load, grid.carbon[span]),
        "co2_kg_per_mwh": float(1000 * (plan * grid.carbon[span]).sum() / plan.sum()),
        "strain_mwh": float(1000 * strain.sum()),
        "moved_percent": float(100 * moved / plan.sum()),
        "worst_share": float(((now.real_load + plan) / grid.record)[plan > 0.01 * plan.max()].max()),
        "done_in": int(used[:, 0].max() + 1),
    }
