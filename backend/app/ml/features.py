"""Features of a finished solution, the input of the main-issue model (backend/ml_training/MODEL_DEFINITION.md).

Computed only from RecommendationInput, so the model sees exactly what the recommender receives in the app.
Loads and times are divided by the cycle time, so the features do not depend on the time unit or line size.
Pure Python: standard library only.
"""

from __future__ import annotations

import math
import statistics

from .interface import RecommendationInput

FEATURE_NAMES = (
    "n_tasks",
    "num_stations",
    "station_gap",  # N - N_min
    "efficiency",  # E = sum t / (N x C)
    "max_util",  # largest STj / C
    "min_util",  # smallest STj / C
    "median_util",
    "util_std",  # population standard deviation of STj / C
    "busiest_minus_median",  # max_util - median_util
    "high_idle_share",  # share of stations idle more than 20% of C
    "si_norm",  # SI / (C x sqrt(N)), 0 = perfectly even
    "max_task_frac",  # largest task / C
    "mean_task_frac",  # mean task / C
)


def extract(data: RecommendationInput) -> dict[str, float]:
    c = data.cycle_time
    n = data.num_stations
    utils = [load / c for load in data.station_loads]
    max_util = max(utils)
    median_util = statistics.median(utils)
    times = list(data.task_times.values())
    si = math.sqrt(sum((max(data.station_loads) - load) ** 2 for load in data.station_loads))
    return {
        "n_tasks": float(len(times)),
        "num_stations": float(n),
        "station_gap": float(n - data.min_stations),
        "efficiency": float(data.efficiency),
        "max_util": max_util,
        "min_util": min(utils),
        "median_util": median_util,
        "util_std": statistics.pstdev(utils),
        "busiest_minus_median": max_util - median_util,
        "high_idle_share": len(data.high_idle_stations) / n,
        "si_norm": si / (c * math.sqrt(n)),
        "max_task_frac": max(times) / c,
        "mean_task_frac": statistics.fmean(times) / c,
    }


def as_vector(features: dict[str, float]) -> list[float]:
    return [features[name] for name in FEATURE_NAMES]
