import pytest
from fastapi.testclient import TestClient

from carbonmesh import payload
from carbonmesh.api import app

client = TestClient(app)


def test_meta_lists_nine_regions():
    body = client.get("/api/meta").json()
    assert len(body["regions"]) == 9
    assert {r["key"] for r in body["rules"]} >= {"none", "learned", "shared"}


def test_a_run_is_complete_and_repeatable():
    ask = {"scenario": "spring", "rule": "calmest", "ai_gw": 45, "adoption": 0.5}
    a, b = (client.post("/api/runs", json=ask).json() for _ in range(2))
    assert a == b
    assert len(a["time"]) == len(a["ai"]) == len(a["flows"]) == 168
    assert a["metrics"]["energy_twh"] == pytest.approx(45 * 168 / 1000, rel=0.05)


@pytest.mark.parametrize("bad", [{"scenario": "moon"}, {"ai_gw": 5000}, {"adoption": -1}])
def test_bad_requests_are_refused(bad):
    assert client.post("/api/runs", json=bad).status_code == 422


def test_unknown_results_are_refused():
    assert client.get("/api/results/nope").status_code == 404
    assert client.get("/api/results/..%2F..%2FREADME").status_code == 404


@pytest.mark.skipif(not payload.ready(), reason="operators not trained")
def test_learned_run_reports_decisions():
    body = client.post("/api/runs", json={"rule": "learned"}).json()
    assert all(0 <= a < 12 for a in body["operators"][0]["action"])
