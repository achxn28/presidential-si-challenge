"""The simulation loop.

Units: gigawatts for power. Steps are one hour, so 1 GW for one step is 1 GWh.

Array axes, used consistently below:
    n  operator          o  region where work arrived     r  region where work runs
    h  hours left before the deadline, minus one          tau  hours from now
"""

from dataclasses import dataclass, field, replace

import numpy as np

from .crowd import CrowdForecast
from .fleet import DEADLINES, HORIZON, Fleet, activity
from .grid import STEEPNESS, Grid, price
from .policies import Rule

MOVE_COST = 4.0  # dollars per MWh for running work away from home
LATE_COST = 300.0  # dollars per MWh past its deadline
SWING_COST = 10.0  # dollars per MW of hour-to-hour change in an operator's own load
CARBON_PRICE = 20.0  # dollars per tonne, used in every operator's bill
EPS = 1e-12


@dataclass
class Trace:
    """Everything recorded about one run. First axis is always the hour."""

    start: int
    firm: np.ndarray  # [hour, r]
    flexible: np.ndarray  # [hour, r]
    moved: np.ndarray  # [hour, o, r], portable work run away from home
    waiting: np.ndarray  # [hour], flexible work still queued
    late: np.ndarray  # [hour], work that newly missed its deadline
    bill: np.ndarray  # [hour, n], thousands of dollars for flexible work
    arrived: np.ndarray  # [hour], all work
    expected: np.ndarray  # [hour, tau, r], crowd forecast made at that hour
    remembered: np.ndarray  # [hour, tau, r], the same from average past surprises alone
    surprise: np.ndarray  # [hour, r], real demand minus the public forecast
    operator_load: np.ndarray | None = None  # [hour, n, r]
    choice: np.ndarray | None = None  # [hour, n], learned action
    situation: np.ndarray | None = None  # [hour, n], learned state
    extra: dict = field(default_factory=dict)

    @property
    def ai(self) -> np.ndarray:
        return self.firm + self.flexible


@dataclass
class Observation:
    """What one operator may use to decide. Every field is private to it or public to all."""

    home_cost: np.ndarray  # [n], cost of running at home now
    best_cost: np.ndarray  # [n], cheapest slot within reach
    best_crowd: np.ndarray  # [n], crowd expected there, as a share of the region's record
    hour_utc: int


def slot_costs(rule: Rule, load_hat, carbon_hat, record, steepness) -> np.ndarray:
    """Expected cost of one MWh in each [tau, r] slot, before any moving cost."""
    return (
        rule.price_weight * price(load_hat / record, steepness) + rule.carbon_weight * carbon_hat
    )


def split_work(log_weight: np.ndarray, sharpness: np.ndarray):
    """Share of each cohort to run right now.

    log_weight is [n, r, tau]. Returns (home, away): `home[n, o, h]` is the share of portable
    work kept home, `away[n, o, r, h]` the share sent to r, plus `stay[n, o, h]` for pausable
    work, which can only wait. Everything stays in log space: a sharp rule can make weights
    differ by hundreds of orders of magnitude.
    """
    r = log_weight.shape[1]
    per_region = np.logaddexp.accumulate(log_weight, axis=2)
    log_move = (-sharpness * MOVE_COST / 30)[:, None, None]
    everywhere = np.logaddexp.reduce(per_region, axis=1)[:, None, :] + log_move
    with np.errstate(divide="ignore", invalid="ignore"):
        log_stay_bonus = np.log1p(-np.exp(np.minimum(log_move, -EPS)))
        total = np.logaddexp(everywhere, per_region + log_stay_bonus)
        now = log_weight[:, None, :, 0:1] + log_move[..., None]
        share = np.exp(now - total[:, :, None, :])
        diagonal = np.arange(r)
        share[:, diagonal, diagonal] = np.exp(log_weight[:, :, 0:1] - total)
        stay = np.exp(log_weight[:, :, 0:1] - per_region)
    return np.nan_to_num(share, nan=0.0), np.nan_to_num(stay, nan=0.0)


