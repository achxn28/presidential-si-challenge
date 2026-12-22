"""Independent tabular Q-learning: one table per operator, trained on year one.

    python -m carbonmesh.experiments base          train the fleets used in the experiments
"""

from dataclasses import dataclass
from pathlib import Path

import numpy as np

from .engine import Observation, Simulation
from .fleet import Fleet
from .grid import TRAIN, Grid
from .policies import LEARNED, Rule

SHARPNESS = np.array([0.5, 1.5, 5.0, 60.0])
PACE = np.array([0.08, 0.25, 1.0])
ACTIONS = [(s, p) for s in range(len(SHARPNESS)) for p in range(len(PACE))]
SHAPE = (3, 3, 4)  # temptation, crowd, time of day
STATES = int(np.prod(SHAPE))
DISCOUNT = 0.97  # looks about 33 hours ahead, longer than any deadline
PRIOR = 20.0  # visits before a situation's own evidence outweighs the overall average

FEATURES = {
    "temptation": ["little to gain", "some gain", "large gain"],
    "crowd": ["uncrowded", "somewhat crowded", "crowded"],
    "time": ["night", "morning", "afternoon", "evening"],
}


@dataclass
class Agent:
    """A set of Q-tables, plus the thresholds that turn observations into states."""

    q: np.ndarray  # [operator, state, action], higher is better
    cuts: dict[str, np.ndarray]  # two thresholds per feature
    explore: float = 0.0
    rng: np.random.Generator | None = None
    ignore: tuple[str, ...] = ()  # features hidden from the agent (ablations)

    def situation(self, seen: Observation) -> np.ndarray:
        def bin_of(name, value):
            return 0 if name in self.ignore else np.searchsorted(self.cuts[name], value)

        local_hour = (seen.hour_utc - 6) % 24  # U.S. Central, the middle of the country
        time = 0 if "time" in self.ignore else local_hour // 6
        return (
            np.zeros(len(self.q), int)
            + np.ravel_multi_index(
                np.broadcast_arrays(
                    bin_of("temptation", seen.home_cost - seen.best_cost),
                    bin_of("crowd", seen.best_crowd),
                    time,
                ),
                SHAPE,
            )
        )

    def decide(self, situation: np.ndarray):
        n = np.arange(len(situation))
        action = self.q[n, situation].argmax(1)
        if self.explore:
            random = self.rng.random(len(n)) < self.explore
            action = np.where(random, self.rng.integers(0, len(ACTIONS), len(n)), action)
        s, p = np.divmod(action, len(PACE))
        return action, SHARPNESS[s], PACE[p]


class Recorder(Agent):
    """Acts at random and remembers what it saw, to place the thresholds."""

    def situation(self, seen: Observation) -> np.ndarray:
        self.seen.append((seen.home_cost - seen.best_cost, seen.best_crowd))
        return super().situation(seen)


def find_cuts(grid: Grid, fleet: Fleet, start: int, hours: int, seed: int, rule: Rule) -> dict:
    n = fleet.operators
    cuts = {k: np.array([0.0, 1.0]) for k in ("temptation", "crowd")}
    probe = Recorder(
        np.zeros((n, STATES, len(ACTIONS))), cuts, 1.0, np.random.default_rng(seed)
    )
    probe.seen = []
    sim = Simulation(grid, fleet, rule, agent=probe, seed=seed)
    # Sample across the whole year, not just its first weeks.
    for t in range(start, start + hours, 7):
        sim.step(t)
    seen = np.array(probe.seen[24:])
    return {
        k: np.quantile(seen[:, i], [1 / 3, 2 / 3])
        for i, k in enumerate(("temptation", "crowd"))
    }


class Replay(Agent):
    """Plays one fixed action per row. Used for the what-if copies during training."""

    def __init__(self, cuts, actions, ignore=()):
        super().__init__(np.empty((len(actions), 0)), cuts, ignore=ignore)
        self.actions = actions

    def decide(self, situation):
        s, p = np.divmod(self.actions, len(PACE))
        return self.actions, SHARPNESS[s], PACE[p]


