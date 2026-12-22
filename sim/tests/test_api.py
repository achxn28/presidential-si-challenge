import importlib.util
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from carbonmesh import payload
from carbonmesh.api import app

client = TestClient(app)
trained = pytest.mark.skipif(not payload.ready(), reason="companies not trained")


def test_meta_lists_nine_regions():
    body = client.get("/api/meta").json()
    assert len(body["regions"]) == 9
    assert {r["key"] for r in body["rules"]} >= {"none", "learned", "limited", "shared"}


@trained
def test_a_run_is_complete_repeatable_and_cacheable():
    ask = {"scenario": "spring", "rule": "calmest", "ai_gw": 45, "adoption": 0.5}
    a, b = (client.get("/api/runs", params=ask) for _ in range(2))
    assert a.json() == b.json()
    assert "s-maxage" in a.headers["cache-control"]
    body = a.json()
    assert len(body["time"]) == len(body["ai"]) == len(body["crowd"]) == len(body["flows"]) == 168
    assert body["metrics"]["energy_twh"] == pytest.approx(45 * 168 / 1000, rel=0.05)


@pytest.mark.parametrize(
    "bad", [{"scenario": "moon"}, {"ai_gw": 5000}, {"ai_gw": "nan"}, {"adoption": -1}, {"x": 1}]
)
def test_bad_runs_are_refused(bad):
    assert client.get("/api/runs", params=bad).status_code == 422


@trained
def test_a_plan_answers_with_three_options():
    body = client.post("/api/plans", json={}).json()
    assert set(body["plans"]) == {"now", "greenest", "learned"}
    assert len(body["time"]) == 24
    for plan in body["plans"].values():
        assert sum(map(sum, plan["gw"])) == pytest.approx(6, abs=0.1)


@trained
def test_an_impossible_job_is_explained():
    answer = client.post("/api/plans", json={"energy_gwh": 30, "deadline": 4})
    assert answer.status_code == 422
    assert "cannot finish" in answer.json()["detail"]


@pytest.mark.parametrize(
    "bad", [{"hour": 160}, {"home": "MARS"}, {"energy_gwh": 1e9}, {"sites": ["ERCO"] * 50}]
)
def test_bad_plans_are_refused(bad):
    assert client.post("/api/plans", json=bad).status_code == 422


def test_unknown_results_are_refused():
    assert client.get("/api/results/nope").status_code == 404
    assert client.get("/api/results/..%2F..%2FREADME").status_code == 404


@trained
@pytest.mark.parametrize("rule", ["learned", "limited"])
def test_learned_runs_report_decisions(rule):
    body = client.get("/api/runs", params={"rule": rule}).json()
    assert all(0 <= a < 12 for a in body["operators"][0]["action"])


@trained
def test_every_example_job_can_be_planned():
    meta = client.get("/api/meta").json()
    for job in meta["examples"]:
        ask = {k: v for k, v in job.items() if k not in ("key", "name")}
        for scenario, hour in meta["example_hour"].items():
            answer = client.post("/api/plans", json=ask | {"scenario": scenario, "hour": hour})
            assert answer.status_code == 200


def test_the_hosted_entry_point_serves_the_same_app():
    path = Path(__file__).resolve().parents[2] / "api" / "index.py"
    spec = importlib.util.spec_from_file_location("hosted", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    assert module.app is app
