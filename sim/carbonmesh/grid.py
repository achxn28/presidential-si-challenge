"""The public world: nine U.S. grids, their records, scarcity price and scenarios."""

from dataclasses import dataclass
from datetime import UTC, datetime
from functools import lru_cache
from pathlib import Path

import numpy as np

DATA = Path(__file__).resolve().parents[2] / "data" / "processed" / "grid.npz"


@dataclass(frozen=True)
class Region:
    key: str
    name: str
    operator: str
    states: tuple[str, ...]  # approximate footprint, for drawing only
    ai_share: float  # assumed share of new AI load


REGIONS = (
    Region("CISO", "California", "California ISO", ("CA",), 0.07),
    Region("BPAT", "Northwest", "Bonneville Power", ("WA", "OR", "ID"), 0.06),
    Region("ERCO", "Texas", "ERCOT", ("TX",), 0.20),
    Region("SWPP", "Central Plains", "Southwest Power Pool", ("ND", "SD", "NE", "KS", "OK"), 0.07),
    Region(
        "MISO", "Midwest", "Midcontinent ISO",
        ("MN", "WI", "IA", "IL", "MI", "IN", "MO", "AR", "LA", "MS"), 0.14,
    ),
    Region("PJM", "Mid-Atlantic", "PJM", ("PA", "NJ", "MD", "DE", "DC", "VA", "WV", "OH"), 0.26),
    Region("SOCO", "Southeast", "Southern Company", ("GA", "AL"), 0.11),
    Region("NYIS", "New York", "New York ISO", ("NY",), 0.05),
    Region("ISNE", "New England", "ISO New England", ("CT", "MA", "ME", "NH", "RI", "VT"), 0.04),
)
KEYS = [r.key for r in REGIONS]
AI_SHARE = np.array([r.ai_share for r in REGIONS])

BASE_PRICE = 30.0  # dollars per MWh when a grid is relaxed
KNEE = 0.75  # share of record load where scarcity starts
STEEPNESS = 12.0


def price(stress: np.ndarray, steepness: float = STEEPNESS) -> np.ndarray:
    """Stylized scarcity price. `stress` is load divided by the region's record load."""
    return BASE_PRICE * (1 + steepness * (np.maximum(0.0, stress - KNEE) / (1 - KNEE)) ** 2)


@dataclass(frozen=True)
class Grid:
    time: np.ndarray  # epoch seconds, end of hour, UTC
    demand: np.ndarray  # GW, [hour, region], everyone except our new AI load
    forecast: np.ndarray  # GW, day-ahead forecast published by each grid
    carbon: np.ndarray  # tonnes CO2 per MWh
    record: np.ndarray  # GW, highest demand in the dataset

    def index(self, iso: str) -> int:
        stamp = datetime.fromisoformat(iso).replace(tzinfo=UTC).timestamp()
        return int(np.searchsorted(self.time, stamp))


@lru_cache(maxsize=1)
def load() -> Grid:
    z = np.load(DATA)
    demand = z["demand"].astype(float)
    return Grid(
        z["time"], demand, z["forecast"].astype(float), z["carbon"].astype(float), demand.max(0)
    )


# Year one trains and tunes. Year two is only ever used to report results.
TRAIN = ("2024-07-10T00:00", "2025-07-01T00:00")
TEST = ("2025-07-08T00:00", "2026-06-29T00:00")


@dataclass(frozen=True)
class Scenario:
    key: str
    name: str
    start: str
    hours: int
    summary: str


# Start times are 05:00 UTC, which is midnight Eastern in winter.
SCENARIOS = (
    Scenario("winter", "Winter storm", "2026-01-23T05:00", 168,
             "January 2026. Cold pushes the South and Mid-Atlantic toward record demand."),
    Scenario("summer", "Summer heat", "2025-07-24T05:00", 168,
             "July 2025. Air conditioning loads several grids at once."),
    Scenario("spring", "Mild spring", "2026-04-13T05:00", 168,
             "April 2026. Plenty of room everywhere, so any strain is self-inflicted."),
)