def train(
    grid: Grid,
    fleet: Fleet,
    blocks: list[tuple[int, int]],
    *,
    seed: int = 0,
    rule: Rule = LEARNED,
    ignore: tuple[str, ...] = (),
    **options,
) -> tuple[Agent, np.ndarray]:
    """Train every operator at once. Returns the agent and its weekly learning curve.

    Learning from raw bills fails here: weather moves a bill far more than any one decision
    does. So each operator privately replays every hour twelve ways. Each replay keeps its own
    queue, sees the same weather, and is billed at the price that would have resulted had only
    that operator acted differently. This uses the operator's own records plus published
    demand, so nothing is shared between rivals, and nobody experiments on the real grid.

    Every operator starts out as a stampeder: the sharpest action at full pace.
    """
    n, k = fleet.operators, len(ACTIONS)
    cuts = find_cuts(grid, fleet, blocks[0][0], blocks[-1][1] - blocks[0][0], seed, rule)
    agent = Agent(np.zeros((n, STATES, k)), cuts, ignore=ignore)
    values = np.zeros_like(agent.q)
    visits = np.zeros_like(agent.q)
    overall = np.zeros((n, k))  # each action's average value, whatever the situation
    overall[:, -1] = 1e-6
    agent.q[:] = overall[:, None]

    owner = np.repeat(np.arange(n), k)
    action = np.tile(np.arange(k), n)
    copies = Fleet(
        fleet.home[owner], fleet.capacity[owner], fleet.sites[owner], fleet.pausable, fleet.portable
    )
    arriving = copies.flexible_home
    scale = arriving * 100  # rewards are in units of $100 per average flexible MWh
    curve = []
    for start, end in blocks:
        real = Simulation(grid, fleet, rule, agent=agent, seed=seed, **options)
        what_if = Simulation(
            grid, copies, rule, agent=Replay(cuts, action, ignore), seed=seed, **options
        )
        what_if.usual, what_if.crowd = real.usual, real.crowd  # same public information
        last, spent = None, 0.0
        for t in range(start, end):
            queued = what_if.pausable.sum((1, 2)) + what_if.portable.sum((1, 2))
            tried, done = what_if.act(t), real.act(t)
            load = grid.demand[t] + (done["firm"] + done["run"]).sum(0)
            tried = what_if.settle(t, tried, load - done["run"][owner] + tried["run"])
            spent += real.settle(t, done, load)["bill"].sum()
            state = tried["situation"]
            if last is not None:
                s, reward = last
                target = reward + DISCOUNT * agent.q[owner, state].max(1)
                visits[owner, s, action] += 1
                rate = np.maximum(0.01, visits[owner, s, action] ** -0.6)
                values[owner, s, action] += rate * (target - values[owner, s, action])
                overall[owner, action] += 0.01 * (target - overall[owner, action])
                # Rarely seen situations lean on the action's overall value.
                trust = visits / (visits + PRIOR)
                agent.q = trust * values + (1 - trust) * overall[:, None]
            # Potential-based shaping: queued work is a debt, valued at the usual price, so
            # postponing work is not mistaken for saving money.
            before, after = tried["reference"]
            debt = DISCOUNT * tried["waiting"] * after - (queued + arriving) * before
            last = (state, -(tried["bill"] + debt) / scale)
        curve.append(spent / (fleet.flexible_home.sum() * (end - start)))
    return agent, np.array(curve)


def training_blocks(grid: Grid, days: int = 7, every: int = 2) -> list[tuple[int, int]]:
    """Week-long blocks spread over the training year."""
    first, last = (grid.index(x) for x in TRAIN)
    size = 24 * days
    return [(t, t + size) for t in range(first, last - size, size * every)]


def save(path: Path, agent: Agent, curve: np.ndarray) -> None:
    np.savez_compressed(
        path, q=agent.q.astype(np.float32), curve=curve, **agent.cuts
    )


def restore(path: Path) -> Agent:
    z = np.load(path)
    return Agent(z["q"].astype(float), {k: z[k] for k in ("temptation", "crowd")})
