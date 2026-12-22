"""Turn raw EIA-930 files into the compact two-year dataset the simulation uses.

    python -m carbonmesh.data

Raw files (about 190 MB, not in git) come from
https://www.eia.gov/electricity/gridmonitor/sixMonthFiles/EIA930_BALANCE_<period>.csv
"""

from pathlib import Path

import numpy as np
import polars as pl

from .grid import KEYS

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "raw"
OUT = ROOT / "data" / "processed" / "grid.npz"
PERIODS = ["2024_Jul_Dec", "2025_Jan_Jun", "2025_Jul_Dec", "2026_Jan_Jun"]

# Tonnes of CO2 per MWh generated. EIA FAQ 74 (2023): coal 2.31, natural gas 0.96,
# petroleum 2.46 pounds per kWh. Other fuels are counted as zero at the point of generation.
LB_PER_KWH_TO_T_PER_MWH = 0.45359237
EMISSIONS = {
    "Coal": 2.31 * LB_PER_KWH_TO_T_PER_MWH,
    "Natural Gas": 0.96 * LB_PER_KWH_TO_T_PER_MWH,
    "All Petroleum Products": 2.46 * LB_PER_KWH_TO_T_PER_MWH,
}


def _number(column: str) -> pl.Expr:
    return pl.col(column).str.replace_all(",", "").cast(pl.Float64, strict=False)


def _emission_factor(column: str) -> float:
    return next((v for fuel, v in EMISSIONS.items() if f"from {fuel} (" in column), 0.0)


def repair(series: np.ndarray) -> tuple[np.ndarray, int]:
    """Replace missing and physically implausible hours by linear interpolation.

    EIA-930 contains a few reporting glitches, such as zero demand for all of New York.
    Anything below 35% or above 300% of the median is treated as missing.
    """
    x = series.astype(float).copy()
    median = np.nanmedian(x)
    with np.errstate(invalid="ignore"):
        x[(x < 0.35 * median) | (x > 3 * median)] = np.nan
    bad = np.isnan(x)
    x[bad] = np.interp(np.flatnonzero(bad), np.flatnonzero(~bad), x[~bad])
    return x, int(bad.sum())


def build() -> None:
    frames = [
        pl.read_csv(RAW / f"EIA930_BALANCE_{p}.csv", infer_schema_length=0).filter(
            pl.col("Balancing Authority").is_in(KEYS)
        )
        for p in PERIODS
    ]
    raw = pl.concat(frames, how="diagonal")
    fuels = [c for c in raw.columns if c.startswith("Net Generation (MW) from") and "(Adj" in c]
    generated = [_number(c).fill_null(0).clip(0) for c in fuels]
    table = raw.select(
        ba=pl.col("Balancing Authority"),
        time=pl.col("UTC Time at End of Hour").str.to_datetime("%m/%d/%Y %I:%M:%S %p"),
        demand=_number("Demand (MW) (Adjusted)"),
        forecast=_number("Demand Forecast (MW)"),
        generation=pl.sum_horizontal(generated),
        co2=pl.sum_horizontal(
            [g * _emission_factor(c) for g, c in zip(generated, fuels, strict=True)]
        ),
    )
    hours = table.select(pl.col("time").unique().sort())
    # Keep only a continuous hourly axis.
    axis = pl.DataFrame(
        {"time": pl.datetime_range(hours["time"][0], hours["time"][-1], "1h", eager=True)}
    )
    out = {k: [] for k in ("demand", "forecast", "carbon")}
    for key in KEYS:
        ba = axis.join(
            table.filter(pl.col("ba") == key).unique("time"), on="time", how="left"
        ).sort("time")
        demand, d_fixed = repair(ba["demand"].to_numpy() / 1000)
        forecast, f_fixed = repair(ba["forecast"].to_numpy() / 1000)
        with np.errstate(divide="ignore", invalid="ignore"):
            carbon = ba["co2"].to_numpy() / ba["generation"].to_numpy()
        carbon[~np.isfinite(carbon)] = np.nan
        gaps = np.isnan(carbon)
        carbon[gaps] = np.interp(np.flatnonzero(gaps), np.flatnonzero(~gaps), carbon[~gaps])
        out["demand"].append(demand)
        out["forecast"].append(forecast)
        out["carbon"].append(carbon)
        print(
            f"{key}: peak {demand.max():6.1f} GW  mean carbon {carbon.mean():.3f} t/MWh  "
            f"repaired demand {d_fixed}, forecast {f_fixed}, carbon {gaps.sum()} of {len(axis)}"
        )
    OUT.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(
        OUT,
        time=axis["time"].dt.epoch("s").to_numpy(),
        **{k: np.array(v, dtype=np.float32).T for k, v in out.items()},
    )
    print(f"{len(axis)} hours, {axis['time'][0]} to {axis['time'][-1]} UTC -> {OUT}")


if __name__ == "__main__":
    build()
