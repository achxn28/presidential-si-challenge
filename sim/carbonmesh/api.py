"""HTTP backend.

    uvicorn carbonmesh.api:app --port 8000      interactive docs at /docs
"""

import json
from typing import Literal

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from pydantic import BaseModel, Field

from . import payload
from .experiments import EXPERIMENTS, RESULTS

app = FastAPI(
    title="CarbonMesh",
    description="Rival AI operators sharing the U.S. power grid. Same request, same answer.",
    version="0.1.0",
)
app.add_middleware(GZipMiddleware, minimum_size=2000)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["GET", "POST"],
    allow_headers=["content-type"],
)


class Run(BaseModel):
    """Settings for one simulated week."""

    scenario: Literal["winter", "summer", "spring"] = "winter"
    rule: Literal["none", "greenest", "calmest", "fixed", "learned", "shared"] = "calmest"
    ai_gw: float = Field(30, ge=10, le=90, description="Average new AI load, GW")
    adoption: float = Field(1, ge=0, le=1, description="Share of operators following the rule")
    flexible: float = Field(0.5, ge=0, le=0.8, description="Share of work that can wait")


@app.get("/api/health")
def health() -> dict:
    return {"ok": True, "trained": payload.ready()}


@app.get("/api/meta")
def meta() -> dict:
    return payload.meta()


@app.post("/api/runs")
def create_run(run: Run) -> dict:
    # Rounding keeps slider positions that look the same in the same cache entry.
    request = payload.RunRequest(
        run.scenario, run.rule, round(run.ai_gw, 1), round(run.adoption, 2), round(run.flexible, 2)
    )
    try:
        return payload.run(request)
    except FileNotFoundError as error:
        raise HTTPException(
            503, "No trained operators yet. Run: python -m carbonmesh.experiments base growth"
        ) from error


@app.get("/api/policy")
def policy() -> dict:
    if not payload.ready():
        raise HTTPException(503, "No trained operators yet.")
    return payload.policy()


@app.get("/api/results/{name}")
def results(name: str) -> dict:
    # Only known experiment names, so a request can never name an arbitrary file.
    if name not in EXPERIMENTS or not (path := RESULTS / f"{name}.json").exists():
        raise HTTPException(404, "No such result")
    return json.loads(path.read_text())
