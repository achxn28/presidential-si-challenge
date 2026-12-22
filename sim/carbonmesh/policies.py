"""The decision rules being compared. Every rule drives the same engine."""

from dataclasses import dataclass, replace


@dataclass(frozen=True)
class Rule:
    key: str
    name: str
    summary: str
    shifts: bool = True  # False: run everything on arrival, at home
    sharpness: float = 1.5  # how strongly work concentrates in the best-looking slot
    pace: float = 1.0  # most of a site's capacity that may be added or dropped per hour
    price_weight: float = 1.0
    carbon_weight: float = 20.0  # dollars per tonne of CO2
    # What to do about rivals: "ignore" them, "remember" their average, or "predict" them.
    crowd: str = "ignore"
    ramp_limit: float = 1.0  # set by the grid: most load change per hour, share of capacity
    learned: bool = False  # sharpness and pace come from a Q-table
    plan_rounds: int = 0  # >0: operators see each other's plans and react this many times


NONE = Rule("none", "No shifting", "Every job runs as soon as it arrives, where it arrived.", shifts=False)
GREENEST = Rule(
    "greenest", "Greenest grid",
    "Every company sends flexible work to the cleanest place and hour.",
    sharpness=60, price_weight=0, carbon_weight=1000,
)
CALMEST = Rule(
    "calmest", "Least-strained grid",
    "Every company sends flexible work where the forecast shows the most room.",
    sharpness=60,
)
FIXED = Rule(
    "fixed", "Best fixed rule",
    "One gentler setting for every company, tuned on the training year.",
    sharpness=5.0, pace=0.25, crowd="remember",
)
LEARNED = Rule(
    "learned", "CarbonMesh",
    "Each company predicts where rivals will go, and learns from its own bills how to respond.",
    crowd="predict", learned=True,
)
SHARED = Rule(
    "shared", "Shared plans",
    "A reference case: rivals show each other their plans and adjust.",
    sharpness=6, pace=0.25, crowd="remember", plan_rounds=12,
)

LIMITED = replace(
    LEARNED, key="limited", name="CarbonMesh + limit",
    summary="CarbonMesh, plus one grid rule. Shifted work may ramp by at most 12% of capacity an hour.",
    ramp_limit=0.12,
)

RULES = {r.key: r for r in (NONE, GREENEST, CALMEST, FIXED, LEARNED, SHARED)}
