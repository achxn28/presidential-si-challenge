"""The crowd forecast: where will everyone else's flexible work show up?

Rivals keep their plans secret, but they all read the same public forecast. So each company can
ask what it would do in their place, and then check that guess against what really happened.

The model is a linear regression per region. Its inputs describe how attractive each hour looks
to anybody reading the public forecast, plus how far demand has been running above forecast.
It starts out as a plain average of past surprises and is corrected every day, forever, using
published demand only. Every company can compute it alone and gets the same answer.
"""

from dataclasses import dataclass, field

import numpy as np

from .fleet import HORIZON

INPUTS = (
    "constant",
    "usual surprise at this hour",
    "latest surprise",
    "latest surprise, fading",
    "pull of this slot, nationwide, gentle",
    "pull of this hour, within the region, gentle",
    "pull of this slot, nationwide, sharp",
    "pull of this hour, within the region, sharp",
    "same, after the usual surprise, nationwide, gentle",
    "same, after the usual surprise, regional, gentle",
    "same, after the usual surprise, nationwide, sharp",
    "same, after the usual surprise, regional, sharp",
)
GUESSES = (1.5, 5.0)  # how sharply a typical rival might chase the best slot
MEMORY = 0.3  # weight of the newest day in the usual surprise
HALF_LIFE = 24 * 60  # hours until evidence counts half as much
CAUTION = 300.0  # strength of the pull back toward the plain average
FADE = np.exp(-np.arange(HORIZON) / 3)[:, None]


@dataclass
class CrowdForecast:
    """State shared by nobody and computable by anybody: it is a function of public data."""

    usual: np.ndarray  # [24, r], average surprise by UTC hour
    latest: np.ndarray  # [r]
    gram: np.ndarray  # [r, k, k]
    moment: np.ndarray  # [r, k]
    weights: np.ndarray  # [r, k], what is added to the usual surprise
    inputs: list = field(default_factory=list)  # the last 24 hours of inputs, newest last
    hours: int = 0

    @classmethod
    def new(cls, regions: int) -> "CrowdForecast":
        k = len(INPUTS)
        return cls(
            np.zeros((24, regions)), np.zeros(regions), np.zeros((regions, k, k)),
            np.zeros((regions, k)), np.zeros((regions, k)),
        )

    def fresh(self) -> "CrowdForecast":
        """The same learned weights at the start of a new, unconnected stretch of time."""
        return CrowdForecast(
            self.usual.copy(), self.latest.copy(), self.gram.copy(), self.moment.copy(),
            self.weights.copy(),
        )

    def describe(self, clock, cost, cost_with_usual, capacity, average) -> np.ndarray:
        """Inputs for the next 24 hours, [tau, r, k]. Costs are what the public forecast implies."""
        usual = self.usual[clock]
        shape = usual.shape
        columns = [
            np.ones(shape), usual, np.broadcast_to(self.latest, shape), self.latest * FADE
        ]
        for c in (cost, cost_with_usual):
            for sharpness in GUESSES:
                slot = capacity * np.exp(-sharpness / 30 * (c - c.min()))
                hour = np.exp(-sharpness / 30 * (c - c.min(0)))
                columns += [slot / slot.mean() * average.mean(), hour / hour.mean(0) * average]
        return np.stack(columns, -1)

    def predict(self, x: np.ndarray, limit: np.ndarray) -> np.ndarray:
        """Expected gap between real demand and the public forecast, [tau, r], in GW.

        The correction to the usual surprise can never exceed what the data centers could draw.
        """
        return x[..., 1] + np.clip(np.einsum("trk,rk->tr", x, self.weights), -limit, limit)

    def learn(self, x: np.ndarray, clock: int, surprise: np.ndarray) -> None:
        """Compare every guess made about this hour, 0 to 23 hours ago, with what happened."""
        self.inputs = [*self.inputs[-(HORIZON - 1):], x]
        made = np.stack([past[lead] for lead, past in enumerate(reversed(self.inputs))])
        error = surprise - made[..., 1]
        keep = 0.5 ** (1 / HALF_LIFE)
        self.gram = keep * self.gram + np.einsum("lri,lrj->rij", made, made)
        self.moment = keep * self.moment + np.einsum("lri,lr->ri", made, error)
        self.usual[clock] += MEMORY * (surprise - self.usual[clock])
        self.latest = surprise
        self.hours += 1
        if self.hours % 24 == 0:
            self.refit()

    def refit(self) -> None:
        """Ridge regression on scaled inputs."""
        size = np.sqrt(np.einsum("rii->ri", self.gram)) + 1e-9
        scaled = self.gram / size[:, :, None] / size[:, None, :]
        total = self.gram[:, 0, 0]  # how many comparisons so far, after fading
        ridge = (CAUTION / np.maximum(total, 1))[:, None, None] * np.eye(len(INPUTS))
        solved = np.linalg.solve(scaled + ridge + 1e-4 * np.eye(len(INPUTS)),
                                 (self.moment / size)[..., None])
        self.weights = solved[..., 0] / size
