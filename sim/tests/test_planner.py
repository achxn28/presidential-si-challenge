"""Advice for one job must respect its limits and never peek at the future."""

from dataclasses import replace

import numpy as np
import pytest

from carbonmesh import learn
from carbonmesh.fleet import make_fleet
from carbonmesh.grid import load
from carbonmesh.planner import Job, Moment, make_plans

T = 9000
JOB = Job(home=2, sites=(2, 3, 4, 5), energy_gwh=6.0, site_limit_gw=0.5, deadline=18)


def advise(job=JOB, real=1.0, seed=0):
    rng = np.random.default_rng(seed)
    grid, fleet = load(), make_fleet(0)
    agent = learn.Agent(
        rng.random((24, learn.STATES, len(learn.ACTIONS))),
        {"temptation": np.array([5.0, 20.0]), "crowd": np.array([0.0, 0.02])},
    )
    now = Moment(T, np.zeros((24, 9)), fleet.home.sum(0), real * grid.demand[T : T + 24])
    return make_plans(job, now, agent, fleet.home.sum(1))["plans"]


@pytest.mark.parametrize("seed", range(4))
def test_plans_do_all_the_work_within_every_limit(seed):
    for plan in advise(seed=seed).values():
        gw = plan["gw"]
        assert gw.sum() == pytest.approx(JOB.energy_gwh)
        assert gw.max() <= JOB.site_limit_gw + 1e-9
        assert gw.min() >= 0
        assert gw[JOB.deadline :].sum() == 0
        assert np.delete(gw, JOB.sites, axis=1).sum() == 0


def test_running_now_stays_home_and_starts_at_once():
    gw = advise()["now"]["gw"]
    assert gw[:12, JOB.home] == pytest.approx(0.5)
    assert gw.sum() == pytest.approx(gw[:, JOB.home].sum())


def test_plans_do_not_depend_on_what_happens_next():
    for a, b in zip(advise(real=1.0).values(), advise(real=1.3).values(), strict=True):
        np.testing.assert_array_equal(a["gw"], b["gw"])
        assert a["forecast_cost"] == b["forecast_cost"]
        assert a["real_cost"] != b["real_cost"]


@pytest.mark.parametrize("seed", range(4))
def test_advice_never_looks_worse_than_running_now(seed):
    plans = advise(seed=seed)
    assert plans["learned"]["forecast_cost"] <= plans["now"]["forecast_cost"]


def test_a_job_that_exactly_fills_its_time_runs_flat_out():
    job = replace(JOB, sites=(2,), energy_gwh=9.0)
    assert job.fits and not replace(job, energy_gwh=9.1).fits
    for plan in advise(job).values():
        assert plan["gw"][:18, 2] == pytest.approx(0.5)
