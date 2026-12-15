"""The main issue of a solution: the rule-based labels and the matching advice.

These rules are the rule-based version of the main-issue decision (backend/ml_training/MODEL_DEFINITION.md).
They label the training data, and the trained model is evaluated against them. PROVISIONAL: the thresholds
come from MASTER.md section 5 (high idle = idle above 20% of C) and from rule_based.py (well balanced =
efficiency of at least 90%); the others are the AI engineer's proposal until the IE students deliver their
recommendation rules. Replacing the rules here and retraining (ml_training/README.md) is all that is needed.
Pure Python: standard library only.
"""

from __future__ import annotations

from .interface import Recommendation, RecommendationInput

ISSUES = ("NONE", "BOTTLENECK", "HIGH_IDLE", "UNEVEN_WORKLOAD")

BOTTLENECK_UTIL = 0.95  # the busiest station is (almost) full ...
BOTTLENECK_SPREAD = 0.15  # ... and works at least 15 points of C more than the median station
HIGH_IDLE_DELAY = 0.10  # balance delay of at least 10% ...
HIGH_IDLE_SHARE = 0.0  # ... and at least one station idle above 20% of C (share of stations > 0)
UNEVEN_STD = 0.10  # station utilisations spread with a standard deviation of at least 10 points of C


def label(features: dict[str, float]) -> str:
    """Rule-based main issue. The first rule that matches wins, so each solution gets exactly one label."""
    if features["max_util"] >= BOTTLENECK_UTIL and features["busiest_minus_median"] >= BOTTLENECK_SPREAD:
        return "BOTTLENECK"
    if 1 - features["efficiency"] >= HIGH_IDLE_DELAY and features["high_idle_share"] > HIGH_IDLE_SHARE:
        return "HIGH_IDLE"
    if features["util_std"] >= UNEVEN_STD:
        return "UNEVEN_WORKLOAD"
    return "NONE"


def _fmt(features: dict[str, float], *names: str) -> str:
    return ", ".join(f"{name}={features[name]:.3f}" for name in names)


def advice(issue: str, data: RecommendationInput, features: dict[str, float], source: str) -> Recommendation:
    """The recommendation that matches a main issue. `source` says who decided it (the model or the rules),
    and triggered_by names the figures behind it (requirement ML-N4)."""
    loads = data.station_loads
    c = data.cycle_time
    if issue == "BOTTLENECK":
        k = max(range(len(loads)), key=lambda i: loads[i]) + 1
        return Recommendation(
            "MAIN_ISSUE_BOTTLENECK",
            "warning",
            k,
            f"Main issue: station {k} is a bottleneck. It is busy {100 * loads[k - 1] / c:.0f}% of the cycle "
            "time while a typical station is much lighter; move a task from it to a neighbouring station or "
            "split its longest task.",
            f"{source}: " + _fmt(features, "max_util", "median_util", "busiest_minus_median"),
        )
    if issue == "HIGH_IDLE":
        k = min(range(len(loads)), key=lambda i: loads[i]) + 1
        return Recommendation(
            "MAIN_ISSUE_HIGH_IDLE",
            "warning",
            k,
            f"Main issue: too much idle time ({100 * (1 - data.efficiency):.0f}% of the paid station time). "
            f"Station {k} has the most idle time; check whether its work can be absorbed by other stations, "
            "or whether a slightly longer cycle time would save a station.",
            f"{source}: " + _fmt(features, "efficiency", "high_idle_share", "min_util"),
        )
    if issue == "UNEVEN_WORKLOAD":
        return Recommendation(
            "MAIN_ISSUE_UNEVEN_WORKLOAD",
            "info",
            None,
            "Main issue: the workload is uneven between stations. Swapping tasks between the busiest and the "
            "lightest stations would make the work fairer without changing the number of stations.",
            f"{source}: " + _fmt(features, "util_std", "si_norm"),
        )
    if issue == "NONE":
        return Recommendation(
            "MAIN_ISSUE_NONE",
            "info",
            None,
            "Main issue: none. The stations are evenly loaded with little idle time.",
            f"{source}: " + _fmt(features, "efficiency", "util_std"),
        )
    raise ValueError(f"unknown issue {issue!r}")
