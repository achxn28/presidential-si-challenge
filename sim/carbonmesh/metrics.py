"""Turn a trace into the handful of numbers we report."""

import numpy as np

from .engine import Trace
from .grid import Grid

STRAINED = 0.90  # share of record load above which a grid counts as strained


def summarize(grid: Grid, trace: Trace) -> dict[str, float]:
    span = slice(trace.start, trace.start + len(trace.firm))
    ai = trace.ai
    load = grid.demand[span] + ai
    swings = np.abs(np.diff(ai, axis=0))
    energy = ai.sum()
    co2 = (ai * grid.carbon[span]).sum()
    return {
        "added_peak_gw": float(np.maximum(load.max(0) - grid.record, 0).sum()),
        "strain_gwh": float(np.maximum(load - STRAINED * grid.record, 0).sum()),
        "worst_swing_gw": float(swings.max()),
        "typical_swing_gw": float(swings.sum(1).mean()),
        "co2_kt": float(co2),
        "co2_kg_per_mwh": float(1000 * co2 / energy),
        "late_percent": float(100 * trace.late.sum() / max(trace.arrived.sum(), 1e-9)),
        "moved_percent": float(100 * trace.moved.sum() / energy),
        "bill_per_mwh": float(trace.bill.sum() / max(trace.flexible.sum(), 1e-9)),
        "energy_twh": float(energy / 1000),
    }
