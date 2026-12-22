"""The private world: rival operators, their sites and their work."""

from dataclasses import dataclass

import numpy as np

from .grid import AI_SHARE

HORIZON = 24  # hours an operator can look ahead
DEADLINES = (4, 8, 12, 24)  # flexible work is split evenly between these


@dataclass(frozen=True)
class Fleet:
    home: np.ndarray  # GW, average work arriving at each site [operator, region]
    capacity: np.ndarray  # GW, most each site can draw
    sites: np.ndarray  # bool, where each operator is present
    pausable: float  # share of work that can wait but not move
    portable: float  # share of work that can wait and move

    @property
    def operators(self) -> int:
        return len(self.home)

    @property
    def flexible_home(self) -> np.ndarray:
        """Average flexible work per operator, GW."""
        return self.home.sum(1) * (self.pausable + self.portable)


def make_fleet(
    seed: int = 0,
    operators: int = 24,
    ai_gw: float = 30.0,
    pausable: float = 0.25,
    portable: float = 0.25,
    utilization: float = 0.65,
) -> Fleet:
    """Random operators whose sites add up to the assumed regional distribution of AI load.

    Sizes follow a power law: a few giants, many small firms.
    """
    rng = np.random.default_rng(seed)
    size = np.arange(1, operators + 1) ** -0.8
    size /= size.sum()
    pull = AI_SHARE**0.6 / (AI_SHARE**0.6).sum()
    sites = np.zeros((operators, len(AI_SHARE)), bool)
    for n in range(operators):
        sites[n, rng.choice(len(AI_SHARE), rng.integers(3, 8), replace=False, p=pull)] = True
    # Alternate row and column scaling until both totals match (iterative proportional fitting).
    home = sites * size[:, None] * AI_SHARE
    for _ in range(300):
        home *= AI_SHARE / np.maximum(home.sum(0), 1e-12)
        home *= (size / home.sum(1))[:, None]
    home *= ai_gw / home.sum()
    return Fleet(home, home / utilization, sites, pausable, portable)


def activity(hour_utc: np.ndarray | int) -> np.ndarray | float:
    """Daily rhythm of arriving work: 12% above average in the U.S. afternoon."""
    return 1 + 0.12 * np.cos(2 * np.pi * (np.asarray(hour_utc) - 21) / 24)