class Simulation:
    def __init__(
        self,
        grid: Grid,
        fleet: Fleet,
        rule: Rule,
        *,
        adoption: float = 1.0,
        seed: int = 0,
        steepness: float = STEEPNESS,
        swing_cost: float = SWING_COST,
        agent=None,
        crowd: CrowdForecast | None = None,
        ramp_limit: float = 1.0,
    ):
        if rule.learned and agent is None:
            raise ValueError("a learned rule needs a trained agent")
        self.grid, self.fleet, self.rule, self.agent = grid, fleet, rule, agent
        self.steepness, self.swing_cost = steepness, swing_cost
        # Set by the grid operator: share of capacity per hour.
        self.ramp_limit = min(ramp_limit, rule.ramp_limit)
        n = fleet.operators
        self._measure_fleet()
        order = np.random.default_rng(seed + 1000).permutation(n)
        self.follows = np.zeros(n, bool)
        if rule.shifts:
            self.follows[order[: round(adoption * n)]] = True
        r = len(grid.record)
        self.pausable = np.zeros((n, r, HORIZON))  # [n, o, h]
        self.portable = np.zeros((n, r, HORIZON))
        self.overdue = np.zeros(n)
        self.crowd = crowd.fresh() if crowd else CrowdForecast.new(r)
        self.guess: tuple | None = None  # hour, inputs and crowd forecast, once per hour
        self.previous = np.zeros((n, r))  # flexible load last hour
        self.deadline_share = np.zeros(HORIZON)
        self.deadline_share[np.array(DEADLINES) - 1] = 1 / len(DEADLINES)
        self.reference = np.full(n, 40.0)  # each operator's running average cost, $/MWh

    def _measure_fleet(self) -> None:
        fleet = self.fleet
        self.usual = fleet.home.sum(0)  # grids expect AI load at its average level
        self.log_capacity = np.log(np.where(fleet.sites, fleet.capacity, 1.0))
        self.log_capacity[~fleet.sites] = -np.inf

    def grow(self, factor: float) -> None:
        """Every company adds sites of the same shape. Queues and memories carry over."""
        fleet = self.fleet
        self.fleet = replace(fleet, home=fleet.home * factor, capacity=fleet.capacity * factor)
        self._measure_fleet()

    # -- one hour ------------------------------------------------------------------------

    def expected_load(self, t: int) -> np.ndarray:
        """Forecast total load for the next 24 hours, [tau, r]. Public data only."""
        return self.grid.forecast[t : t + HORIZON] + self.usual + self.expected_crowd(t)

    def expected_crowd(self, t: int) -> np.ndarray:
        """How far demand will run above the public forecast, [tau, r]. Public data only."""
        if self.guess is None or self.guess[0] != t:
            grid, clock = self.grid, self._clock(t)
            public = grid.forecast[t : t + HORIZON] + self.usual
            carbon = grid.carbon[t - HORIZON : t]
            usual = self.crowd.usual[clock]
            cost, corrected = (
                slot_costs(self.rule, x, carbon, grid.record, self.steepness)
                for x in (public, public + usual)
            )
            capacity = self.fleet.capacity.sum(0)
            x = self.crowd.describe(clock, cost, corrected, capacity, self.usual)
            guess = {
                "ignore": np.zeros_like(usual),
                "remember": usual,
                "predict": self.crowd.predict(x, capacity),
            }[self.rule.crowd]
            self.guess = (t, x, guess)
        return self.guess[2]

    def _clock(self, t: int) -> np.ndarray:
        return (self._hour(t) + np.arange(HORIZON)) % 24

    def _hour(self, t: int) -> int:
        return int(self.grid.time[t] // 3600 % 24)

    def observe(self, t: int, costs: np.ndarray) -> Observation:
        fleet = self.fleet
        reach = np.where(fleet.sites[:, :, None], costs.T[None], np.inf)  # [n, r, tau]
        flat = reach.reshape(len(reach), -1)
        best = flat.argmin(1)
        region, tau = np.divmod(best, HORIZON)
        crowd = self.expected_crowd(t)[tau, region] / self.grid.record[region]
        return Observation(
            home_cost=(fleet.home * costs[0]).sum(1) / fleet.home.sum(1),
            best_cost=flat[np.arange(len(flat)), best],
            best_crowd=crowd,
            hour_utc=self._hour(t),
        )

    def step(self, t: int) -> dict:
        """Advance one hour: everyone acts, then everyone pays the price that resulted."""
        hour = self.act(t)
        load = self.grid.demand[t] + (hour["firm"] + hour["run"]).sum(0)
        return self.settle(t, hour, load)

    def act(self, t: int) -> dict:
        """Work arrives and every operator decides, using forecasts and past data only."""
        grid, fleet, rule = self.grid, self.fleet, self.rule
        rhythm = activity(self._hour(t))
        arriving = fleet.home * rhythm
        firm = arriving * (1 - fleet.pausable - fleet.portable)
        room = fleet.capacity - firm
        self.pausable += (arriving * fleet.pausable)[:, :, None] * self.deadline_share
        self.portable += (arriving * fleet.portable)[:, :, None] * self.deadline_share

        run = np.zeros_like(firm)  # flexible load by [n, r]
        moved = np.zeros((fleet.operators, *firm.shape[1:], firm.shape[1]))
        n = fleet.operators
        choice = np.full(n, -1)
        situation = np.full(n, -1)
        sharpness = np.full(n, rule.sharpness)
        pace = np.full(n, rule.pace)

        if rule.shifts:
            load_hat = self.expected_load(t)
            carbon_hat = grid.carbon[t - HORIZON : t]  # same hour yesterday
            costs = slot_costs(rule, load_hat, carbon_hat, grid.record, self.steepness)
            if rule.learned:
                situation = self.agent.situation(self.observe(t, costs))
                choice, sharpness, pace = self.agent.decide(situation)
            for i in range(rule.plan_rounds):
                costs = self._react_to_plans(costs, load_hat, carbon_hat, sharpness, i)
            pace = np.minimum(pace, self.ramp_limit)
            self._run_planned(costs, sharpness, pace, room, run, moved)

        stay = ~self.follows
        if stay.any():
            self._run_at_home(stay, room, run)
        late = self._run_urgent(room, run, moved)

        return {
            "firm": firm, "run": run, "moved": moved, "late": late, "arrived": arriving.sum(),
            "expected": self.expected_crowd(t), "remembered": self.guess[1][..., 1],
            "choice": choice, "situation": situation,
        }

    def settle(self, t: int, hour: dict, load: np.ndarray) -> dict:
        """Bill everyone at the price that actually occurred and publish actual demand.

        `load` is [r], or [n, r] when each row should be priced as if it alone had changed.
        """
        grid, fleet, run = self.grid, self.fleet, hour["run"]
        paid = price(load / grid.record, self.steepness) + CARBON_PRICE * grid.carbon[t]
        swing = np.abs(run - self.previous).sum(1)
        bill = (
            (run * paid).sum(1)
            + MOVE_COST * hour["moved"].sum((1, 2))
            + LATE_COST * hour["late"]
            + self.swing_cost * swing
        )
        if load.ndim == 1:
            surprise = load - grid.forecast[t] - self.usual
            self.crowd.learn(self.guess[1], self._hour(t), surprise)
        self.previous = run

        for queue in (self.pausable, self.portable):  # one hour closer to every deadline
            overdue = queue[:, :, 0].copy()
            queue[:, :, :-1] = queue[:, :, 1:]
            queue[:, :, -1] = 0
            queue[:, :, 0] += overdue
        waiting = self.pausable.sum((1, 2)) + self.portable.sum((1, 2))
        home_price = (fleet.home * paid).sum(1) / fleet.home.sum(1)
        old_reference = self.reference
        self.reference = old_reference + (home_price - old_reference) / 168
        return hour | {
            "bill": bill, "waiting": waiting, "reference": (old_reference, self.reference),
            "surprise": load - grid.forecast[t] - self.usual,
        }

    # -- parts of the hour -----------------------------------------------------------------

    def _log_weights(self, costs, sharpness, open_now) -> np.ndarray:
        weight = self.log_capacity[:, :, None] - (sharpness[:, None, None] / 30) * costs.T[None]
        weight[:, :, 0][~open_now] = -np.inf
        return weight

    def _run_planned(self, costs, sharpness, pace, room, run, moved) -> None:
        """Spread queued work over good slots and run the part planned for this hour."""
        who = self.follows
        limit = pace[:, None] * self.fleet.capacity
        ceiling = np.where(who[:, None], np.minimum(room, self.previous + limit), 0.0)
        open_now = self.fleet.sites & (ceiling > EPS)
        active = np.flatnonzero(open_now.any(1))
        # If an operator's favourite site fills up, it looks again at its remaining ones.
        for _ in range(3):
            if not len(active):
                break
            weight = self._log_weights(costs, sharpness, open_now)[active]
            share, stay = split_work(weight, sharpness[active])
            away = share * self.portable[active][:, :, None, :]
            here = stay * self.pausable[active]
            wanted = away.sum((1, 3)) + here.sum(2)
            left = np.maximum(ceiling[active] - run[active], 0)
            scale = np.minimum(1, left / np.maximum(wanted, EPS)) * open_now[active]
            away *= scale[:, None, :, None]
            here *= scale[:, :, None]
            self._commit(away, here, run, moved, active)
            full = open_now & (ceiling - run <= EPS + 1e-6 * ceiling)
            open_now &= ~full
            active = np.flatnonzero(full.any(1) & open_now.any(1))
        self._slow_the_drop(np.where(who[:, None], self.previous - limit, 0.0), room, run, moved)

    def _commit(self, away, here, run, moved, who=slice(None)) -> None:
        self.portable[who] -= away.sum(2)
        self.pausable[who] -= here
        flow = away.sum(3)
        run[who] += flow.sum(1) + here.sum(2)
        diagonal = np.arange(flow.shape[1])
        flow[:, diagonal, diagonal] = 0
        moved[who] += flow

    def _slow_the_drop(self, floor, room, run, moved) -> None:
        """An operator with a slow pace also winds load down slowly, if it has work to run."""
        short = np.clip(np.minimum(floor, room) - run, 0, None)
        if short.max() <= EPS:
            return
        queued = self.pausable.sum(2)
        use = np.minimum(1, short / np.maximum(queued, EPS)) * (queued > EPS)
        here = self.pausable * use[:, :, None]
        short = short - here.sum(2)
        queued = self.portable.sum((1, 2))
        need = short.sum(1)
        use = np.minimum(1, need / np.maximum(queued, EPS))
        mix = short / np.maximum(need, EPS)[:, None]
        away = self.portable[:, :, None, :] * (use[:, None] * mix)[:, None, :, None]
        self._commit(away, here, run, moved)

    def _run_at_home(self, who, room, run) -> None:
        """Operators that do not shift run everything as it arrives."""
        for queue in (self.pausable, self.portable):
            left = np.maximum(room - run, 0)
            wanted = queue.sum(2)
            use = np.minimum(1, left / np.maximum(wanted, EPS)) * who[:, None]
            done = queue * use[:, :, None]
            queue -= done
            run += done.sum(2)

    def _run_urgent(self, room, run, moved) -> np.ndarray:
        """Work in its last hour runs wherever there is room. Returns newly late work."""
        done = np.minimum(self.pausable[:, :, 0], np.maximum(room - run, 0))
        self.pausable[:, :, 0] -= done
        run += done
        done = np.minimum(self.portable[:, :, 0], np.maximum(room - run, 0))
        self.portable[:, :, 0] -= done
        run += done
        need = self.portable[:, :, 0].copy()
        if need.sum() > EPS:
            left = np.where(self.fleet.sites, np.maximum(room - run, 0), 0)
            total_left, total_need = left.sum(1), need.sum(1)
            served = np.minimum(total_left, total_need)
            flow = (
                need[:, :, None]
                * left[:, None, :]
                * (served / np.maximum(total_need * total_left, EPS))[:, None, None]
            )
            self.portable[:, :, 0] -= flow.sum(2)
            run += flow.sum(1)
            diagonal = np.arange(flow.shape[1])
            flow[:, diagonal, diagonal] = 0
            moved += flow
        remaining = self.pausable[:, :, 0].sum(1) + self.portable[:, :, 0].sum(1)
        remaining = np.maximum(remaining, 0)
        late = np.maximum(remaining - self.overdue, 0)
        self.overdue = remaining
        return late

    def _react_to_plans(self, costs, load_hat, carbon_hat, sharpness, round_index):
        """Reference case only: everyone sees the combined plan and re-scores the slots."""
        weight = self._log_weights(costs, sharpness, self.fleet.sites)
        per_region = np.logaddexp.accumulate(weight, axis=2)

        def planned(queue, total):  # expected load per slot from work spread by `weight`
            with np.errstate(divide="ignore", invalid="ignore"):
                density = np.nan_to_num(np.log(queue) - total, nan=-np.inf, posinf=-np.inf)
            usable = np.logaddexp.accumulate(density[..., ::-1], axis=-1)[..., ::-1]
            return np.exp(weight + usable).sum(0).T

        everywhere = np.logaddexp.reduce(per_region, axis=1)
        plan = planned(np.maximum(self.pausable, 0), per_region)
        plan += planned(
            np.maximum(self.portable.sum(1), 0)[:, None, :], everywhere[:, None, :]
        )
        flexible = self.fleet.pausable + self.fleet.portable
        flexible_usual = self.usual * flexible
        # Work that has not arrived yet will fill later hours at about the usual rate.
        unseen = flexible_usual * np.minimum(1, np.arange(HORIZON) / 12)[:, None]
        limit = self.fleet.capacity.sum(0) - self.usual * (1 - flexible)
        plan = np.minimum(plan + unseen, limit)
        old = getattr(self, "_plan", None) if round_index else None
        self._plan = plan if old is None else old + (plan - old) / (round_index + 1)
        return slot_costs(
            self.rule, load_hat - flexible_usual + self._plan, carbon_hat,
            self.grid.record, self.steepness,
        )


def simulate(
    grid: Grid,
    fleet: Fleet,
    rule: Rule,
    start: int,
    hours: int,
    *,
    warmup: int = 168,
    detail: bool = False,
    **options,
) -> Trace:
    """Run `hours` hours from `start`, after an unrecorded warm-up that fills the queues."""
    sim = Simulation(grid, fleet, rule, **options)
    if start - warmup < HORIZON or start + hours + HORIZON > len(grid.time):
        raise ValueError("run does not fit inside the dataset")
    r, n = len(grid.record), fleet.operators
    trace = Trace(
        start=start,
        firm=np.zeros((hours, r)), flexible=np.zeros((hours, r)), moved=np.zeros((hours, r, r)),
        waiting=np.zeros(hours), late=np.zeros(hours), bill=np.zeros((hours, n)),
        arrived=np.zeros(hours), expected=np.zeros((hours, HORIZON, r)),
        remembered=np.zeros((hours, HORIZON, r)), surprise=np.zeros((hours, r)),
    )
    if detail:
        trace.operator_load = np.zeros((hours, n, r))
        trace.choice = np.zeros((hours, n), int)
        trace.situation = np.zeros((hours, n), int)
    for t in range(start - warmup, start):
        sim.step(t)
    trace.extra["queued_before"] = float(sim.pausable.sum() + sim.portable.sum())
    for i in range(hours):
        s = sim.step(start + i)
        trace.firm[i] = s["firm"].sum(0)
        trace.flexible[i] = s["run"].sum(0)
        trace.moved[i] = s["moved"].sum(0)
        trace.waiting[i] = s["waiting"].sum()
        trace.late[i] = s["late"].sum()
        trace.bill[i] = s["bill"]
        trace.arrived[i] = s["arrived"]
        trace.expected[i] = s["expected"]
        trace.remembered[i] = s["remembered"]
        trace.surprise[i] = s["surprise"]
        if detail:
            trace.operator_load[i] = s["firm"] + s["run"]
            trace.choice[i] = s["choice"]
            trace.situation[i] = s["situation"]
    trace.extra["queued_after"] = float(sim.pausable.sum() + sim.portable.sum())
    return trace
