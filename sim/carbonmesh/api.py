"""HTTP backend.

    uvicorn carbonmesh.api:app --port 8000      interactive docs at /api/docs

Every answer depends only on the request, so runs can be cached at the network edge and the
server keeps no state. Nothing a visitor types is stored or logged by this code.
"""

import json
from typing import Annotated, Literal

from fastapi import FastAPI, HTTPException, Query, Response
from fastapi.middleware.gzip import GZipMiddleware
from pydantic import BaseModel, ConfigDict, Field

from . import payload
from .experiments import EXPERIMENTS, RESULTS
from .grid import KEYS

app = FastAPI(
    title="CarbonMesh",
    description="Rival AI companies sharing the U.S. power grid. Same request, same answer.",
    version="0.2.0",
    docs_url="/api/docs",
    redoc_url=None,
    openapi_url="/api/openapi.json",
)
app.add_middleware(GZipMiddleware, minimum_size=2000)

Scenario = Literal["winter", "summer", "spring"]
Strategy = Literal["none", "greenest", "calmest", "fixed", "learned", "limited", "shared"]
Region = Literal[tuple(KEYS)]
CACHE = "public, max-age=3600, s-maxage=31536000"  # a new deployment clears the edge cache


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class Run(Strict):
    """Settings for one simulated week."""

    scenario: Scenario = "winter"
    rule: Strategy = "learned"
    ai_gw: float = Field(30, ge=10, le=90, description="Average new AI load, GW")
    adoption: float = Field(1, ge=0, le=1, description="Share of companies using the strategy")
    flexible: float = Field(0.5, ge=0, le=0.8, description="Share of work that can wait")


class Plan(Strict):
    """One job for one company, at one hour of a replayed week."""

    scenario: Scenario = "winter"
    hour: int = Field(41, ge=0, le=144, description="Hours into the week")
    home: Region = Field("ERCO", description="Where the work is now")
    sites: list[Region] = Field(["ERCO", "SWPP", "MISO", "PJM"], max_length=len(KEYS))
    energy_gwh: float = Field(6, ge=0.1, le=60)
    site_limit_gw: float = Field(0.5, ge=0.05, le=5, description="Most power at one site")
    deadline: int = Field(24, ge=1, le=24, description="Hours until it must be done")
    ai_gw: float = Field(30, ge=10, le=90)


def _need_training() -> None:
    if not payload.ready():
        raise HTTPException(503, "No trained companies yet. Run: python -m carbonmesh.experiments")


@app.get("/api/health")
def health() -> dict:
    return {"ok": True, "trained": payload.ready()}


@app.get("/api/meta")
def meta() -> dict:
    return payload.meta()


@app.get("/api/runs")
def get_run(run: Annotated[Run, Query()], response: Response) -> dict:
    """Simulate one week hour by hour: 24 companies, nine grids, one strategy."""
    _need_training()
    response.headers["Cache-Control"] = CACHE
    # Rounding keeps slider positions that look the same in the same cache entry.
    return payload.run(payload.RunRequest(
        run.scenario, run.rule, round(run.ai_gw, 1), round(run.adoption, 2), round(run.flexible, 2)
    ))


@app.post("/api/plans")
def make_plan(plan: Plan) -> dict:
    """Say when and where one job should run, then check the advice against what happened."""
    _need_training()
    try:
        return payload.plan(payload.PlanRequest(**plan.model_dump() | {"sites": tuple(plan.sites)}))
    except ValueError as error:
        raise HTTPException(422, str(error)) from error


@app.get("/api/policy")
def policy() -> dict:
    """What the featured companies learned."""
    _need_training()
    return payload.policy()


@app.get("/api/results/{name}")
def results(name: str) -> dict:
    """One finished experiment."""
    # Only known experiment names, so a request can never name an arbitrary file.
    if name not in EXPERIMENTS or not (path := RESULTS / f"{name}.json").exists():
        raise HTTPException(404, "No such result")
    return json.loads(path.read_text())
