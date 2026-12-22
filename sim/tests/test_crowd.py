"""The crowd forecast must beat simple memory where there is something to learn, and never cheat."""

from dataclasses import replace

import numpy as np
import pytest

from carbonmesh import grid as G
from carbonmesh import learn
from carbonmesh.crowd import INPUTS, CrowdForecast
from carbonmesh.engine import Simulation, simulate
from carbonmesh.fleet import make_fleet
from carbonmesh.policies import FIXED

RULE = replace(FIXED, crowd="predict", sharpness=1.5, pace=0.08)
CROWDED = 90.0


@pytest.fixture(scope="module")
def grid():
    return G.load()


@pytest.fixture(scope="module")
def experienced(grid):
    """A forecast that has lived through six weeks of year one."""
    sim = Simulation(grid, make_fleet(0, ai_gw=CROWDED), RULE)
    for t in range(400, 400 + 1008):
        sim.step(t)
    return sim.crowd


def test_starts_as_plain_memory():
    crowd = CrowdForecast.new(9)
    x = np.random.default_rng(0).random((24, 9, len(INPUTS)))
    np.testing.assert_array_equal(crowd.predict(x, np.full(9, 5.0)), x[..., 1])


def test_beats_memory_and_the_public_forecast_on_unseen_weeks(grid, experienced):
    t = simulate(grid, make_fleet(0, ai_gw=CROWDED), RULE, 9500, 672, crowd=experienced)
    error = {"public": [], "memory": [], "crowd": []}
    for lead in range(24):
        real = t.surprise[lead:]
        error["public"].append(np.abs(real).mean())
        error["memory"].append(np.abs(real - t.remembered[: len(real), lead]).mean())
        error["crowd"].append(np.abs(real - t.expected[: len(real), lead]).mean())
    public, memory, crowd = (np.mean(v) for v in error.values())
    assert crowd < 0.97 * memory
    assert crowd < 0.6 * public


def test_a_guess_never_uses_what_happens_later(grid, experienced):
    now, fleet = 6000, make_fleet(0, ai_gw=CROWDED)
    demand = grid.demand.copy()
    demand[now:] *= 1.4
    guesses = []
    for g in (grid, replace(grid, demand=demand)):
        sim = Simulation(g, fleet, RULE, crowd=experienced)
        for t in range(now - 48, now):
            sim.step(t)
        guesses.append(sim.expected_crowd(now))
    np.testing.assert_array_equal(*guesses)


def test_correction_is_bounded_by_what_data_centers_can_draw(experienced):
    x = np.full((24, 9, len(INPUTS)), 1e6)
    limit = np.arange(1.0, 10.0)
    correction = experienced.predict(x, limit) - x[..., 1]
    assert (np.abs(correction) <= limit + 1e-6).all()


def test_starting_again_does_not_change_the_original(grid, experienced):
    before = experienced.weights.copy()
    simulate(grid, make_fleet(0, ai_gw=CROWDED), RULE, 3000, 48, crowd=experienced)
    np.testing.assert_array_equal(before, experienced.weights)


def test_growth_keeps_queued_work_and_scales_sites(grid):
    sim = Simulation(grid, make_fleet(0), RULE)
    for t in range(3000, 3030):
        sim.step(t)
    queued, capacity = sim.portable.sum(), sim.fleet.capacity.sum()
    sim.grow(1.5)
    assert sim.portable.sum() == queued
    assert sim.fleet.capacity.sum() == pytest.approx(1.5 * capacity)
    assert sim.usual.sum() == pytest.approx(45)


def test_ramp_limit_slows_planned_changes(grid):
    swings = [
        np.abs(np.diff(simulate(grid, make_fleet(0), replace(RULE, sharpness=60.0, pace=1.0),
                                3000, 168, ramp_limit=x).ai, axis=0)).max()
        for x in (1.0, 0.08)
    ]
    assert swings[1] < 0.6 * swings[0]


def test_companies_keep_learning_while_load_grows(grid):
    """Tables keep changing after training, and the what-if copies grow with the real fleet."""
    agent, _ = learn.train(grid, make_fleet(0), [(400, 736)])
    learner = learn.Learner(grid, make_fleet(0), agent)
    before = agent.q.copy()
    for t in range(9000, 9048):
        if t == 9024:
            learner.grow(1.5)
        learner.step(t)
    assert np.abs(agent.q - before).max() > 0
    twelve = len(learn.ACTIONS)
    np.testing.assert_allclose(
        learner.what_if.fleet.capacity[::twelve], learner.real.fleet.capacity)
