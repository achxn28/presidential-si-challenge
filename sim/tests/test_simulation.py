"""The promises made in docs/DESIGN.md section 10."""

from dataclasses import replace

import numpy as np
import pytest

from carbonmesh import grid as G
from carbonmesh import learn
from carbonmesh.engine import Simulation, simulate
from carbonmesh.fleet import make_fleet
from carbonmesh.grid import Grid, price
from carbonmesh.metrics import summarize
from carbonmesh.policies import CALMEST, FIXED, LEARNED, NONE, RULES

START = 5000


@pytest.fixture(scope="module")
def grid():
    return G.load()


def random_agent(n=24, seed=0):
    rng = np.random.default_rng(seed)
    cuts = {"temptation": np.array([5.0, 20.0]), "crowd": np.array([0.0, 0.02])}
    return learn.Agent(rng.random((n, learn.STATES, len(learn.ACTIONS))), cuts)


def agent_for(rule):
    return random_agent() if rule.learned else None


@pytest.mark.parametrize("key", RULES)
def test_energy_is_conserved(grid, key):
    rule = RULES[key]
    t = simulate(grid, make_fleet(0), rule, START, 72, warmup=48, agent=agent_for(rule))
    supplied = t.extra["queued_before"] + t.arrived.sum()
    assert supplied == pytest.approx(t.ai.sum() + t.extra["queued_after"], rel=1e-10)


@pytest.mark.parametrize("key", RULES)
def test_sites_never_exceed_capacity_or_footprint(grid, key):
    rule, fleet = RULES[key], make_fleet(3, ai_gw=60)
    sim = Simulation(grid, fleet, rule, agent=agent_for(rule))
    for t in range(START, START + 60):
        out = sim.step(t)
        load = out["firm"] + out["run"]
        assert (load <= fleet.capacity + 1e-9).all()
        assert load[~fleet.sites].max() == 0
        assert out["run"].min() >= -1e-12
        assert min(sim.pausable.min(), sim.portable.min()) >= -1e-9


def test_same_seed_same_result(grid):
    a, b = (simulate(grid, make_fleet(5), FIXED, START, 48, seed=2).flexible for _ in range(2))
    np.testing.assert_allclose(a, b, atol=1e-9)


@pytest.mark.parametrize("rule", [CALMEST, FIXED, LEARNED], ids=lambda r: r.key)
def test_operators_cannot_see_each_others_queues(grid, rule):
    """Give one operator urgent extra work. It must react; nobody else may, that hour."""
    sims = [Simulation(grid, make_fleet(0), rule, agent=agent_for(rule)) for _ in range(2)]
    for s in sims:
        for t in range(START, START + 30):
            s.step(t)
    fleet = sims[0].fleet
    spare = np.array([(fleet.capacity - fleet.home).sum(1), -sims[0].previous.sum(1)]).sum(0)
    who = int(spare.argmax())  # someone with room to react
    sims[1].portable[who, :, 0] += 0.05 * fleet.sites[who]
    plain, changed = (s.act(START + 30) for s in sims)
    difference = np.abs(plain["run"] - changed["run"]).max(1)
    assert difference[who] > 0.01
    assert np.delete(difference, who).max() < 1e-9


@pytest.mark.parametrize("key", ["greenest", "calmest", "fixed", "learned", "shared"])
def test_decisions_never_use_future_outcomes(grid, key):
    """Scramble everything that has not happened yet. This hour's decision must not change."""
    rng, rule, now = np.random.default_rng(0), RULES[key], START + 30
    demand, carbon = grid.demand.copy(), grid.carbon.copy()
    demand[now:] *= rng.uniform(0.5, 1.5, demand[now:].shape)
    carbon[now:] *= rng.uniform(0.5, 1.5, carbon[now:].shape)
    acted = []
    for g in (grid, replace(grid, demand=demand, carbon=carbon)):
        sim = Simulation(g, make_fleet(0), rule, agent=agent_for(rule))
        for t in range(START, now):
            sim.step(t)
        acted.append(sim.act(now)["run"])
    np.testing.assert_allclose(*acted, atol=1e-9)


def test_adoption_zero_equals_no_shifting(grid):
    a = simulate(grid, make_fleet(0), CALMEST, START, 48, adoption=0.0)
    b = simulate(grid, make_fleet(0), NONE, START, 48)
    assert np.allclose(a.ai, b.ai)


def test_price_curve():
    assert price(np.array([0.0, 0.75])) == pytest.approx([30, 30])
    assert price(np.array(1.0)) == pytest.approx(390)


def test_metrics_by_hand():
    """Two hours, nine regions, only region 0 matters."""
    record = np.full(9, 100.0)
    demand = np.zeros((2, 9))
    demand[:, 0] = [85, 99]
    g = Grid(np.arange(2) * 3600, demand, demand, np.full((2, 9), 0.5), record)
    t = simulate(G.load(), make_fleet(0), NONE, START, 2)
    t.start = 0
    t.firm[:] = 0
    t.flexible[:] = 0
    t.flexible[:, 0] = [10, 4]
    m = summarize(g, t)
    assert m["added_peak_gw"] == pytest.approx(3)  # 99 + 4 against a record of 100
    assert m["strain_gwh"] == pytest.approx(5 + 13)  # above 90: 95 and 103
    assert m["worst_swing_gw"] == pytest.approx(6)
    assert m["co2_kt"] == pytest.approx(7)


def test_sharp_rules_do_not_underflow(grid):
    """With a very sharp rule, naive exponentials hit zero and work silently waits too long."""
    rule = replace(CALMEST, sharpness=2000.0)
    t = simulate(grid, make_fleet(0), rule, START, 72)
    assert np.isfinite(t.ai).all()
    assert t.late.sum() / t.arrived.sum() < 0.02


def test_learning_leaves_the_stampede():
    """Operators start out stampeding. After training, unseen weeks must cost them less."""
    g, fleet = G.load(), make_fleet(0, operators=6)
    agent, _ = learn.train(g, fleet, [(400, 736)] * 2)
    start = replace(agent, q=np.zeros_like(agent.q))
    start.q[:, :, -1] = 1
    before, after = (
        summarize(g, simulate(g, fleet, LEARNED, 1200, 336, agent=a)) for a in (start, agent)
    )
    assert after["bill_per_mwh"] < 0.97 * before["bill_per_mwh"]
    assert after["typical_swing_gw"] < 0.8 * before["typical_swing_gw"]


def test_learning_responds_to_a_swing_charge():
    g, fleet = G.load(), make_fleet(0, operators=6)
    typical = []
    for charge in (0.0, 200.0):
        agent, _ = learn.train(g, fleet, [(400, 736)] * 2, swing_cost=charge)
        typical.append(
            summarize(g, simulate(g, fleet, LEARNED, 800, 168, agent=agent))["typical_swing_gw"]
        )
    assert typical[1] < typical[0]
